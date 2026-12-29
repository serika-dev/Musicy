import Combine
import SwiftUI

/// A song lying in the deck: 0 is the one playing, 1 the next, -1 the previous.
struct DeckCard: Identifiable, Equatable {
    let id: String
    let track: Track
    var slot: Int
}

struct DeckSongs {
    let current: Track
    var previous: Track?
    var next: Track?

    /// Lays out the deck, keeping cards that are there already so their covers
    /// don't load again.
    func deal(over old: [DeckCard]) -> [DeckCard] {
        var taken: Set<String> = []
        func card(_ slot: Int, _ track: Track) -> DeckCard {
            let kept = old.first { $0.slot == slot && $0.track.id == track.id && !taken.contains($0.id) }
            var id = kept?.id ?? "\(slot):\(track.id)"
            while taken.contains(id) || (kept == nil && old.contains { $0.id == id }) { id += "'" }
            taken.insert(id)
            return DeckCard(id: id, track: track, slot: slot)
        }
        // The playing song first: it has the strongest claim to its own card.
        let middle = card(0, current)
        var cards: [DeckCard] = []
        if let previous { cards.append(card(-1, previous)) }
        cards.append(middle)
        if let next { cards.append(card(1, next)) }
        return cards
    }

    /// The deck just after the song changed in `direction`: everything moved up
    /// a place, and the song that was playing is still there to be seen leaving.
    func advance(_ old: [DeckCard], direction: Int) -> [DeckCard] {
        let moved: [DeckCard] = old.compactMap { card in
            var card = card
            card.slot -= direction
            return abs(card.slot) <= 3 ? card : nil
        }
        let arriving = deal(over: moved).filter { $0.slot == 0 || $0.slot == direction }
        let ids = Set(arriving.map(\.id))
        let leaving = moved.filter { $0.slot * direction < 0 && !ids.contains($0.id) }
        return (leaving + arriving).sorted { $0.slot < $1.slot }
    }
}

/// Previous, current and next song side by side, sliding as one.
///
/// Swiping, the skip buttons and a song simply ending all go through here, so
/// every song change looks the same: the next one comes in from the side it lies
/// on. The Android app and the website work the same way (TrackDeck.kt,
/// track-deck.ts).
///
/// Views that only want to steer it use `SongDeck.shared` without observing it:
/// `offset` changes with every movement of the finger, and only `DeckLayer`
/// needs to follow that.
@MainActor
final class SongDeck: ObservableObject {
    static let shared = SongDeck()

    @Published private(set) var cards: [DeckCard] = []
    /// In pages: 0 at rest, -0.5 halfway to the next song.
    @Published private(set) var offset: CGFloat = 0
    /// How the change that is being made right now should be shown.
    private(set) var motion: Animation?
    /// 1 when the last song came in from the right, -1 from the left.
    private(set) var direction = 1

    private var index = 0
    private var expected = 0
    private var held = false
    private var moving = false
    private var tidy: Task<Void, Never>?
    private var watch: AnyCancellable?

