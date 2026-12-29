import Foundation

struct Track: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let duration: Int?
    let coverImageUrl: String?
    let filePath: String?
    let format: String?
    let genre: String?
    let playCount: Int?
    let trackNumber: Int?
    let artist: Artist?
    let album: Album?
    let featuredArtists: [Artist]?
    let credits: [ArtistCredit]?

    init(
        id: String,
        title: String,
        duration: Int? = nil,
        coverImageUrl: String? = nil,
        filePath: String? = nil,
        format: String? = nil,
        genre: String? = nil,
        playCount: Int? = nil,
        trackNumber: Int? = nil,
        artist: Artist? = nil,
        album: Album? = nil,
        featuredArtists: [Artist]? = nil,
        credits: [ArtistCredit]? = nil
    ) {
        self.id = id
        self.title = title
        self.duration = duration
        self.coverImageUrl = coverImageUrl
        self.filePath = filePath
        self.format = format
        self.genre = genre
        self.playCount = playCount
        self.trackNumber = trackNumber
        self.artist = artist
        self.album = album
        self.featuredArtists = featuredArtists
        self.credits = credits
    }

    var isLossless: Bool {
        let name = (format ?? "").lowercased()
            .replacingOccurrences(of: "audio/", with: "")
            .replacingOccurrences(of: "x-", with: "")
        return ["flac", "alac", "wav", "wave", "aiff", "aif"].contains(name)
    }

    /// Track art first, then the album's — the order the web player uses.
    var artworkUrl: String? { coverImageUrl ?? album?.coverImageUrl ?? artist?.imageUrl }

    /// Everyone on the track, in order, each with the text that follows the name.
    var performers: [ArtistCredit] {
        if let credits, !credits.isEmpty { return credits }
        // Older sources only know a main artist and guests.
        var everyone: [Artist] = []
        if let artist { everyone.append(artist) }
        everyone.append(contentsOf: featuredArtists ?? [])
        return everyone.enumerated().map { index, person in
            let left = everyone.count - 1 - index
            return ArtistCredit(artist: person, role: nil, joinPhrase: left == 0 ? "" : left == 1 ? " & " : ", ")
        }
    }

    /// "Artist, Feature A & Feature B".
    var artistLine: String {
        let line = performers.map { $0.artist.name + ($0.joinPhrase ?? "") }.joined()
            .trimmingCharacters(in: .whitespaces)
        return line.isEmpty ? "Unknown artist" : line
    }

    static func == (lhs: Track, rhs: Track) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }

    static func offlineStub(id: String, format: String?) -> Track {
        Track(id: id, title: "Offline track", format: format?.uppercased())
    }
}

/// One artist on a track, and what comes after the name: "A, B & C", "A feat. B".
struct ArtistCredit: Codable {
    let artist: Artist
    let role: String?
    let joinPhrase: String?
}

/// Whether a track can be played without its vocals.
struct SingInfo: Codable {
    let state: String?
    /// There are no vocals to begin with.
    let instrumental: Bool?
}

struct Artist: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let imageUrl: String?
    let bannerUrl: String?
    let verified: Bool?
    let bio: String?
    let isFollowing: Bool?
    let members: [Artist]?
    /// Popular preview from `GET /api/artists/{id}` — the API field is `tracks`.
    let topTracks: [Track]?
    let albums: [Album]?
    let _count: Count?

    enum CodingKeys: String, CodingKey {
        case id, name, imageUrl, bannerUrl, verified, bio, isFollowing, members
        case topTracks = "tracks"
        case albums
        case _count
    }

    static func == (lhs: Artist, rhs: Artist) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct Album: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let coverImageUrl: String?
    let releaseDate: String?
    let genre: String?
    let albumType: String?
    let description: String?
    let artist: Artist?
    let tracks: [Track]?
    let _count: Count?

    var trackCount: Int { tracks?.count ?? _count?.tracks ?? 0 }
    var year: String? {
        guard let releaseDate, releaseDate.count >= 4 else { return nil }
        return String(releaseDate.prefix(4))
    }

    var looksLikeSingle: Bool {
        let type = (albumType ?? "").uppercased()
        if type == "SINGLE" || type == "EP" { return true }
        let t = title.lowercased()
        return [" live", "(live", "- live", "remix", "instrumental", "off vocal", "anime size"].contains { t.contains($0) }
    }

    static func == (lhs: Album, rhs: Album) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct Count: Codable {
    let tracks: Int?
    let albums: Int?
    let followers: Int?
    let playlists: Int?
}

struct Playlist: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let description: String?
    let coverImageUrl: String?
    let isPublic: Bool?
    let owner: User?
    let tracks: [PlaylistTrack]?
    let _count: Count?

    var trackCount: Int { tracks?.count ?? _count?.tracks ?? 0 }
    var trackList: [Track] { tracks?.map(\.track) ?? [] }

    static func == (lhs: Playlist, rhs: Playlist) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct PlaylistTrack: Codable {
    let id: String?
    let position: Int?
    let track: Track
}

struct DailyMix: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let description: String?
    let coverImageUrl: String?
    let genre: String?
    let tracks: [Track]?

    var trackCount: Int { tracks?.count ?? 0 }

    static func == (lhs: DailyMix, rhs: DailyMix) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct Genre: Codable, Identifiable, Hashable {
    let name: String
    let count: Int?
    /// Up to three covers. Missing from older servers and older saved copies.
    let covers: [String]?

    var id: String { name }
}

struct GenresResponse: Codable {
    let genres: [Genre]
}

struct AlbumsResponse: Codable {
    let albums: [Album]
    let total: Int?
    let limit: Int?
    let offset: Int?
    let hasMore: Bool?
}

