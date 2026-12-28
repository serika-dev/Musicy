import SwiftUI
import UIKit

enum AppTab: String, CaseIterable, Identifiable {
    case home, library, search

    var id: String { rawValue }

    var title: String {
        switch self {
        case .home: return "Home"
        case .library: return "Library"
        case .search: return "Search"
        }
    }

    var symbol: String {
        switch self {
        case .home: return "house.fill"
        case .library: return "square.stack.fill"
        case .search: return "magnifyingglass"
        }
    }
}

/// Which tab is showing and what is stacked on each. Shared, because the
/// controls that drive it float outside every navigation stack.
@MainActor
final class AppNavigator: ObservableObject {
    static let shared = AppNavigator()

    @Published var tab: AppTab = .home
    @Published private var paths: [AppTab: [Route]] = [:]
    /// The player covers everything, so opening a page from it must close it.
    @Published var showPlayer = false

    private init() {}

    var canGoBack: Bool { !(paths[tab] ?? []).isEmpty }

    func path(for tab: AppTab) -> Binding<[Route]> {
        Binding(
            get: { self.paths[tab] ?? [] },
            set: { self.paths[tab] = $0 }
        )
    }

    /// Tapping the tab you are on goes back to its first page.
    func select(_ tapped: AppTab) {
        if tapped == tab {
            paths[tapped] = []
        } else {
            tab = tapped
        }
    }

    func open(_ route: Route) {
        showPlayer = false
        paths[tab, default: []].append(route)
    }

    func back() {
        guard canGoBack else { return }
        paths[tab]?.removeLast()
    }

    func reset() {
        paths = [:]
        tab = .home
        showPlayer = false
    }
}

/// What the page on each tab asks of the floating controls: colours to match
/// and, optionally, a "more" menu.
///
/// Two pages exist at once during a transition, so a page may only clear what
/// it set itself.
@MainActor
final class ChromeState: ObservableObject {
    static let shared = ChromeState()

    struct Claim {
        let owner: UUID
        var palette: ArtPalette?
        var onMore: (() -> Void)?
    }

    @Published private(set) var claims: [AppTab: Claim] = [:]

    private init() {}

    func claim(_ tab: AppTab, owner: UUID, palette: ArtPalette?, onMore: (() -> Void)?) {
        claims[tab] = Claim(owner: owner, palette: palette, onMore: onMore)
    }

    func recolor(_ tab: AppTab, owner: UUID, palette: ArtPalette?) {
        guard claims[tab]?.owner == owner else { return }
        claims[tab]?.palette = palette
    }

    func release(_ tab: AppTab, owner: UUID) {
        guard claims[tab]?.owner == owner else { return }
        claims[tab] = nil
    }
}

private struct AppTabKey: EnvironmentKey {
    static let defaultValue: AppTab = .home
}

extension EnvironmentValues {
    /// The tab a page lives on, so it dresses the right set of controls.
    var appTab: AppTab {
        get { self[AppTabKey.self] }
        set { self[AppTabKey.self] = newValue }
    }
}

@MainActor
private struct PageChrome: ViewModifier {
    let palette: ArtPalette?
    let onMore: (() -> Void)?

    @Environment(\.appTab) private var tab
    @State private var owner = UUID()

    func body(content: Content) -> some View {
        content
            .onAppear {
                ChromeState.shared.claim(tab, owner: owner, palette: palette, onMore: onMore)
            }
            .onChange(of: palette) { _, value in
                ChromeState.shared.recolor(tab, owner: owner, palette: value)
            }
            .onDisappear {
                ChromeState.shared.release(tab, owner: owner)
            }
    }
}

enum ChromeMetrics {
    static let navHeight: CGFloat = 54
    static let playerHeight: CGFloat = 66
    static let gap: CGFloat = 10
    static let edge: CGFloat = 16
    static let bottom: CGFloat = 8

