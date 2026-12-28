import SwiftUI

struct MainTabView: View {
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var sync = SyncClient.shared
    @ObservedObject private var nav = AppNavigator.shared
    /// Tabs are built on first visit and kept, so each remembers its place.
    @State private var visited: Set<AppTab> = [.home]

    var body: some View {
        ZStack(alignment: .bottom) {
            Color("Background").ignoresSafeArea()

            ForEach(AppTab.allCases) { tab in
                if visited.contains(tab) || nav.tab == tab {
                    page(tab)
                        .environment(\.appTab, tab)
                        .opacity(nav.tab == tab ? 1 : 0)
                        .allowsHitTesting(nav.tab == tab)
                        .accessibilityHidden(nav.tab != tab)
                }
            }

            FloatingChrome()
        }
        .onChange(of: nav.tab) { _, tab in visited.insert(tab) }
        .fullScreenCover(isPresented: $nav.showPlayer) {
            PlayerView()
        }
        .task {
            await store.loadIfNeeded()
            sync.start()
        }
        .overlay(alignment: .top) { toast }
    }

    @ViewBuilder
    private func page(_ tab: AppTab) -> some View {
        switch tab {
        case .home: HomeView()
        case .library: LibraryView()
        case .search: SearchView()
        }
    }

    @ViewBuilder
    private var toast: some View {
        if let toast = store.toast {
            Text(toast)
                .font(.footnote.bold())
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .liquidGlass(ArtPalette.standard.glass, in: Capsule())
                .padding(.top, 8)
                .task(id: toast) {
                    try? await Task.sleep(nanoseconds: 2_000_000_000)
                    store.toast = nil
                }
        }
    }
}

/// Everything that floats above the pages. Takes its colours from the page
/// underneath, or from the song that is playing.
private struct FloatingChrome: View {
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var nav = AppNavigator.shared
    @ObservedObject private var chrome = ChromeState.shared
    @ObservedObject private var network = NetworkMonitor.shared
    @ObservedObject private var settings = SettingsStore.shared
    @Environment(\.verticalSizeClass) private var height
    @State private var playing: ArtPalette?
    @State private var typing = false

    private var artwork: String? { player.currentTrack?.artworkUrl }

    private var palette: ArtPalette {
        chrome.claims[nav.tab]?.palette
            ?? ArtPaletteStore.cached(artwork)
            ?? playing
            ?? ArtPalette.standard
    }

    /// One row on a phone held sideways, where height is what is scarce.
    /// `AnyLayout` keeps the same views across a rotation, so they slide.
    private var arrangement: AnyLayout {
        height == .compact
            ? AnyLayout(HStackLayout(spacing: ChromeMetrics.gap))
            : AnyLayout(VStackLayout(spacing: ChromeMetrics.gap))
    }

    var body: some View {
        let layout = arrangement
        ZStack {
            // Out of the way while the keyboard is up.
            if !typing {
                GlassGroup(spacing: ChromeMetrics.gap) {
                    VStack(spacing: ChromeMetrics.gap) {
                        if settings.offlineOnly || !network.online {
                            Text(settings.offlineOnly
                                 ? "Offline mode: playing downloads only"
                                 : "You're offline. Showing your saved library")
                                .font(.caption.bold())
                                .padding(.horizontal, 16)
                                .padding(.vertical, 9)
                                .liquidGlass(palette.glass, in: Capsule())
                        }
                        layout {
                            FloatingNav(onMore: chrome.claims[nav.tab]?.onMore)
                                .frame(maxWidth: height == .compact ? 340 : .infinity)
                            MiniPlayer { nav.showPlayer = true }
                        }
                    }
                }
                .frame(maxWidth: height == .compact ? 860 : 560)
                .padding(.horizontal, ChromeMetrics.edge)
                .padding(.bottom, ChromeMetrics.bottom)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .environment(\.artPalette, palette)
        .animation(.easeInOut(duration: 0.45), value: palette)
        .animation(.easeInOut(duration: 0.25), value: player.currentTrack?.id)
        .animation(.easeInOut(duration: 0.2), value: typing)
        .task(id: artwork) { playing = await ArtPaletteStore.load(artwork) }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            typing = true
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            typing = false
        }
    }
}
