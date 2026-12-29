import AVKit
import SwiftUI

/// The full player: the cover melts into the page, everything else sits on it.
struct PlayerView: View {
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var sync = SyncClient.shared
    @ObservedObject private var downloads = DownloadStore.shared
    @ObservedObject private var nav = AppNavigator.shared
    @Environment(\.dismiss) private var dismiss

    @State private var loadedPalette: ArtPalette?
    @State private var showQueue = false
    @State private var showDevices = false
    @State private var showLyrics = false
    @State private var showSleep = false
    @State private var showPlaylists = false
    @State private var extras = SongExtras()
    @State private var pull: CGFloat = 0
    /// Measured, because text size and the sleep timer both change it.
    @State private var controlsHeight: CGFloat = 340

    private var artwork: String? { player.currentTrack?.artworkUrl }

    private var palette: ArtPalette {
        ArtPaletteStore.cached(artwork) ?? loadedPalette ?? ArtPalette.standard
    }

    var body: some View {
        let palette = self.palette
        ZStack {
            // The page turns into the next song's as you swipe.
            DeckLayer(look: .blend) { card in
                PaletteReader(artwork: card.track.artworkUrl) { $0.pageGradient }
            }
            .background(palette.pageGradient)
            .ignoresSafeArea()
            if let track = player.currentTrack {
                content(track, palette)
            } else {
                VStack {
                    EmptyStateView(
                        title: "Nothing playing",
                        message: "Pick a song, album or mix and it will show up here.",
                        systemImage: "music.note.list"
                    )
                    Button("Close") { dismiss() }
                }
            }
        }
        .offset(y: pull)
        .environment(\.artPalette, palette)
        .animation(.easeInOut(duration: 0.5), value: palette)
        .presentationBackground(.clear)
        .task(id: artwork) { loadedPalette = await ArtPaletteStore.load(artwork) }
        .task(id: player.currentTrack?.id) {
            guard let track = player.currentTrack else { return }
            if let found = await SongExtrasStore.shared.load(track), !Task.isCancelled {
                withAnimation(.spring(response: 0.38, dampingFraction: 0.85)) { extras = found }
            }
            if let next = player.nextInQueue { _ = await SongExtrasStore.shared.load(next) }
        }
        .sheet(isPresented: $showQueue) { QueueView() }
        .sheet(isPresented: $showDevices) { DevicesView() }
        .sheet(isPresented: $showSleep) { SleepTimerView() }
        .sheet(isPresented: $showPlaylists) {
            if let track = player.currentTrack {
                AddToPlaylistSheet(track: track) {}
            }
        }
        .fullScreenCover(isPresented: $showLyrics) { FullscreenLyricsView() }
    }

    private func content(_ track: Track, _ palette: ArtPalette) -> some View {
        GeometryReader { geometry in
            let insets = geometry.safeAreaInsets
            let wide = geometry.size.width > geometry.size.height
            let fullWidth = geometry.size.width + insets.leading + insets.trailing
            let fullHeight = geometry.size.height + insets.top + insets.bottom
            // Upright, the cover reaches down past the top of the controls, so
            // the title sits on the dissolve whatever the size of the phone.
            let upright = fullHeight - insets.bottom - controlsHeight + 92
            let artWidth = wide ? fullWidth * 0.56 : fullWidth
            let artHeight = wide ? fullHeight : min(max(upright, 240), fullHeight)

            ZStack(alignment: .topLeading) {
                // The full-size frame is what reaches under the safe areas; the
                // cover then sits in its top corner.
                DeckLayer(look: wide ? .fade : .slide) { card in
                    PaletteReader(artwork: card.track.artworkUrl) { colours in
                        MeltedArtwork(artwork: card.track.artworkUrl, palette: colours, direction: wide ? .horizontal : .vertical)
                    }
                }
                    .frame(width: artWidth, height: artHeight)
                    .clipped()
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .ignoresSafeArea()

                if wide {
                    sideways(track, palette, size: geometry.size, artWidth: artWidth)
                } else {
                    VStack(spacing: 0) {
                        HStack {
                            closeButton
                            Spacer()
                            remoteBadge(palette)
                            Spacer()
                            moreMenu(track, palette, size: 44)
                        }
                        .padding(.top, 6)
                        gestureArea(width: fullWidth)
                        controls(track, palette, wide: false, compact: false)
                            .background {
                                GeometryReader { proxy in
                                    Color.clear
                                        .onAppear { controlsHeight = proxy.size.height }
                                        .onChange(of: proxy.size.height) { _, height in controlsHeight = height }
                                }
                            }
                    }
                    .padding(.horizontal, 20)
                }
            }
        }
    }

