package app.serika.musicy.mobile.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ServerConfig(
    val baseUrl: String = "",
    val apiKey: String = "",
    val userName: String? = null
) {
    val isConfigured: Boolean get() = baseUrl.isNotBlank() && apiKey.isNotBlank()
}

@Serializable
data class RegisterRequest(
    val email: String,
    val password: String,
    val username: String,
    val displayName: String
)

@Serializable
data class LoginRequest(
    val email: String,
    val password: String
)

@Serializable
data class AuthResponse(
    val message: String? = null,
    val apiKey: String? = null,
    val user: User? = null
)

@Serializable
data class User(
    val id: String,
    val email: String? = null,
    val username: String? = null,
    val displayName: String? = null,
    val avatarUrl: String? = null,
    val bannerUrl: String? = null,
    val role: String? = null,
    val isPremium: Boolean? = null,
    @SerialName("_count") val count: Count? = null
) {
    val label: String get() = displayName ?: username ?: email?.substringBefore('@') ?: "You"
}

@Serializable
data class Track(
    val id: String,
    val title: String,
    val duration: Int? = null,
    val coverImageUrl: String? = null,
    val filePath: String? = null,
    val format: String? = null,
    val genre: String? = null,
    val bitRate: Int? = null,
    val sampleRate: Int? = null,
    val playCount: Int? = null,
    val trackNumber: Int? = null,
    val createdAt: String? = null,
    val artist: Artist? = null,
    val album: Album? = null,
    val featuredArtists: List<Artist>? = null,
    val credits: List<ArtistCredit>? = null
) {
    val isLossless: Boolean
        get() = format?.lowercase()?.removePrefix("audio/")?.removePrefix("x-") in
            setOf("flac", "alac", "wav", "wave", "aiff", "aif")

    /** Cover art, preferring the track's own art over the album's. */
    val artworkUrl: String? get() = coverImageUrl ?: album?.coverImageUrl ?: artist?.imageUrl

    /** Everyone on the track, in order, each with the text that follows the name. */
    val performers: List<ArtistCredit>
        get() {
            credits?.takeIf { it.isNotEmpty() }?.let { return it }
            // Older sources only know a main artist and guests.
            val everyone = listOfNotNull(artist) + featuredArtists.orEmpty()
            return everyone.mapIndexed { i, person ->
                val join = when (i) {
                    everyone.lastIndex -> ""
                    everyone.lastIndex - 1 -> " & "
                    else -> ", "
                }
                ArtistCredit(person, joinPhrase = join)
            }
        }

    /** "Artist, Feature A & Feature B", matching how the web app credits a track. */
    val artistLine: String
        get() = performers.joinToString("") { it.artist.name + it.joinPhrase }.trim().ifEmpty { "Unknown artist" }
}

/** One artist on a track, and what comes after the name: "A, B & C", "A feat. B". */
@Serializable
data class ArtistCredit(
    val artist: Artist,
    val role: String? = null,
    val joinPhrase: String = ""
)

@Serializable
data class Artist(
    val id: String,
    val name: String,
    val imageUrl: String? = null,
    val bannerUrl: String? = null,
    val verified: Boolean? = null,
    val bio: String? = null,
    val isCollab: Boolean? = null,
    val isFollowing: Boolean? = null,
    val genres: List<String>? = null,
    val members: List<Artist>? = null,
    /** Popular preview from `GET /api/artists/{id}` — the API field is `tracks`. */
    @SerialName("tracks") val topTracks: List<Track>? = null,
    val featuredInTracks: List<Track>? = null,
    val albums: List<Album>? = null,
    @SerialName("_count") val count: Count? = null
)

/** A performer credited on an album (distinct track artist with play share). */
@Serializable
data class AlbumArtist(
    val id: String,
    val name: String,
    val trackCount: Int? = null
)

