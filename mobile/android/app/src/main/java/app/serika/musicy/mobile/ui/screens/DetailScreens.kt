package app.serika.musicy.mobile.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.ui.topSafePadding
import app.serika.musicy.mobile.ui.topSafeInsets
import app.serika.musicy.mobile.data.model.Album
import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.data.model.DailyMix
import app.serika.musicy.mobile.data.model.Genre
import app.serika.musicy.mobile.data.model.Playlist
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.MusicyLibrary
import app.serika.musicy.mobile.ui.CollectionKind
import app.serika.musicy.mobile.ui.Nav
import app.serika.musicy.mobile.ui.components.*
import app.serika.musicy.mobile.ui.theme.ArtTheme
import app.serika.musicy.mobile.ui.theme.OnSurfaceVariant
import app.serika.musicy.mobile.ui.theme.Primary
import app.serika.musicy.mobile.ui.viewmodel.Async
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import app.serika.musicy.mobile.ui.viewmodel.friendlyMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Loads a value once per [key]. What was saved last time shows immediately and
 * is replaced when the fresh copy arrives, so revisiting a page never waits.
 */
@Composable
fun <T> loadAsync(key: Any?, loader: suspend () -> T): State<Async<T>> = produceState<Async<T>>(
    initialValue = Async.Loading,
    key1 = key
) {
    value = Async.Loading
    val repo = app.serika.musicy.mobile.data.MusicyRepository.current
    val saved = repo?.let { withContext(Dispatchers.IO) { it.saved(loader) } }
    if (saved != null) value = Async.Success(saved)
    runCatching { withContext(Dispatchers.IO) { loader() } }.fold(
        onSuccess = { value = Async.Success(it) },
        onFailure = {
            if (it is kotlinx.coroutines.CancellationException) throw it
            if (saved == null) value = Async.Failure(it.friendlyMessage())
        }
    )
}

private fun <T> Async<T>.orPreview(key: String, make: (CoverHandoff) -> T): Async<T> =
    if (this is Async.Loading) CoverTransition.preview(key)?.let { Async.Success(make(it)) } ?: this else this

/** Saves a whole collection offline: fills in once every track is on the phone. */
@Composable
internal fun DownloadAllButton(vm: MusicyViewModel, tracks: List<Track>) {
    if (tracks.isEmpty()) return
    val palette = LocalArtPalette.current
    val downloadedIds by vm.downloadedIds.collectAsState()
    val downloadingIds by vm.downloadingIds.collectAsState()
    val ids = tracks.map { it.id }
    val busy = ids.any { it in downloadingIds }
    val allDone = ids.all { it in downloadedIds }
    GlassButton(
        onClick = { vm.downloadAll(tracks) },
        label = if (allDone) "Downloaded" else "Download all",
        enabled = !busy && !allDone,
        filled = allDone
    ) {
        when {
            busy -> CircularProgressIndicator(
                modifier = Modifier.size(20.dp),
                strokeWidth = 2.dp,
                color = palette.accent
            )
            allDone -> Icon(Icons.Rounded.Check, contentDescription = "Downloaded", tint = palette.onAccent)
            else -> Icon(Icons.Rounded.ArrowDownward, contentDescription = "Download all", tint = palette.accent)
        }
    }
}

@Composable
private fun QueueAllButton(vm: MusicyViewModel, tracks: List<Track>) {
    if (tracks.isEmpty()) return
    GlassButton(
        onClick = {
            vm.player.addToQueue(tracks)
            vm.showToast("Added ${tracks.size} to the queue")
        },
        label = "Add all to queue"
    ) {
        Icon(Icons.Rounded.Add, contentDescription = "Add all to queue", tint = LocalArtPalette.current.accent)
    }
}

/**
 * A page that wears its cover art. The colours come from [artworkUrl], and the
 * floating controls outside the page are told to match.
 */
@Composable
internal fun ArtPage(
    title: String,
    artworkUrl: String?,
    scrolled: Boolean,
    fallback: ArtPalette = ArtPalette.Default,
    onMore: (() -> Unit)? = null,
    content: @Composable (PaddingValues) -> Unit
) {
    val palette = rememberArtPalette(artworkUrl) ?: fallback
    PageChrome(palette, onMore)
    ArtTheme(palette) {
        Box(
            Modifier
                .fillMaxSize()
                .paletteBackground(palette)
        ) {
            content(PaddingValues(bottom = LocalChromeInset.current))
            AnimatedVisibility(visible = scrolled, enter = fadeIn(), exit = fadeOut()) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleMedium,
                    color = Color.White,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.verticalGradient(
                                0f to palette.background,
                                0.7f to palette.background.copy(alpha = 0.92f),
                                1f to palette.background.copy(alpha = 0f)
                            )
                        )
                        .topSafePadding()
                        .padding(start = 32.dp, end = 32.dp, top = 8.dp, bottom = 24.dp)
                )
            }
        }
    }
}