    /// Cover on the left, controls on the right. Everything stays inside the
    /// safe area, which is what keeps it clear of the Dynamic Island.
    private func sideways(_ track: Track, _ palette: ArtPalette, size: CGSize, artWidth: CGFloat) -> some View {
        HStack(spacing: 20) {
            ZStack(alignment: .topLeading) {
                gestureArea(width: artWidth)
                HStack(spacing: 10) {
                    closeButton
                    remoteBadge(palette)
                }
                .padding(.top, 10)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            VStack(spacing: 0) {
                Spacer(minLength: 0)
                controls(track, palette, wide: true, compact: size.height < 500)
                Spacer(minLength: 0)
            }
            .frame(width: size.width * 0.5)
        }
        .padding(.horizontal, 16)
    }

    /// The artwork itself is the gesture area: sideways changes track,
    /// downwards closes the player.
    private func gestureArea(width: CGFloat) -> some View {
        Color.clear
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
            .modifier(gestures(width: width))
            .accessibilityHidden(true)
    }

    private func gestures(width: CGFloat) -> DeckGestures {
        DeckGestures(
            width: width,
            onVertical: { distance in pull = max(0, distance) },
            onVerticalEnd: { distance, speed in
                if speed > 600 || (distance > 130 && speed > -200) {
                    dismiss()
                } else {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) { pull = 0 }
                }
            }
        )
    }

    // MARK: - Pieces

    private var closeButton: some View {
        GlassCircleButton(systemImage: "chevron.down", label: "Close player", size: 44, color: .white) {
            dismiss()
        }
    }

    /// Only worth a line when the music is somewhere else.
    @ViewBuilder
    private func remoteBadge(_ palette: ArtPalette) -> some View {
        if sync.isRemoteControlling {
            Button { showDevices = true } label: {
                Text("Playing on \(remoteName)")
                    .font(.subheadline.bold())
                    .foregroundStyle(Color.white)
                    .lineLimit(1)
                    .padding(.horizontal, 14)
                    .frame(height: 44)
                    .liquidGlass(palette.glass, in: Capsule(), interactive: true)
            }
            .buttonStyle(PressableStyle())
        }
    }

    private func moreMenu(_ track: Track, _ palette: ArtPalette, size: CGFloat) -> some View {
        Menu {
            Button { showSleep = true } label: { Label("Sleep timer", systemImage: "moon.zzz") }
            Button { showPlaylists = true } label: { Label("Add to playlist", systemImage: "text.badge.plus") }
            if let id = track.album?.id, !id.isEmpty {
                Button { nav.open(.album(id)) } label: { Label("Go to album", systemImage: "square.stack") }
            }
            ForEach(Array(track.performers.enumerated()), id: \.offset) { _, credit in
                if !credit.artist.id.isEmpty {
                    Button { nav.open(.artist(credit.artist.id)) } label: { Label("Go to \(credit.artist.name)", systemImage: "person") }
                }
            }
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(Color.white)
                .frame(width: size, height: size)
                .liquidGlass(palette.glass, in: Circle(), interactive: true)
        }
        .accessibilityLabel("More options")
    }

