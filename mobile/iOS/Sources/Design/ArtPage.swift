import SwiftUI

struct HeroArtist {
    let name: String
    let imageURL: String?
    let verified: Bool
    let route: Route?
}

/// What the top of an art page says.
struct HeroInfo {
    let title: String
    let artwork: String?
    var tags: [String] = []
    var artist: HeroArtist?
    var subtitle: String?
    var meta: String = ""
}

/// A cover that loses focus towards its lower edge and dissolves into whatever
/// is behind it, so there can be no seam against the page.
struct MeltedArtwork: View {
    let artwork: String?
    let palette: ArtPalette
    /// Downwards into the page, or sideways into controls standing next to it.
    var direction: Axis = .vertical

    private var from: UnitPoint { direction == .vertical ? .top : .leading }
    private var to: UnitPoint { direction == .vertical ? .bottom : .trailing }

    var body: some View {
        ZStack {
            if let url = MusicyAPI.shared.absoluteURL(artwork) {
                CoverImage(url: url, maxPixel: 1200) { palette.glass }
                // The same cover, tiny: scaled up it is already soft, so the
                // blur on top stays cheap.
                CoverImage(url: url, maxPixel: 40) { Color.clear }
                    .blur(radius: 18)
                    .mask {
                        LinearGradient(
                            stops: [.init(color: .clear, location: 0.56), .init(color: .black, location: 0.8)],
                            startPoint: from,
                            endPoint: to
                        )
                    }
            } else {
                LinearGradient(
                    colors: [palette.accent.opacity(0.7), palette.background],
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            LinearGradient(
                stops: [
                    .init(color: palette.background.opacity(0), location: 0.5),
                    .init(color: palette.background.opacity(0.55), location: 0.78),
                    .init(color: palette.background, location: 1)
                ],
                startPoint: from,
                endPoint: to
            )
            // Keeps the clock and battery readable over a white cover.
            LinearGradient(
                stops: [
                    .init(color: .black.opacity(0.38), location: 0),
                    .init(color: .black.opacity(0), location: 0.18)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .clipped()
        .mask {
            LinearGradient(
                stops: [.init(color: .black, location: 0.72), .init(color: .clear, location: 1)],
                startPoint: from,
                endPoint: to
            )
        }
        .accessibilityHidden(true)
    }
}

/// Every album, artist, playlist, mix and the liked songs: the cover runs edge
/// to edge, the page and the floating controls wear its colours, and the small
/// title at the top appears once the big one has scrolled away.
struct ArtPage<Actions: View, Content: View>: View {
    let hero: HeroInfo
    var fallback: ArtPalette = .standard
    let isPlaying: Bool
    let onPlay: () -> Void
    let onShuffle: () -> Void
    var onMore: (() -> Void)?
    @ViewBuilder let actions: () -> Actions
    @ViewBuilder let content: () -> Content

    @State private var loadedPalette: ArtPalette?
    @State private var titleGone = false

    private var palette: ArtPalette {
        ArtPaletteStore.cached(hero.artwork) ?? loadedPalette ?? fallback
    }

    var body: some View {
        let palette = self.palette
        GeometryReader { geometry in
            let screenHeight = geometry.size.height + geometry.safeAreaInsets.top + geometry.safeAreaInsets.bottom
            // Tall on a phone, never more than about half the screen, so
            // landscape and iPad still show songs without scrolling.
            let artHeight = min(geometry.size.width * 1.3, screenHeight * 0.52)

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    header(palette, artHeight: artHeight)
                    LazyVStack(alignment: .leading, spacing: 4) {
                        content()
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                }
                .clearsChrome()
            }
            .ignoresSafeArea(edges: .top)
            .overlay(alignment: .top) {
                if titleGone { smallTitle(palette) }
            }
        }
        .background { palette.pageGradient.ignoresSafeArea() }
        .environment(\.artPalette, palette)
        .animation(.easeInOut(duration: 0.5), value: palette)
        .animation(.easeInOut(duration: 0.2), value: titleGone)
        .toolbar(.hidden, for: .navigationBar)
        .pageChrome(palette: palette, onMore: onMore)
        .task(id: hero.artwork) { loadedPalette = await ArtPaletteStore.load(hero.artwork) }
    }

    private func smallTitle(_ palette: ArtPalette) -> some View {
        Text(hero.title)
            .font(.headline)
            .foregroundStyle(Color.white)
            .lineLimit(1)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 32)
            .padding(.top, 6)
            .padding(.bottom, 22)
            .background {
                LinearGradient(
                    stops: [
                        .init(color: palette.background, location: 0),
                        .init(color: palette.background.opacity(0.92), location: 0.7),
                        .init(color: palette.background.opacity(0), location: 1)
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .ignoresSafeArea(edges: .top)
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            .transition(.opacity)
    }

    private func header(_ palette: ArtPalette, artHeight: CGFloat) -> some View {
        ZStack(alignment: .top) {
            MeltedArtwork(artwork: hero.artwork, palette: palette)
                .frame(height: artHeight)
                // Trails the text on the way up and stretches on a pull down.
                .visualEffect { effect, proxy in
                    let y = proxy.frame(in: .scrollView).minY
                    return effect
                        .scaleEffect(y > 0 ? 1 + y / max(proxy.size.height, 1) : 1, anchor: .bottom)
                        .offset(y: y < 0 ? -y * 0.35 : 0)
                }

            VStack(alignment: .leading, spacing: 0) {
                Text(hero.title)
                    .font(.system(size: hero.title.count > 22 ? 28 : 36, weight: .black))
                    .foregroundStyle(
                        LinearGradient(colors: [palette.accent, .white], startPoint: .leading, endPoint: .trailing)
                    )
                    .lineLimit(3)
                    .minimumScaleFactor(0.7)
                    .accessibilityAddTraits(.isHeader)
                    .background { titleWatcher }

                if !hero.tags.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(hero.tags, id: \.self) { tag in
                            Text(tag)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(palette.soft)
                                .padding(.horizontal, 9)
                                .padding(.vertical, 3)
                                .background { Capsule().fill(Color.white.opacity(0.08)) }
                                .overlay { Capsule().strokeBorder(palette.soft.opacity(0.5), lineWidth: 1) }
                        }
                    }
                    .padding(.top, 8)
                }
                if let artist = hero.artist {
                    artistRow(artist, palette).padding(.top, 4)
                }
                if let subtitle = hero.subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(Color.white.opacity(0.86))
                        .lineLimit(2)
                        .padding(.top, 8)
                }
                if !hero.meta.isEmpty {
                    Text(hero.meta)
                        .font(.caption.weight(.medium))
                        .foregroundStyle(palette.soft)
                        .padding(.top, 6)
                }

                HStack(spacing: 10) {
                    actions()
                    Spacer(minLength: 0)
                    Button(action: onShuffle) {
                        Image(systemName: "shuffle")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(palette.accent)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(PressableStyle())
                    .accessibilityLabel("Shuffle")
                    PageCircleButton(
                        systemImage: isPlaying ? "pause.fill" : "play.fill",
                        label: isPlaying ? "Pause" : "Play",
                        size: 66,
                        filled: true,
                        action: onPlay
                    )
                }
                .padding(.top, 14)

                Rectangle()
                    .fill(palette.soft.opacity(0.45))
                    .frame(height: 1)
                    .padding(.top, 16)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 16)
            .padding(.top, max(artHeight - 92, 0))
        }
    }

    /// Reports only the moment the title leaves or returns, not every point of
    /// scrolling, so the page is not rebuilt while it moves.
    private var titleWatcher: some View {
        GeometryReader { proxy in
            let gone = proxy.frame(in: .scrollView).maxY < 60
            Color.clear
                .onChange(of: gone) { _, value in titleGone = value }
        }
    }

    @ViewBuilder
    private func artistRow(_ artist: HeroArtist, _ palette: ArtPalette) -> some View {
        let label = HStack(spacing: 9) {
            Artwork(url: artist.imageURL, systemImage: "person.fill", circular: true)
                .frame(width: 26, height: 26)
            Text(artist.name)
                .font(.subheadline.bold())
                .foregroundStyle(palette.accent)
                .lineLimit(1)
            if artist.verified {
                Image(systemName: "checkmark")
                    .font(.caption2.bold())
                    .foregroundStyle(palette.accent)
                    .accessibilityLabel("Verified artist")
            }
        }
        .frame(minHeight: 44)
        .contentShape(Rectangle())

        if let route = artist.route {
            NavigationLink(value: route) { label }
                .buttonStyle(.plain)
        } else {
            label
        }
    }
}

/// Saves a whole collection offline. Fills in once every song is on the phone.
struct DownloadAllButton: View {
    let tracks: [Track]
    @ObservedObject private var downloads = DownloadStore.shared

    var body: some View {
        if !tracks.isEmpty {
            let busy = tracks.contains { downloads.isDownloading($0.id) }
            let done = tracks.allSatisfy { downloads.isDownloaded($0.id) }
            PageCircleButton(
                systemImage: done ? "checkmark" : "arrow.down",
                label: done ? "Downloaded" : "Download all",
                filled: done,
                busy: busy
            ) {
                guard !done else { return }
                Task { _ = await downloads.downloadAll(tracks) }
            }
        }
    }
}

@MainActor
struct QueueAllButton: View {
    let tracks: [Track]

    var body: some View {
        if !tracks.isEmpty {
            PageCircleButton(systemImage: "plus", label: "Add all to queue") {
                AudioPlayer.shared.addToQueue(tracks)
                LibraryStore.shared.toast = "Added to the queue"
            }
        }
    }
}

/// The "more" menu for an album.
@MainActor
struct CollectionActionsSheet: View {
    let title: String
    let subtitle: String?
    let artwork: String?
    let tracks: [Track]
    let artistId: String?
    let sharePath: String

    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 12) {
                        Artwork(url: artwork, cornerRadius: 8).frame(width: 52, height: 52)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(title).font(.subheadline.bold()).lineLimit(1)
                            if let subtitle {
                                Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            }
                        }
                    }
                }
                Section {
                    Button {
                        AudioPlayer.shared.play(tracks: tracks.shuffled())
                        dismiss()
                    } label: { Label("Shuffle", systemImage: "shuffle") }
                    Button {
                        AudioPlayer.shared.addToQueue(tracks)
                        LibraryStore.shared.toast = "Added to the queue"
                        dismiss()
                    } label: { Label("Add to queue", systemImage: "text.badge.plus") }
                    Button {
                        Task { _ = await DownloadStore.shared.downloadAll(tracks) }
                        dismiss()
                    } label: { Label("Download", systemImage: "arrow.down.circle") }
                    if let artistId {
                        Button {
                            dismiss()
                            AppNavigator.shared.open(.artist(artistId))
                        } label: { Label("Go to artist", systemImage: "person") }
                    }
                    if let url = MusicyAPI.shared.absoluteURL(sharePath) {
                        ShareLink(item: url) { Label("Share", systemImage: "square.and.arrow.up") }
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
        }
        .presentationDetents([.medium])
    }
}