/** Plain pages without cover art. Back lives in the floating controls. */
@Composable
private fun DetailScaffold(
    titleWhenScrolled: String,
    nav: Nav,
    scrolled: Boolean = false,
    actions: @Composable RowScope.() -> Unit = {},
    content: @Composable (PaddingValues) -> Unit
) {
    val top = topSafeInsets.asPaddingValues().calculateTopPadding()
    val page = LocalArtPalette.current.background
    Box(Modifier.fillMaxSize()) {
        content(PaddingValues(top = top + 6.dp, bottom = LocalChromeInset.current))
        AnimatedVisibility(visible = scrolled, enter = fadeIn(), exit = fadeOut()) {
            Text(
                titleWhenScrolled,
                style = MaterialTheme.typography.titleMedium,
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Brush.verticalGradient(0f to page, 0.7f to page.copy(alpha = 0.92f), 1f to page.copy(alpha = 0f)))
                    .topSafePadding()
                    .padding(start = 56.dp, end = 56.dp, top = 8.dp, bottom = 24.dp)
            )
        }
        Row(Modifier.align(Alignment.TopEnd).topSafePadding().padding(end = 8.dp), content = actions)
    }
}

@Composable
private fun rememberHeroScrolled(state: LazyListState): Boolean {
    return remember {
        androidx.compose.runtime.derivedStateOf {
            state.firstVisibleItemIndex > 0 || state.firstVisibleItemScrollOffset > 140
        }
    }.value
}

/** On an art page the small title takes over once the big one has left. */
@Composable
internal fun rememberTitleGone(state: LazyListState): Boolean {
    val screen = androidx.compose.ui.platform.LocalConfiguration.current
    val density = androidx.compose.ui.platform.LocalDensity.current
    val threshold = with(density) { (heroArtHeight(screen) - 90.dp).toPx() }
    return remember(threshold) {
        androidx.compose.runtime.derivedStateOf {
            state.firstVisibleItemIndex > 0 || state.firstVisibleItemScrollOffset > threshold
        }
    }.value
}

// ---------------------------------------------------------------------------
// Album
// ---------------------------------------------------------------------------