    /// `compact` is a phone on its side: some 340 points for everything.
    private func controls(_ track: Track, _ palette: ArtPalette, wide: Bool, compact: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            sleepLabel(palette)

            HStack(spacing: 10) {
                DeckLayer(gap: 24, look: .fade) { card in
                    names(card.track, playing: card.slot == 0, compact: compact)
                }
                .frame(height: compact ? 62 : 76)
                // Off the screen on the left, but never under the buttons.
                .mask { Rectangle().padding(.leading, -40) }
                .modifier(gestures(width: UIScreen.main.bounds.width))
                PageCircleButton(
                    systemImage: store.isLiked(track.id) ? "heart.fill" : "heart",
                    label: store.isLiked(track.id) ? "Remove from Liked Songs" : "Add to Liked Songs",
                    size: 46,
                    filled: store.isLiked(track.id)
                ) { store.toggleLike(track) }
                PageCircleButton(
                    systemImage: downloads.isDownloaded(track.id) ? "checkmark" : "arrow.down",
                    label: downloads.isDownloaded(track.id) ? "Downloaded. Remove download" : "Download",
                    size: 46,
                    filled: downloads.isDownloaded(track.id),
                    busy: downloads.isDownloading(track.id)
                ) { Task { await downloads.toggle(track) } }
                if wide { moreMenu(track, palette, size: 46) }
            }

            SeekBar().padding(.top, compact ? 2 : 8)

            transport(palette, playSize: compact ? 64 : 78).padding(.top, compact ? 0 : 4)

            dock(palette, height: compact ? 50 : 58)
                .padding(.top, compact ? 10 : 18)
                .padding(.bottom, compact ? 4 : 10)
        }
    }

    private func names(_ track: Track, playing: Bool, compact: Bool) -> some View {
        PaletteReader(artwork: track.artworkUrl) { colours in
            VStack(alignment: .leading, spacing: 0) {
                Text(track.title)
                    .font(compact ? .title2.weight(.black) : .title.weight(.black))
                    .foregroundStyle(Color.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.65)
                HStack(spacing: 10) {
                    ArtistLinks(track: track, color: colours.accent)
                    if playing && extras.instrumental { InstrumentalTag() }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder
    private func sleepLabel(_ palette: ArtPalette) -> some View {
        if player.sleepRemaining != nil || player.sleepAtEndOfTrack {
            Button { showSleep = true } label: {
                Text(player.sleepRemaining.map { "Sleeping in \(formatDuration($0))" } ?? "Sleeping after this track")
                    .font(.caption.bold())
                    .foregroundStyle(palette.accent)
                    .padding(.vertical, 8)
            }
            .buttonStyle(.plain)
        }
    }

    private func transport(_ palette: ArtPalette, playSize: CGFloat) -> some View {
        HStack {
            modeButton("shuffle", player.shuffle ? "Shuffle on" : "Shuffle off", active: player.shuffle, palette) {
                if sync.isRemoteControlling { sync.sendCommand("shuffle") } else { player.toggleShuffle() }
            }
            Spacer()
            skipButton("backward.fill", "Previous track", action: skipBack)
            Spacer()
            PageCircleButton(
                systemImage: player.isPlaying ? "pause.fill" : "play.fill",
                label: player.isPlaying ? "Pause" : "Play",
                size: playSize,
                filled: true
            ) {
                if sync.isRemoteControlling { sync.sendCommand("toggle") } else { player.toggle() }
            }
            Spacer()
            skipButton("forward.fill", "Next track", action: skipForward)
                .opacity(player.hasNext || sync.isRemoteControlling ? 1 : 0.35)
                .disabled(!player.hasNext && !sync.isRemoteControlling)
            Spacer()
            modeButton(
                player.repeatMode == .one ? "repeat.1" : "repeat",
                repeatLabel,
                active: player.repeatMode != .off,
                palette,
                action: cycleRepeat
            )
        }
    }

    private func skipButton(_ symbol: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 30))
                .foregroundStyle(Color.white)
                .frame(width: 56, height: 56)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel(label)
    }

    /// A dot under the icon says "on" without relying on colour alone.
    private func modeButton(
        _ symbol: String,
        _ label: String,
        active: Bool,
        _ palette: ArtPalette,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: symbol)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(active ? palette.accent : Color.white.opacity(0.7))
                Circle()
                    .fill(active ? palette.accent : Color.clear)
                    .frame(width: 4, height: 4)
            }
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel(label)
    }

    private func dock(_ palette: ArtPalette, height: CGFloat) -> some View {
        HStack(spacing: 0) {
            // Nothing to read in an instrumental: the others take the room.
            if !extras.instrumental {
                dockButton("quote.bubble", "Lyrics") { showLyrics = true }
                    .opacity(extras.lyrics ? 1 : 0.35)
                    .disabled(!extras.lyrics)
                    .transition(.scale(scale: 0.8).combined(with: .opacity))
            }
            // The system's own picker, for AirPlay speakers and headphones.
            AirPlayButton(tint: palette.accent)
                .frame(maxWidth: .infinity)
                .accessibilityLabel("AirPlay")
            dockButton("laptopcomputer.and.iphone", "Devices", active: sync.isRemoteControlling) { showDevices = true }
            dockButton("list.bullet", "Queue") { showQueue = true }
        }
        .frame(height: height)
        .padding(.horizontal, 8)
        .liquidGlass(palette.glass, in: Capsule())
    }

    private func dockButton(
        _ symbol: String,
        _ label: String,
        active: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 3) {
                Image(systemName: symbol).font(.system(size: 18, weight: .medium))
                    .frame(height: 22)
                Text(label).font(.caption2.weight(.medium))
            }
            .foregroundStyle(active ? palette.accent : Color.white)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
    }

    // MARK: - Actions

    private var remoteName: String {
        sync.devices.first(where: { $0.id == sync.activeDeviceId })?.name ?? "another device"
    }

    private var repeatLabel: String {
        switch player.repeatMode {
        case .off: return "Repeat off"
        case .all: return "Repeating the queue"
        case .one: return "Repeating this song"
        }
    }

    private func skipForward() {
        if sync.isRemoteControlling { sync.sendCommand("next") } else { player.next() }
    }

    private func skipBack() {
        if sync.isRemoteControlling { sync.sendCommand("previous") } else { player.previous() }
    }

    private func cycleRepeat() {
        guard sync.isRemoteControlling else {
            player.cycleRepeat()
            return
        }
        switch player.repeatMode {
        case .off: sync.sendCommand("setRepeat", mode: "playlist")
        case .all: sync.sendCommand("setRepeat", mode: "track")
        case .one: sync.sendCommand("setRepeat", mode: "off")
        }
    }
}

