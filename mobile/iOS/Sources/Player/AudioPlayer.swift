import AVFoundation
import Combine
import MediaPlayer
import UIKit

enum RepeatMode {
    case off, all, one
}

/// The moving playhead, published separately from `AudioPlayer`.
///
/// Folding it into the player meant every view observing playback redrew twice
/// a second, which is what made scrolling feel sticky while music was playing.
final class PlaybackClock: ObservableObject {
    @Published fileprivate(set) var position: Double = 0
    @Published fileprivate(set) var duration: Double = 0

    var progress: Double {
        duration > 0 ? min(max(position / duration, 0), 1) : 0
    }
}

/// The app's single audio engine. The SwiftUI player, the lock screen, CarPlay
/// and Musicy Connect all drive this one object so they never disagree about
/// what is playing.
///
/// Everything runs on the main queue: `AVPlayer` callbacks are hopped there so
/// the `@Published` values are always safe for SwiftUI to read.
@MainActor
final class AudioPlayer: ObservableObject {
    static let shared = AudioPlayer()

    let player = AVPlayer()

    @Published private(set) var currentTrack: Track?
    // The system buttons depend on these three, whoever changes them.
    @Published private(set) var queue: [Track] = [] { didSet { updateRemoteCommandState() } }
    @Published private(set) var currentIndex: Int = 0
    @Published private(set) var isPlaying = false
    /// Read `clock.position` in views; only the scrubber and lyrics need it.
    let clock = PlaybackClock()

    var position: Double { clock.position }
    var duration: Double { clock.duration }
    @Published var shuffle = false { didSet { updateRemoteCommandState() } }
    @Published var repeatMode: RepeatMode = .off { didSet { updateRemoteCommandState() } }

    /// Seconds left on the sleep timer, or nil when it is not armed.
    @Published private(set) var sleepRemaining: TimeInterval?
    /// True when playback should stop once the current song finishes.
    @Published private(set) var sleepAtEndOfTrack = false

    /// Last queue persisted so Home can offer Continue listening.
    @Published private(set) var savedQueue: SavedQueue?

    /// Called whenever transport state changes, so the sync client can
    /// broadcast without this type knowing anything about the network.
    var onStateChanged: (() -> Void)?

    private var statusObserver: NSKeyValueObservation?
    private var timeObserver: Any?
    private var endObserver: NSObjectProtocol?
    private var rate: Float = 1
    private var listenStartedAt: Date?
    private var listenAccumulated: TimeInterval = 0
    private var sleepTimer: Timer?
    private var sessionObservers: [NSObjectProtocol] = []
    /// What the listener asked for, which outlives a phone call pausing us.
    private var wantsPlayback = false
    private var resumeAfterInterruption = false
    private var artwork: (trackId: String, image: MPMediaItemArtwork)?
    private var artworkRequest: String?
    private var lyrics: (trackId: String, text: String)?

    var hasNext: Bool {
        !queue.isEmpty && (currentIndex + 1 < queue.count || repeatMode == .all)
    }

    /// What `next()` leads to, or nil at the end of the queue.
    var nextInQueue: Track? {
        if queue.indices.contains(currentIndex + 1) { return queue[currentIndex + 1] }
        return repeatMode == .all && queue.count > 1 ? queue.first : nil
    }

    var previousInQueue: Track? {
        queue.indices.contains(currentIndex - 1) ? queue[currentIndex - 1] : nil
    }

    private init() {
        configureSession()
        observePlayer()
        observeAudioSession()
        setupRemoteCommands()
        savedQueue = Self.loadSavedQueue()
    }

    private func configureSession() {
        do {
            // Bluetooth and AirPlay come with .playback already; asking for them
            // as options is only valid for recording and makes the call fail.
            // The long-form policy is what allows AirPlay 2 to several rooms.
            try AVAudioSession.sharedInstance().setCategory(
                .playback,
                mode: .default,
                policy: .longFormAudio,
                options: []
            )
        } catch {
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        }
    }

