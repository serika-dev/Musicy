import SwiftUI

/// Loads one value and renders loading, error or content.
///
/// `saved` is what was kept from the last visit. It shows immediately and is
/// replaced once the fresh copy arrives, so revisiting a page never waits.
struct AsyncContent<Value, Content: View>: View {
    var saved: (() -> Value?)?
    let load: () async throws -> Value
    @ViewBuilder let content: (Value) -> Content

    @State private var value: Value?
    @State private var error: String?
    @State private var isFresh = false

    var body: some View {
        ZStack {
            if let value {
                content(value)
            } else if let error {
                EmptyStateView(title: "Couldn't load this", message: error, systemImage: "exclamationmark.triangle")
                    .frame(maxHeight: .infinity)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task {
            guard !isFresh else { return }
            if value == nil, let saved { value = saved() }
            do {
                value = try await load()
                isFresh = true
            } catch is CancellationError {
                return
            } catch let apiError as APIError {
                error = apiError.friendlyMessage
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

/// The big button pauses what it started, and only restarts a different list.
@MainActor
func playOrToggle(_ tracks: [Track]) {
    let player = AudioPlayer.shared
    if let current = player.currentTrack, tracks.contains(current) {
        if SyncClient.shared.isRemoteControlling {
            SyncClient.shared.sendCommand("toggle")
        } else {
            player.toggle()
        }
    } else {
        player.play(tracks: tracks)
    }
}

@MainActor
func isPlayingAny(of tracks: [Track]) -> Bool {
    guard AudioPlayer.shared.isPlaying, let current = AudioPlayer.shared.currentTrack else { return false }
    return tracks.contains(current)
}

/// Lists on Home may come without their songs; those are fetched first.
@MainActor
func playAlbum(_ album: Album) {
    if let tracks = album.tracks, !tracks.isEmpty {
        AudioPlayer.shared.play(tracks: tracks)
        return
    }
    let id = album.id
    Task { @MainActor in
        startFetched((try? await MusicyAPI.shared.getAlbum(id: id))?.tracks)
    }
}

@MainActor
func playMix(_ mix: DailyMix) {
    if let tracks = mix.tracks, !tracks.isEmpty {
        AudioPlayer.shared.play(tracks: tracks)
        return
    }
    let id = mix.id
    Task { @MainActor in
        startFetched((try? await MusicyAPI.shared.getDailyMix(id: id))?.tracks)
    }
}

@MainActor
private func startFetched(_ tracks: [Track]?) {
    if let tracks, !tracks.isEmpty {
        AudioPlayer.shared.play(tracks: tracks)
    } else {
        LibraryStore.shared.toast = "Couldn't play that right now"
    }
}

private func countLabel(_ count: Int) -> String { count == 1 ? "1 track" : "\(count) tracks" }

/// "12 Oct 2022", in the phone's language; just the year when that is all there is.
private func releaseLabel(_ raw: String?) -> String? {
    guard let raw, raw.count >= 4 else { return nil }
    let parser = DateFormatter()
    parser.locale = Locale(identifier: "en_US_POSIX")
    parser.timeZone = TimeZone(identifier: "UTC")
    parser.dateFormat = "yyyy-MM-dd"
    guard let date = parser.date(from: String(raw.prefix(10))) else { return String(raw.prefix(4)) }
    let printer = DateFormatter()
    printer.timeZone = TimeZone(identifier: "UTC")
    printer.setLocalizedDateFormatFromTemplate("dMMMyyyy")
    return printer.string(from: date)
}

private func typeLabel(_ type: String) -> String {
    type.uppercased() == "EP" ? "EP" : type.capitalized
}

// MARK: - Album

struct AlbumDetailView: View {
    let albumId: String
    @ObservedObject private var player = AudioPlayer.shared
    @State private var actionTrack: Track?
    @State private var showMore = false
    @State private var artistImage: String?

    var body: some View {
        AsyncContent(
            saved: { CatalogueCache.read(Album.self, key: CatalogueCache.album(albumId)) },
            load: { try await MusicyAPI.shared.getAlbum(id: albumId) }
        ) { album in
            let tracks = album.tracks ?? []
            ArtPage(
                hero: hero(album, tracks),
                isPlaying: isPlayingAny(of: tracks),
                onPlay: { playOrToggle(tracks) },
                onShuffle: { player.play(tracks: tracks.shuffled()) },
                onMore: { showMore = true },
                actions: {
                    DownloadAllButton(tracks: tracks)
                    QueueAllButton(tracks: tracks)
                }
            ) {
                if tracks.isEmpty {
                    EmptyStateView(title: "No tracks here yet", message: "This album has no published tracks.")
                }
                ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                    TrackRow(
                        track: track,
                        index: index + 1,
                        isCurrent: player.currentTrack?.id == track.id,
                        showArtwork: false,
                        action: { player.play(tracks: tracks, startAt: index) },
                        onMore: { actionTrack = track }
                    )
                }
            }
            .sheet(isPresented: $showMore) {
                CollectionActionsSheet(
                    title: album.title,
                    subtitle: album.artist?.name,
                    artwork: album.coverImageUrl,
                    tracks: tracks,
                    artistId: album.artist?.id,
                    sharePath: "/albums/\(album.id)"
                )
            }
            // The album endpoint leaves the artist's picture out. It fades in
            // on its own and never holds the page up.
            .task(id: album.artist?.id) {
                guard artistImage == nil, let id = album.artist?.id else { return }
                artistImage = (try? await MusicyAPI.shared.getArtist(id: id))?.imageUrl
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }

    private func hero(_ album: Album, _ tracks: [Track]) -> HeroInfo {
        let lossless = !tracks.isEmpty && tracks.allSatisfy { $0.isLossless }
        // A compilation credits one album artist but holds many performers.
        let performers = Set(tracks.compactMap { $0.artist?.id })
        var artist: HeroArtist?
        if let lead = album.artist {
            artist = HeroArtist(
                name: performers.count > 3 ? "\(lead.name) and others" : lead.name,
                imageURL: lead.imageUrl ?? artistImage,
                verified: lead.verified == true && performers.count <= 1,
                route: .artist(lead.id)
            )
        }
        let tags: [String] = [album.albumType.map(typeLabel), album.genre]
            .compactMap { $0 }
            .filter { !$0.isEmpty }
        let meta: [String] = [
            releaseLabel(album.releaseDate),
            countLabel(tracks.count),
            lossless ? "Lossless" : nil
        ].compactMap { $0 }
        return HeroInfo(
            title: album.title,
            artwork: album.coverImageUrl,
            tags: tags,
            artist: artist,
            meta: meta.joined(separator: " · ")
        )
    }
}

// MARK: - Artist

struct ArtistDetailView: View {
    let artistId: String
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @State private var tracks: [Track] = []
    @State private var albums: [Album] = []
    @State private var isFollowing = false
    @State private var actionTrack: Track?
    @State private var albumFilter = "all"
    @State private var albumSort = "year"

    var body: some View {
        AsyncContent(
            saved: { CatalogueCache.read(Artist.self, key: CatalogueCache.artist(artistId)) },
            load: { try await MusicyAPI.shared.getArtist(id: artistId) }
        ) { artist in
            let popular = topTracks(artist)
            let playQueue = tracks.isEmpty ? popular : tracks
            let artistAlbums = filteredAlbums(artist.albums ?? albums)
            ArtPage(
                hero: HeroInfo(
                    title: artist.name,
                    artwork: artist.imageUrl ?? artist.bannerUrl,
                    meta: artistMeta(artist, playQueue)
                ),
                isPlaying: isPlayingAny(of: playQueue),
                onPlay: { playOrToggle(playQueue) },
                onShuffle: { player.play(tracks: playQueue.shuffled()) },
                actions: {
                    PageCircleButton(
                        systemImage: isFollowing ? "checkmark" : "person.badge.plus",
                        label: isFollowing ? "Following. Unfollow" : "Follow",
                        filled: isFollowing
                    ) {
                        Task { isFollowing = await store.setFollowing(artistId, follow: !isFollowing) }
                    }
                    DownloadAllButton(tracks: playQueue)
                }
            ) {
                if let bio = artist.bio, !bio.isEmpty {
                    Text(bio).font(.footnote).foregroundStyle(Color.white.opacity(0.8))
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        filterChip("All", selected: albumFilter == "all") { albumFilter = "all" }
                        filterChip("Albums", selected: albumFilter == "albums") { albumFilter = "albums" }
                        filterChip("Singles", selected: albumFilter == "singles") { albumFilter = "singles" }
                        filterChip("Year", selected: albumSort == "year") { albumSort = "year" }
                        filterChip("Name", selected: albumSort == "name") { albumSort = "name" }
                        Button {
                            player.play(tracks: playQueue.shuffled())
                        } label: {
                            Label("Radio", systemImage: "dot.radiowaves.left.and.right")
                                .font(.caption.bold())
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }

                if !popular.isEmpty {
                    HStack {
                        Text("Popular").font(.title3.bold())
                        Spacer()
                        if playQueue.count > 10 || (artist._count?.tracks ?? 0) > popular.count {
                            NavigationLink(value: Route.artistTracks(artistId)) {
                                Text("See all").font(.caption.bold())
                            }
                        }
                    }
                    .padding(.top, 8)
                    ForEach(Array(popular.prefix(10).enumerated()), id: \.element.id) { index, track in
                        TrackRow(
                            track: track,
                            isCurrent: player.currentTrack?.id == track.id,
                            action: { player.play(tracks: playQueue.isEmpty ? popular : playQueue, startAt: index) },
                            onMore: { actionTrack = track }
                        )
                    }
                }

                if playQueue.count > 10 {
                    NavigationLink(value: Route.artistTracks(artistId)) {
                        HStack {
                            Image(systemName: "music.note.list")
                            Text("See all \(playQueue.count) songs")
                                .font(.subheadline.bold())
                            Spacer()
                        }
                        .padding(.vertical, 8)
                    }
                }

                if !artistAlbums.isEmpty {
                    Text("Albums").font(.title3.bold()).padding(.top, 8)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .top, spacing: 14) {
                            ForEach(artistAlbums) { album in
                                NavigationLink(value: Route.album(album.id)) {
                                    MediaCard(imageURL: album.coverImageUrl, title: album.title, subtitle: album.year)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }

                if let members = artist.members, !members.isEmpty {
                    Text("Members").font(.title3.bold()).padding(.top, 8)
                    ForEach(members) { member in
                        NavigationLink(value: Route.artist(member.id)) {
                            HStack(spacing: 12) {
                                Artwork(url: member.imageUrl, systemImage: "person.fill", circular: true)
                                    .frame(width: 44, height: 44)
                                Text(member.name).font(.subheadline)
                                Spacer()
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .task {
                // `??` takes a non-async autoclosure, so the fallback fetch
                // cannot live on its right-hand side.
                if let known = artist.isFollowing {
                    isFollowing = known
                } else {
                    isFollowing = (try? await MusicyAPI.shared.getFollowState(id: artistId)) ?? false
                }
                if tracks.isEmpty {
                    tracks = CatalogueCache.read([Track].self, key: CatalogueCache.artistTracks(artistId)) ?? []
                }
                if let fresh = try? await MusicyAPI.shared.getAllArtistTracks(id: artistId) { tracks = fresh }
                if artist.albums == nil {
                    albums = (try? await MusicyAPI.shared.getArtistAlbums(id: artistId))?.albums ?? []
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }

    private func artistMeta(_ artist: Artist, _ queue: [Track]) -> String {
        let followers: String? = artist._count?.followers.map { $0 == 1 ? "1 follower" : "\($0) followers" }
        let count = artist._count?.tracks ?? queue.count
        let parts: [String] = [
            artist.verified == true ? "Verified artist" : nil,
            followers,
            count > 0 ? countLabel(count) : nil
        ].compactMap { $0 }
        return parts.joined(separator: " · ")
    }

    private func topTracks(_ artist: Artist) -> [Track] {
        artist.topTracks ?? Array(tracks.prefix(10))
    }

    private func filteredAlbums(_ list: [Album]) -> [Album] {
        let filtered: [Album]
        switch albumFilter {
        case "albums": filtered = list.filter { !$0.looksLikeSingle }
        case "singles": filtered = list.filter { $0.looksLikeSingle }
        default: filtered = list
        }
        if albumSort == "name" {
            return filtered.sorted { $0.title.lowercased() < $1.title.lowercased() }
        }
        return filtered.sorted { ($0.year ?? "0000") > ($1.year ?? "0000") }
    }

    private func filterChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption.bold())
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .background(selected ? Color.accentColor : Color("Surface"))
                .foregroundColor(selected ? .white : .primary)
                .clipShape(Capsule())
        }
        .buttonStyle(.plain)
    }
}

struct ArtistTracksView: View {
    let artistId: String
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var downloads = DownloadStore.shared
    @State private var tracks: [Track] = []
    @State private var name = "Artist"
    @State private var actionTrack: Track?
    @State private var loaded = false

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 6) {
                if !loaded { ProgressView().frame(maxWidth: .infinity).padding() }
                if loaded, tracks.isEmpty {
                    EmptyStateView(title: "No songs yet", message: "Nothing published for this artist.")
                }
                ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                    TrackRow(
                        track: track,
                        index: index + 1,
                        isCurrent: player.currentTrack?.id == track.id,
                        action: { player.play(tracks: tracks, startAt: index) },
                        onMore: { actionTrack = track }
                    )
                }
            }
            .padding(.horizontal)
            .clearsChrome()
        }
        .pageChrome()
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { _ = await downloads.downloadAll(tracks) }
                } label: {
                    Image(systemName: "arrow.down.circle")
                }
                .disabled(tracks.isEmpty)
            }
        }
        .task {
            name = (try? await MusicyAPI.shared.getArtist(id: artistId))?.name ?? "Artist"
            tracks = (try? await MusicyAPI.shared.getAllArtistTracks(id: artistId)) ?? []
            loaded = true
        }
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }
}

// MARK: - Playlist

struct PlaylistDetailView: View {
    let playlistId: String
    @ObservedObject private var player = AudioPlayer.shared
    @State private var actionTrack: Track?

    var body: some View {
        AsyncContent(
            saved: { CatalogueCache.read(Playlist.self, key: CatalogueCache.playlist(playlistId)) },
            load: { try await MusicyAPI.shared.getPlaylist(id: playlistId) }
        ) { playlist in
            let tracks = playlist.trackList
            ArtPage(
                hero: HeroInfo(
                    title: playlist.name,
                    artwork: playlist.coverImageUrl ?? tracks.first?.artworkUrl,
                    subtitle: playlist.description ?? playlist.owner.map { "By \($0.label)" },
                    meta: countLabel(tracks.count)
                ),
                isPlaying: isPlayingAny(of: tracks),
                onPlay: { playOrToggle(tracks) },
                onShuffle: { player.play(tracks: tracks.shuffled()) },
                actions: {
                    DownloadAllButton(tracks: tracks)
                    QueueAllButton(tracks: tracks)
                }
            ) {
                if tracks.isEmpty {
                    EmptyStateView(
                        title: "This playlist is empty",
                        message: "Add songs from anywhere using the ••• menu.",
                        systemImage: "music.note.list"
                    )
                }
                CollectionRows(tracks: tracks, actionTrack: $actionTrack)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }
}

/// Songs with their covers, playing as one list.
private struct CollectionRows: View {
    let tracks: [Track]
    @Binding var actionTrack: Track?
    @ObservedObject private var player = AudioPlayer.shared

    var body: some View {
        // Keyed by position: a playlist may hold the same song twice.
        ForEach(Array(tracks.enumerated()), id: \.offset) { index, track in
            TrackRow(
                track: track,
                isCurrent: player.currentTrack?.id == track.id,
                action: { player.play(tracks: tracks, startAt: index) },
                onMore: { actionTrack = track }
            )
        }
    }
}

// MARK: - Daily mix

struct DailyMixDetailView: View {
    let mixId: String
    @ObservedObject private var player = AudioPlayer.shared
    @State private var actionTrack: Track?

    var body: some View {
        AsyncContent(
            saved: { LibraryStore.shared.dailyMixes.first(where: { $0.id == mixId }) },
            load: { try await MusicyAPI.shared.getDailyMix(id: mixId) }
        ) { mix in
            let tracks = mix.tracks ?? []
            ArtPage(
                hero: HeroInfo(
                    title: mix.name,
                    artwork: mix.coverImageUrl ?? tracks.first?.artworkUrl,
                    subtitle: mix.description ?? "Made for you",
                    meta: countLabel(tracks.count)
                ),
                isPlaying: isPlayingAny(of: tracks),
                onPlay: { playOrToggle(tracks) },
                onShuffle: { player.play(tracks: tracks.shuffled()) },
                actions: {
                    DownloadAllButton(tracks: tracks)
                    QueueAllButton(tracks: tracks)
                }
            ) {
                CollectionRows(tracks: tracks, actionTrack: $actionTrack)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }
}

// MARK: - Genre / category

struct GenreDetailView: View {
    let genre: String
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @State private var tracks: [Track] = []
    @State private var albums: [Album] = []
    @State private var artists: [Artist] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var actionTrack: Track?

    /// Known from the tile that led here, so the page opens complete.
    private var known: Genre? {
        store.genres.first(where: { $0.name.caseInsensitiveCompare(genre) == .orderedSame })
    }

    var body: some View {
        ArtPage(
            hero: HeroInfo(
                title: genre,
                artwork: known?.covers?.first ?? albums.first?.coverImageUrl ?? tracks.first?.artworkUrl,
                tags: ["Category"],
                meta: meta
            ),
            isPlaying: isPlayingAny(of: tracks),
            onPlay: { playOrToggle(tracks) },
            onShuffle: { player.play(tracks: tracks.shuffled()) },
            actions: { QueueAllButton(tracks: tracks) }
        ) {
            if !albums.isEmpty {
                Text("Albums").font(.title3.bold()).padding(.top, 4)
                EdgeRow {
                    ForEach(albums) { album in
                        NavigationLink(value: Route.album(album.id)) {
                            MediaCard(imageURL: album.coverImageUrl, title: album.title, subtitle: album.artist?.name)
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            if artists.count > 2 {
                Text("Artists").font(.title3.bold()).padding(.top, 12)
                EdgeRow {
                    ForEach(artists) { artist in
                        NavigationLink(value: Route.artist(artist.id)) {
                            MediaCard(
                                imageURL: artist.imageUrl,
                                title: artist.name,
                                subtitle: "Artist",
                                circular: true,
                                systemImage: "person.fill",
                                width: 120
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            if !tracks.isEmpty {
                Text("Songs").font(.title3.bold()).padding(.top, 12)
                CollectionRows(tracks: tracks, actionTrack: $actionTrack)
            } else if !loaded {
                ProgressView().frame(maxWidth: .infinity).padding(40)
            } else if failed {
                EmptyStateView(
                    title: "Couldn't load this",
                    message: "Check your connection and open it again.",
                    systemImage: "exclamationmark.triangle"
                )
            } else {
                EmptyStateView(title: "No songs here yet", message: "Nothing in the library is tagged \(genre).")
            }
        }
        .task { await load() }
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }

    private var meta: String {
        let count: Int = known?.count ?? tracks.count
        return count > 0 ? "\(songCount(count)) · Most played first" : "Most played first"
    }

    @MainActor
    private func load() async {
        guard !loaded || failed else { return }
        let name = genre
        async let newTracks = try? await MusicyAPI.shared.getTracks(genre: name).tracks
        async let newAlbums = try? await MusicyAPI.shared.getAlbums(limit: 30, genre: name).albums
        let fetchedTracks: [Track]? = await newTracks
        let fetchedAlbums: [Album]? = await newAlbums
        guard !Task.isCancelled else { return }
        tracks = fetchedTracks ?? []
        albums = fetchedAlbums ?? []
        artists = Self.leadingArtists(in: tracks)
        failed = fetchedTracks == nil
        loaded = true
    }

    /// Whoever has the most songs among the most played ones.
    private static func leadingArtists(in tracks: [Track]) -> [Artist] {
        var found: [Artist] = []
        var counts: [String: Int] = [:]
        for track in tracks {
            guard let artist = track.artist, artist.imageUrl != nil else { continue }
            if counts[artist.id] == nil { found.append(artist) }
            counts[artist.id, default: 0] += 1
        }
        // Swift's sort does not promise to keep ties in order, so say it.
        let ranked = found.enumerated().sorted { first, second in
            let a = counts[first.element.id] ?? 0
            let b = counts[second.element.id] ?? 0
            return a == b ? first.offset < second.offset : a > b
        }
        return ranked.prefix(12).map { $0.element }
    }
}

// MARK: - Liked songs

struct LikedSongsView: View {
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @State private var actionTrack: Track?

    var body: some View {
        let tracks = store.likedSongs
        ArtPage(
            hero: HeroInfo(
                title: "Liked Songs",
                // Whatever was liked last; plain pink until there is something.
                artwork: tracks.first?.artworkUrl,
                subtitle: "Everything you've hearted",
                meta: countLabel(tracks.count)
            ),
            fallback: .liked,
            isPlaying: isPlayingAny(of: tracks),
            onPlay: { playOrToggle(tracks) },
            onShuffle: { player.play(tracks: tracks.shuffled()) },
            actions: { DownloadAllButton(tracks: tracks) }
        ) {
            if tracks.isEmpty {
                EmptyStateView(
                    title: "No liked songs yet",
                    message: "Tap the heart on any track and it will show up here.",
                    systemImage: "heart"
                )
            }
            CollectionRows(tracks: tracks, actionTrack: $actionTrack)
        }
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }
}

// MARK: - "See all" collections

struct CollectionView: View {
    let kind: CollectionKind

    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @State private var albums: [Album] = []
    @State private var artists: [Artist] = []
    @State private var playlists: [Playlist] = []
    @State private var mixes: [DailyMix] = []
    @State private var tracks: [Track] = []
    @State private var genres: [Genre] = []
    @State private var loaded = false
    @State private var actionTrack: Track?

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 6) {
                if !loaded, genres.isEmpty { ProgressView().frame(maxWidth: .infinity).padding() }

                ForEach(albums) { album in
                    NavigationLink(value: Route.album(album.id)) {
                        listRow(title: album.title, subtitle: [album.artist?.name, album.year].compactMap { $0 }.joined(separator: " · "), imageURL: album.coverImageUrl)
                    }
                    .buttonStyle(.plain)
                }
                ForEach(artists) { artist in
                    NavigationLink(value: Route.artist(artist.id)) {
                        listRow(title: artist.name, subtitle: "Artist", imageURL: artist.imageUrl, systemImage: "person.fill", circular: true)
                    }
                    .buttonStyle(.plain)
                }
                ForEach(playlists) { playlist in
                    NavigationLink(value: Route.playlist(playlist.id)) {
                        listRow(title: playlist.name, subtitle: "\(playlist.trackCount) tracks", imageURL: playlist.coverImageUrl, systemImage: "music.note.list")
                    }
                    .buttonStyle(.plain)
                }
                ForEach(mixes) { mix in
                    NavigationLink(value: Route.mix(mix.id)) {
                        listRow(title: mix.name, subtitle: mix.description ?? "\(mix.trackCount) tracks", imageURL: mix.coverImageUrl)
                    }
                    .buttonStyle(.plain)
                }
                if !genres.isEmpty { GenreGrid(genres: genres) }
                ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                    TrackRow(
                        track: track,
                        isCurrent: player.currentTrack?.id == track.id,
                        action: { player.play(tracks: tracks, startAt: index) },
                        onMore: { actionTrack = track }
                    )
                }

                if loaded, albums.isEmpty, artists.isEmpty, playlists.isEmpty, mixes.isEmpty, tracks.isEmpty, genres.isEmpty {
                    EmptyStateView(title: "Nothing here yet", message: "Come back once there's more in the library.")
                }
            }
            .padding(.horizontal)
            .clearsChrome()
        }
        .pageChrome()
        .navigationTitle(kind.title)
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
    }

    @MainActor
    private func load() async {
        guard !loaded else { return }
        let api = MusicyAPI.shared
        switch kind {
        case .albums:
            albums = (try? await api.getAlbums(limit: 100))?.albums ?? []
        case .newReleases:
            if let cached = store.feed?.newReleases, !cached.isEmpty {
                albums = cached
            } else {
                albums = (try? await api.getAlbums(limit: 50))?.albums ?? []
            }
        case .artists: artists = (try? await api.getArtists(limit: 100))?.artists ?? []
        case .followed: artists = (try? await api.getFollowedArtists(limit: 100)) ?? []
        case .playlists: playlists = (try? await api.getPlaylists(limit: 100))?.playlists ?? []
        case .mixes: mixes = (try? await api.getDailyMixes()) ?? []
        case .recent: tracks = (try? await api.getRecentlyPlayed()) ?? []
        case .genres:
            genres = store.genres
            if let fresh = try? await api.getGenres() { genres = fresh }
        }
        loaded = true
    }

    private func listRow(
        title: String,
        subtitle: String,
        imageURL: String?,
        systemImage: String = "square.stack",
        circular: Bool = false
    ) -> some View {
        HStack(spacing: 12) {
            Artwork(url: imageURL, systemImage: systemImage, cornerRadius: 8, circular: circular)
                .frame(width: 50, height: 50)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.subheadline.bold()).lineLimit(1)
                Text(subtitle).font(.caption).foregroundColor(.secondary).lineLimit(1)
            }
            Spacer()
        }
        .padding(.vertical, 4)
    }
}