/// `AVRoutePickerView`: the only way an app may open the AirPlay list.
private struct AirPlayButton: UIViewRepresentable {
    let tint: Color

    func makeUIView(context: Context) -> AVRoutePickerView {
        let view = AVRoutePickerView()
        view.prioritizesVideoDevices = false
        view.tintColor = UIColor.white
        return view
    }

    func updateUIView(_ view: AVRoutePickerView, context: Context) {
        view.activeTintColor = UIColor(tint)
    }
}

/// The scrubber: a slim bar without a thumb that swells under the finger. The
/// touch area is a full 44 points tall even though the bar is not. Seeking
/// happens on release, so dragging never makes the audio stutter.
struct SeekBar: View {
    @ObservedObject private var clock = AudioPlayer.shared.clock
    @Environment(\.artPalette) private var palette
    @State private var held: Double?

    var body: some View {
        let shown = held ?? clock.progress
        let elapsed = clock.duration * shown
        VStack(spacing: 0) {
            GeometryReader { geometry in
                let height: CGFloat = held == nil ? 7 : 14
                ZStack(alignment: .leading) {
                    Rectangle().fill(Color.white.opacity(0.22))
                    Rectangle().fill(palette.accent).frame(width: geometry.size.width * shown)
                }
                .frame(height: height)
                .clipShape(Capsule())
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { value in
                            held = min(max(value.location.x / max(geometry.size.width, 1), 0), 1)
                        }
                        .onEnded { _ in
                            if let held { seekPlayback(to: clock.duration * held) }
                            held = nil
                        }
                )
                .animation(.spring(response: 0.25, dampingFraction: 0.7), value: held == nil)
            }
            .frame(height: 44)

            HStack {
                Text(Self.clockText(elapsed))
                Spacer()
                Text("-" + Self.clockText(max(clock.duration - elapsed, 0)))
            }
            .font(.caption2.monospacedDigit())
            .foregroundStyle(Color.white.opacity(0.7))
            .offset(y: -8)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Position in song")
        .accessibilityValue("\(Self.clockText(elapsed)) of \(Self.clockText(clock.duration))")
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: seekPlayback(to: min(clock.position + 10, clock.duration))
            case .decrement: seekPlayback(to: max(clock.position - 10, 0))
            @unknown default: break
            }
        }
    }

    /// Unlike `formatDuration`, zero is a real position here.
    private static func clockText(_ seconds: Double) -> String {
        let total = seconds.isFinite ? max(Int(seconds), 0) : 0
        return total == 0 ? "0:00" : formatDuration(total)
    }
}

@MainActor
private func seekPlayback(to seconds: Double) {
    if SyncClient.shared.isRemoteControlling {
        SyncClient.shared.sendCommand("seek", seconds: seconds)
    } else {
        AudioPlayer.shared.seek(to: seconds)
    }
}

// MARK: - Lyrics

struct LyricLine: Equatable {
    let time: Double
    let text: String
}

/// The lyrics view: the words run the full height and slip behind a floating
/// header and floating controls.
struct FullscreenLyricsView: View {
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var sync = SyncClient.shared
    @Environment(\.dismiss) private var dismiss
    @State private var loadedPalette: ArtPalette?
    @State private var extras = SongExtras()
    @State private var pull: CGFloat = 0

    private var artwork: String? { player.currentTrack?.artworkUrl }