struct ArtistsResponse: Codable {
    let artists: [Artist]
    let total: Int?
    let limit: Int?
    let offset: Int?
}

struct TracksResponse: Codable {
    let tracks: [Track]
    let total: Int?
    let limit: Int?
    let offset: Int?
    let hasMore: Bool?
}

struct PlaylistsResponse: Codable {
    let playlists: [Playlist]
    let total: Int?
    let limit: Int?
    let offset: Int?
    let hasMore: Bool?
}

struct Paged<T: Codable>: Codable {
    let items: [T]
    let total: Int?
    let limit: Int?
    let offset: Int?
}

struct SearchResponse: Codable {
    let tracks: Paged<Track>?
    let albums: Paged<Album>?
    let artists: Paged<Artist>?
    let playlists: Paged<Playlist>?

    var isEmpty: Bool {
        (tracks?.items.isEmpty ?? true) &&
            (albums?.items.isEmpty ?? true) &&
            (artists?.items.isEmpty ?? true) &&
            (playlists?.items.isEmpty ?? true)
    }
}

struct PublicSettingsResponse: Codable {
    let settings: [String: String]
}

struct RegisterRequest: Codable {
    let email: String
    let password: String
    let username: String
    let displayName: String
}

struct LoginRequest: Codable {
    let email: String
    let password: String
}

struct AuthResponse: Codable {
    let message: String?
    let apiKey: String?
    let user: User?
}

struct User: Codable, Identifiable {
    let id: String
    let email: String?
    let username: String?
    let displayName: String?
    let avatarUrl: String?
    let bannerUrl: String?
    let role: String?

    var label: String {
        displayName ?? username ?? email?.components(separatedBy: "@").first ?? "You"
    }
}

struct PlayRequest: Codable {
    let trackId: String
    let duration: Int?
}

struct LikeRequest: Codable {
    let trackId: String
}

struct CreatePlaylistRequest: Codable {
    let name: String
    let description: String?
    let isPublic: Bool
}

struct PlaylistTracksRequest: Codable {
    let trackIds: [String]
}

struct FollowResponse: Codable {
    let isFollowing: Bool
}

struct LyricsResponse: Codable {
    let lrcId: Int?
    let plainLyrics: String?
    let syncedLyrics: String?

    var hasAnything: Bool {
        !(plainLyrics ?? "").isEmpty || !(syncedLyrics ?? "").isEmpty
    }
}

/// Romanization is computed and cached server-side, so a second request for
/// the same track is just a database read.
struct RomanizeRequest: Codable {
    let trackId: String
    let mode: String
    let language: String?
}

struct RomanizeResponse: Codable {
    let romanized: String
    let language: String?
}

/// Account-wide settings, shared with the web app via /api/user/settings.
struct UserSettings: Codable {
    var autoRomanizeLyrics: Bool = false
    var romanizeLanguage: String = "auto"
    var showRomanizationAlongside: Bool = false
    var theme: String = "dark"
    var reducedMotion: Bool = false
    var compactMode: Bool = false
    var audioQuality: String = "auto"
    var crossfadeSeconds: Int = 0
    var normalizeVolume: Bool = false
    var defaultVolume: Double = 1
    var autoplayRecommendations: Bool = true
    var gaplessPlayback: Bool = true
    var showNowPlayingNotifications: Bool = false
    var notifyOnNewReleases: Bool = true
    var privateSession: Bool = false
    var allowScrobbling: Bool = true
}

struct LikedSongsResponse: Codable {
    let tracks: [Track]
    let total: Int?
    let limit: Int?
    let offset: Int?
    let hasMore: Bool?
}

struct RecentlyPlayedResponse: Codable {
    let tracks: [Track]
}

struct FeedResponse: Codable {
    let featuredAlbum: Album?
    let followedAlbums: [Album]
    let recommendedTracks: [Track]
    let discoverAlbums: [Album]
    let likedGenres: [String]
    let followedArtistCount: Int?
    let recentlyPlayed: [Track]
    let topArtists: [Artist]
    let recommendedArtists: [Artist]
    let newReleases: [Album]
}

// MARK: - Multi-device sync (mirrors src/lib/sync-bus.ts)

struct SyncDevice: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let isActive: Bool?
    let lastSeenAt: String?
}

struct DevicesResponse: Codable {
    let devices: [SyncDevice]
}

struct DeviceListEvent: Codable {
    struct Payload: Codable {
        let devices: [SyncDevice]
    }

    let payload: Payload
}

struct SavedQueue: Codable {
    var tracks: [Track]
    var index: Int
    var position: Double
    var isUsable: Bool { !tracks.isEmpty && tracks.indices.contains(index) }
}

struct SyncStateEvent: Codable {
    struct Payload: Codable {
        let trackId: String?
        let currentTrack: Track?
        let isPlaying: Bool?
        let currentTime: Double?
        let duration: Double?
        let queue: [Track]?
        let currentIndex: Int?
        let shuffle: Bool?
        let repeatMode: String?
        let activeDeviceId: String?
    }

    let fromDeviceId: String?
    let payload: Payload
}

struct SyncCommandEvent: Codable {
    struct Payload: Codable {
        let action: String
        let seconds: Double?
        let volume: Double?
        let trackId: String?
        let queue: [Track]?
        let currentIndex: Int?
        let mode: String?
    }

    let fromDeviceId: String?
    let targetDeviceId: String?
    let payload: Payload
}

struct SyncClaimEvent: Codable {
    struct Payload: Codable {
        let deviceName: String?
    }

    let fromDeviceId: String?
    let payload: Payload?
}
