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
import androidx.compose.ui.graphics.Brush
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
            val chrome = rememberTrackListChrome(vm, recommended.take(8))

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
                        onPlay = { vm.play(it.tracks.orEmpty(), contextId = MusicyLibrary.albumId(it.id)) }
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
                    QuickAccessGrid(
                        onLiked = nav::liked,
                        onDownloads = nav::downloads,
                        onRecent = { nav.collection(CollectionKind.RECENT) },
                        onPlaylists = { nav.collection(CollectionKind.PLAYLISTS) }
                    )
                }

                if (data.dailyMixes.isNotEmpty()) {
                    mixRow(
                        title = "Made for you",
                        subtitle = "Daily mixes built from what you play",
                        mixes = data.dailyMixes,
                        resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl ?: it.tracks?.firstOrNull()?.artworkUrl) },
                        onOpen = { nav.mix(it.id) },
                        onPlay = { vm.playMix(it) },
                        onSeeAll = { nav.collection(CollectionKind.MIXES) }
                    )
                }

                if (recommended.isNotEmpty()) {
                    item { SectionHeader("Recommended for you", subtitle = "Based on your listening") }
                    trackItems(
                        tracks = recommended.take(8),
                        likedIds = liked,
                        chrome = chrome,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(recommended.take(8), index) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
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

                val newReleases = feed?.newReleases.orEmpty().ifEmpty { data.albums }
                if (newReleases.isNotEmpty()) {
                    albumGrid(
                        title = "New releases",
                        albums = newReleases,
                        resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                        onOpen = { nav.album(it.id) },
                        onSeeAll = { nav.collection(CollectionKind.NEW_RELEASES) },
                        maxItems = 6
                    )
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

                if (data.genres.isNotEmpty()) {
                    item {
                        SectionHeader(
                            "Browse categories",
                            actionLabel = "All",
                            onAction = { nav.collection(CollectionKind.GENRES) }
                        )
                    }
                    item {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(data.genres.distinctBy { it.name }, key = { it.name }) { genre ->
                                CategoryTile(
                                    name = genre.name,
                                    count = genre.count,
                                    onClick = { nav.genre(genre.name) }
                                )
                            }
                        }
                    }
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
    onLiked: () -> Unit,
    onDownloads: () -> Unit,
    onRecent: () -> Unit,
    onPlaylists: () -> Unit
) {
    Column(
        modifier = Modifier.padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickTile("Liked Songs", Icons.Default.Favorite, Modifier.weight(1f), onLiked)
            QuickTile("Downloads", Icons.Default.Download, Modifier.weight(1f), onDownloads)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickTile("Recent", Icons.Default.History, Modifier.weight(1f), onRecent)
            QuickTile("Playlists", Icons.Default.QueueMusic, Modifier.weight(1f), onPlaylists)
        }
    }
}

@Composable
private fun QuickTile(label: String, icon: ImageVector, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(SurfaceVariant)
            .clickable(onClick = onClick)
            .heightIn(min = 54.dp)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = Primary, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(12.dp))
        Text(
            label,
            style = MaterialTheme.typography.titleSmall,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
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

@Composable
private fun CategoryTile(name: String, count: Int, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .size(width = 150.dp, height = 84.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(Brush.linearGradient(categoryColors(name)))
            .clickable(onClick = onClick)
            .padding(12.dp)
    ) {
        Column(modifier = Modifier.align(Alignment.BottomStart)) {
            Text(
                name,
                style = MaterialTheme.typography.titleSmall,
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                "$count tracks",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.8f)
            )
        }
    }
}

/** Genres get a stable colour from their name, so the grid looks intentional. */
internal fun categoryColors(name: String): List<Color> {
    // Picked by hand: every one of these stays rich with white text on it.
    val hues = listOf(258f, 282f, 312f, 338f, 6f, 22f, 172f, 196f, 212f, 232f)
    val hue = hues[(name.lowercase().hashCode().toLong() and 0xFFFFFFFFL).mod(hues.size)]
    return listOf(Color.hsl(hue, 0.48f, 0.36f), Color.hsl((hue + 24f) % 360f, 0.52f, 0.2f))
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