    var body: some View {
        let palette = ArtPaletteStore.cached(artwork) ?? loadedPalette ?? ArtPalette.standard
        ZStack {
            DeckLayer(look: .blend) { card in
                PaletteReader(artwork: card.track.artworkUrl) { $0.pageGradient }
            }
            .background(palette.pageGradient)
            .ignoresSafeArea()
            if let track = player.currentTrack {
                GeometryReader { geometry in
                    let insets = geometry.safeAreaInsets
                    let wide = geometry.size.width > geometry.size.height
                    let column = geometry.size.width * 0.4
                    ZStack(alignment: .topLeading) {
                        // One panel for both orientations, only moved aside, so
                        // turning the phone keeps the words and the place.
                        ZStack {
                            LyricsPanel(track: track, beside: wide, instrumental: extras.instrumental)
                                .id(track.id)
                                .transition(.push(from: SongDeck.shared.direction > 0 ? .trailing : .leading))
                        }
                            .animation(.spring(response: 0.4, dampingFraction: 0.9), value: track.id)
                            .padding(.leading, wide ? insets.leading + column + 12 : 0)
                            .padding(.trailing, wide ? insets.trailing : 0)
                            .ignoresSafeArea()

                        if wide {
                            songColumn(track, palette)
                                .frame(width: column)
                                .frame(maxHeight: .infinity)
                                .padding(.leading, 16)
                        } else {
                            VStack {
                                header(track, palette)
                                Spacer()
                                controls(palette)
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 8)
                            .frame(maxWidth: 640)
                            .frame(maxWidth: .infinity)
                        }
                    }
                }
            }
        }
        .offset(y: pull)
        .presentationBackground(.clear)
        .environment(\.artPalette, palette)
        .animation(.easeInOut(duration: 0.5), value: palette)
        .task(id: artwork) { loadedPalette = await ArtPaletteStore.load(artwork) }
        .task(id: player.currentTrack?.id) {
            guard let track = player.currentTrack else { return }
            if let found = await SongExtrasStore.shared.load(track), !Task.isCancelled { extras = found }
        }
    }

    /// Sideways: the song and its controls on the left, the words on the right.
    private func songColumn(_ track: Track, _ palette: ArtPalette) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            GlassCircleButton(systemImage: "chevron.down", label: "Close lyrics", size: 44, color: .white) { dismiss() }
                .padding(.top, 10)
            // The one flexible piece: it takes what the rest leaves, so it is
            // the cover that gives way on the smallest phones.
            Artwork(url: track.artworkUrl, cornerRadius: 14)
                .aspectRatio(1, contentMode: .fit)
                .frame(maxHeight: 300)
                .padding(.top, 8)
            Text(track.title)
                .font(.title3.weight(.black))
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .padding(.top, 10)
            ArtistLinks(track: track, font: .subheadline.weight(.medium), color: palette.accent)
            SeekBar()
            HStack {
                transportButtons(palette)
            }
            .frame(maxWidth: .infinity)
            .padding(.bottom, 4)
        }
    }

    @ViewBuilder
    private func transportButtons(_ palette: ArtPalette) -> some View {
        control("backward.fill", "Previous track", color: .white) {
            if sync.isRemoteControlling { sync.sendCommand("previous") } else { player.previous() }
        }
        control(player.isPlaying ? "pause.fill" : "play.fill", player.isPlaying ? "Pause" : "Play", color: palette.accent) {
            if sync.isRemoteControlling { sync.sendCommand("toggle") } else { player.toggle() }
        }
        control("forward.fill", "Next track", color: .white) {
            if sync.isRemoteControlling { sync.sendCommand("next") } else { player.next() }
        }
    }

    private func header(_ track: Track, _ palette: ArtPalette) -> some View {
        HStack(spacing: 12) {
            DeckStrip(coverSize: 44, titleColor: .white)
                .clipped()
            Button { dismiss() } label: {
                Image(systemName: "chevron.down")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Color.white)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle())
            .accessibilityLabel("Close lyrics")
        }
        .padding(.leading, 18)
        .padding(.trailing, 8)
        .frame(height: 62)
        .contentShape(Capsule())
        .liquidGlass(palette.glass, in: Capsule())
        .modifier(DeckGestures(
            width: UIScreen.main.bounds.width,
            onVertical: { distance in pull = max(0, distance) },
            onVerticalEnd: { distance, speed in
                if speed > 600 || (distance > 130 && speed > -200) {
                    dismiss()
                } else {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) { pull = 0 }
                }
            }
        ))
    }

    private func controls(_ palette: ArtPalette) -> some View {
        HStack(spacing: 4) {
            transportButtons(palette)
            SeekBar()
                .offset(y: 6)
                .padding(.leading, 8)
                .padding(.trailing, 14)
        }
        .padding(.horizontal, 8)
        .frame(height: 66)
        .liquidGlass(palette.glass, in: Capsule())
    }

    private func control(_ symbol: String, _ label: String, color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 21))
                .foregroundStyle(color)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel(label)
    }
}

