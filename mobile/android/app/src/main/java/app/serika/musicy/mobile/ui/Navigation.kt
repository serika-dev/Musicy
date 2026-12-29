package app.serika.musicy.mobile.ui

import androidx.navigation.NavHostController
import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.ui.components.CoverHandoff
import app.serika.musicy.mobile.ui.components.CoverTransition

/** Every route the app can show. Kept in one place so deep links stay honest. */
object Routes {
    const val HOME = "home"
    const val SEARCH = "search"
    const val LIBRARY = "library"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
    const val LIKED = "liked"
    const val DOWNLOADS = "downloads"

    const val ALBUM = "album/{id}"
    const val ARTIST = "artist/{id}"
    const val ARTIST_TRACKS = "artist/{id}/tracks"
    const val ARTIST_ALBUMS = "artist/{id}/albums"
    const val PLAYLIST = "playlist/{id}"
    const val MIX = "mix/{id}"
    const val GENRE = "genre/{name}"
    const val COLLECTION = "collection/{kind}"

    fun album(id: String) = "album/$id"
    fun artist(id: String) = "artist/$id"
    fun artistTracks(id: String) = "artist/$id/tracks"
    fun artistAlbums(id: String) = "artist/$id/albums"
    fun playlist(id: String) = "playlist/$id"
    fun mix(id: String) = "mix/$id"
    fun genre(name: String) = "genre/${java.net.URLEncoder.encode(name, "UTF-8")}"
    fun collection(kind: String) = "collection/$kind"
}

/** The "see all" pages, matching the web app's index routes. */
object CollectionKind {
    const val ALBUMS = "albums"
    const val ARTISTS = "artists"
    const val PLAYLISTS = "playlists"
    const val MIXES = "mixes"
    const val TRACKS = "tracks"
    const val RECENT = "recent"
    const val FOLLOWED = "followed"
    const val NEW_RELEASES = "new-releases"
    const val GENRES = "genres"
}

/**
 * Navigation callbacks bundled up so screens take one parameter instead of a
 * dozen lambdas.
 */
class Nav(private val controller: NavHostController) {
    fun album(id: String) {
        if (!isAt(Routes.ALBUM, id)) controller.navigate(Routes.album(id))
    }

    fun artist(id: String) {
        if (!isAt(Routes.ARTIST, id)) controller.navigate(Routes.artist(id))
    }

    /** Opens on the name straight away, while the rest is still on its way. */
    fun artist(artist: Artist) {
        CoverTransition.begin(CoverHandoff(CoverTransition.artist(artist.id), artist.name, artist.imageUrl, source = ""))
        artist(artist.id)
    }

    /** The player can be opened over the very page it links to. */
    private fun isAt(route: String, id: String) =
        controller.currentBackStackEntry?.let { it.destination.route == route && it.arguments?.getString("id") == id } == true

    fun artistTracks(id: String) = controller.navigate(Routes.artistTracks(id))
    fun artistAlbums(id: String) = controller.navigate(Routes.artistAlbums(id))
    fun playlist(id: String) = controller.navigate(Routes.playlist(id))
    fun mix(id: String) = controller.navigate(Routes.mix(id))
    fun genre(name: String) = controller.navigate(Routes.genre(name))
    fun collection(kind: String) = controller.navigate(Routes.collection(kind))
    fun liked() = controller.navigate(Routes.LIKED)
    fun downloads() = controller.navigate(Routes.DOWNLOADS)
    fun settings() = controller.navigate(Routes.SETTINGS)
    fun profile() = controller.navigate(Routes.PROFILE)
    fun search() = controller.navigate(Routes.SEARCH)
    fun back() {
        controller.popBackStack()
    }
}
