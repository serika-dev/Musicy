import SwiftUI

struct HomeView: View {
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var downloads = DownloadStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var nav = AppNavigator.shared
    @State private var actionTrack: Track?

    var body: some View {
        NavigationStack(path: nav.path(for: .home)) {
            GeometryReader { geometry in
                let safeTop = geometry.safeAreaInsets.top
                let screenHeight = geometry.size.height + safeTop + geometry.safeAreaInsets.bottom
                // The same height as the top of an album page.
                let heroHeight = min(geometry.size.width * 1.3, screenHeight * 0.52)
                ScrollView {
                    feed(heroHeight: heroHeight, safeTop: safeTop)
                }
                .refreshable { await store.reload() }
                .ignoresSafeArea(edges: .top)
                // There is no bar here, so this is what keeps the clock legible.
                .overlay(alignment: .top) {
                    Color.clear
                        .frame(height: 1)
                        .background {
                            LinearGradient(
                                colors: [Color.black.opacity(0.55), Color.black.opacity(0)],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                            .ignoresSafeArea(edges: .top)
                        }
                        .allowsHitTesting(false)
                }
            }
            .background { Color("Background").ignoresSafeArea() }
            .toolbar(.hidden, for: .navigationBar)
            .task { await store.loadIfNeeded() }
            .musicyDestinations()
            .sheet(item: $actionTrack) { track in
                TrackActionsSheet(track: track)
            }
        }
    }

    private func feed(heroHeight: CGFloat, safeTop: CGFloat) -> some View {
        LazyVStack(alignment: .leading, spacing: 22) {
            HomeHero(
                greeting: Self.greetingText,
                album: store.feed?.featuredAlbum,
                height: heroHeight,
                safeTop: safeTop
            )
            if player.currentTrack == nil, let saved = player.savedQueue, saved.isUsable {
                continueCard(saved)
            }
            quickAccess
            forYou
            discovery
            if let error = store.errorMessage {
                EmptyStateView(title: "Can't load your feed", message: error, systemImage: "wifi.slash")
            }
        }
        .clearsChrome()
    }

    /// Mixes, where you left off, and songs picked for you.
    @ViewBuilder
    private var forYou: some View {
        if !store.dailyMixes.isEmpty {
            SectionHeader(
                "Made for you",
                subtitle: "Daily mixes built from what you play",
                seeAll: .collection(.mixes)
            )
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 12) {
                    ForEach(store.dailyMixes) { mix in
                        PlayableCover(
                            title: mix.name,
                            subtitle: mix.description ?? songCount(mix.trackCount),
                            cover: mix.coverImageUrl ?? mix.tracks?.first?.artworkUrl,
                            route: .mix(mix.id),
                            onPlay: { playMix(mix) }
                        )
                        .frame(width: 252, height: 296)
                    }
                }
                .padding(.horizontal)
            }
            .frame(height: 296)
        }