/// Big left-aligned lines, the one being sung bright and the rest dimmed. Tap a
/// line to jump there. Romanization either replaces the original or sits under
/// the word it belongs to.
private struct LyricsPanel: View {
    let track: Track
    /// Next to the controls rather than underneath them.
    var beside: Bool = false
    var instrumental: Bool = false

    @ObservedObject private var settings = SettingsStore.shared
    @Environment(\.artPalette) private var palette
    @State private var lyrics: LyricsResponse?
    @State private var lines: [LyricLine] = []
    @State private var romanized: String?
    @State private var readings: [Int: String] = [:]
    @State private var words: [Int: [LyricWord]] = [:]
    @State private var loaded = false
    @State private var activeIndex = -1
    @State private var lastTouch = Date.distantPast

    /// Above the middle, so more of what is coming shows than what has been.
    private let restingSpot = UnitPoint(x: 0, y: 0.36)

    var body: some View {
        ZStack {
            if !loaded {
                ProgressView().tint(palette.accent)
            } else if let lyrics, lyrics.hasAnything {
                if lines.isEmpty {
                    plain(lyrics.plainLyrics ?? lyrics.syncedLyrics ?? "")
                } else {
                    synced
                }
            } else {
                VStack(spacing: 8) {
                    if instrumental {
                        Text("Instrumental")
                            .font(.title2.weight(.black))
                            .foregroundStyle(Color.white)
                    }
                    Text(instrumental
                         ? "No words in this one. Lyrics are back with the next song that has them."
                         : "No lyrics found for this track.")
                        .font(.subheadline)
                        .foregroundStyle(palette.soft)
                        .multilineTextAlignment(.center)
                }
                .padding(.horizontal, 40)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task(id: loadKey) { await load() }
    }

    private var loadKey: String {
        [
            track.id,
            String(settings.preferSyncedLyrics),
            String(settings.autoRomanizeLyrics),
            settings.romanizeLanguage,
            String(settings.showRomanizationAlongside)
        ].joined(separator: "|")
    }

    private func load() async {
        loaded = false
        activeIndex = -1
        romanized = nil
        readings = [:]
        words = [:]
        let response = try? await MusicyAPI.shared.getLyrics(trackId: track.id)
        guard !Task.isCancelled else { return }
        lyrics = response
        lines = settings.preferSyncedLyrics ? Self.parseLRC(response?.syncedLyrics ?? "") : []
        loaded = true
        await loadRomanization()
    }

    private func loadRomanization() async {
        guard settings.autoRomanizeLyrics, lyrics?.hasAnything == true else { return }
        let language: String? = settings.romanizeLanguage == "auto" ? nil : settings.romanizeLanguage
        let result = try? await MusicyAPI.shared.romanizeLyrics(
            trackId: track.id,
            mode: lines.isEmpty ? "plain" : "synced",
            language: language
        )
        guard !Task.isCancelled, let result else { return }
        romanized = result
        guard !lines.isEmpty else { return }

        // Lining readings up with words takes a little work per line, so it is
        // done once per song and off the main thread.
        let original = lines
        let alongside = settings.showRomanizationAlongside
        let matched: ([Int: String], [Int: [LyricWord]]) = await Task.detached(priority: .userInitiated) { () -> ([Int: String], [Int: [LyricWord]]) in
            var byTime: [Int: String] = [:]
            for line in LyricsPanel.parseLRC(result) { byTime[Int((line.time * 100).rounded())] = line.text }
            var readings: [Int: String] = [:]
            var words: [Int: [LyricWord]] = [:]
            for (index, line) in original.enumerated() {
                guard let reading = byTime[Int((line.time * 100).rounded())],
                      !reading.isEmpty, reading != line.text else { continue }
                readings[index] = reading
                if alongside, let aligned = RomajiAligner.align(line.text, reading) { words[index] = aligned }
            }
            return (readings, words)
        }.value
        guard !Task.isCancelled else { return }
        readings = matched.0
        words = matched.1
    }

    private var synced: some View {
        ScrollViewReader { proxy in
            ScrollView(showsIndicators: false) {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
                        LyricRow(
                            text: !settings.showRomanizationAlongside ? (readings[index] ?? line.text) : line.text,
                            reading: settings.showRomanizationAlongside ? readings[index] : nil,
                            words: words[index],
                            distance: activeIndex < 0 ? 1 : abs(index - activeIndex),
                            size: beside ? 25 : 30,
                            animate: !settings.reducedMotion
                        ) {
                            lastTouch = .distantPast
                            seekPlayback(to: line.time)
                        }
                        .id(index)
                    }
                }
                // Room for the first and last lines to reach the resting spot.
                .padding(.top, beside ? 130 : 240)
                .padding(.bottom, beside ? 240 : 440)
            }
            .mask { edgeFade }
            .simultaneousGesture(DragGesture(minimumDistance: 6).onChanged { _ in lastTouch = Date() })
            .onChange(of: beside) { _, _ in
                // Every line has moved. Find the place again once the rotation
                // has settled.
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 350_000_000)
                    if activeIndex >= 0 { proxy.scrollTo(activeIndex, anchor: restingSpot) }
                }
            }
            .onChange(of: activeIndex) { _, index in
                // Leave the page alone for a moment after a finger moved it.
                guard index >= 0, Date().timeIntervalSince(lastTouch) > 2.5 else { return }
                if settings.reducedMotion {
                    proxy.scrollTo(index, anchor: restingSpot)
                } else {
                    withAnimation(.spring(response: 0.6, dampingFraction: 0.92)) {
                        proxy.scrollTo(index, anchor: restingSpot)
                    }
                }
            }
        }
        // Asks the player itself ten times a second. The shared clock ticks
        // twice a second, which is late enough to see.
        .task(id: track.id) {
            while !Task.isCancelled {
                let now = AudioPlayer.shared.player.currentTime().seconds
                // -1 until the first line is reached: nothing lights up during
                // an intro.
                let index = now.isFinite ? (lines.lastIndex(where: { $0.time <= now }) ?? -1) : -1
                if index != activeIndex { activeIndex = index }
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
        }
    }

    private func plain(_ original: String) -> some View {
        let reading: String? = romanized.flatMap { $0.isEmpty || $0 == original ? nil : $0 }
        return ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 18) {
                if let reading, !settings.showRomanizationAlongside {
                    Text(reading).font(.title3.weight(.semibold)).lineSpacing(6)
                } else {
                    Text(original).font(.title3.weight(.semibold)).lineSpacing(6)
                    if let reading {
                        Text(reading).font(.body).foregroundStyle(palette.accent).lineSpacing(5)
                    }
                }
            }
            .foregroundStyle(Color.white.opacity(0.9))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.top, beside ? 70 : 170)
            .padding(.bottom, beside ? 90 : 260)
        }
        .mask { edgeFade }
    }

    /// Lets the words dissolve at the top and bottom instead of being cut off.
    private var edgeFade: some View {
        LinearGradient(
            stops: [
                .init(color: .clear, location: 0.06),
                .init(color: .black, location: 0.2),
                .init(color: .black, location: 0.76),
                .init(color: .clear, location: 0.97)
            ],
            startPoint: .top,
            endPoint: .bottom
        )
    }

    /// Parses `[mm:ss.xx] text` lines out of an LRC payload.
    nonisolated static func parseLRC(_ raw: String) -> [LyricLine] {
        guard !raw.isEmpty,
              let regex = try? NSRegularExpression(pattern: #"\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]"#) else { return [] }
        var result: [LyricLine] = []
        for line in raw.components(separatedBy: .newlines) {
            let range = NSRange(line.startIndex..<line.endIndex, in: line)
            guard let match = regex.firstMatch(in: line, range: range),
                  let minuteRange = Range(match.range(at: 1), in: line),
                  let secondRange = Range(match.range(at: 2), in: line),
                  let minutes = Double(line[minuteRange]),
                  let seconds = Double(line[secondRange]) else { continue }

            var fraction = 0.0
            if let fractionRange = Range(match.range(at: 3), in: line), let value = Double(line[fractionRange]) {
                fraction = value / pow(10, Double(line[fractionRange].count))
            }

            guard let matchRange = Range(match.range, in: line) else { continue }
            let text = String(line[matchRange.upperBound...]).trimmingCharacters(in: .whitespaces)
            result.append(LyricLine(time: minutes * 60 + seconds + fraction, text: text))
        }
        return result.sorted { $0.time < $1.time }
    }
}

