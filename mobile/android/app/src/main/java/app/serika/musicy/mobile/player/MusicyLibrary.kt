package app.serika.musicy.mobile.player

import kotlinx.coroutines.launch
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CoroutineScope
import app.serika.musicy.mobile.backgroundGuard
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.async
import app.serika.musicy.mobile.data.model.DailyMix
import app.serika.musicy.mobile.data.model.Album
import android.net.Uri
import android.content.Context
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import app.serika.musicy.mobile.data.MusicyRepository
import app.serika.musicy.mobile.data.model.Track
import java.util.concurrent.ConcurrentHashMap

/**
 * The browsable catalogue behind Android Auto (and anything else that speaks
 * MediaBrowser). Node ids are stable strings so a car can deep-link straight
 * back into a playlist after a restart.
 */
class MusicyLibrary(private val context: Context, private val repo: MusicyRepository) {

    /**
     * Track lists keyed by the browse node they came from. Tapping one song in
     * the car should queue its whole album/playlist, and the car only hands
     * back the single media id — this is how we recover the rest.
     */
    private val queues = ConcurrentHashMap<String, List<Track>>()

    private val later = CoroutineScope(SupervisorJob() + Dispatchers.IO + backgroundGuard)

    /** What was saved last time, at once, with a fresh copy fetched for the next look. */
    private suspend fun <T> quickly(load: suspend () -> T): T {
        val saved = repo.saved(load) ?: return load()
        if (!repo.isOfflineLocked()) later.launch { load() }
        return saved
    }

    /** Covers as the car can load them. */
    private fun resolve(path: String?): String? = CarArtProvider.uriFor(context, repo.resolveUrl(path))?.toString()

    /** Three tabs, each with its symbol: a car shows four at most and truncates long names. */
    suspend fun rootChildren(): List<MediaItem> = listOf(
        tab(TAB_HOME, "Home", "ic_car_home", grid = true),
        tab(TAB_LIBRARY, "Library", "ic_car_library"),
        tab(TAB_BROWSE, "Browse", "ic_car_browse")
    )

    private fun tab(id: String, title: String, icon: String, grid: Boolean = false) = MediaItems.browsable(
        id, title, null, CarArtProvider.icon(icon).toString(), MediaMetadata.MEDIA_TYPE_FOLDER_MIXED, grid
    )

    private fun folder(id: String, title: String, icon: String, grid: Boolean = false, group: String? = null) =
        MediaItems.browsable(
            id, title, null, CarArtProvider.icon(icon).toString(), MediaMetadata.MEDIA_TYPE_FOLDER_MIXED, grid, group
        )

    /**
     * Music on the very first screen, under headings, rather than a list of
     * folders to dig through at a red light. Everything is asked for at once.
     */
    private suspend fun home(): List<MediaItem> = coroutineScope {
        val mixes = async { runCatching { quickly { repo.dailyMixes() } }.getOrDefault(emptyList()) }
        val feed = async { runCatching { quickly { repo.feed() } }.getOrNull() }
        buildList {
            add(folder(NODE_LIKED, "Liked Songs", "ic_liked", group = "Quick picks"))
            add(folder(NODE_RECENT, "Recently played", "ic_car_recent", group = "Quick picks"))
            mixes.await().take(6).forEach { add(mix(it, "Made for you")) }
            feed.await()?.newReleases.orEmpty().distinctBy { it.id }.take(8).forEach { add(album(it, "New releases")) }
        }
    }

    private fun mix(mix: DailyMix, group: String? = null) = MediaItems.browsable(
        mediaId = mixId(mix.id),
        title = mix.name,
        subtitle = mix.description ?: "${mix.trackCount} tracks",
        artworkUrl = resolve(mix.coverImageUrl ?: mix.tracks?.firstOrNull()?.artworkUrl),
        mediaType = MediaMetadata.MEDIA_TYPE_PLAYLIST,
        group = group
    )

    private fun album(album: Album, group: String? = null) = MediaItems.browsable(
        mediaId = albumId(album.id),
        title = album.title,
        subtitle = album.artist?.name,
        artworkUrl = resolve(album.coverImageUrl),
        mediaType = MediaMetadata.MEDIA_TYPE_ALBUM,
        group = group
    )