        let recent: [Track] = store.feed?.recentlyPlayed ?? store.recentlyPlayed
        if !recent.isEmpty {
            SectionHeader("Jump back in", seeAll: .collection(.recent))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    // Keyed by place: the same song may be in here twice.
                    ForEach(Array(recent.enumerated()), id: \.offset) { index, track in
                        Button {
                            player.play(tracks: recent, startAt: index)
                        } label: {
                            MediaCard(
                                imageURL: track.artworkUrl,
                                title: track.title,
                                subtitle: track.artistLine,
                                width: 134
                            )
                        }
                        .buttonStyle(PressableStyle(pressedScale: 0.965))
                    }
                }
                .padding(.horizontal)
            }
        }

        let recommended: [Track] = store.feed?.recommendedTracks ?? []
        if !recommended.isEmpty {
            SectionHeader("Recommended for you", subtitle: "Based on your listening")
            SongPages(tracks: recommended, onMore: { actionTrack = $0 })
        }
    }

    /// Categories, what is new, and everything there is to browse from there.
    @ViewBuilder
    private var discovery: some View {
        if !store.genres.isEmpty {
            SectionHeader("Categories", seeAll: .collection(.genres))
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 10) {
                    ForEach(store.genres) { genre in
                        GenreTile(genre: genre).frame(width: 168, height: 124)
                    }
                }
                .padding(.horizontal)
            }
            .frame(height: 124)
        }

        let fresh: [Album] = store.feed?.newReleases ?? []
        let releases: [Album] = fresh.isEmpty ? store.albums : fresh
        if let newest = releases.first {
            SectionHeader("New releases", seeAll: .collection(.newReleases))
            PlayableCover(
                title: newest.title,
                subtitle: [newest.artist?.name, newest.year].compactMap { $0 }.joined(separator: " · "),
                cover: newest.coverImageUrl,
                route: .album(newest.id),
                onPlay: { playAlbum(newest) }
            )
            .frame(height: 224)
            .padding(.horizontal)
            if releases.count > 1 { albumRow(Array(releases.dropFirst())) }
        }
        browsing
    }

    @ViewBuilder
    private var browsing: some View {
        if let followed = store.feed?.followedAlbums, !followed.isEmpty {
            SectionHeader("From artists you follow")
            albumRow(followed)
        }

        if let topArtists = store.feed?.topArtists, !topArtists.isEmpty {
            SectionHeader("Your top artists", seeAll: .collection(.artists))
            artistRow(topArtists)
        }

        if let discover = store.feed?.discoverAlbums, !discover.isEmpty {
            SectionHeader("Discover", subtitle: "Albums in genres you like")
            albumRow(discover)
        }

        if let suggested = store.feed?.recommendedArtists, !suggested.isEmpty {
            SectionHeader("Artists you might like")
            artistRow(suggested)
        }

        if !store.playlists.isEmpty {
            SectionHeader("Featured playlists", seeAll: .collection(.playlists))
            horizontalRow(store.playlists) { playlist in
                NavigationLink(value: Route.playlist(playlist.id)) {
                    MediaCard(
                        imageURL: playlist.coverImageUrl,
                        title: playlist.name,
                        subtitle: "\(playlist.trackCount) tracks",
                        systemImage: "music.note.list"
                    )
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func continueCard(_ saved: SavedQueue) -> some View {
        let track = saved.tracks[saved.index]
        return Button(action: { player.resumeSavedQueue() }) {
            HStack(spacing: 12) {
                Artwork(url: track.artworkUrl, cornerRadius: 10)
                    .frame(width: 56, height: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Continue listening")
                        .font(.caption.bold())
                        .foregroundColor(.accentColor)
                    Text(track.title).font(.subheadline.bold()).lineLimit(1)
                    Text("\(track.artistLine) · \(saved.tracks.count) in queue")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .lineLimit(1)
                }
                Spacer()
                Image(systemName: "play.fill")
                    .foregroundColor(.white)
                    .frame(width: 36, height: 36)
                    .background(Color.accentColor)
                    .clipShape(Circle())
            }
            .padding(12)
            .background(Color("Surface"))
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .padding(.horizontal)
    }

    private var quickAccess: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                quickTile("Liked Songs", "heart.fill", cover: store.likedSongs.first?.artworkUrl, route: .liked)
                quickTile("Downloads", "arrow.down", cover: downloads.items.last?.track.artworkUrl, route: .downloads)
            }
            HStack(spacing: 8) {
                quickTile(
                    "Recent",
                    "clock.arrow.circlepath",
                    cover: (store.feed?.recentlyPlayed ?? store.recentlyPlayed).first?.artworkUrl,
                    route: .collection(.recent)
                )
                quickTile(
                    "Playlists",
                    "music.note.list",
                    cover: store.playlists.compactMap { $0.coverImageUrl }.first,
                    route: .collection(.playlists)
                )
            }
        }
        .padding(.horizontal)
    }

    /// A shortcut. Its icon sits on the newest cover inside, once there is one.
    private func quickTile(_ title: String, _ symbol: String, cover: String?, route: Route) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 12) {
                ZStack {
                    Color.accentColor.opacity(0.16)
                    if let url = MusicyAPI.shared.absoluteURL(cover) {
                        CoverImage(url: url) { Color.clear }
                        Color.black.opacity(0.42)
                    }
                    Image(systemName: symbol)
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(cover == nil ? Color.accentColor : Color.white)
                }
                .frame(width: 60, height: 60)
                .clipped()
                Text(title)
                    .font(.subheadline.bold())
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .background(Color("Surface"))
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(pressedScale: 0.965))
    }

    private func albumRow(_ albums: [Album]) -> some View {
        horizontalRow(albums) { album in
            NavigationLink(value: Route.album(album.id)) {
                MediaCard(imageURL: album.coverImageUrl, title: album.title, subtitle: album.artist?.name)
            }
            .buttonStyle(.plain)
        }
    }

    private func artistRow(_ artists: [Artist]) -> some View {
        horizontalRow(artists) { artist in
            NavigationLink(value: Route.artist(artist.id)) {
                MediaCard(
                    imageURL: artist.imageUrl,
                    title: artist.name,
                    subtitle: artist._count?.tracks.map { "\($0) tracks" } ?? "Artist",
                    circular: true,
                    systemImage: "person.fill"
                )
            }
            .buttonStyle(.plain)
        }
    }

    private func horizontalRow<Item: Identifiable, Content: View>(
        _ items: [Item],
        @ViewBuilder content: @escaping (Item) -> Content
    ) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 14) {
                ForEach(items) { item in content(item) }
            }
            .padding(.horizontal)
        }
    }

    private static var greetingText: String {
        switch Calendar.current.component(.hour, from: Date()) {
        case 5..<12: return "Good morning"
        case 12..<18: return "Good afternoon"
        case 18..<22: return "Good evening"
        default: return "Late night listening"
        }
    }
}