/// One lyric line. The line being sung is sharp and white; the others dim and
/// drift out of focus the further away they are.
private struct LyricRow: View {
    let text: String
    let reading: String?
    let words: [LyricWord]?
    let distance: Int
    let size: CGFloat
    let animate: Bool
    let action: () -> Void

    @Environment(\.artPalette) private var palette

    var body: some View {
        if text.isEmpty {
            // An empty line marks an instrumental break; a pause is right.
            Color.clear.frame(height: 44)
        } else {
            Button(action: action) {
                content
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 24)
                    .padding(.vertical, size * 0.43)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .opacity(distance == 0 ? 1 : (distance == 1 ? 0.46 : 0.3))
            .scaleEffect(distance == 0 ? 1 : 0.94, anchor: .leading)
            .blur(radius: animate ? CGFloat(min(max(distance - 1, 0), 4)) * 1.1 : 0)
            .animation(animate ? .spring(response: 0.5, dampingFraction: 0.85) : nil, value: distance)
            // Read out as one sentence instead of word, reading, word, reading.
            .accessibilityLabel(text)
            .accessibilityHint("Jumps to this line")
        }
    }

    @ViewBuilder
    private var content: some View {
        if let words {
            WordFlow(spacing: 9, lineSpacing: 6) {
                ForEach(Array(words.enumerated()), id: \.offset) { _, word in
                    VStack(alignment: .leading, spacing: 1) {
                        lyric(word.text)
                        // A space keeps words without a reading the same height.
                        readingText(word.reading ?? " ").lineLimit(1)
                    }
                    .fixedSize()
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 3) {
                lyric(text)
                if let reading { readingText(reading) }
            }
            .multilineTextAlignment(.leading)
        }
    }

    private func lyric(_ value: String) -> some View {
        Text(value)
            .font(.system(size: size, weight: .bold))
            .foregroundStyle(Color.white)
    }

    private func readingText(_ value: String) -> some View {
        Text(value)
            .font(.system(size: size * 0.46, weight: .medium))
            .foregroundStyle(palette.accent)
    }
}

/// Words side by side, wrapping like text. Every row shares one baseline: kanji,
/// kana and Latin letters come from different fonts of different heights.
private struct WordFlow: Layout {
    var spacing: CGFloat
    var lineSpacing: CGFloat