    private init() {
        // Announced before the change, so look once it has been made.
        watch = AudioPlayer.shared.objectWillChange
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in
                MainActor.assumeIsolated { self?.update() }
            }
        update()
    }

    private var songs: DeckSongs? {
        let player = AudioPlayer.shared
        guard let current = player.currentTrack else { return nil }
        // The other device keeps its own queue; what lies beside is unknown here.
        guard !SyncClient.shared.isRemoteControlling else { return DeckSongs(current: current) }
        return DeckSongs(current: current, previous: player.previousInQueue, next: player.nextInQueue)
    }

    private func has(_ slot: Int) -> Bool { cards.contains { $0.slot == slot } }

    func update() {
        guard let songs else {
            motion = nil
            if !cards.isEmpty { cards = [] }
            if offset != 0 { offset = 0 }
            return
        }
        let before = index
        index = AudioPlayer.shared.currentIndex
        guard let middle = cards.first(where: { $0.slot == 0 }) else {
            motion = nil
            cards = songs.deal(over: [])
            return
        }
        guard middle.track.id != songs.current.id else {
            if !moving && !held { settle() }
            return
        }
        if expected != 0 {
            direction = expected
        } else if cards.contains(where: { $0.slot == 1 && $0.track.id == songs.current.id }) {
            direction = 1
        } else if cards.contains(where: { $0.slot == -1 && $0.track.id == songs.current.id }) {
            direction = -1
        } else {
            direction = index < before ? -1 : 1
        }
        expected = 0
        slide(speed: 0) { self.cards = songs.advance(self.cards, direction: self.direction) }
    }

    /// Follows the finger exactly; where there is no song it gives way less and less.
    func drag(_ pages: CGFloat) {
        held = true
        motion = nil
        let empty = !has(pages < 0 ? 1 : -1)
        let pull = abs(pages)
        offset = empty ? (pages < 0 ? -1 : 1) * 0.28 * pull / (1 + pull) : min(max(pages, -1), 1)
    }

    /// Lets go at `speed` pages a second, changing song if that was the point.
    func release(_ pages: CGFloat, speed: CGFloat) {
        held = false
        let wanted = Self.meaning(of: pages, speed: speed)
        let sync = SyncClient.shared
        if wanted != 0, sync.isRemoteControlling {
            sync.sendCommand(wanted > 0 ? "next" : "previous")
        } else if wanted != 0, has(wanted) {
            expected = wanted
            pace = speed
            let player = AudioPlayer.shared
            if wanted > 0 { player.next() } else { player.previousTrack() }
            update()
            expected = 0
            pace = 0
        }
        // Still off its place: nothing changed, so the song slides back.
        if offset != 0 { slide(speed: speed) {} }
    }

    /// The finger was taken away by the system.
    func cancel() {
        held = false
        if offset != 0 { slide(speed: 0) {} }
    }

    /// Speed the finger had, for the change of song it caused.
    private var pace: CGFloat = 0

    private func slide(speed: CGFloat, change: () -> Void) {
        let remaining: CGFloat = expected != 0 || pace != 0 ? -CGFloat(direction) - offset : -offset
        let initial = remaining == 0 ? 0 : min(max((pace != 0 ? pace : speed) / remaining, 0), 18)
        motion = SettingsStore.shared.reducedMotion || UIAccessibility.isReduceMotionEnabled
            ? nil
            : .interpolatingSpring(mass: 1, stiffness: 300, damping: 32, initialVelocity: Double(initial))
        change()
        offset = 0
        moving = true
        tidy?.cancel()
        tidy = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 750_000_000)
            guard !Task.isCancelled else { return }
            self?.moving = false
            if self?.held == false { self?.settle() }
        }
    }

    private func settle() {
        guard let songs else { return }
        let dealt = songs.deal(over: cards)
        guard dealt != cards else { return }
        motion = nil
        cards = dealt
    }

    /// The next song (1), the previous one (-1) or neither. A flick counts
    /// however short it is; a slow drag has to cover some ground; turning back
    /// cancels.
    nonisolated static func meaning(of offset: CGFloat, speed: CGFloat) -> Int {
        let lands = offset + speed * 0.14
        if offset < 0, speed < 0.5, lands < -0.38 || (speed < -0.9 && offset < -0.015) { return 1 }
        if offset > 0, speed > -0.5, lands > 0.38 || (speed > 0.9 && offset > 0.015) { return -1 }
        return 0
    }
}

enum DeckLook {
    case slide
    /// Also fades songs as they leave, for text that shares its line with buttons.
    case fade
    /// Only dissolves them, for the page behind.
    case blend

    func opacity(at place: CGFloat) -> Double {
        switch self {
        case .slide: return 1
        case .fade: return Double(max(0, 1 - abs(place) * 1.25))
        // Later songs lie on top, so two pages mix without the ground showing.
        case .blend: return Double(min(max(1 - place, 0), 1))
        }
    }
}