    private func observePlayer() {
        statusObserver = player.observe(\.timeControlStatus, options: [.new]) { [weak self] player, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                let playing = player.timeControlStatus == .playing
                if playing { self.resumeListenTimer() } else { self.pauseListenTimer() }
                self.isPlaying = playing
                self.updateNowPlayingInfo()
                self.onStateChanged?()
            }
        }

        timeObserver = player.addPeriodicTimeObserver(
            forInterval: CMTime(seconds: 0.5, preferredTimescale: 600),
            queue: .main
        ) { [weak self] time in
            DispatchQueue.main.async {
                guard let self else { return }
                self.clock.position = time.seconds.isFinite ? time.seconds : 0
                if let itemDuration = self.player.currentItem?.duration.seconds, itemDuration.isFinite {
                    let changed = abs(self.clock.duration - itemDuration) > 0.5
                    self.clock.duration = itemDuration
                    if changed { self.updateNowPlayingInfo() }
                }
            }
        }

        // Without this the queue stalls after every song.
        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            DispatchQueue.main.async { self?.handleTrackFinished() }
        }
    }

    // MARK: - System controls

    /// Lock screen, Control Center, headphones, CarPlay and Apple Watch all
    /// arrive here.
    private func setupRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()
        center.playCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.resume() }
            return .success
        }
        center.pauseCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.pause() }
            return .success
        }
        center.stopCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.pause() }
            return .success
        }
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.toggle() }
            return .success
        }
        center.nextTrackCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.next() }
            return .success
        }
        center.previousTrackCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async { self?.previous() }
            return .success
        }
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            let target = event.positionTime
            DispatchQueue.main.async { self?.seek(to: target) }
            return .success
        }
        // The system shows either track buttons or ±15 s buttons, never both,
        // and for songs the track buttons are the useful pair.
        center.skipForwardCommand.isEnabled = false
        center.skipBackwardCommand.isEnabled = false

        center.changeShuffleModeCommand.addTarget { [weak self] event in
            guard let event = event as? MPChangeShuffleModeCommandEvent else { return .commandFailed }
            let wanted = event.shuffleType != .off
            DispatchQueue.main.async {
                guard let self, self.shuffle != wanted else { return }
                self.toggleShuffle()
            }
            return .success
        }
        center.changeRepeatModeCommand.addTarget { [weak self] event in
            guard let event = event as? MPChangeRepeatModeCommandEvent else { return .commandFailed }
            let wanted: RepeatMode
            switch event.repeatType {
            case .one: wanted = .one
            case .all: wanted = .all
            default: wanted = .off
            }
            DispatchQueue.main.async {
                self?.repeatMode = wanted
                self?.onStateChanged?()
            }
            return .success
        }
        center.changePlaybackRateCommand.supportedPlaybackRates = [0.75, 1, 1.25, 1.5, 2]
        center.changePlaybackRateCommand.addTarget { event in
            guard let event = event as? MPChangePlaybackRateCommandEvent else { return .commandFailed }
            let wanted = Double(event.playbackRate)
            DispatchQueue.main.async { SettingsStore.shared.playbackSpeed = wanted }
            return .success
        }
        center.likeCommand.localizedTitle = "Add to Liked Songs"
        center.likeCommand.addTarget { [weak self] _ in
            DispatchQueue.main.async {
                guard let track = self?.currentTrack else { return }
                LibraryStore.shared.toggleLike(track)
            }
            return .success
        }
    }

    /// Mirrors app state back to the system, so its buttons show the truth.
    func updateRemoteCommandState() {
        let center = MPRemoteCommandCenter.shared()
        let hasTrack = currentTrack != nil
        center.nextTrackCommand.isEnabled = hasNext
        center.previousTrackCommand.isEnabled = hasTrack
        center.changePlaybackPositionCommand.isEnabled = hasTrack
        center.changeShuffleModeCommand.currentShuffleType = shuffle ? .items : .off
        switch repeatMode {
        case .off: center.changeRepeatModeCommand.currentRepeatType = .off
        case .all: center.changeRepeatModeCommand.currentRepeatType = .all
        case .one: center.changeRepeatModeCommand.currentRepeatType = .one
        }
        center.likeCommand.isEnabled = hasTrack
        center.likeCommand.isActive = currentTrack.map { LibraryStore.shared.isLiked($0.id) } ?? false
    }

    private func observeAudioSession() {
        let center = NotificationCenter.default
        sessionObservers.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            let optionsRaw = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
            let shouldResume = AVAudioSession.InterruptionOptions(rawValue: optionsRaw).contains(.shouldResume)
            DispatchQueue.main.async { self?.handleInterruption(type, shouldResume: shouldResume) }
        })
        sessionObservers.append(center.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable else { return }
            // Headphones came out or the car was left: never carry on out loud.
            DispatchQueue.main.async { self?.pause() }
        })
        sessionObservers.append(center.addObserver(
            forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            DispatchQueue.main.async { self?.recoverFromReset() }
        })
    }

    private func handleInterruption(_ type: AVAudioSession.InterruptionType, shouldResume: Bool) {
        switch type {
        case .began:
            // The system has already silenced us. Remember whether to come back.
            resumeAfterInterruption = wantsPlayback
            player.pause()
        case .ended:
            let resumeNow = resumeAfterInterruption && shouldResume
            resumeAfterInterruption = false
            if resumeNow { resume() } else { wantsPlayback = false }
        @unknown default:
            break
        }
    }

    /// iOS restarted its audio services: everything we held is dead.
    private func recoverFromReset() {
        guard currentTrack != nil else { return }
        let resumeAt = position
        configureSession()
        loadCurrent(autoPlay: false)
        seek(to: resumeAt)
    }

    // MARK: - Transport

    func play(tracks: [Track], startAt index: Int = 0) {
        let playable = tracks.filter { !$0.id.isEmpty }
        guard !playable.isEmpty else { return }
        let requestedId = tracks.indices.contains(index) ? tracks[index].id : playable[0].id
        queue = shuffle ? playable.shuffled() : playable
        currentIndex = queue.firstIndex(where: { $0.id == requestedId }) ?? 0
        loadCurrent(autoPlay: true)
    }

    func play(track: Track, tracks: [Track] = []) {
        play(tracks: tracks.isEmpty ? [track] : tracks,
             startAt: tracks.firstIndex(where: { $0.id == track.id }) ?? 0)
    }

    func playNext(_ track: Track) {
        guard !queue.isEmpty else {
            play(tracks: [track])
            return
        }
        queue.insert(track, at: min(currentIndex + 1, queue.count))
        onStateChanged?()
    }

    func addToQueue(_ tracks: [Track]) {
        let playable = tracks.filter { !$0.id.isEmpty }
        guard !playable.isEmpty else { return }
        if queue.isEmpty {
            play(tracks: playable)
        } else {
            queue.append(contentsOf: playable)
            onStateChanged?()
        }
    }

    func removeFromQueue(at index: Int) {
        guard queue.indices.contains(index), index != currentIndex else { return }
        queue.remove(at: index)
        if index < currentIndex { currentIndex -= 1 }
        onStateChanged?()
    }

    func skip(to index: Int) {
        guard queue.indices.contains(index) else { return }
        currentIndex = index
        loadCurrent(autoPlay: true)
    }

    func toggle() {
        if isPlaying { pause() } else { resume() }
    }

    func resume() {
        guard player.currentItem != nil else { return }
        // Only now, not at launch: activating stops other apps' audio.
        try? AVAudioSession.sharedInstance().setActive(true)
        wantsPlayback = true
        player.play()
        if rate != 1 { player.rate = rate }
    }

    func pause() {
        wantsPlayback = false
        resumeAfterInterruption = false
        player.pause()
    }

    func next() {
        guard !queue.isEmpty else { return }
        if currentIndex + 1 < queue.count {
            currentIndex += 1
            loadCurrent(autoPlay: true)
        } else if repeatMode == .all {
            currentIndex = 0
            loadCurrent(autoPlay: true)
        }
    }

    /// Restarts the track first, like every other music app's back button.
    func previous() {
        if position > 3 {
            seek(to: 0)
            return
        }
        guard currentIndex > 0 else {
            seek(to: 0)
            return
        }
        currentIndex -= 1
        loadCurrent(autoPlay: true)
    }

    /// The song before this one, without restarting first: a swipe already showed it.
    func previousTrack() {
        guard queue.indices.contains(currentIndex - 1) else { return }
        currentIndex -= 1
        loadCurrent(autoPlay: true)
    }

    func seek(to seconds: Double) {
        player.seek(to: CMTime(seconds: max(0, seconds), preferredTimescale: 600))
        clock.position = max(0, seconds)
        updateNowPlayingInfo()
    }

    func setVolume(_ value: Float) {
        player.volume = min(max(value, 0), 1)
    }

    func setRate(_ value: Float) {
        rate = min(max(value, 0.5), 2)
        if isPlaying { player.rate = rate }
        updateNowPlayingInfo()
    }

    /// Jumps by the user's configured step, used by the ±N second buttons.
    func seekBy(_ seconds: Double) {
        seek(to: max(0, position + seconds))
    }

    // MARK: - Sleep timer

    /// Counts down on the main run loop and pauses when it reaches zero.
    func setSleepTimer(minutes: Int) {
        cancelSleepTimer()
        guard minutes > 0 else { return }
        var remaining = TimeInterval(minutes * 60)
        sleepRemaining = remaining
        sleepTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] timer in
            guard let self else {
                timer.invalidate()
                return
            }
            remaining -= 1
            if remaining <= 0 {
                timer.invalidate()
                self.sleepTimer = nil
                self.sleepRemaining = nil
                self.pause()
            } else {
                self.sleepRemaining = remaining
            }
        }
    }

    /// Stops once the current song finishes rather than cutting it off.
    func sleepAfterCurrentTrack() {
        cancelSleepTimer()
        sleepAtEndOfTrack = true
    }

    func cancelSleepTimer() {
        sleepTimer?.invalidate()
        sleepTimer = nil
        sleepRemaining = nil
        sleepAtEndOfTrack = false
    }

    func toggleShuffle() {
        shuffle.toggle()
        guard !queue.isEmpty, let current = currentTrack else { return }
        if shuffle {
            var rest = queue.filter { $0.id != current.id }
            rest.shuffle()
            queue = [current] + rest
        }
        currentIndex = queue.firstIndex(where: { $0.id == current.id }) ?? 0
        onStateChanged?()
    }

    func cycleRepeat() {
        switch repeatMode {
        case .off: repeatMode = .all
        case .all: repeatMode = .one
        case .one: repeatMode = .off
        }
        onStateChanged?()
    }

    func stop() {
        pause()
        player.replaceCurrentItem(with: nil)
        flushListen()
        cancelSleepTimer()
        queue = []
        currentTrack = nil
        currentIndex = 0
        isPlaying = false
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        updateRemoteCommandState()
        onStateChanged?()
    }

    // MARK: - Internals

    private func loadCurrent(autoPlay: Bool) {
        guard queue.indices.contains(currentIndex) else { return }
        flushListen()
        let track = queue[currentIndex]
        // Prefer a downloaded copy so offline (and just-faster) playback works;
        // otherwise stream through the quality-aware endpoint.
        let local = DownloadStore.shared.localURL(track.id)
        let streamURL = MusicyAPI.shared.streamURL(trackId: track.id, quality: SettingsStore.shared.effectiveQuality)
        let url: URL?
        if SettingsStore.shared.shouldPlayLocalOnly {
            url = local
        } else {
            url = local ?? streamURL
        }
        guard let url else { return }

        let item = AVPlayerItem(url: url)
        player.replaceCurrentItem(with: item)
        currentTrack = track
        clock.position = 0
        clock.duration = Double(track.duration ?? 0)
        listenAccumulated = 0
        listenStartedAt = nil
        if autoPlay { resume() }
        updateNowPlayingInfo()
        loadLyrics(for: track)
        persistQueue()
        onStateChanged?()
    }

    func resumeSavedQueue() {
        guard let saved = savedQueue ?? Self.loadSavedQueue(), saved.isUsable else { return }
        play(tracks: saved.tracks, startAt: saved.index)
        if saved.position > 1 { seek(to: saved.position) }
    }

    private func handleTrackFinished() {
        flushListen()
        if sleepAtEndOfTrack {
            // The user asked to stop after *this* song, and it just ended.
            sleepAtEndOfTrack = false
            pause()
            return
        }
        if repeatMode == .one {
            seek(to: 0)
            resume()
            return
        }
        if hasNext { next() } else { wantsPlayback = false }
    }

    private func resumeListenTimer() {
        if listenStartedAt == nil { listenStartedAt = Date() }
    }

    private func pauseListenTimer() {
        if let started = listenStartedAt {
            listenAccumulated += Date().timeIntervalSince(started)
            listenStartedAt = nil
        }
    }

    /// Scrobbles the finished track with how long it was actually heard.
    private func flushListen() {
        pauseListenTimer()
        let seconds = Int(listenAccumulated)
        let trackId = currentTrack?.id
        listenAccumulated = 0
        guard let trackId, seconds >= 5 else { return }
        Task { try? await MusicyAPI.shared.recordPlay(trackId: trackId, seconds: seconds) }
    }

    /// Rebuilds the whole entry each time. Artwork and lyrics arrive later and
    /// are kept, or they would vanish on the next play or pause.
    private func updateNowPlayingInfo() {
        updateRemoteCommandState()
        guard let track = currentTrack else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artistLine,
            MPMediaItemPropertyPlaybackDuration: duration > 0 ? duration : Double(track.duration ?? 0),
            MPNowPlayingInfoPropertyElapsedPlaybackTime: position,
            // The real rate, so the lock screen's bar moves at the right speed.
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? Double(rate) : 0.0,
            MPNowPlayingInfoPropertyDefaultPlaybackRate: Double(rate),
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
            MPNowPlayingInfoPropertyPlaybackQueueIndex: currentIndex,
            MPNowPlayingInfoPropertyPlaybackQueueCount: queue.count
        ]
        if let album = track.album?.title { info[MPMediaItemPropertyAlbumTitle] = album }
        if let artwork, artwork.trackId == track.id { info[MPMediaItemPropertyArtwork] = artwork.image }
        if let lyrics, lyrics.trackId == track.id { info[MPMediaItemPropertyLyrics] = lyrics.text }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info

        loadArtwork(for: track)
    }

    private func loadLyrics(for track: Track) {
        Task {
            let response = try? await MusicyAPI.shared.getLyrics(trackId: track.id)
            guard let text = response?.plainLyrics ?? response?.syncedLyrics, !text.isEmpty,
                  self.currentTrack?.id == track.id else { return }
            self.lyrics = (trackId: track.id, text: text)
            self.updateNowPlayingInfo()
        }
    }

    private func persistQueue() {
        guard !queue.isEmpty else { return }
        let snapshot = SavedQueue(
            tracks: Array(queue.prefix(80)),
            index: currentIndex,
            position: position
        )
        savedQueue = snapshot
        if let data = try? JSONEncoder().encode(snapshot) {
            UserDefaults.standard.set(data, forKey: "musicy_saved_queue")
        }
    }

    private static func loadSavedQueue() -> SavedQueue? {
        guard let data = UserDefaults.standard.data(forKey: "musicy_saved_queue") else { return nil }
        return try? JSONDecoder().decode(SavedQueue.self, from: data)
    }

    private func loadArtwork(for track: Track) {
        guard artwork?.trackId != track.id, artworkRequest != track.id,
              let url = MusicyAPI.shared.absoluteURL(track.artworkUrl) else { return }
        artworkRequest = track.id
        Task {
            let image = await ImageStore.shared.load(url, maxPixel: 1200)
            guard let image, self.currentTrack?.id == track.id else { return }
            self.artwork = (
                trackId: track.id,
                image: MPMediaItemArtwork(boundsSize: image.size) { _ in image }
            )
            self.updateNowPlayingInfo()
        }
    }
}
