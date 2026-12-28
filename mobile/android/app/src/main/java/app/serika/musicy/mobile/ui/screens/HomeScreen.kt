package app.serika.musicy.mobile.ui.screens

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.ui.topSafePadding
import app.serika.musicy.mobile.data.model.Album
import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.data.model.DailyMix
import app.serika.musicy.mobile.data.model.Playlist
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.MusicyLibrary
import app.serika.musicy.mobile.ui.CollectionKind
import app.serika.musicy.mobile.ui.Nav
import app.serika.musicy.mobile.ui.components.*
import app.serika.musicy.mobile.ui.theme.ArtTheme
import app.serika.musicy.mobile.ui.theme.OnSurfaceVariant
import app.serika.musicy.mobile.ui.theme.Primary
import app.serika.musicy.mobile.ui.theme.SurfaceVariant
import app.serika.musicy.mobile.ui.viewmodel.Async
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import java.util.Calendar

@Composable
fun HomeScreen(vm: MusicyViewModel, nav: Nav, userName: String) {
    val home by vm.home.collectAsState()
    val library by vm.library.collectAsState()
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    val refreshing by vm.homeRefreshing.collectAsState()
    val continueQueue by vm.continueQueue.collectAsState()
    val profile by vm.profile.collectAsState()
    val listState = rememberLazyListState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    // Crossfade on the load phase, not on the value, so a pull-refresh (which
    // keeps the phase at Success) updates in place without resetting scroll,
    // while the first skeleton→content swap fades smoothly.
    val homePhase = when (home) {
        is Async.Loading -> 0
        is Async.Failure -> 1
        is Async.Success -> 2
    }
    Crossfade(targetState = homePhase, label = "home") { _ ->
    when (val state = home) {
        is Async.Loading -> HomeSkeleton(modifier = Modifier.topSafePadding())
        is Async.Failure -> ErrorBox(state.message, onRetry = { vm.loadHome(force = true) })
        is Async.Success -> {
            val data = state.value
            val feed = data.feed
            val recommended = feed?.recommendedTracks.orEmpty()
            val chrome = rememberTrackListChrome(vm, recommended)

            MusicyPullToRefresh(isRefreshing = refreshing, onRefresh = { vm.refreshHome() }) {
            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(bottom = LocalChromeInset.current),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                item {
                    HomeHero(
                        greeting = greeting(),
                        avatarUrl = vm.repo.resolveUrl(profile?.avatarUrl),
                        onProfile = nav::profile,
                        album = feed?.featuredAlbum,
                        coverUrl = vm.repo.resolveUrl(feed?.featuredAlbum?.coverImageUrl),
                        listState = listState,
                        onOpen = { nav.album(it.id) },
                        onPlay = vm::playAlbum
                    )
                }

                continueQueue?.takeIf { it.isUsable && playback.currentTrack == null }?.let { saved ->
                    item {
                        ContinueListeningCard(
                            track = saved.tracks.getOrNull(saved.index) ?: saved.tracks.first(),
                            coverUrl = vm.repo.resolveUrl(
                                saved.tracks.getOrNull(saved.index)?.artworkUrl
                                    ?: saved.tracks.first().artworkUrl
                            ),
                            remaining = saved.tracks.size,
                            onResume = { vm.resumeContinueListening() }
                        )
                    }
                }

                item {
                    val saved = library.valueOrNull
                    QuickAccessGrid(
                        likedCover = vm.repo.resolveUrl(saved?.likedSongs?.firstOrNull()?.artworkUrl),
                        recentCover = vm.repo.resolveUrl(feed?.recentlyPlayed?.firstOrNull()?.artworkUrl),
                        playlistCover = vm.repo.resolveUrl(saved?.playlists?.firstNotNullOfOrNull { it.coverImageUrl }),
                        onLiked = nav::liked,
                        onDownloads = nav::downloads,
                        onRecent = { nav.collection(CollectionKind.RECENT) },
                        onPlaylists = { nav.collection(CollectionKind.PLAYLISTS) }
                    )
                }

                if (data.dailyMixes.isNotEmpty()) {
                    item {
                        SectionHeader(
                            "Made for you",
                            subtitle = "Daily mixes built from what you play",
                            onAction = { nav.collection(CollectionKind.MIXES) }
                        )
                    }
                    item {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(data.dailyMixes.distinctBy { it.id }, key = { it.id }) { mix ->
                                PlayableCover(
                                    title = mix.name,
                                    subtitle = mix.description ?: songCount(mix.trackCount),
                                    coverUrl = vm.repo.resolveUrl(mix.coverImageUrl ?: mix.tracks?.firstOrNull()?.artworkUrl),
                                    coverKey = CoverTransition.mix(mix.id),
                                    onOpen = { nav.mix(mix.id) },
                                    onPlay = { vm.playMix(mix) },
                                    modifier = Modifier.size(width = 252.dp, height = 296.dp)
                                )
                            }
                        }
                    }
                }

                val recentlyPlayed = feed?.recentlyPlayed.orEmpty()
                if (recentlyPlayed.isNotEmpty()) {
                    trackRow(
                        title = "Jump back in",
                        tracks = recentlyPlayed,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(recentlyPlayed, index) },
                        onSeeAll = { nav.collection(CollectionKind.RECENT) }
                    )
                }

                if (recommended.isNotEmpty()) {
                    item { SectionHeader("Recommended for you", subtitle = "Based on your listening") }
                    item {
                        SongPages(
                            tracks = recommended,
                            currentTrackId = playback.currentTrack?.id,
                            isPlaying = playback.isPlaying,
                            likedIds = liked,
                            chrome = chrome,
                            resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                            onPlay = { index -> vm.play(recommended, index) },
                            onToggleLike = { vm.toggleLike(it) },
                            onMore = { actionTrack = it }
                        )
                    }
                }

                if (data.genres.isNotEmpty()) {
                    item { SectionHeader("Categories", onAction = { nav.collection(CollectionKind.GENRES) }) }
                    item {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(data.genres.distinctBy { it.name }, key = { it.name }) { genre ->
                                GenreTile(
                                    genre = genre,
                                    coverUrl = vm.repo.resolveUrl(genre.covers.firstOrNull()),
                                    onClick = { nav.genre(genre.name) },
                                    modifier = Modifier.size(width = 168.dp, height = 124.dp)
                                )
                            }
                        }
                    }
                }

                val newReleases = feed?.newReleases.orEmpty().ifEmpty { data.albums }.distinctBy { it.id }
                newReleases.firstOrNull()?.let { newest ->
                    item { SectionHeader("New releases", onAction = { nav.collection(CollectionKind.NEW_RELEASES) }) }
                    item {
                        PlayableCover(
                            title = newest.title,
                            subtitle = listOfNotNull(newest.artist?.name, newest.year).joinToString(" · "),
                            coverUrl = vm.repo.resolveUrl(newest.coverImageUrl),
                            coverKey = CoverTransition.album(newest.id),
                            onOpen = { nav.album(newest.id) },
                            onPlay = { vm.playAlbum(newest) },
                            modifier = Modifier.padding(horizontal = 16.dp).fillMaxWidth().height(224.dp)
                        )
                    }
                    if (newReleases.size > 1) {
                        item {
                            LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
                                items(newReleases.drop(1), key = { it.id }) { album ->
                                    MediaCard(
                                        title = album.title,
                                        subtitle = album.artist?.name,
                                        imageUrl = vm.repo.resolveUrl(album.coverImageUrl),
                                        onClick = { nav.album(album.id) },
                                        coverKey = CoverTransition.album(album.id)
                                    )
                                }
                            }
                        }
                    }
                }

                val followedAlbums = feed?.followedAlbums.orEmpty()
                if (followedAlbums.isNotEmpty()) {
                    albumRow(
                        title = "From artists you follow",
                        albums = followedAlbums,
                        resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                        onOpen = { nav.album(it.id) }
                    )
                }

                val topArtists = feed?.topArtists.orEmpty().ifEmpty { data.artists }
                if (topArtists.isNotEmpty()) {
                    artistRow(
                        title = "Your top artists",
                        artists = topArtists,
                        resolveArtwork = { vm.repo.resolveUrl(it.imageUrl) },
                        onOpen = { nav.artist(it.id) },
                        onSeeAll = { nav.collection(CollectionKind.ARTISTS) }
                    )
                }

                val discover = feed?.discoverAlbums.orEmpty()
                if (discover.isNotEmpty()) {
                    albumRow(
                        title = "Discover",
                        subtitle = "Albums in genres you like",
                        albums = discover,
                        resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                        onOpen = { nav.album(it.id) }
                    )
                }

                val recommendedArtists = feed?.recommendedArtists.orEmpty()
                if (recommendedArtists.isNotEmpty()) {
                    artistRow(
                        title = "Artists you might like",
                        artists = recommendedArtists,
                        resolveArtwork = { vm.repo.resolveUrl(it.imageUrl) },
                        onOpen = { nav.artist(it.id) }
                    )
                }

                if (data.playlists.isNotEmpty()) {
                    playlistRow(
                        title = "Featured playlists",
                        playlists = data.playlists,
                        resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                        onOpen = { nav.playlist(it.id) },
                        onSeeAll = { nav.collection(CollectionKind.PLAYLISTS) }
                    )
                }
            }
            }
        }
    }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