/// Draws `content` once for every song in the deck, each in its own place.
struct DeckLayer<Content: View>: View {
    var gap: CGFloat = 0
    var look: DeckLook = .slide
    @ViewBuilder let content: (DeckCard) -> Content

    @ObservedObject private var deck = SongDeck.shared

    var body: some View {
        GeometryReader { geometry in
            ZStack {
                ForEach(deck.cards) { card in
                    let place = CGFloat(card.slot) + deck.offset
                    content(card)
                        .frame(width: geometry.size.width, height: geometry.size.height)
                        .opacity(look.opacity(at: place))
                        .offset(x: look == .blend ? 0 : place * (geometry.size.width + gap))
                        .zIndex(Double(card.slot))
                        .transition(.identity)
                        .allowsHitTesting(card.slot == 0)
                        .accessibilityHidden(card.slot != 0)
                }
            }
            .transaction { change in change.animation = deck.motion }
        }
    }
}

/// Sideways through the songs, and up or down for whatever the view does with
/// that. The direction is decided once, at the start, so a slightly slanted
/// swipe doesn't wobble.
struct DeckGestures: ViewModifier {
    let width: CGFloat
    /// Distance from where the finger started, downwards positive.
    var onVertical: (CGFloat) -> Void = { _ in }
    var onVerticalEnd: (_ distance: CGFloat, _ speed: CGFloat) -> Void = { _, _ in }

    private enum Axis { case across, along }
    @State private var axis: Axis?
    @GestureState private var touching = false

    func body(content: Content) -> some View {
        content
            .simultaneousGesture(
                // Global: some of these views move along with the finger.
                DragGesture(minimumDistance: 10, coordinateSpace: .global)
                    .updating($touching) { _, state, _ in state = true }
                    .onChanged { value in
                        let move = value.translation
                        let chosen = axis ?? (abs(move.width) > abs(move.height) ? .across : .along)
                        axis = chosen
                        switch chosen {
                        case .across: SongDeck.shared.drag(move.width / max(width, 1))
                        case .along: onVertical(move.height)
                        }
                    }
                    .onEnded { value in
                        let chosen = axis
                        axis = nil
                        switch chosen {
                        case .across:
                            SongDeck.shared.release(
                                value.translation.width / max(width, 1),
                                speed: value.velocity.width / max(width, 1)
                            )
                        case .along: onVerticalEnd(value.translation.height, value.velocity.height)
                        case nil: break
                        }
                    }
            )
            .onChange(of: touching) { _, isTouching in
                // Ended without saying so, for instance by a phone call.
                guard !isTouching, let left = axis else { return }
                axis = nil
                if left == .across { SongDeck.shared.cancel() } else { onVerticalEnd(0, 0) }
            }
    }
}

// MARK: - What a song has besides sound

struct SongExtras: Equatable {
    var instrumental = false
    var lyrics = true
}

/// Knows which songs have nothing to read, so buttons that lead nowhere can go.
@MainActor
final class SongExtrasStore {
    static let shared = SongExtrasStore()
    private var known: [String: SongExtras] = [:]

    func cached(_ track: Track) -> SongExtras? { known[track.id] }

    /// Nil when the server can't be asked. Better a button too many than one
    /// that went missing.
    func load(_ track: Track) async -> SongExtras? {
        if let hit = known[track.id] { return hit }
        guard let info = try? await MusicyAPI.shared.singInfo(trackId: track.id) else { return nil }
        var extras = SongExtras(instrumental: info.instrumental ?? false)
        if extras.instrumental {
            extras.lyrics = false
        } else {
            do {
                extras.lyrics = try await MusicyAPI.shared.getLyrics(trackId: track.id).hasAnything
            } catch APIError.server(404) {
                extras.lyrics = false
            } catch {
                return nil
            }
        }
        known[track.id] = extras
        return extras
    }
}