@Serializable
data class Album(
    val id: String,
    val title: String,
    val coverImageUrl: String? = null,
    val releaseDate: String? = null,
    val genre: String? = null,
    val albumType: String? = null,
    val description: String? = null,
    val artist: Artist? = null,
    val artists: List<AlbumArtist>? = null,
    val artistCount: Int? = null,
    val tracks: List<Track>? = null,
    @SerialName("_count") val count: Count? = null
) {
    val trackCount: Int get() = tracks?.size ?: count?.tracks ?: 0
    val year: String? get() = releaseDate?.take(4)?.takeIf { it.length == 4 }

    /**
     * Credit line for heroes and cards: on a multi-performer album, name the
     * top few track artists and count the rest; otherwise the album artist.
     */
    fun heroArtistLine(top: Int = 2): String? {
        val listed = artists.orEmpty()
        val total = artistCount ?: listed.size
        return when {
            total > 1 && listed.isNotEmpty() ->
                listed.take(top).joinToString(", ") { it.name } + " +${total - top} more"
            listed.isNotEmpty() -> listed.first().name
            else -> artist?.name
        }
    }

    fun looksLikeSingle(): Boolean {
        val type = albumType?.uppercase().orEmpty()
        if (type == "SINGLE" || type == "EP") return true
        val t = title.lowercase()
        return listOf(" live", "(live", "- live", "remix", "instrumental", "off vocal", "anime size").any { it in t }
    }
}

@Serializable
data class Count(
    val tracks: Int? = null,
    val albums: Int? = null,
    val followers: Int? = null,
    val playlists: Int? = null,
    val likes: Int? = null
)

@Serializable
data class Playlist(
    val id: String,
    val name: String,
    val description: String? = null,
    val coverImageUrl: String? = null,
    val isPublic: Boolean? = null,
    val createdAt: String? = null,
    val owner: User? = null,
    val tracks: List<PlaylistTrack>? = null,
    @SerialName("_count") val count: Count? = null
) {
    val trackCount: Int get() = tracks?.size ?: count?.tracks ?: 0
    fun trackList(): List<Track> = tracks.orEmpty().map { it.track }
}

@Serializable
data class PlaylistTrack(
    val id: String? = null,
    val position: Int? = null,
    val track: Track
)

@Serializable
data class DailyMix(
    val id: String,
    val name: String,
    val description: String? = null,
    val coverImageUrl: String? = null,
    val genre: String? = null,
    val tracks: List<Track>? = null,
    @SerialName("_count") val count: Count? = null
) {
    val trackCount: Int get() = tracks?.size ?: count?.tracks ?: 0
}

@Serializable
data class Genre(
    val name: String,
    val count: Int = 0,
    /** Covers of its most played albums. Empty from servers older than 1.9.1. */
    val covers: List<String> = emptyList()
)

@Serializable
data class GenresResponse(
    val genres: List<Genre> = emptyList()
)