private fun greeting(): String = when (Calendar.getInstance().get(Calendar.HOUR_OF_DAY)) {
    in 5..11 -> "Good morning"
    in 12..17 -> "Good afternoon"
    in 18..21 -> "Good evening"
    else -> "Late night listening"
}

@Composable
private fun ContinueListeningCard(
    track: Track,
    coverUrl: String?,
    remaining: Int,
    onResume: () -> Unit
) {
    Row(
        modifier = Modifier
            .padding(horizontal = 16.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(SurfaceVariant)
            .clickable(onClick = onResume)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Artwork(url = coverUrl, contentDescription = track.title, modifier = Modifier.size(56.dp), shape = RoundedCornerShape(10.dp))
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text("Continue listening", style = MaterialTheme.typography.labelMedium, color = Primary)
            Text(track.title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                "${track.artistLine} · $remaining in queue",
                style = MaterialTheme.typography.bodySmall,
                color = OnSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        PlayPauseButton(isPlaying = false, onClick = onResume, size = 44.dp)
    }
}

@Composable
private fun QuickAccessGrid(
    likedCover: String?,
    recentCover: String?,
    playlistCover: String?,
    onLiked: () -> Unit,
    onDownloads: () -> Unit,
    onRecent: () -> Unit,
    onPlaylists: () -> Unit
) {
    val tiles: List<@Composable RowScope.() -> Unit> = listOf(
        { QuickTile("Liked Songs", Icons.Default.Favorite, likedCover, Modifier.weight(1f), onLiked) },
        { QuickTile("Downloads", Icons.Default.Download, null, Modifier.weight(1f), onDownloads) },
        { QuickTile("Recent", Icons.Default.History, recentCover, Modifier.weight(1f), onRecent) },
        { QuickTile("Playlists", Icons.Default.QueueMusic, playlistCover, Modifier.weight(1f), onPlaylists) }
    )
    // Two by two on a phone, one line where there is the width for it.
    val perRow = if (LocalConfiguration.current.screenWidthDp >= 600) 4 else 2
    Column(
        modifier = Modifier.padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        tiles.chunked(perRow).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { row.forEach { it() } }
        }
    }
}

/** A shortcut. Its icon sits on the newest cover inside, once there is one. */
@Composable
private fun QuickTile(
    label: String,
    icon: ImageVector,
    coverUrl: String?,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val interaction = remember { MutableInteractionSource() }
    Row(
        modifier = modifier
            .pressScale(interaction, 0.965f)
            .clip(RoundedCornerShape(16.dp))
            .background(SurfaceVariant)
            .clickable(interaction, indication = null, role = Role.Button, onClick = onClick)
            .height(60.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(60.dp).background(Primary.copy(alpha = 0.16f)), contentAlignment = Alignment.Center) {
            if (coverUrl != null) {
                Artwork(coverUrl, contentDescription = null, shape = RectangleShape, modifier = Modifier.fillMaxSize())
                Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.42f)))
            }
            Icon(
                icon,
                contentDescription = null,
                tint = if (coverUrl != null) Color.White else Primary,
                modifier = Modifier.size(24.dp)
            )
        }
        Text(
            label,
            style = MaterialTheme.typography.titleSmall,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 12.dp)
        )
    }
}