    /// Room scrolling content must leave to clear the floating controls. On a
    /// phone on its side they share one row.
    static func inset(hasTrack: Bool, sideways: Bool) -> CGFloat {
        navHeight + bottom + 20 + (hasTrack && !sideways ? playerHeight + gap : 0)
    }
}

/// Bottom room for the floating controls, inside a page's scrolling content.
private struct ClearsChrome: ViewModifier {
    @ObservedObject private var player = AudioPlayer.shared
    @Environment(\.verticalSizeClass) private var height

    func body(content: Content) -> some View {
        content.padding(
            .bottom,
            ChromeMetrics.inset(hasTrack: player.currentTrack != nil, sideways: height == .compact)
        )
    }
}

/// The same for a `List`, which has no content to pad.
private struct ListClearsChrome: ViewModifier {
    @ObservedObject private var player = AudioPlayer.shared
    @Environment(\.verticalSizeClass) private var height

    func body(content: Content) -> some View {
        content.contentMargins(
            .bottom,
            ChromeMetrics.inset(hasTrack: player.currentTrack != nil, sideways: height == .compact),
            for: .scrollContent
        )
    }
}

@MainActor
extension View {
    /// Dresses the floating controls for as long as this page is on screen.
    func pageChrome(palette: ArtPalette? = nil, onMore: (() -> Void)? = nil) -> some View {
        modifier(PageChrome(palette: palette, onMore: onMore))
    }

    func clearsChrome() -> some View { modifier(ClearsChrome()) }
    func listClearsChrome() -> some View { modifier(ListClearsChrome()) }
}

// MARK: - Swipe back

/// UIKit switches the edge swipe off when the system back button is hidden.
/// This puts it back, for every page except the first: a swipe with nothing to
/// go back to leaves the navigation controller stuck.
struct SwipeBackEnabler: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Controller { Controller() }
    func updateUIViewController(_ controller: Controller, context: Context) {}

    final class Controller: UIViewController {
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            let gesture = navigationController?.interactivePopGestureRecognizer
            gesture?.delegate = SwipeBackGate.shared
            gesture?.isEnabled = true
        }
    }
}

/// Outlives the pages: gesture delegates are weak, and one owned by a page
/// would vanish with it.
private final class SwipeBackGate: NSObject, UIGestureRecognizerDelegate {
    static let shared = SwipeBackGate()

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        let controller = gestureRecognizer.view?.next as? UINavigationController
        return (controller?.viewControllers.count ?? 0) > 1
    }
}

// MARK: - Floating controls

/// Back and "more" on the left, the tabs on the right. On a tab's first page
/// the left pair folds away and the tabs take the full width.
struct FloatingNav: View {
    let onMore: (() -> Void)?

    @ObservedObject private var nav = AppNavigator.shared
    @Environment(\.artPalette) private var palette
    @Namespace private var highlight

    var body: some View {
        let showBack = nav.canGoBack
        HStack(spacing: ChromeMetrics.gap) {
            if showBack {
                GlassCircleButton(systemImage: "chevron.left", label: "Back", size: ChromeMetrics.navHeight) {
                    nav.back()
                }
                .transition(.scale(scale: 0.6).combined(with: .opacity))
                if let onMore {
                    GlassCircleButton(systemImage: "ellipsis", label: "More options", size: ChromeMetrics.navHeight) {
                        onMore()
                    }
                    .transition(.scale(scale: 0.6).combined(with: .opacity))
                }
                Spacer(minLength: 0)
            }
            tabs
                .frame(maxWidth: showBack ? 196 : .infinity)
        }
        .frame(height: ChromeMetrics.navHeight)
        .animation(.spring(response: 0.38, dampingFraction: 0.82), value: showBack)
        .animation(.spring(response: 0.38, dampingFraction: 0.78), value: nav.tab)
    }

