import Combine
import Foundation

/// Shared app state: the home feed, the user's library and the liked-song set
/// every heart icon reads from. Detail screens fetch their own data; this
/// holds what more than one screen needs.
@MainActor
final class LibraryStore: ObservableObject {
    static let shared = LibraryStore()

    @Published private(set) var feed: FeedResponse?
    @Published private(set) var dailyMixes: [DailyMix] = []
    @Published private(set) var genres: [Genre] = []
    @Published private(set) var playlists: [Playlist] = []
    @Published private(set) var likedSongs: [Track] = []
    @Published private(set) var likedIds: Set<String> = []
    @Published private(set) var followedArtists: [Artist] = []
    @Published private(set) var recentlyPlayed: [Track] = []
    @Published private(set) var albums: [Album] = []
    @Published private(set) var profile: User?

    @Published private(set) var isLoading = false
    @Published var errorMessage: String?
    @Published var toast: String?

    private var hasLoaded = false

    private init() {}

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await reload()
    }

    /// The last known library, read off the main thread.
    private struct Saved {
        var feed: FeedResponse?
        var dailyMixes: [DailyMix]?
        var genres: [Genre]?
        var playlists: [Playlist]?
        var liked: [Track]?
        var followed: [Artist]?
        var recent: [Track]?
        var albums: [Album]?
        var profile: User?

        static func read() -> Saved {
            Saved(
                feed: CatalogueCache.read(FeedResponse.self, key: CatalogueCache.feed),
                dailyMixes: CatalogueCache.read([DailyMix].self, key: CatalogueCache.dailyMixes),
                genres: CatalogueCache.read([Genre].self, key: CatalogueCache.genres),
                playlists: CatalogueCache.read([Playlist].self, key: CatalogueCache.playlists),
                liked: CatalogueCache.read([Track].self, key: CatalogueCache.liked),
                followed: CatalogueCache.read([Artist].self, key: CatalogueCache.followed),
                recent: CatalogueCache.read([Track].self, key: CatalogueCache.recent),
                albums: CatalogueCache.read([Album].self, key: CatalogueCache.albums),
                profile: CatalogueCache.read(User.self, key: CatalogueCache.profile)
            )
        }
    }

    /// Puts the last known library on screen while the real one loads.
    private func showSaved() async {
        let saved = await Task.detached(priority: .userInitiated) { Saved.read() }.value
        if feed == nil { feed = saved.feed }
        if dailyMixes.isEmpty { dailyMixes = saved.dailyMixes ?? [] }
        if genres.isEmpty { genres = saved.genres ?? [] }
        if playlists.isEmpty { playlists = saved.playlists ?? [] }
        if likedSongs.isEmpty {
            likedSongs = saved.liked ?? []
            likedIds = Set(likedSongs.map(\.id))
        }
        if followedArtists.isEmpty { followedArtists = saved.followed ?? [] }
        if recentlyPlayed.isEmpty { recentlyPlayed = saved.recent ?? [] }
        if albums.isEmpty { albums = saved.albums ?? [] }
        if profile == nil { profile = saved.profile }
    }

    func reload() async {
        guard MusicyAPI.shared.isAuthenticated else { return }
        isLoading = true
        errorMessage = nil
        if !hasLoaded { await showSaved() }
        let api = MusicyAPI.shared

        // Side by side, and each on its own: one failure leaves what was there
        // before instead of taking the rest of the screen down with it.
        async let newFeed = try? await api.getFeed()
        async let newMixes = try? await api.getDailyMixes()
        async let newGenres = try? await api.getGenres()
        async let newPlaylists = try? await api.getPlaylists().playlists
        async let newLiked = try? await api.getLikedSongs().tracks
        async let newFollowed = try? await api.getFollowedArtists()
        async let newRecent = try? await api.getRecentlyPlayed()
        async let newAlbums = try? await api.getAlbums().albums
        async let newProfile = try? await api.getProfile()

        if let value = await newFeed {
            feed = value
            CatalogueCache.write(value, key: CatalogueCache.feed)
        }
        if let value = await newMixes {
            dailyMixes = value
            CatalogueCache.write(value, key: CatalogueCache.dailyMixes)
        }
        if let value = await newGenres {
            genres = value
            CatalogueCache.write(value, key: CatalogueCache.genres)
        }
        if let value = await newPlaylists {
            playlists = value
            CatalogueCache.write(value, key: CatalogueCache.playlists)
        }
        if let value = await newLiked {
            likedSongs = value
            likedIds = Set(value.map(\.id))
            CatalogueCache.write(value, key: CatalogueCache.liked)
        }
        if let value = await newFollowed {
            followedArtists = value
            CatalogueCache.write(value, key: CatalogueCache.followed)
        }
        if let value = await newRecent {
            recentlyPlayed = value
            CatalogueCache.write(value, key: CatalogueCache.recent)
        }
        if let value = await newAlbums {
            albums = value
            CatalogueCache.write(value, key: CatalogueCache.albums)
        }
        if let value = await newProfile {
            profile = value
            CatalogueCache.write(value, key: CatalogueCache.profile)
        }

        if feed == nil, likedSongs.isEmpty, albums.isEmpty {
            errorMessage = "Couldn't reach the server. Pull to refresh once you're back online."
        }

        hasLoaded = true
        isLoading = false
        AudioPlayer.shared.updateRemoteCommandState()
    }

    /// Pulls library metadata onto disk so the app can be browsed offline.
    func syncLibraryForOffline() async {
        toast = "Saving library for offline…"
        await reload()
        for playlist in playlists {
            if let full = try? await MusicyAPI.shared.getPlaylist(id: playlist.id) {
                CatalogueCache.write(full, key: CatalogueCache.playlist(playlist.id))
            }
        }
        for artist in followedArtists {
            _ = try? await MusicyAPI.shared.getArtist(id: artist.id)
            _ = try? await MusicyAPI.shared.getAllArtistTracks(id: artist.id)
        }
        toast = "Library saved for offline"
    }

    func isLiked(_ trackId: String) -> Bool { likedIds.contains(trackId) }

    /// Flips the heart immediately and rolls back if the server disagrees.
    func toggleLike(_ track: Track) {
        let wasLiked = likedIds.contains(track.id)
        if wasLiked {
            likedIds.remove(track.id)
            likedSongs.removeAll { $0.id == track.id }
        } else {
            likedIds.insert(track.id)
            likedSongs.insert(track, at: 0)
        }
        AudioPlayer.shared.updateRemoteCommandState()

        Task {
            do {
                if wasLiked {
                    try await MusicyAPI.shared.unlikeTrack(id: track.id)
                } else {
                    try await MusicyAPI.shared.likeTrack(id: track.id)
                }
                toast = wasLiked ? "Removed from Liked Songs" : "Added to Liked Songs"
            } catch {
                if wasLiked {
                    likedIds.insert(track.id)
                    likedSongs.insert(track, at: 0)
                } else {
                    likedIds.remove(track.id)
                    likedSongs.removeAll { $0.id == track.id }
                }
                toast = "Couldn't update Liked Songs"
                AudioPlayer.shared.updateRemoteCommandState()
            }
        }
    }

    func createPlaylist(named name: String) async -> Playlist? {
        do {
            let playlist = try await MusicyAPI.shared.createPlaylist(name: name)
            playlists.insert(playlist, at: 0)
            toast = "Created \"\(playlist.name)\""
            return playlist
        } catch {
            toast = "Couldn't create the playlist"
            return nil
        }
    }

    func addToPlaylist(_ playlist: Playlist, track: Track) {
        Task {
            do {
                try await MusicyAPI.shared.addToPlaylist(playlistId: playlist.id, trackIds: [track.id])
                toast = "Added to \(playlist.name)"
            } catch {
                toast = "Couldn't add to the playlist"
            }
        }
    }

    func setFollowing(_ artistId: String, follow: Bool) async -> Bool {
        do {
            try await MusicyAPI.shared.setFollowing(id: artistId, follow: follow)
            if follow {
                if !followedArtists.contains(where: { $0.id == artistId }) {
                    if let artist = try? await MusicyAPI.shared.getArtist(id: artistId) {
                        followedArtists.insert(artist, at: 0)
                    }
                }
            } else {
                followedArtists.removeAll { $0.id == artistId }
            }
            return follow
        } catch {
            return !follow
        }
    }

    func signOut() {
        AudioPlayer.shared.stop()
        MusicyAPI.shared.signOut()
        AppNavigator.shared.reset()
        // Saved pages show before the network answers now, so the next account
        // on this phone must not find the last one's.
        CatalogueCache.clear()
        // The next person to sign in on this device should not inherit the
        // last account's searches.
        SearchHistory.clear()
        feed = nil
        dailyMixes = []
        genres = []
        playlists = []
        likedSongs = []
        likedIds = []
        followedArtists = []
        recentlyPlayed = []
        albums = []
        profile = nil
        hasLoaded = false
    }
}