    suspend fun children(parentId: String): List<MediaItem> = when {
        parentId == ROOT -> rootChildren()

        parentId == TAB_HOME -> home()

        parentId == TAB_LIBRARY -> listOf(
            folder(NODE_LIKED, "Liked Songs", "ic_liked"),
            folder(NODE_RECENT, "Recently played", "ic_car_recent"),
            folder(NODE_PLAYLISTS, "Playlists", "ic_car_library", grid = true),
            folder(NODE_FOLLOWED_ARTISTS, "Followed artists", "ic_car_library", grid = true)
        )

        parentId == TAB_BROWSE -> listOf(
            folder(TAB_MIXES, "Daily Mixes", "ic_shuffle", grid = true),
            folder(NODE_NEW_RELEASES, "New releases", "ic_car_browse", grid = true),
            folder(NODE_GENRES, "Genres", "ic_car_browse"),
            folder(NODE_ALBUMS, "Albums", "ic_car_library", grid = true),
            folder(NODE_ARTISTS, "Artists", "ic_car_library", grid = true)
        )

        parentId == TAB_MIXES -> repo.dailyMixes().map { mix ->
            MediaItems.browsable(
                mediaId = mixId(mix.id),
                title = mix.name,
                subtitle = mix.description ?: "${mix.trackCount} tracks",
                artworkUrl = resolve(mix.coverImageUrl ?: mix.tracks?.firstOrNull()?.artworkUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_PLAYLIST
            )
        }

        parentId == NODE_LIKED -> playableList(parentId, quickly { repo.likedSongs(limit = 200) })

        parentId == NODE_RECENT -> playableList(parentId, quickly { repo.recentlyPlayed() })

        parentId == NODE_PLAYLISTS -> repo.playlists(limit = 50).map { playlist ->
            MediaItems.browsable(
                mediaId = playlistId(playlist.id),
                title = playlist.name,
                subtitle = "${playlist.trackCount} tracks",
                artworkUrl = resolve(playlist.coverImageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_PLAYLIST
            )
        }

        parentId == NODE_ALBUMS -> repo.albums(limit = 50).albums.map { album ->
            MediaItems.browsable(
                mediaId = albumId(album.id),
                title = album.title,
                subtitle = album.artist?.name,
                artworkUrl = resolve(album.coverImageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_ALBUM
            )
        }

        parentId == NODE_NEW_RELEASES -> runCatching { repo.feed().newReleases }
            .getOrDefault(emptyList())
            .ifEmpty { repo.albums(limit = 30).albums }
            .map { album ->
                MediaItems.browsable(
                    mediaId = albumId(album.id),
                    title = album.title,
                    subtitle = album.artist?.name,
                    artworkUrl = resolve(album.coverImageUrl),
                    mediaType = MediaMetadata.MEDIA_TYPE_ALBUM
                )
            }

        parentId == NODE_ARTISTS -> repo.artists(limit = 50).artists.map { artist ->
            MediaItems.browsable(
                mediaId = artistId(artist.id),
                title = artist.name,
                subtitle = artist.count?.tracks?.let { "$it tracks" },
                artworkUrl = resolve(artist.imageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_ARTIST
            )
        }

        parentId == NODE_FOLLOWED_ARTISTS -> repo.followedArtists(limit = 50).map { artist ->
            MediaItems.browsable(
                mediaId = artistId(artist.id),
                title = artist.name,
                subtitle = artist.count?.tracks?.let { "$it tracks" },
                artworkUrl = resolve(artist.imageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_ARTIST
            )
        }

        parentId == NODE_GENRES -> repo.genres().map { genre ->
            MediaItems.browsable(
                mediaId = genreId(genre.name),
                title = genre.name,
                subtitle = "${genre.count} tracks",
                mediaType = MediaMetadata.MEDIA_TYPE_FOLDER_GENRES
            )
        }

        parentId.startsWith(PREFIX_MIX) -> {
            val mix = repo.dailyMix(parentId.removePrefix(PREFIX_MIX))
            playableList(parentId, mix.tracks.orEmpty())
        }

        parentId.startsWith(PREFIX_ALBUM) -> {
            val album = repo.album(parentId.removePrefix(PREFIX_ALBUM))
            playableList(parentId, album.tracks.orEmpty())
        }

        parentId.startsWith(PREFIX_ARTIST) ->
            playableList(parentId, repo.artistTracks(parentId.removePrefix(PREFIX_ARTIST)))

        parentId.startsWith(PREFIX_PLAYLIST) -> {
            val playlist = repo.playlist(parentId.removePrefix(PREFIX_PLAYLIST))
            playableList(parentId, playlist.trackList())
        }

        parentId.startsWith(PREFIX_GENRE) ->
            playableList(parentId, repo.tracks(limit = 100, genre = parentId.removePrefix(PREFIX_GENRE)).tracks)

        else -> emptyList()
    }

    suspend fun searchResults(query: String): List<MediaItem> {
        val results = repo.search(query, limit = 30)
        val tracks = results.tracks?.items.orEmpty()
        val nodeId = searchId(query)
        val trackItems = playableList(nodeId, tracks)
        val albumItems = results.albums?.items.orEmpty().map { album ->
            MediaItems.browsable(
                mediaId = albumId(album.id),
                title = album.title,
                subtitle = album.artist?.name,
                artworkUrl = resolve(album.coverImageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_ALBUM
            )
        }
        val artistItems = results.artists?.items.orEmpty().map { artist ->
            MediaItems.browsable(
                mediaId = artistId(artist.id),
                title = artist.name,
                artworkUrl = resolve(artist.imageUrl),
                mediaType = MediaMetadata.MEDIA_TYPE_ARTIST
            )
        }
        return trackItems + albumItems + artistItems
    }

    /** Resolves a browse node or media id into a playable queue. */
    suspend fun queueFor(mediaId: String): List<Track> {
        queues[mediaId]?.let { return it }
        return when {
            mediaId.startsWith(PREFIX_SHUFFLE) -> queueFor(mediaId.removePrefix(PREFIX_SHUFFLE)).shuffled()
            mediaId.startsWith(PREFIX_MIX) ||
                mediaId.startsWith(PREFIX_ALBUM) ||
                mediaId.startsWith(PREFIX_ARTIST) ||
                mediaId.startsWith(PREFIX_PLAYLIST) ||
                mediaId.startsWith(PREFIX_GENRE) ||
                mediaId == NODE_LIKED ||
                mediaId == NODE_RECENT -> {
                children(mediaId)
                queues[mediaId].orEmpty()
            }
            else -> emptyList()
        }
    }

    /** A single track, used when a car resolves a media id it already knows. */
    suspend fun trackFor(mediaId: String): Track? {
        queues.values.forEach { list -> list.firstOrNull { it.id == mediaId }?.let { return it } }
        return runCatching { repo.track(mediaId) }.getOrNull()
    }

    fun cachedQueue(parentId: String): List<Track> = queues[parentId].orEmpty()

    fun cacheQueue(parentId: String, tracks: List<Track>) {
        if (tracks.isNotEmpty()) queues[parentId] = tracks
    }

    fun clearCaches() = queues.clear()

    private fun playableList(parentId: String, tracks: List<Track>): List<MediaItem> {
        cacheQueue(parentId, tracks)
        val songs = tracks.map { track ->
            val item = MediaItems.fromTrack(track, repo, parentId)
            val cover = resolve(track.artworkUrl)?.let(Uri::parse)
            item.buildUpon().setMediaMetadata(item.mediaMetadata.buildUpon().setArtworkUri(cover).build()).build()
        }
        if (tracks.size < 3 || parentId.startsWith(PREFIX_SEARCH)) return songs
        // The one thing people want from a long list while driving.
        val shuffle = MediaItem.Builder()
            .setMediaId(PREFIX_SHUFFLE + parentId)
            .setMediaMetadata(
                MediaMetadata.Builder()
                    .setTitle("Shuffle")
                    .setSubtitle("${tracks.size} songs")
                    .setArtworkUri(CarArtProvider.icon("ic_shuffle"))
                    .setIsBrowsable(false)
                    .setIsPlayable(true)
                    .build()
            )
            .build()
        return listOf(shuffle) + songs
    }

    companion object {
        const val ROOT = "musicy_root"

        const val TAB_HOME = "tab_home"
        const val TAB_LIBRARY = "tab_library"
        const val TAB_BROWSE = "tab_browse"
        const val TAB_MIXES = "tab_mixes"

        const val NODE_LIKED = "node_liked"
        const val NODE_RECENT = "node_recent"
        const val NODE_PLAYLISTS = "node_playlists"
        const val NODE_ALBUMS = "node_albums"
        const val NODE_ARTISTS = "node_artists"
        const val NODE_GENRES = "node_genres"
        const val NODE_NEW_RELEASES = "node_new_releases"
        const val NODE_FOLLOWED_ARTISTS = "node_followed_artists"

        const val PREFIX_MIX = "mix:"
        const val PREFIX_ALBUM = "album:"
        const val PREFIX_ARTIST = "artist:"
        const val PREFIX_PLAYLIST = "playlist:"
        const val PREFIX_GENRE = "genre:"
        const val PREFIX_SEARCH = "search:"
        const val PREFIX_SHUFFLE = "shuffle:"

        fun mixId(id: String) = PREFIX_MIX + id
        fun albumId(id: String) = PREFIX_ALBUM + id
        fun artistId(id: String) = PREFIX_ARTIST + id
        fun playlistId(id: String) = PREFIX_PLAYLIST + id
        fun genreId(name: String) = PREFIX_GENRE + name
        fun searchId(query: String) = PREFIX_SEARCH + query
    }
}