/**
 * Home opens on one record, edge to edge, with the greeting laid over it. The
 * page behind picks up that cover's colours and settles to near-black below.
 */
@Composable
private fun HomeHero(
    greeting: String,
    avatarUrl: String?,
    onProfile: () -> Unit,
    album: Album?,
    coverUrl: String?,
    listState: LazyListState,
    onOpen: (Album) -> Unit,
    onPlay: (Album) -> Unit
) {
    if (album == null) {
        RootHeader(greeting, avatarUrl, onProfile)
        return
    }
    val palette = rememberArtPalette(coverUrl) ?: LocalArtPalette.current
    val height = heroArtHeight(LocalConfiguration.current)
    val source = rememberCoverSource(CoverTransition.album(album.id), album.title, coverUrl, 0.dp) { onOpen(album) }
    ArtTheme(palette) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(height)
                .clickable(onClickLabel = "Open ${album.title}", onClick = source.open)
        ) {
            MeltingArtwork(
                url = coverUrl,
                palette = palette,
                topShade = 0.72f,
                modifier = source.modifier.fillMaxSize().graphicsLayer {
                    if (listState.firstVisibleItemIndex == 0) {
                        translationY = listState.firstVisibleItemScrollOffset * 0.35f
                    }
                }
            )
            RootHeader(greeting, avatarUrl, onProfile)
            Row(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth()
                    .padding(start = 16.dp, end = 16.dp, bottom = 4.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Featured", style = MaterialTheme.typography.labelLarge, color = palette.accent)
                    Text(
                        album.title,
                        style = MaterialTheme.typography.displayMedium,
                        color = Color.White,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        album.heroArtistLine() ?: album.artist?.name.orEmpty(),
                        style = MaterialTheme.typography.bodyLarge,
                        color = Color.White.copy(alpha = 0.82f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(Modifier.width(12.dp))
                GlassButton({ onPlay(album) }, "Play ${album.title}", size = 60.dp, filled = true) {
                    Icon(
                        Icons.Rounded.PlayArrow,
                        contentDescription = "Play ${album.title}",
                        tint = palette.onAccent,
                        modifier = Modifier.size(34.dp)
                    )
                }
            }
        }
    }
}

// -- reusable carousels ------------------------------------------------------

internal fun androidx.compose.foundation.lazy.LazyListScope.albumGrid(
    title: String,
    albums: List<Album>,
    resolveArtwork: (Album) -> String?,
    onOpen: (Album) -> Unit,
    onSeeAll: (() -> Unit)? = null,
    maxItems: Int = 8
) {
    if (albums.isEmpty()) return
    if (title.isNotBlank()) {
        item { SectionHeader(title, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    }
    val shown = albums.take(maxItems)
    shown.chunked(2).forEachIndexed { rowIndex, row ->
        item(key = "album-grid-$title-$rowIndex") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                row.forEach { album ->
                    GridCover(
                        title = album.title,
                        subtitle = listOfNotNull(album.year, album.albumType?.takeIf { it != "ALBUM" }?.lowercase()?.replaceFirstChar { it.uppercase() }).joinToString(" · ").ifBlank { album.artist?.name },
                        imageUrl = resolveArtwork(album),
                        onClick = { onOpen(album) },
                        coverKey = CoverTransition.album(album.id),
                        modifier = Modifier.weight(1f)
                    )
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.artistGrid(
    title: String,
    artists: List<Artist>,
    resolveArtwork: (Artist) -> String?,
    onOpen: (Artist) -> Unit,
    onSeeAll: (() -> Unit)? = null,
    maxItems: Int = 9
) {
    if (artists.isEmpty()) return
    if (title.isNotBlank()) {
        item { SectionHeader(title, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    }
    val shown = artists.take(maxItems)
    shown.chunked(3).forEachIndexed { rowIndex, row ->
        item(key = "artist-grid-$title-$rowIndex") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                row.forEach { artist ->
                    GridCover(
                        title = artist.name,
                        subtitle = artist.count?.tracks?.let { "$it tracks" },
                        imageUrl = resolveArtwork(artist),
                        circular = true,
                        icon = Icons.Default.Person,
                        onClick = { onOpen(artist) },
                        coverKey = CoverTransition.artist(artist.id),
                        modifier = Modifier.weight(1f)
                    )
                }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.albumRow(
    title: String,
    albums: List<Album>,
    resolveArtwork: (Album) -> String?,
    onOpen: (Album) -> Unit,
    subtitle: String? = null,
    onSeeAll: (() -> Unit)? = null
) {
    item { SectionHeader(title, subtitle = subtitle, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    item {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            items(albums.distinctBy { it.id }, key = { it.id }) { album ->
                MediaCard(
                    title = album.title,
                    subtitle = album.artist?.name,
                    imageUrl = resolveArtwork(album),
                    onClick = { onOpen(album) },
                    coverKey = CoverTransition.album(album.id)
                )
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.artistRow(
    title: String,
    artists: List<Artist>,
    resolveArtwork: (Artist) -> String?,
    onOpen: (Artist) -> Unit,
    onSeeAll: (() -> Unit)? = null
) {
    item { SectionHeader(title, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    item {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            items(artists.distinctBy { it.id }, key = { it.id }) { artist ->
                MediaCard(
                    title = artist.name,
                    subtitle = artist.count?.tracks?.let { "$it tracks" } ?: "Artist",
                    imageUrl = resolveArtwork(artist),
                    circular = true,
                    icon = Icons.Default.Person,
                    onClick = { onOpen(artist) },
                    coverKey = CoverTransition.artist(artist.id)
                )
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.playlistRow(
    title: String,
    playlists: List<Playlist>,
    resolveArtwork: (Playlist) -> String?,
    onOpen: (Playlist) -> Unit,
    onSeeAll: (() -> Unit)? = null
) {
    item { SectionHeader(title, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    item {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            items(playlists.distinctBy { it.id }, key = { it.id }) { playlist ->
                MediaCard(
                    title = playlist.name,
                    subtitle = "${playlist.trackCount} tracks",
                    imageUrl = resolveArtwork(playlist),
                    icon = Icons.Default.QueueMusic,
                    onClick = { onOpen(playlist) },
                    coverKey = CoverTransition.playlist(playlist.id)
                )
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.mixRow(
    title: String,
    mixes: List<DailyMix>,
    resolveArtwork: (DailyMix) -> String?,
    onOpen: (DailyMix) -> Unit,
    onPlay: (DailyMix) -> Unit,
    subtitle: String? = null,
    onSeeAll: (() -> Unit)? = null
) {
    item { SectionHeader(title, subtitle = subtitle, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    item {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            items(mixes.distinctBy { it.id }, key = { it.id }) { mix ->
                MediaCard(
                    title = mix.name,
                    subtitle = mix.description ?: "${mix.trackCount} tracks",
                    imageUrl = resolveArtwork(mix),
                    width = 164.dp,
                    onClick = { onOpen(mix) },
                    coverKey = CoverTransition.mix(mix.id),
                    onPlay = { onPlay(mix) }
                )
            }
        }
    }
}

internal fun androidx.compose.foundation.lazy.LazyListScope.trackRow(
    title: String,
    tracks: List<Track>,
    resolveArtwork: (Track) -> String?,
    onPlay: (Int) -> Unit,
    onSeeAll: (() -> Unit)? = null
) {
    item { SectionHeader(title, actionLabel = onSeeAll?.let { "View all" }, onAction = onSeeAll) }
    item {
        LazyRow(contentPadding = PaddingValues(horizontal = 10.dp)) {
            items(tracks.size, key = { "${it}_${tracks[it].id}" }) { index ->
                val track = tracks[index]
                MediaCard(
                    title = track.title,
                    subtitle = track.artistLine,
                    imageUrl = resolveArtwork(track),
                    width = 132.dp,
                    onClick = { onPlay(index) }
                )
            }
        }
    }
}