    private struct Row {
        var items: [(index: Int, x: CGFloat, ascent: CGFloat)] = []
        var width: CGFloat = 0
        var ascent: CGFloat = 0
        var descent: CGFloat = 0
        var height: CGFloat { ascent + descent }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(subviews, width: proposal.width ?? .infinity)
        let height = rows.reduce(CGFloat(0)) { $0 + $1.height } + lineSpacing * CGFloat(max(rows.count - 1, 0))
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var top = bounds.minY
        for row in arrange(subviews, width: bounds.width) {
            for item in row.items {
                subviews[item.index].place(
                    at: CGPoint(x: bounds.minX + item.x, y: top + row.ascent - item.ascent),
                    anchor: .topLeading,
                    proposal: .unspecified
                )
            }
            top += row.height + lineSpacing
        }
    }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = []
        var row = Row()
        for index in subviews.indices {
            let size = subviews[index].dimensions(in: .unspecified)
            let ascent = size[VerticalAlignment.firstTextBaseline]
            var x = row.items.isEmpty ? 0 : row.width + spacing
            if !row.items.isEmpty, x + size.width > width {
                rows.append(row)
                row = Row()
                x = 0
            }
            row.items.append((index: index, x: x, ascent: ascent))
            row.width = x + size.width
            row.ascent = max(row.ascent, ascent)
            row.descent = max(row.descent, size.height - ascent)
        }
        if !row.items.isEmpty { rows.append(row) }
        return rows
    }
}

/**
 Sets or clears the sleep timer.

 "End of this track" is deliberately separate from the minute presets: falling
 asleep mid-song is the thing the feature exists to prevent.
 */
struct SleepTimerView: View {
    @ObservedObject private var player = AudioPlayer.shared
    @Environment(\.dismiss) private var dismiss

    private let presets = [5, 10, 15, 30, 45, 60, 90]

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text(statusLine)
                        .font(.subheadline)
                        .foregroundColor(player.sleepRemaining != nil || player.sleepAtEndOfTrack ? .accentColor : .secondary)
                }
                Section("Pause after") {
                    ForEach(presets, id: \.self) { minutes in
                        Button("\(minutes) minutes") {
                            player.setSleepTimer(minutes: minutes)
                            dismiss()
                        }
                    }
                    Button("End of this track") {
                        player.sleepAfterCurrentTrack()
                        dismiss()
                    }
                }
                if player.sleepRemaining != nil || player.sleepAtEndOfTrack {
                    Section {
                        Button("Turn off timer", role: .destructive) {
                            player.cancelSleepTimer()
                            dismiss()
                        }
                    }
                }
            }
            .navigationTitle("Sleep timer")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }

    private var statusLine: String {
        if let remaining = player.sleepRemaining {
            return "Stopping in \(formatDuration(remaining))"
        }
        if player.sleepAtEndOfTrack {
            return "Stopping at the end of this song"
        }
        return "Musicy will pause on its own once the time is up."
    }
}