@Composable
fun AlbumScreen(vm: MusicyViewModel, nav: Nav, albumId: String) {
    val loadedAlbum by loadAsync(albumId) { vm.repo.album(albumId) }
    val coverKey = CoverTransition.album(albumId)
    // Opened from a cover: show that cover and title at once, songs when they come.
    val album = loadedAlbum.orPreview(coverKey) { Album(id = albumId, title = it.title, coverImageUrl = it.imageUrl) }
    val filling = loadedAlbum is Async.Loading
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val listState = rememberLazyListState()
    val scrolled = rememberTitleGone(listState)

    // The album endpoint leaves the artist's picture out; it is fetched alongside
    // and simply fades in, so it never holds the page up.
    val artistId = album.valueOrNull?.artist?.id
    val heroArtist by loadAsync("hero-artist-$artistId") {
        artistId?.takeIf { it.isNotBlank() }?.let { vm.repo.artist(it) }
    }
    var showMore by remember { mutableStateOf(false) }

    ArtPage(
        title = album.valueOrNull?.title ?: "Album",
        artworkUrl = vm.repo.resolveUrl(album.valueOrNull?.coverImageUrl),
        scrolled = scrolled,
        onMore = { showMore = true }
    ) { padding ->
        when (val state = album) {
            is Async.Loading -> DetailSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                val data: Album = state.value
                val tracks = data.tracks.orEmpty()
                val contextId = MusicyLibrary.albumId(data.id)
                val chrome = rememberTrackListChrome(vm, tracks)
                // A compilation credits one album artist but holds many
                // performers — the hero credits the actual track artists.
                val performerCounts = tracks.mapNotNull { it.artist }
                    .groupingBy { it.id }
                    .eachCount()
                    .entries
                    .sortedByDescending { it.value }
                val performerNames = tracks.mapNotNull { it.artist }
                    .associate { it.id to it.name }
                val heroSubtitle = when (performerCounts.size) {
                    0 -> data.artist?.name.orEmpty()
                    1 -> performerNames[performerCounts.first().key].orEmpty()
                    else -> performerCounts.take(3)
                        .mapNotNull { performerNames[it.key] }
                        .joinToString(", ") + " +${performerCounts.size - 3} more"
                }
                // "Go to artist" only makes sense when the album really is one
                // performer's work.
                val singlePerformer = performerCounts.singleOrNull()
                    ?.let { performerNames[it.key] }
                    ?: data.artist?.takeIf { performerCounts.isEmpty() }?.name
                LazyColumn(state = listState, contentPadding = padding) {
                    item {
                        ImmersiveHero(
                            title = data.title,
                            artworkUrl = vm.repo.resolveUrl(data.coverImageUrl),
                            listState = listState,
                            coverKey = coverKey,
                            tags = listOfNotNull(
                                data.albumType?.takeIf { it.isNotBlank() }?.let(::albumTypeLabel),
                                data.genre?.takeIf { it.isNotBlank() }
                            ),
                            artist = heroSubtitle.takeIf { it.isNotBlank() }?.let { name ->
                                HeroArtist(
                                    name = name,
                                    imageUrl = vm.repo.resolveUrl(
                                        data.artist?.imageUrl ?: heroArtist.valueOrNull?.imageUrl
                                    ),
                                    verified = data.artist?.verified == true && singlePerformer != null,
                                    onClick = data.artist?.id?.let { id -> { nav.artist(id) } }
                                )
                            },
                            meta = listOfNotNull(
                                formatReleaseDate(data.releaseDate),
                                when {
                                    filling -> null
                                    tracks.size == 1 -> "1 track"
                                    else -> "${tracks.size} tracks"
                                },
                                "Lossless".takeIf { tracks.isNotEmpty() && tracks.all { it.isLossless } }
                            ).joinToString(" · "),
                            isPlaying = playback.isPlaying && tracks.any { it.id == playback.currentTrack?.id },
                            onPlay = { playOrToggle(vm, tracks, contextId) },
                            onShuffle = { vm.shuffle(tracks, contextId) },
                            actions = {
                                DownloadAllButton(vm, tracks)
                                QueueAllButton(vm, tracks)
                            }
                        )
                    }
                    if (filling) item { TrackListSkeleton() }
                    if (tracks.isEmpty() && !filling) {
                        item {
                            EmptyState("No tracks here yet", "This album doesn't have any published tracks.")
                        }
                    }
                    trackItems(
                        tracks = tracks,
                        likedIds = liked,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        numbered = true,
                        chrome = chrome,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl ?: data.coverImageUrl) },
                        onPlay = { index -> vm.play(tracks, index, contextId) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }

    val loaded = album.valueOrNull
    if (showMore && loaded != null) {
        CollectionActionsSheet(
            title = loaded.title,
            subtitle = loaded.artist?.name,
            artworkUrl = vm.repo.resolveUrl(loaded.coverImageUrl),
            onDismiss = { showMore = false },
            onShuffle = { vm.shuffle(loaded.tracks.orEmpty(), MusicyLibrary.albumId(loaded.id)) },
            onAddToQueue = {
                vm.player.addToQueue(loaded.tracks.orEmpty())
                vm.showToast("Added to the queue")
            },
            onDownload = { vm.downloadAll(loaded.tracks.orEmpty()) },
            onOpenArtist = loaded.artist?.id?.takeIf { it.isNotBlank() }?.let { id -> { nav.artist(id) } },
            shareUrl = vm.repo.resolveUrl("/albums/${loaded.id}")
        )
    }
    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

/** The big button pauses what it started, and only restarts a different list. */
internal fun playOrToggle(vm: MusicyViewModel, tracks: List<Track>, contextId: String?) {
    val current = vm.playback.value.currentTrack?.id
    when {
        current == null || tracks.none { it.id == current } -> vm.play(tracks, 0, contextId)
        vm.isRemoteControlling -> vm.sendRemoteCommand("toggle")
        else -> vm.player.togglePlayPause()
    }
}

private fun albumTypeLabel(type: String): String =
    if (type.equals("ep", ignoreCase = true)) "EP" else type.lowercase().replaceFirstChar { it.uppercase() }

/** "12 Oct 2022", in the phone's language; just the year when that is all there is. */
private fun formatReleaseDate(raw: String?): String? {
    if (raw.isNullOrBlank()) return null
    return runCatching {
        java.time.LocalDate.parse(raw.take(10)).format(java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy"))
    }.getOrElse { raw.take(4).takeIf { it.length == 4 } }
}

// ---------------------------------------------------------------------------
// Artist
// ---------------------------------------------------------------------------

@Composable
fun ArtistScreen(vm: MusicyViewModel, nav: Nav, artistId: String) {
    val loadedArtist by loadAsync(artistId) { vm.repo.artist(artistId) }
    val coverKey = CoverTransition.artist(artistId)
    // Opened from a cover: show that cover and title at once, songs when they come.
    val artist = loadedArtist.orPreview(coverKey) { Artist(id = artistId, name = it.title, imageUrl = it.imageUrl) }
    val filling = loadedArtist is Async.Loading
    val tracks by loadAsync("tracks-$artistId") { vm.repo.artistTracks(artistId) }
    val albums by loadAsync("albums-$artistId") { vm.repo.artistAlbums(artistId) }
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    var following by remember(artistId) { mutableStateOf<Boolean?>(null) }
    var albumFilter by remember { mutableStateOf("all") }
    var albumSort by remember { mutableStateOf("year") }
    val listState = rememberLazyListState()
    val scrolled = rememberTitleGone(listState)

    LaunchedEffect(artistId, artist) {
        val known = artist.valueOrNull?.isFollowing
        following = known ?: withContext(Dispatchers.IO) { vm.repo.isFollowing(artistId) }
    }

    // Without a picture of their own, an artist is best known by a cover.
    val portrait = vm.repo.resolveUrl(
        artist.valueOrNull?.let { it.imageUrl ?: it.bannerUrl }
            ?: loadedArtist.valueOrNull?.let { known ->
                (known.albums ?: albums.valueOrNull)?.firstNotNullOfOrNull { it.coverImageUrl }
                    ?: known.topTracks?.firstNotNullOfOrNull { it.artworkUrl }
            }
    )

    ArtPage(
        title = artist.valueOrNull?.name ?: "Artist",
        artworkUrl = portrait,
        scrolled = scrolled
    ) { padding ->
        when (val state = artist) {
            is Async.Loading -> DetailSkeleton(circular = true, modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                val data: Artist = state.value
                val allTracks = tracks.valueOrNull.orEmpty()
                val popular = data.topTracks?.takeIf { it.isNotEmpty() } ?: allTracks.take(10)
                val contextId = MusicyLibrary.artistId(data.id)
                val artistAlbums = (data.albums ?: albums.valueOrNull.orEmpty()).let { list ->
                    val filtered = when (albumFilter) {
                        "albums" -> list.filter { !it.looksLikeSingle() }
                        "singles" -> list.filter { it.looksLikeSingle() }
                        else -> list
                    }
                    when (albumSort) {
                        "name" -> filtered.sortedBy { it.title.lowercase() }
                        else -> filtered.sortedByDescending { it.year ?: "0000" }
                    }
                }
                val playQueue = allTracks.ifEmpty { popular }
                val trackCount = data.count?.tracks ?: allTracks.size
                val chrome = rememberTrackListChrome(vm, playQueue)

                LazyColumn(state = listState, contentPadding = padding) {
                    item {
                        ImmersiveHero(
                            title = data.name,
                            artworkUrl = portrait,
                            listState = listState,
                            coverKey = coverKey,
                            meta = listOfNotNull(
                                "Verified artist".takeIf { data.verified == true },
                                data.count?.followers?.let { if (it == 1) "1 follower" else "$it followers" },
                                trackCount.takeIf { it > 0 }?.let(::songCount)
                            ).joinToString(" · "),
                            isPlaying = playback.isPlaying && playQueue.any { it.id == playback.currentTrack?.id },
                            onPlay = { playOrToggle(vm, playQueue, contextId) },
                            onShuffle = { vm.shuffle(playQueue, contextId) },
                            actions = {
                                val isFollowing = following == true
                                GlassButton(
                                    onClick = { vm.setFollowing(data.id, !isFollowing) { following = it } },
                                    label = if (isFollowing) "Unfollow" else "Follow",
                                    filled = isFollowing
                                ) {
                                    val palette = LocalArtPalette.current
                                    Icon(
                                        if (isFollowing) Icons.Rounded.Check else Icons.Rounded.PersonAdd,
                                        contentDescription = if (isFollowing) "Following" else "Follow",
                                        tint = if (isFollowing) palette.onAccent else palette.accent
                                    )
                                }
                                DownloadAllButton(vm, playQueue)
                            }
                        )
                    }

                    item {
                        Row(
                            modifier = Modifier
                                .horizontalScroll(rememberScrollState())
                                .padding(horizontal = 16.dp, vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            MusicyChip("All", albumFilter == "all", { albumFilter = "all" })
                            MusicyChip("Albums", albumFilter == "albums", { albumFilter = "albums" })
                            MusicyChip("Singles", albumFilter == "singles", { albumFilter = "singles" })
                            MusicyChip("Year", albumSort == "year", { albumSort = "year" })
                            MusicyChip("Name", albumSort == "name", { albumSort = "name" })
                            FilledTonalButton(onClick = { vm.shuffle(playQueue, contextId) }) {
                                Icon(Icons.Default.Shuffle, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Radio")
                            }
                        }
                    }

                    if (!data.bio.isNullOrBlank()) {
                        item {
                            Text(
                                data.bio,
                                style = MaterialTheme.typography.bodyMedium,
                                color = OnSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                            )
                        }
                    }

                    if (popular.isNotEmpty()) {
                        item {
                            SectionHeader(
                                "Popular",
                                actionLabel = if (allTracks.size > popular.size || trackCount > popular.size) "View all" else null,
                                onAction = { nav.artistTracks(data.id) }
                            )
                        }
                        trackItems(
                            tracks = popular.take(10),
                            likedIds = liked,
                            currentTrackId = playback.currentTrack?.id,
                            isPlaying = playback.isPlaying,
                            chrome = chrome,
                            resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                            onPlay = { index -> vm.play(playQueue.ifEmpty { popular }, index, contextId) },
                            onToggleLike = { vm.toggleLike(it) },
                            onMore = { actionTrack = it }
                        )
                    } else if (tracks is Async.Loading) {
                        item { SectionHeader("Popular") }
                        item { ListSkeleton() }
                    }

                    if (artistAlbums.isNotEmpty()) {
                        albumGrid(
                            title = "Albums",
                            albums = artistAlbums,
                            resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                            onOpen = { nav.album(it.id) },
                            onSeeAll = if (artistAlbums.size > 8) ({ nav.artistAlbums(data.id) }) else null,
                            maxItems = 8
                        )
                    }

                    data.members?.takeIf { it.isNotEmpty() }?.let { members ->
                        artistRow(
                            title = "Members",
                            artists = members,
                            resolveArtwork = { vm.repo.resolveUrl(it.imageUrl) },
                            onOpen = { nav.artist(it.id) }
                        )
                    }

                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

@Composable
fun ArtistTracksScreen(vm: MusicyViewModel, nav: Nav, artistId: String) {
    val artist by loadAsync("name-$artistId") { vm.repo.artist(artistId) }
    val tracks by loadAsync("all-tracks-$artistId") { vm.repo.artistTracks(artistId) }
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val name = artist.valueOrNull?.name ?: "Artist"
    val list = tracks.valueOrNull.orEmpty()
    val chrome = rememberTrackListChrome(vm, list)
    val contextId = MusicyLibrary.artistId(artistId)
    val listState = rememberLazyListState()
    val scrolled = rememberHeroScrolled(listState)

    DetailScaffold(
        titleWhenScrolled = name,
        nav = nav,
        scrolled = scrolled,
        actions = {
            if (list.isNotEmpty()) {
                IconButton(onClick = { vm.shuffle(list, contextId) }) {
                    Icon(Icons.Default.Shuffle, contentDescription = "Shuffle")
                }
            }
        }
    ) { padding ->
        when (val state = tracks) {
            is Async.Loading -> ListSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                LazyColumn(state = listState, contentPadding = padding) {
                    item {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(name, style = MaterialTheme.typography.displayMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("All songs · ${list.size} tracks", style = MaterialTheme.typography.bodySmall, color = OnSurfaceVariant)
                            }
                            DownloadAllButton(vm, list)
                            Spacer(Modifier.width(8.dp))
                            FilledTonalButton(onClick = { vm.play(list, 0, contextId) }) {
                                Icon(Icons.Default.QueueMusic, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Play")
                            }
                        }
                    }
                    if (list.isEmpty()) {
                        item { EmptyState("No songs yet", "Nothing published for this artist.") }
                    }
                    trackItems(
                        tracks = list,
                        likedIds = liked,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        numbered = true,
                        chrome = chrome,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(list, index, contextId) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

@Composable
fun ArtistAlbumsScreen(vm: MusicyViewModel, nav: Nav, artistId: String) {
    val artist by loadAsync("albums-name-$artistId") { vm.repo.artist(artistId) }
    val albums by loadAsync("all-albums-$artistId") {
        val fromArtist = vm.repo.artist(artistId).albums
        if (!fromArtist.isNullOrEmpty()) fromArtist else vm.repo.artistAlbums(artistId)
    }
    val name = artist.valueOrNull?.name ?: "Artist"
    val list = albums.valueOrNull.orEmpty()
    val gridState = rememberLazyGridState()
    val scrolled = remember {
        androidx.compose.runtime.derivedStateOf {
            gridState.firstVisibleItemIndex > 0 || gridState.firstVisibleItemScrollOffset > 80
        }
    }.value

    DetailScaffold(titleWhenScrolled = name, nav = nav, scrolled = scrolled) { padding ->
        when (val state = albums) {
            is Async.Loading -> ListSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    state = gridState,
                    contentPadding = padding,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    item(span = { GridItemSpan(2) }) {
                        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                            Text(name, style = MaterialTheme.typography.displayMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                "${list.size} albums",
                                style = MaterialTheme.typography.bodySmall,
                                color = OnSurfaceVariant
                            )
                        }
                    }
                    items(list.distinctBy { it.id }, key = { it.id }) { album ->
                        GridCover(
                            title = album.title,
                            subtitle = listOfNotNull(album.year, "${album.trackCount} tracks").joinToString(" · "),
                            imageUrl = vm.repo.resolveUrl(album.coverImageUrl),
                            onClick = { nav.album(album.id) },
                            coverKey = CoverTransition.album(album.id)
                        )
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Playlist
// ---------------------------------------------------------------------------

@Composable
fun PlaylistScreen(vm: MusicyViewModel, nav: Nav, playlistId: String) {
    var reloadKey by remember(playlistId) { mutableIntStateOf(0) }
    val loadedPlaylist by loadAsync("$playlistId-$reloadKey") { vm.repo.playlist(playlistId) }
    val coverKey = CoverTransition.playlist(playlistId)
    // Opened from a cover: show that cover and title at once, songs when they come.
    val playlist = loadedPlaylist.orPreview(coverKey) { Playlist(id = playlistId, name = it.title, coverImageUrl = it.imageUrl) }
    val filling = loadedPlaylist is Async.Loading
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val listState = rememberLazyListState()
    val scrolled = rememberTitleGone(listState)

    ArtPage(
        title = playlist.valueOrNull?.name ?: "Playlist",
        artworkUrl = vm.repo.resolveUrl(
            playlist.valueOrNull?.let { it.coverImageUrl ?: it.trackList().firstOrNull()?.artworkUrl }
        ),
        scrolled = scrolled
    ) { padding ->
        when (val state = playlist) {
            is Async.Loading -> DetailSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                val data: Playlist = state.value
                val tracks = data.trackList()
                val contextId = MusicyLibrary.playlistId(data.id)
                val chrome = rememberTrackListChrome(vm, tracks)
                LazyColumn(state = listState, contentPadding = padding) {
                    item {
                        ImmersiveHero(
                            title = data.name,
                            subtitle = data.description ?: data.owner?.label?.let { "By $it" } ?: "Playlist",
                            meta = "${tracks.size} tracks",
                            artworkUrl = vm.repo.resolveUrl(data.coverImageUrl ?: tracks.firstOrNull()?.artworkUrl),
                            listState = listState,
                            coverKey = coverKey,
                            isPlaying = playback.isPlaying && tracks.any { it.id == playback.currentTrack?.id },
                            onPlay = { playOrToggle(vm, tracks, contextId) },
                            onShuffle = { vm.shuffle(tracks, contextId) },
                            actions = {
                                DownloadAllButton(vm, tracks)
                                QueueAllButton(vm, tracks)
                            }
                        )
                    }
                    if (filling) item { TrackListSkeleton() }
                    if (tracks.isEmpty() && !filling) {
                        item {
                            EmptyState(
                                "This playlist is empty",
                                "Add songs from anywhere using the ⋮ menu.",
                                icon = Icons.Default.QueueMusic
                            )
                        }
                    }
                    trackItems(
                        tracks = tracks,
                        likedIds = liked,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        chrome = chrome,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(tracks, index, contextId) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }

    TrackActionsHost(
        vm = vm,
        nav = nav,
        selected = actionTrack,
        onDismiss = { actionTrack = null },
        onRemoveFromPlaylist = { track ->
            vm.removeFromPlaylist(playlistId, track.id) { reloadKey++ }
        }
    )
}

// ---------------------------------------------------------------------------
// Daily mix
// ---------------------------------------------------------------------------

@Composable
fun DailyMixScreen(vm: MusicyViewModel, nav: Nav, mixId: String) {
    val loadedMix by loadAsync(mixId) { vm.repo.dailyMix(mixId) }
    val coverKey = CoverTransition.mix(mixId)
    // Opened from a cover: show that cover and title at once, songs when they come.
    val mix = loadedMix.orPreview(coverKey) { DailyMix(id = mixId, name = it.title, coverImageUrl = it.imageUrl) }
    val filling = loadedMix is Async.Loading
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val listState = rememberLazyListState()
    val scrolled = rememberTitleGone(listState)

    ArtPage(
        title = mix.valueOrNull?.name ?: "Daily Mix",
        artworkUrl = vm.repo.resolveUrl(
            mix.valueOrNull?.let { it.coverImageUrl ?: it.tracks?.firstOrNull()?.artworkUrl }
        ),
        scrolled = scrolled
    ) { padding ->
        when (val state = mix) {
            is Async.Loading -> DetailSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> {
                val data: DailyMix = state.value
                val tracks = data.tracks.orEmpty()
                val contextId = MusicyLibrary.mixId(data.id)
                val chrome = rememberTrackListChrome(vm, tracks)
                LazyColumn(state = listState, contentPadding = padding) {
                    item {
                        ImmersiveHero(
                            title = data.name,
                            subtitle = data.description ?: "Made for you",
                            meta = "${tracks.size} tracks",
                            artworkUrl = vm.repo.resolveUrl(data.coverImageUrl ?: tracks.firstOrNull()?.artworkUrl),
                            listState = listState,
                            coverKey = coverKey,
                            isPlaying = playback.isPlaying && tracks.any { it.id == playback.currentTrack?.id },
                            onPlay = { playOrToggle(vm, tracks, contextId) },
                            onShuffle = { vm.shuffle(tracks, contextId) },
                            actions = { DownloadAllButton(vm, tracks) }
                        )
                    }
                    trackItems(
                        tracks = tracks,
                        likedIds = liked,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        chrome = chrome,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(tracks, index, contextId) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

// ---------------------------------------------------------------------------
// Genre / category
// ---------------------------------------------------------------------------

@Composable
fun GenreScreen(vm: MusicyViewModel, nav: Nav, genre: String) {
    val tracks by loadAsync("genre-tracks-$genre") { vm.repo.tracks(limit = 100, genre = genre).tracks }
    val albums by loadAsync("genre-albums-$genre") { vm.repo.albums(limit = 30, genre = genre).albums }
    val home by vm.home.collectAsState()
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    val list = tracks.valueOrNull.orEmpty()
    val albumList = albums.valueOrNull.orEmpty()
    // Known from the tile that led here, so the page opens complete.
    val known = home.valueOrNull?.genres?.firstOrNull { it.name.equals(genre, ignoreCase = true) }
    val coverKey = CoverTransition.genre(genre)
    val cover = CoverTransition.preview(coverKey)?.imageUrl ?: vm.repo.resolveUrl(
        known?.covers?.firstOrNull()
            ?: albumList.firstOrNull()?.coverImageUrl
            ?: list.firstOrNull()?.artworkUrl
    )
    // Whoever has the most songs among the most played ones.
    val artists = remember(list) {
        list.mapNotNull { it.artist }
            .groupBy { it.id }.values
            .sortedByDescending { it.size }
            .map { it.first() }
            .filter { it.imageUrl != null }
            .take(12)
    }
    val contextId = MusicyLibrary.genreId(genre)
    val chrome = rememberTrackListChrome(vm, list)
    val listState = rememberLazyListState()

    ArtPage(title = genre, artworkUrl = cover, scrolled = rememberTitleGone(listState)) { padding ->
        LazyColumn(state = listState, contentPadding = padding) {
            item {
                ImmersiveHero(
                    title = genre,
                    tags = listOf("Category"),
                    meta = listOfNotNull(
                        (known?.count ?: list.size.takeIf { it > 0 })?.let(::songCount),
                        "Most played first"
                    ).joinToString(" · "),
                    artworkUrl = cover,
                    coverKey = coverKey,
                    listState = listState,
                    isPlaying = playback.isPlaying && list.any { it.id == playback.currentTrack?.id },
                    onPlay = { playOrToggle(vm, list, contextId) },
                    onShuffle = { vm.shuffle(list, contextId) }
                )
            }
            if (albumList.isNotEmpty()) {
                albumRow(
                    title = "Albums",
                    albums = albumList,
                    resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
                    onOpen = { nav.album(it.id) }
                )
            }
            if (artists.size > 2) {
                artistRow(
                    title = "Artists",
                    artists = artists,
                    resolveArtwork = { vm.repo.resolveUrl(it.imageUrl) },
                    onOpen = { nav.artist(it.id) }
                )
            }
            when (val state = tracks) {
                is Async.Loading -> item { TrackListSkeleton() }
                is Async.Failure -> item { ErrorBox(state.message, onRetry = nav::back) }
                is Async.Success -> if (list.isEmpty()) {
                    item { EmptyState("No songs here yet", "Nothing in the library is tagged $genre.") }
                } else {
                    item { SectionHeader("Songs") }
                    trackItems(
                        tracks = list,
                        likedIds = liked,
                        currentTrackId = playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        chrome = chrome,
                        resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                        onPlay = { index -> vm.play(list, index, contextId) },
                        onToggleLike = { vm.toggleLike(it) },
                        onMore = { actionTrack = it }
                    )
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

// ---------------------------------------------------------------------------
// Liked songs
// ---------------------------------------------------------------------------

private val LikedPalette = ArtPalette(
    background = Color(0xFF5B1238),
    backgroundDeep = Color(0xFF2E0A20),
    accent = Color(0xFFFFB3C7),
    onAccent = Color(0xFF4A0C2B),
    soft = Color(0xFFE59AB8),
    glass = Color(0xFF7A1D4C)
)

@Composable
fun LikedSongsScreen(vm: MusicyViewModel, nav: Nav) {
    val library by vm.library.collectAsState()
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val tracks = library.valueOrNull?.likedSongs.orEmpty()
    // Wears the cover of whatever was liked last; plain pink until there is one.
    val newest = vm.repo.resolveUrl(tracks.firstOrNull()?.artworkUrl)
    val chrome = rememberTrackListChrome(vm, tracks)
    val listState = rememberLazyListState()
    val scrolled = rememberTitleGone(listState)

    ArtPage(title = "Liked Songs", artworkUrl = newest, scrolled = scrolled, fallback = LikedPalette) { padding ->
        LazyColumn(state = listState, contentPadding = padding) {
            item {
                ImmersiveHero(
                    title = "Liked Songs",
                    subtitle = "Everything you've hearted",
                    meta = "${tracks.size} tracks",
                    artworkUrl = newest,
                    listState = listState,
                    isPlaying = playback.isPlaying && tracks.any { it.id == playback.currentTrack?.id },
                    onPlay = { playOrToggle(vm, tracks, MusicyLibrary.NODE_LIKED) },
                    onShuffle = { vm.shuffle(tracks, MusicyLibrary.NODE_LIKED) },
                    actions = { DownloadAllButton(vm, tracks) }
                )
            }
            if (library is Async.Loading) item { TrackListSkeleton() }
            if (tracks.isEmpty() && library !is Async.Loading) {
                item {
                    EmptyState(
                        "No liked songs yet",
                        "Tap the heart on any track and it will show up here.",
                        icon = Icons.Default.Favorite
                    )
                }
            }
            trackItems(
                tracks = tracks,
                likedIds = liked,
                currentTrackId = playback.currentTrack?.id,
                isPlaying = playback.isPlaying,
                chrome = chrome,
                resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                onPlay = { index -> vm.play(tracks, index, MusicyLibrary.NODE_LIKED) },
                onToggleLike = { vm.toggleLike(it) },
                onMore = { actionTrack = it }
            )
            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

// ---------------------------------------------------------------------------
// "See all" collections
// ---------------------------------------------------------------------------

@Composable
fun CollectionScreen(vm: MusicyViewModel, nav: Nav, kind: String) {
    val title = when (kind) {
        CollectionKind.ALBUMS -> "Albums"
        CollectionKind.ARTISTS -> "Artists"
        CollectionKind.PLAYLISTS -> "Playlists"
        CollectionKind.MIXES -> "Daily Mixes"
        CollectionKind.TRACKS -> "Songs"
        CollectionKind.RECENT -> "Recently played"
        CollectionKind.FOLLOWED -> "Followed artists"
        CollectionKind.NEW_RELEASES -> "New releases"
        CollectionKind.GENRES -> "Categories"
        else -> "Browse"
    }
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }

    val content by loadAsync(kind) {
        when (kind) {
            CollectionKind.ALBUMS -> CollectionData(albums = vm.repo.albums(limit = 100).albums)
            CollectionKind.NEW_RELEASES -> CollectionData(albums = vm.repo.feed().newReleases)
            CollectionKind.ARTISTS -> CollectionData(artists = vm.repo.artists(limit = 100).artists)
            CollectionKind.FOLLOWED -> CollectionData(artists = vm.repo.followedArtists(limit = 100))
            CollectionKind.PLAYLISTS -> CollectionData(playlists = vm.repo.playlists(limit = 100))
            CollectionKind.MIXES -> CollectionData(mixes = vm.repo.dailyMixes())
            CollectionKind.TRACKS -> CollectionData(tracks = vm.repo.tracks(limit = 100).tracks)
            CollectionKind.RECENT -> CollectionData(tracks = vm.repo.recentlyPlayed())
            CollectionKind.GENRES -> CollectionData(genres = vm.repo.genres())
            else -> CollectionData()
        }
    }

    val gridState = rememberLazyGridState()
    val listState = rememberLazyListState()
    val useGrid = kind in setOf(
        CollectionKind.ALBUMS, CollectionKind.NEW_RELEASES,
        CollectionKind.ARTISTS, CollectionKind.FOLLOWED,
        CollectionKind.PLAYLISTS, CollectionKind.MIXES, CollectionKind.GENRES
    )
    val scrolled = if (useGrid) {
        remember {
            androidx.compose.runtime.derivedStateOf {
                gridState.firstVisibleItemIndex > 0 || gridState.firstVisibleItemScrollOffset > 80
            }
        }.value
    } else {
        rememberHeroScrolled(listState)
    }

    DetailScaffold(titleWhenScrolled = title, nav = nav, scrolled = scrolled) { padding ->
        when (val state = content) {
            is Async.Loading -> ListSkeleton(modifier = Modifier.padding(padding))
            is Async.Failure -> ErrorBox(state.message, onRetry = nav::back, modifier = Modifier.padding(padding))
            is Async.Success -> if (state.value.genres.isNotEmpty()) {
                GenreGrid(vm, nav, state.value.genres, padding, gridState) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Text(
                            title,
                            style = MaterialTheme.typography.displayMedium,
                            color = Color.White,
                            modifier = Modifier.padding(vertical = 8.dp)
                        )
                    }
                }
            } else {
                val data = state.value
                val chrome = rememberTrackListChrome(vm, data.tracks)
                val columns = when {
                    data.albums.isNotEmpty() -> 2
                    data.artists.isNotEmpty() -> 3
                    data.playlists.isNotEmpty() || data.mixes.isNotEmpty() -> 2
                    else -> 0
                }
                if (columns > 0) {
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(columns),
                        state = gridState,
                        contentPadding = padding,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        item(span = { GridItemSpan(columns) }) {
                            Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                                Text(title, style = MaterialTheme.typography.displayMedium, color = Color.White)
                                val count = when {
                                    data.albums.isNotEmpty() -> "${data.albums.size} albums"
                                    data.artists.isNotEmpty() -> "${data.artists.size} artists"
                                    data.playlists.isNotEmpty() -> "${data.playlists.size} playlists"
                                    else -> "${data.mixes.size} mixes"
                                }
                                Text(count, style = MaterialTheme.typography.bodySmall, color = OnSurfaceVariant)
                            }
                        }
                        items(data.albums.distinctBy { it.id }, key = { "album-${it.id}" }) { album ->
                            GridCover(
                                title = album.title,
                                subtitle = listOfNotNull(album.artist?.name, album.year).joinToString(" · "),
                                imageUrl = vm.repo.resolveUrl(album.coverImageUrl),
                                onClick = { nav.album(album.id) },
                                coverKey = CoverTransition.album(album.id)
                            )
                        }
                        items(data.artists.distinctBy { it.id }, key = { "artist-${it.id}" }) { artist ->
                            GridCover(
                                title = artist.name,
                                subtitle = artist.count?.tracks?.let { "$it tracks" } ?: "Artist",
                                imageUrl = vm.repo.resolveUrl(artist.imageUrl),
                                circular = true,
                                icon = Icons.Default.Person,
                                onClick = { nav.artist(artist.id) },
                                coverKey = CoverTransition.artist(artist.id)
                            )
                        }
                        items(data.playlists.distinctBy { it.id }, key = { "playlist-${it.id}" }) { playlist ->
                            GridCover(
                                title = playlist.name,
                                subtitle = "${playlist.trackCount} tracks",
                                imageUrl = vm.repo.resolveUrl(playlist.coverImageUrl),
                                icon = Icons.Default.QueueMusic,
                                onClick = { nav.playlist(playlist.id) },
                                coverKey = CoverTransition.playlist(playlist.id)
                            )
                        }
                        items(data.mixes.distinctBy { it.id }, key = { "mix-${it.id}" }) { mix ->
                            GridCover(
                                title = mix.name,
                                subtitle = mix.description ?: "${mix.trackCount} tracks",
                                imageUrl = vm.repo.resolveUrl(mix.coverImageUrl),
                                onClick = { nav.mix(mix.id) },
                                coverKey = CoverTransition.mix(mix.id)
                            )
                        }
                    }
                } else {
                    LazyColumn(state = listState, contentPadding = padding) {
                        item {
                            Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                                Text(title, style = MaterialTheme.typography.displayMedium, color = Color.White)
                                if (data.tracks.isNotEmpty()) {
                                    Text(
                                        "${data.tracks.size} songs",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = OnSurfaceVariant
                                    )
                                }
                            }
                        }
                        if (data.tracks.isNotEmpty()) {
                            trackItems(
                                tracks = data.tracks,
                                likedIds = liked,
                                currentTrackId = playback.currentTrack?.id,
                                isPlaying = playback.isPlaying,
                                chrome = chrome,
                                resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
                                onPlay = { index -> vm.play(data.tracks, index) },
                                onToggleLike = { vm.toggleLike(it) },
                                onMore = { actionTrack = it }
                            )
                        }
                        if (data.isEmpty) {
                            item { EmptyState("Nothing here yet", "Come back once there's more in the library.") }
                        }
                        item { Spacer(Modifier.height(24.dp)) }
                    }
                }
            }
        }
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}

private data class CollectionData(
    val albums: List<Album> = emptyList(),
    val artists: List<Artist> = emptyList(),
    val playlists: List<Playlist> = emptyList(),
    val mixes: List<DailyMix> = emptyList(),
    val tracks: List<Track> = emptyList(),
    val genres: List<Genre> = emptyList()
) {
    val isEmpty: Boolean
        get() = albums.isEmpty() && artists.isEmpty() && playlists.isEmpty() &&
            mixes.isEmpty() && tracks.isEmpty() && genres.isEmpty()
}

/** Every category, the biggest one twice as wide. Shared with Search. */
@Composable
internal fun GenreGrid(
    vm: MusicyViewModel,
    nav: Nav,
    genres: List<Genre>,
    padding: PaddingValues,
    state: androidx.compose.foundation.lazy.grid.LazyGridState = rememberLazyGridState(),
    header: androidx.compose.foundation.lazy.grid.LazyGridScope.() -> Unit
) {
    val shown = remember(genres) { genres.distinctBy { it.name } }
    LazyVerticalGrid(
        columns = GridCells.Adaptive(150.dp),
        state = state,
        contentPadding = PaddingValues(
            start = 16.dp,
            end = 16.dp,
            top = padding.calculateTopPadding(),
            bottom = padding.calculateBottomPadding()
        ),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        header()
        items(
            shown.size,
            key = { shown[it].name },
            span = { GridItemSpan(if (it == 0) 2.coerceAtMost(maxLineSpan) else 1) }
        ) { index ->
            val genre = shown[index]
            GenreTile(
                genre = genre,
                coverUrl = vm.repo.resolveUrl(genre.covers.firstOrNull()),
                onClick = { nav.genre(genre.name) },
                large = index == 0,
                modifier = Modifier.fillMaxWidth().height(132.dp)
            )
        }
    }
}