/// Home opens on one record, edge to edge, with the greeting laid over it. The
/// page picks up that cover's colours at the seam and settles to near-black.
private struct HomeHero: View {
    let greeting: String
    let album: Album?
    let height: CGFloat
    let safeTop: CGFloat

    @State private var loadedPalette: ArtPalette?

    private var cover: String? { album?.coverImageUrl }

    var body: some View {
        if let album {
            let palette = ArtPaletteStore.cached(cover) ?? loadedPalette ?? ArtPalette.standard
            ZStack(alignment: .bottomTrailing) {
                NavigationLink(value: Route.album(album.id)) {
                    picture(album, palette)
                }
                .buttonStyle(.plain)

                PageCircleButton(
                    systemImage: "play.fill",
                    label: "Play \(album.title)",
                    size: 60,
                    filled: true,
                    action: { playAlbum(album) }
                )
                .padding(.trailing, 16)
                .padding(.bottom, 4)
            }
            .overlay(alignment: .top) { header }
            .environment(\.artPalette, palette)
            .animation(.easeInOut(duration: 0.5), value: palette)
            .task(id: cover) { loadedPalette = await ArtPaletteStore.load(cover) }
        } else {
            header
        }
    }

    private var header: some View {
        HStack(spacing: 12) {
            Text(greeting)
                .font(.title.weight(.heavy))
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            ProfileButton()
        }
        .padding(.horizontal)
        .padding(.top, safeTop + 10)
    }

    private func picture(_ album: Album, _ palette: ArtPalette) -> some View {
        ZStack(alignment: .bottomLeading) {
            LinearGradient(
                colors: [palette.background, Color("Background")],
                startPoint: .top,
                endPoint: .bottom
            )
            MeltedArtwork(artwork: album.coverImageUrl, palette: palette)
            // The greeting needs more help than the clock alone.
            LinearGradient(
                stops: [
                    .init(color: .black.opacity(0.55), location: 0),
                    .init(color: .black.opacity(0), location: 0.4)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            VStack(alignment: .leading, spacing: 3) {
                Text("Featured")
                    .font(.subheadline.bold())
                    .foregroundStyle(palette.accent)
                Text(album.title)
                    .font(.largeTitle.weight(.black))
                    .foregroundStyle(Color.white)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                Text(album.artist?.name ?? "")
                    .foregroundStyle(Color.white.opacity(0.82))
                    .lineLimit(1)
            }
            .multilineTextAlignment(.leading)
            .padding(.leading, 16)
            .padding(.trailing, 92)
            .padding(.bottom, 4)
        }
        .frame(height: height)
        .contentShape(Rectangle())
    }
}

/// Registers every `Route` once so each tab's stack can push the same screens.
extension View {
    func musicyDestinations() -> some View {
        navigationDestination(for: Route.self) { route in
            RoutePage(route: route)
                // Back is in the floating controls; the edge swipe still works.
                .navigationBarBackButtonHidden(true)
                .background { SwipeBackEnabler().frame(width: 0, height: 0).accessibilityHidden(true) }
        }
    }
}

private struct RoutePage: View {
    let route: Route

    var body: some View {
        Group {
            switch route {
            case let .album(id): AlbumDetailView(albumId: id)
            case let .artist(id): ArtistDetailView(artistId: id)
            case let .artistTracks(id): ArtistTracksView(artistId: id)
            case let .playlist(id): PlaylistDetailView(playlistId: id)
            case let .mix(id): DailyMixDetailView(mixId: id)
            case let .genre(name): GenreDetailView(genre: name)
            case .liked: LikedSongsView()
            case .settings: SettingsView()
            case .profile: ProfileView()
            case .downloads: DownloadsView()
            case let .collection(kind): CollectionView(kind: kind)
            }
        }
    }
}