@Serializable
data class AlbumsResponse(
    val albums: List<Album> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class ArtistsResponse(
    val artists: List<Artist> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class TracksResponse(
    val tracks: List<Track> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class PlaylistsResponse(
    val playlists: List<Playlist> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class SearchResponse(
    val tracks: Paged<Track>? = null,
    val albums: Paged<Album>? = null,
    val artists: Paged<Artist>? = null,
    val playlists: Paged<Playlist>? = null
) {
    val isEmpty: Boolean
        get() = tracks?.items.isNullOrEmpty() &&
            albums?.items.isNullOrEmpty() &&
            artists?.items.isNullOrEmpty() &&
            playlists?.items.isNullOrEmpty()
}

@Serializable
data class Paged<T>(
    val items: List<T> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0
)

@Serializable
data class PublicSettingsResponse(
    val settings: Map<String, String> = emptyMap()
)

@Serializable
data class PlayRequest(
    val trackId: String,
    val duration: Int? = null,
    val context: PlayContext? = null
)

@Serializable
data class PlayContext(
    val type: String,
    val id: String? = null,
    val name: String? = null
)

@Serializable
data class LikeRequest(val trackId: String)

@Serializable
data class CreatePlaylistRequest(
    val name: String,
    val description: String? = null,
    val isPublic: Boolean = true
)

@Serializable
data class PlaylistTracksRequest(val trackIds: List<String>)

@Serializable
data class LyricsResponse(
    val lrcId: Int? = null,
    val plainLyrics: String? = null,
    val syncedLyrics: String? = null
) {
    val hasAnything: Boolean get() = !plainLyrics.isNullOrBlank() || !syncedLyrics.isNullOrBlank()
}

/**
 * Romanization is computed and cached server-side, so a second request for the
 * same track is just a database read.
 */
@Serializable
data class RomanizeRequest(
    val trackId: String,
    val mode: String,
    val language: String? = null
)

@Serializable
data class RomanizeResponse(
    val romanized: String = "",
    val language: String? = null,
    val cached: Boolean? = null
)

/** Account-wide settings, shared with the web app via /api/user/settings. */
@Serializable
data class UserSettings(
    val autoRomanizeLyrics: Boolean = false,
    val romanizeLanguage: String = "auto",
    val showRomanizationAlongside: Boolean = false,
    val theme: String = "dark",
    val reducedMotion: Boolean = false,
    val compactMode: Boolean = false,
    val audioQuality: String = "auto",
    val crossfadeSeconds: Int = 0,
    val normalizeVolume: Boolean = false,
    val defaultVolume: Float = 1f,
    val autoplayRecommendations: Boolean = true,
    val gaplessPlayback: Boolean = true,
    val showNowPlayingNotifications: Boolean = false,
    val notifyOnNewReleases: Boolean = true,
    val privateSession: Boolean = false,
    val allowScrobbling: Boolean = true
)

@Serializable
data class LikedSongsResponse(
    val tracks: List<Track> = emptyList(),
    val total: Int = 0,
    val limit: Int = 0,
    val offset: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class RecentlyPlayedResponse(
    val tracks: List<Track> = emptyList()
)

@Serializable
data class StatsResponse(
    val totalTracks: Int? = null,
    val totalAlbums: Int? = null,
    val totalArtists: Int? = null,
    val totalPlaylists: Int? = null,
    val totalUsers: Int? = null
)

@Serializable
data class FollowResponse(
    val isFollowing: Boolean = false
)

@Serializable
data class FeedResponse(
    val featuredAlbum: Album? = null,
    val followedAlbums: List<Album> = emptyList(),
    val recommendedTracks: List<Track> = emptyList(),
    val discoverAlbums: List<Album> = emptyList(),
    val likedGenres: List<String> = emptyList(),
    val followedArtistCount: Int? = null,
    val recentlyPlayed: List<Track> = emptyList(),
    val topArtists: List<Artist> = emptyList(),
    val recommendedArtists: List<Artist> = emptyList(),
    val newReleases: List<Album> = emptyList()
)

// ---------------------------------------------------------------------------
// Multi-device sync — mirrors `SyncEvent` in src/lib/sync-bus.ts
// ---------------------------------------------------------------------------

@Serializable
data class SyncDevice(
    val id: String,
    val name: String,
    val isActive: Boolean = false,
    val lastSeenAt: String? = null
)

@Serializable
data class DevicesResponse(
    val devices: List<SyncDevice> = emptyList()
)

@Serializable
data class DeviceListEvent(
    val payload: DeviceListPayload = DeviceListPayload()
)

@Serializable
data class DeviceListPayload(
    val devices: List<SyncDevice> = emptyList()
)

@Serializable
data class SyncStateEvent(
    val fromDeviceId: String? = null,
    val payload: SyncStatePayload = SyncStatePayload()
)

/** Whether a track can be played without its vocals. */
@Serializable
data class SingInfo(
    /** "ready", "preparing", "missing" or "unavailable". */
    val state: String = "unavailable",
    /** How much later the music starts in the instrumental than in the song. */
    val offsetMs: Double = 0.0,
    /** Unavailable because there are no vocals to begin with. */
    val instrumental: Boolean = false,
    /** When missing: may you ask for it? "yes", "premium" or "signin". */
    val request: String? = null
)

@Serializable
data class SyncStatePayload(
    val trackId: String? = null,
    val currentTrack: Track? = null,
    val isPlaying: Boolean = false,
    val currentTime: Double = 0.0,
    val duration: Double = 0.0,
    val queue: List<Track> = emptyList(),
    val currentIndex: Int = 0,
    val shuffle: Boolean = false,
    val repeatMode: String? = null,
    val activeDeviceId: String? = null
)

@Serializable
data class SyncCommandEvent(
    val fromDeviceId: String? = null,
    val targetDeviceId: String? = null,
    val payload: SyncCommandPayload = SyncCommandPayload()
)

@Serializable
data class SyncCommandPayload(
    val action: String = "",
    val seconds: Double? = null,
    val volume: Double? = null,
    val trackId: String? = null,
    val queue: List<Track>? = null,
    val currentIndex: Int? = null,
    val mode: String? = null
)

@Serializable
data class SyncClaimEvent(
    val fromDeviceId: String? = null,
    val payload: SyncClaimPayload = SyncClaimPayload()
)

@Serializable
data class SyncClaimPayload(val deviceName: String = "")