    private var tabs: some View {
        HStack(spacing: 0) {
            ForEach(AppTab.allCases) { tab in
                let selected = tab == nav.tab
                Button { nav.select(tab) } label: {
                    Image(systemName: tab.symbol)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(selected ? palette.accent : Color.white.opacity(0.62))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background {
                            if selected {
                                Capsule()
                                    .fill(Color.black.opacity(0.42))
                                    .matchedGeometryEffect(id: "tab", in: highlight)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(pressedScale: 0.9))
                .accessibilityLabel(tab.title)
                .accessibilityAddTraits(selected ? [.isSelected] : [])
            }
        }
        .padding(5)
        .liquidGlass(palette.glass, in: Capsule())
    }
}

/// The floating now-playing capsule. Sideways changes track, upwards opens the
/// player. The capsule fills with colour as the song plays.
struct MiniPlayer: View {
    let onOpen: () -> Void

    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var sync = SyncClient.shared
    @Environment(\.artPalette) private var palette
    @Environment(\.verticalSizeClass) private var height
    @State private var drag: CGFloat = 0

    /// Level with the tabs when they share a row.
    private var isSideways: Bool { height == .compact }

    var body: some View {
        if let track = player.currentTrack {
            HStack(spacing: 4) {
                HStack(spacing: 12) {
                    Artwork(url: track.artworkUrl, cornerRadius: 9)
                        .frame(width: isSideways ? 38 : 46, height: isSideways ? 38 : 46)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(track.title)
                            .font(.subheadline.bold())
                            .foregroundStyle(palette.accent)
                            .lineLimit(1)
                        Text(track.artistLine)
                            .font(.caption)
                            .foregroundStyle(Color.white.opacity(0.72))
                            .lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
                .onTapGesture(perform: onOpen)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isButton)
                .accessibilityHint("Opens the player")
                .accessibilityAction { onOpen() }

                transportButton(player.isPlaying ? "pause.fill" : "play.fill", player.isPlaying ? "Pause" : "Play") {
                    sync.isRemoteControlling ? sync.sendCommand("toggle") : player.toggle()
                }
                transportButton("forward.fill", "Next track") {
                    sync.isRemoteControlling ? sync.sendCommand("next") : player.next()
                }
                .opacity(player.hasNext || sync.isRemoteControlling ? 1 : 0.35)
                .disabled(!player.hasNext && !sync.isRemoteControlling)
            }
            .padding(.leading, 22)
            .padding(.trailing, 12)
            .frame(height: isSideways ? ChromeMetrics.navHeight : ChromeMetrics.playerHeight)
            .background { MiniPlayerProgress(color: palette.accent.opacity(0.14)) }
            .clipShape(Capsule())
            .liquidGlass(palette.glass, in: Capsule())
            .offset(x: drag / 3)
            .animation(.interactiveSpring(), value: drag)
            .simultaneousGesture(
                DragGesture(minimumDistance: 14)
                    .onChanged { drag = $0.translation.width }
                    .onEnded { value in
                        drag = 0
                        let x = value.translation.width
                        let y = value.translation.height
                        if abs(y) > abs(x) {
                            if y < -30 { onOpen() }
                        } else if x <= -50 {
                            sync.isRemoteControlling ? sync.sendCommand("next") : player.next()
                        } else if x >= 50 {
                            sync.isRemoteControlling ? sync.sendCommand("previous") : player.previous()
                        }
                    }
            )
        }
    }

    private func transportButton(_ symbol: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 22))
                .foregroundStyle(palette.accent)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel(label)
    }
}

/// On its own so the clock redraws this rectangle and nothing around it.
private struct MiniPlayerProgress: View {
    let color: Color
    @ObservedObject private var clock = AudioPlayer.shared.clock

    var body: some View {
        GeometryReader { geometry in
            Rectangle()
                .fill(color)
                .frame(width: geometry.size.width * clock.progress)
        }
        .accessibilityHidden(true)
    }
}
