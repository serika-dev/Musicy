package app.serika.musicy.mobile.ui.screens

import androidx.activity.compose.PredictiveBackHandler
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp
import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.player.PlaybackPosition
import kotlin.coroutines.cancellation.CancellationException
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lyrics
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.FastRewind
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.ui.topSafePadding
import app.serika.musicy.mobile.player.RepeatMode
import app.serika.musicy.mobile.player.SleepTimerState
import app.serika.musicy.mobile.player.sing.Sing
import app.serika.musicy.mobile.player.sing.SingStatus
import app.serika.musicy.mobile.ui.Nav
import app.serika.musicy.mobile.ui.components.*
import app.serika.musicy.mobile.ui.theme.ArtTheme
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The full player over the rest of the app. It grows out of the capsule at the
 * bottom, follows the finger both ways, and turns to the next song sideways.
 */
@Composable
fun PlayerScreen(vm: MusicyViewModel, nav: Nav, sheet: PlayerSheetState, deck: TrackDeck) {
    if (!sheet.isPresent || deck.current == null) return
    val scope = rememberCoroutineScope()
    val haptics = vm.settings.collectAsState().value.hapticFeedback
    val animate = LocalMotion.current
    // Survives turning the phone.
    var lyricsOpen by rememberSaveable { mutableStateOf(false) }
    val lyrics = remember { SlideState(scope, lyricsOpen) }.apply { animated = animate }
    LaunchedEffect(lyrics.isOpen) { lyricsOpen = lyrics.isOpen }

    BackGesture(sheet)
    BackGesture(lyrics)

    var swiped by remember { mutableIntStateOf(0) }
    val skip = rememberHapticClick(haptics) { vm.swipeTo(swiped) }
    val latestSkip by rememberUpdatedState(skip)

    Box(
        Modifier
            .fillMaxSize()
            .onSizeChanged { lyrics.travel = it.height.toFloat() }
            .drawBehind { drawRect(Color.Black, alpha = 0.55f * sheet.progress) }
            // On this box and not on the player inside it: that one moves with the
            // finger, and a finger can't be measured against something it carries.
            .playerGestures(
                deck = deck,
                vertical = { if (lyrics.progress > 0f) lyrics else sheet },
                onSkip = { swiped = it; latestSkip() }
            )
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .graphicsLayer {
                    val p = sheet.progress
                    if (p < 1f) {
                        val from = sheet.capsule
                        translationX = mix(from.left, 0f, p)
                        translationY = mix(from.top, 0f, p)
                        alpha = (p * 9f).coerceAtMost(1f)
                        clip = true
                        shape = GrowingShape(
                            width = mix(from.width, size.width, p),
                            height = mix(from.height, size.height, p),
                            // Rounded all the way up, square once it fills the screen.
                            radius = mix(from.height / 2f, 40.dp.toPx(), p) * ((1f - p) * 14f).coerceAtMost(1f)
                        )
                    }
                }
        ) {
            PlayerContent(vm, nav, sheet, lyrics, deck)
        }
    }
}

/** Back closes it, and lets you see that coming while the gesture is held. */
@Composable
private fun BackGesture(slide: SlideState) {
    PredictiveBackHandler(enabled = slide.isOpen) { events ->
        try {
            events.collect { slide.peek(it.progress) }
            slide.close()
        } catch (e: CancellationException) {
            slide.open()
            throw e
        }
    }
}

private fun mix(from: Float, to: Float, share: Float) = from + (to - from) * share

/** The visible part of the player while it is between capsule and full screen. */
private data class GrowingShape(val width: Float, val height: Float, val radius: Float) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density) =
        Outline.Rounded(RoundRect(0f, 0f, width, height, CornerRadius(radius)))
}

@Composable
private fun PlayerContent(vm: MusicyViewModel, nav: Nav, sheet: PlayerSheetState, lyrics: SlideState, deck: TrackDeck) {
    val state by vm.playback.collectAsState()
    // Position lives in its own flow so the scrubber and lyrics can tick
    // without dragging the rest of the screen through a recomposition.
    val position by vm.position.collectAsState()
    val liked by vm.likedTrackIds.collectAsState()
    val settings by vm.settings.collectAsState()
    val devices by vm.syncDevices.collectAsState()
    val activeDeviceId by vm.syncActiveDeviceId.collectAsState()
    val thisDeviceId by vm.thisDeviceId.collectAsState()
    val syncConnected by vm.syncConnected.collectAsState()
    val sleepRemaining by SleepTimerState.remainingMs.collectAsState()
    val sleepEndOfTrack by SleepTimerState.endOfTrack.collectAsState()
    val library by vm.library.collectAsState()

    var showQueue by remember { mutableStateOf(false) }
    var showDevices by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var showSleep by remember { mutableStateOf(false) }
    var showTune by remember { mutableStateOf(false) }
    var showSing by remember { mutableStateOf(false) }
    var showPlaylistPicker by remember { mutableStateOf(false) }
    val downloadedIds by vm.downloadedIds.collectAsState()
    val downloadingIds by vm.downloadingIds.collectAsState()

    val track = state.currentTrack
    val haptics = settings.hapticFeedback
    val animate = !settings.reducedMotion

    if (track == null) return

    // Behind the page that is on its way, the player makes room for it.
    val openArtist: (Artist) -> Unit = { nav.artist(it); sheet.close() }
    val openAlbum = track.album?.id?.takeIf { it.isNotBlank() }?.let { id -> { nav.album(id); sheet.close() } }
    val extras = rememberSongExtras(vm, track, state.queue.getOrNull(state.nextIndex))

    val sing by Sing.state.collectAsState()
    val singOn by Sing.on.collectAsState()
    // Never let the vocals come back without a word.
    val missed = singOn && sing.trackId == track.id && when (sing.status) {
        SingStatus.MISSING, SingStatus.PREPARING, SingStatus.UNAVAILABLE -> true
        else -> false
    }
    LaunchedEffect(missed, track.id) {
        if (missed) vm.showToast("This song has no version without vocals yet, so it plays as normal.")
    }

    val isDownloaded = track.id in downloadedIds
    val downloading = track.id in downloadingIds
    val remote = vm.isRemoteControlling
    val singing = sing.status == SingStatus.SINGING && !remote
    // The whole screen takes its colours from the cover. The page itself blends
    // along with a swipe; the controls follow once the song has changed.
    val target = deck.current?.let { deck.palettes[it.id] } ?: ArtPalette.Default
    val palette = if (animate) animatedPalette(target) else target

    val onTogglePlay = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("toggle") else vm.player.togglePlayPause()
    }
    val onNext = rememberHapticClick(haptics) {
        deck.expect(1)
        if (remote) vm.sendRemoteCommand("next") else vm.player.next()
    }
    val onPrevious = rememberHapticClick(haptics) {
        deck.expect(-1)
        if (remote) vm.sendRemoteCommand("previous") else vm.player.previous()
    }
    val onShuffle = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("shuffle") else vm.player.toggleShuffle()
    }
    val onRepeat = rememberHapticClick(haptics) {
        if (remote) {
            val next = when (state.repeatMode) {
                RepeatMode.OFF -> "playlist"
                RepeatMode.ALL -> "track"
                RepeatMode.ONE -> "off"
            }
            vm.sendRemoteCommand("setRepeat", mode = next)
        } else vm.player.cycleRepeat()
    }
    val onSeek: (Long) -> Unit = { target ->
        if (remote) vm.sendRemoteCommand("seek", target / 1000.0) else vm.player.seekTo(target)
    }

    // Clear glass has to redraw the whole page behind it for every frame of a
    // swipe. Tinted glass doesn't, and over a moving cover nobody can tell.
    ArtTheme(palette) {
    CompositionLocalProvider(LocalGlassBackdrop provides null) {
        BoxWithConstraints(
            Modifier
                .fillMaxSize()
                .drawWithContent { if (!lyrics.isFull) drawContent() }
        ) {
            val wide = maxWidth > maxHeight
            val bottomInset = WindowInsets.navigationBars.getBottom(LocalDensity.current)
            // The cover ends where the title sits, so the two belong together on any
            // size of phone. How much room the controls take is measured, not guessed.
            var controls by remember { mutableIntStateOf(0) }
            val artHeight = when {
                wide -> maxHeight
                controls == 0 -> minOf(maxWidth * 1.4f, maxHeight * 0.66f)
                else -> with(LocalDensity.current) { maxHeight - controls.toDp() + 78.dp }
            }
            // The page colour is recorded too: glass over a transparent recording
            // would show the sharp original through the blurred copy.
            Box(Modifier.fillMaxSize().deckBackground(deck, target)) {
                DeckLayer(
                    deck,
                    // On its side, covers come and go within their own half, clear
                    // of the controls beside them.
                    fade = wide,
                    modifier = Modifier
                        .fillMaxWidth(if (wide) 0.56f else 1f)
                        .height(artHeight)
                        .then(if (wide) Modifier.clipToBounds() else Modifier)
                        .graphicsLayer {
                            // Starts out as the little cover in the capsule, and has
                            // grown to the full width by the time you are halfway.
                            val p = sheet.progress
                            if (p < 1f && size.width > 0f) {
                                val grown = FastOutSlowInEasing.transform((p * 1.9f).coerceAtMost(1f))
                                val room = mix(sheet.capsule.width, size.width, p)
                                val scale = mix(sheet.thumb.width, if (wide) size.width else room, grown) / size.width
                                transformOrigin = TransformOrigin(0f, 0f)
                                scaleX = scale
                                scaleY = scale
                                translationX = mix(sheet.thumb.left - sheet.capsule.left, 0f, grown)
                                translationY = mix(sheet.thumb.top - sheet.capsule.top, 0f, grown)
                                clip = true
                                shape = GrowingShape(
                                    width = size.width,
                                    // Square like the small cover, then as tall as it gets.
                                    height = mix(size.width, size.height, grown),
                                    radius = mix(9.dp.toPx(), 0f, grown) / scale
                                )
                            }
                        }
                ) { card ->
                    MeltingArtwork(
                        url = vm.repo.resolveUrl(card.track.artworkUrl),
                        palette = deck.palettes[card.id] ?: target,
                        modifier = Modifier.fillMaxSize(),
                        sideways = wide
                    )
                }
            }
            // The controls come in once there is room for them.
            val arriving = Modifier.graphicsLayer { alpha = ((sheet.progress - 0.3f) / 0.5f).coerceIn(0f, 1f) }

            val topBar: @Composable (Modifier) -> Unit = { place ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = place
                ) {
                    GlassButton(sheet::close, "Close player", size = 44.dp) {
                        Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = "Close player", tint = Color.White)
                    }
                    Spacer(Modifier.weight(1f))
                    // Only worth a line when the music is somewhere else.
                    if (remote) {
                        Text(
                            "Playing on " + (devices.firstOrNull { it.id == activeDeviceId }?.name ?: "another device"),
                            style = MaterialTheme.typography.labelLarge,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .glass(palette.glass)
                                .clickable { showDevices = true }
                                .padding(horizontal = 14.dp, vertical = 11.dp)
                        )
                        Spacer(Modifier.weight(1f))
                    }
                    GlassButton({ showMenu = true }, "More options", size = 44.dp) {
                        Icon(Icons.Rounded.MoreHoriz, contentDescription = "More options", tint = Color.White)
                    }
                }
            }
            // Clear of the camera, which sits at one end when the phone is turned.
            val clear = Modifier.windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))
            if (wide) {
                // Both buttons over the cover, away from the ones beside the title.
                topBar(arriving.then(clear).fillMaxWidth(0.46f).topSafePadding().padding(horizontal = 16.dp, vertical = 10.dp))
            }

            Column(
                modifier = arriving
                    .align(Alignment.CenterEnd)
                    .fillMaxWidth(if (wide) 0.54f else 1f)
                    .then(if (wide) Modifier.wrapContentHeight().padding(top = 40.dp) else Modifier.fillMaxHeight())
                    .then(if (wide) clear else Modifier.topSafePadding())
                    .navigationBarsPadding()
                    .padding(horizontal = if (wide) 24.dp else 20.dp)
            ) {
                if (!wide) {
                    topBar(Modifier.fillMaxWidth().padding(top = 6.dp))
                    Spacer(Modifier.weight(1f))
                }

                Column(Modifier.onSizeChanged { controls = it.height + bottomInset }) {
                // Only shown while armed: a permanent "sleep timer: off" row is noise.
                val sleepLeft = sleepRemaining
                if (sleepLeft != null || sleepEndOfTrack) {
                    Text(
                        if (sleepLeft != null) "Sleeping in ${formatDurationMs(sleepLeft)}" else "Sleeping after this track",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.accent,
                        modifier = Modifier.clickable { showSleep = true }.padding(vertical = 12.dp)
                    )
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    // One height for every title, whatever size it fits at, so the
                    // page doesn't shift between two songs.
                    val density = LocalDensity.current
                    val titleHeight = with(density) { 42.sp.toDp() }
                    val nameHeight = with(density) { 24.sp.toDp() } + 20.dp
                    DeckLayer(
                        deck,
                        Modifier
                            .weight(1f)
                            .height(titleHeight + nameHeight - 8.dp)
                            // Off the screen on the left, but never under the buttons.
                            .drawWithContent {
                                clipRect(left = -40.dp.toPx(), right = size.width) { this@drawWithContent.drawContent() }
                            },
                        gap = 24.dp,
                        fade = true
                    ) { card ->
                        val playing = card.slot == 0
                        Box(Modifier.fillMaxWidth().height(titleHeight), contentAlignment = Alignment.BottomStart) {
                            FittedTitle(card.track.title, color = Color.White, animate = animate && playing)
                        }
                        Column(Modifier.fillMaxWidth()) {
                            Row(Modifier.padding(top = titleHeight - 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                ArtistLinks(
                                    card.track,
                                    style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium),
                                    color = if (playing) palette.accent else (deck.palettes[card.id] ?: palette).accent,
                                    onOpen = if (playing) openArtist else null,
                                    animate = animate && playing,
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                                if (playing) InstrumentalTag(extras.instrumental)
                            }
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    val isLiked = track.id in liked
                    GlassButton(
                        onClick = rememberHapticClick(haptics) { vm.toggleLike(track) },
                        label = if (isLiked) "Remove from Liked Songs" else "Add to Liked Songs",
                        size = 46.dp,
                        filled = isLiked
                    ) {
                        MorphIcon(
                            if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                            contentDescription = if (isLiked) "Remove from Liked Songs" else "Add to Liked Songs",
                            tint = if (isLiked) palette.onAccent else palette.accent,
                            size = 24.dp
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    GlassButton(
                        onClick = { vm.downloadTrack(track) },
                        label = if (isDownloaded) "Downloaded" else "Download for offline",
                        size = 46.dp,
                        enabled = !downloading && !isDownloaded,
                        filled = isDownloaded
                    ) {
                        if (downloading) {
                            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = palette.accent)
                        } else {
                            Icon(
                                if (isDownloaded) Icons.Rounded.Check else Icons.Rounded.ArrowDownward,
                                contentDescription = if (isDownloaded) "Downloaded" else "Download for offline",
                                tint = if (isDownloaded) palette.onAccent else palette.accent
                            )
                        }
                    }
                }

                SeekBar(position, onSeek, songId = track.id)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ModeButton(Icons.Rounded.Shuffle, "Shuffle", active = state.shuffle, onClick = onShuffle)
                    IconButton(onClick = onPrevious, modifier = Modifier.size(56.dp)) {
                        Icon(Icons.Rounded.FastRewind, contentDescription = "Previous track", tint = Color.White, modifier = Modifier.size(42.dp))
                    }
                    GlassButton(onTogglePlay, if (state.isPlaying) "Pause" else "Play", size = if (wide) 62.dp else 78.dp, filled = true) {
                        MorphIcon(
                            if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (state.isPlaying) "Pause" else "Play",
                            tint = palette.onAccent,
                            size = if (wide) 36.dp else 46.dp
                        )
                    }
                    val canSkip = state.hasNext || remote
                    IconButton(onClick = onNext, enabled = canSkip, modifier = Modifier.size(56.dp)) {
                        Icon(
                            Icons.Rounded.FastForward,
                            contentDescription = "Next track",
                            tint = Color.White.copy(alpha = if (canSkip) 1f else 0.35f),
                            modifier = Modifier.size(42.dp)
                        )
                    }
                    ModeButton(
                        if (state.repeatMode == RepeatMode.ONE) Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                        when (state.repeatMode) {
                            RepeatMode.OFF -> "Repeat off"
                            RepeatMode.ALL -> "Repeating the queue"
                            RepeatMode.ONE -> "Repeating this song"
                        },
                        active = state.repeatMode != RepeatMode.OFF,
                        onClick = onRepeat
                    )
                }

                AnimatedVisibility(visible = singing) { VocalRow(vm) }
                Spacer(Modifier.height(if (singing || wide) 6.dp else 18.dp))
                Row(
                    Modifier
                        .fillMaxWidth()
                        .height(if (wide) 50.dp else 58.dp)
                        .glass(palette.glass)
                        .padding(horizontal = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val share = Modifier.weight(1f)
                    // Nothing to read or sing along to in an instrumental: both go,
                    // and the other two take the room.
                    val words by animateFloatAsState(
                        if (extras.instrumental) 0f else 1f,
                        if (animate) spring(dampingRatio = 0.9f, stiffness = 380f) else snap(),
                        label = "words"
                    )
                    if (words > 0.01f) Row(
                        Modifier
                            .weight(2f * words)
                            .graphicsLayer { alpha = (words * 2f - 1f).coerceIn(0f, 1f) }
                    ) {
                    DockButton("Lyrics", lyrics::open, share, enabled = extras.lyrics) {
                        Icon(Icons.Default.Lyrics, contentDescription = null, modifier = Modifier.size(22.dp))
                    }
                    DockButton(
                        if (singing) "Sing, on" else "Sing",
                        {
                            // One tap on, one tap off. Only a song that can't be
                            // sung yet needs words, and those are in the sheet.
                            when {
                                remote -> showSing = true
                                singOn && singing -> vm.setSing(false)
                                sing.status == SingStatus.READY || sing.status == SingStatus.CHECKING -> vm.setSing(true)
                                else -> showSing = true
                            }
                        },
                        share,
                        active = singing
                    ) { SingIcon(sing, contentDescription = null, modifier = Modifier.size(22.dp)) }
                    }
                    DockButton("Devices", { showDevices = true }, share, active = remote) {
                        Icon(Icons.Rounded.Devices, contentDescription = null, modifier = Modifier.size(22.dp))
                    }
                    DockButton("Queue", { showQueue = true }, share) {
                        Icon(Icons.Default.QueueMusic, contentDescription = null, modifier = Modifier.size(24.dp))
                    }
                }
                Spacer(Modifier.height(if (wide) 4.dp else 12.dp))
                }
            }
        }

    if (showQueue) {
        QueueSheet(
            queue = state.queue,
            currentIndex = state.currentIndex,
            resolveArtwork = { vm.repo.resolveUrl(it.artworkUrl) },
            onDismiss = { showQueue = false },
            // The other device owns its queue: taps become playTrack commands
            // and removal is a no-op rather than a lie.
            onSkipTo = { if (remote) vm.remoteSkipTo(it) else vm.player.skipTo(it) },
            onRemove = { if (!remote) vm.player.removeFromQueue(it) }
        )
    }

    if (showDevices) {
        DeviceSheet(
            devices = devices,
            thisDeviceId = thisDeviceId,
            activeDeviceId = activeDeviceId,
            connected = syncConnected,
            onDismiss = { showDevices = false },
            onPlayHere = { vm.claimPlaybackHere() },
            onTransfer = { vm.transferPlaybackTo(it) }
        )
    }

    if (showMenu) {
        PlayerMenuSheet(
            sleepLabel = sleepRemaining?.let { formatDurationMs(it) }
                ?: if (sleepEndOfTrack) "end of track" else "off",
            speedLabel = if (settings.playbackSpeed == 1f) "normal" else "${settings.playbackSpeed}x",
            onDismiss = { showMenu = false },
            onSleepTimer = { showSleep = true },
            onTune = { showTune = true },
            onAddToPlaylist = { showPlaylistPicker = true },
            track = track,
            onOpenAlbum = openAlbum,
            onOpenArtist = openArtist,
            onEqualizer = { vm.openEqualizer() }
        )
    }

    if (showSleep) {
        SleepTimerSheet(
            remainingMs = sleepRemaining,
            endOfTrack = sleepEndOfTrack,
            onDismiss = { showSleep = false },
            onSelectMinutes = {
                vm.player.setSleepTimer(it)
                vm.showToast("Pausing in $it minutes")
            },
            onEndOfTrack = {
                vm.player.sleepAtEndOfTrack()
                vm.showToast("Pausing after this track")
            },
            onCancel = {
                vm.player.cancelSleepTimer()
                vm.showToast("Sleep timer off")
            }
        )
    }

    if (showSing) SingSheet(vm, onDismiss = { showSing = false })

    if (showTune) {
        PlaybackTuneSheet(
            speed = settings.playbackSpeed,
            volume = settings.defaultVolume,
            onDismiss = { showTune = false },
            onSpeed = { vm.setPlaybackSpeed(it) },
            onVolume = { vm.setDefaultVolume(it) }
        )
    }

    if (showPlaylistPicker) {
        AddToPlaylistSheet(
            playlists = library.valueOrNull?.playlists.orEmpty(),
            resolveArtwork = { vm.repo.resolveUrl(it.coverImageUrl) },
            onDismiss = { showPlaylistPicker = false },
            onSelect = { vm.addToPlaylist(it.id, track.id) },
            onCreate = { name ->
                vm.createPlaylist(name) { created ->
                    if (created != null) vm.addToPlaylist(created.id, track.id)
                }
                showPlaylistPicker = false
            }
        )
    }

    if (lyrics.isPresent) {
        Box(Modifier.fillMaxSize().graphicsLayer { translationY = (1f - lyrics.progress) * size.height }) {
            FullscreenLyrics(vm, deck, extras, openArtist, onClose = lyrics::close)
        }
    }
    }
    }
}

/** Says why there is nothing to read or sing. */
@Composable
private fun InstrumentalTag(visible: Boolean) {
    AnimatedVisibility(visible, enter = fadeIn() + scaleIn(initialScale = 0.8f), exit = fadeOut()) {
        Text(
            "Instrumental",
            style = MaterialTheme.typography.labelMedium,
            color = Color.White.copy(alpha = 0.85f),
            maxLines = 1,
            modifier = Modifier
                .padding(start = 10.dp)
                .background(Color.White.copy(alpha = 0.14f), CircleShape)
                .padding(horizontal = 9.dp, vertical = 3.dp)
        )
    }
}

/** Shuffle and repeat: a dot under the icon says "on" without relying on colour. */
@Composable
private fun ModeButton(icon: ImageVector, label: String, active: Boolean, onClick: () -> Unit) {
    val palette = LocalArtPalette.current
    IconButton(onClick = onClick) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon, contentDescription = label, tint = if (active) palette.accent else Color.White.copy(alpha = 0.7f))
            Box(
                Modifier
                    .padding(top = 2.dp)
                    .size(4.dp)
                    .background(if (active) palette.accent else Color.Transparent, CircleShape)
            )
        }
    }
}

@Composable
private fun DockButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    active: Boolean = false,
    enabled: Boolean = true,
    icon: @Composable () -> Unit
) {
    val tint = (if (active) LocalArtPalette.current.accent else Color.White).copy(alpha = if (enabled) 1f else 0.35f)
    Column(
        modifier = modifier
            .fillMaxHeight()
            .clip(CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        CompositionLocalProvider(LocalContentColor provides tint) {
            icon()
            Text(label, style = MaterialTheme.typography.labelMedium, color = tint, maxLines = 1)
        }
    }
}

/**
 * The big-player lyrics view: cover art shrinks to a header line and the lyrics
 * fill the screen, matching the web app's expanded player. Transport stays at
 * the bottom so you can still control playback while reading along.
 */
@Composable
private fun FullscreenLyrics(
    vm: MusicyViewModel,
    deck: TrackDeck,
    extras: MusicyViewModel.SongExtras,
    onOpenArtist: (Artist) -> Unit,
    onClose: () -> Unit
) {
    val state by vm.playback.collectAsState()
    val position by vm.position.collectAsState()
    val settings by vm.settings.collectAsState()
    val track = state.currentTrack

    if (track == null) return

    val remote = vm.isRemoteControlling
    val haptics = settings.hapticFeedback
    val palette = LocalArtPalette.current

    val onTogglePlay = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("toggle") else vm.player.togglePlayPause()
    }
    val onNext = rememberHapticClick(haptics) {
        deck.expect(1)
        if (remote) vm.sendRemoteCommand("next") else vm.player.next()
    }
    val onPrevious = rememberHapticClick(haptics) {
        deck.expect(-1)
        if (remote) vm.sendRemoteCommand("previous") else vm.player.previous()
    }
    val onSeek: (Long) -> Unit = { target ->
        if (remote) vm.sendRemoteCommand("seek", target / 1000.0) else vm.player.seekTo(target)
    }

    val backdrop = rememberGlassBackdrop()
    CompositionLocalProvider(LocalGlassBackdrop provides backdrop) {
        if (isLowScreen()) {
            // On its side: the song and its controls on the left, the words beside
            // them with the full height to themselves.
            Row(
                Modifier
                    .fillMaxSize()
                    .deckBackground(deck, palette)
                    .windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))
            ) {
                Column(
                    Modifier
                        .fillMaxHeight()
                        .weight(0.4f)
                        .topSafePadding()
                        .padding(start = 20.dp, top = 8.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        GlassButton(onClose, "Close lyrics", size = 44.dp) {
                            Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = "Close lyrics", tint = Color.White)
                        }
                        Spacer(Modifier.weight(1f))
                        if (!extras.instrumental) SingCapsule(vm, sideways = true)
                    }
                    BoxWithConstraints(Modifier.weight(1f).padding(vertical = 8.dp), contentAlignment = Alignment.BottomStart) {
                    val side = minOf(maxHeight, maxWidth * 0.42f)
                    DeckLayer(deck, Modifier.fillMaxWidth().height(side), gap = 20.dp, fade = true) { card -> val track = card.track; Row(Modifier.fillMaxHeight(), verticalAlignment = Alignment.CenterVertically) {
                        Artwork(
                            url = vm.repo.resolveUrl(track.artworkUrl),
                            contentDescription = null,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.size(side)
                        )
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            ScrollingLabel(track.title, MaterialTheme.typography.titleLarge, Color.White, !settings.reducedMotion)
                            ArtistLinks(track, MaterialTheme.typography.bodyMedium, palette.accent, onOpenArtist.takeIf { card.slot == 0 })
                        }
                    } }
                    }
                    SeekBar(position, onSeek, songId = track.id)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onPrevious) {
                            Icon(Icons.Rounded.FastRewind, contentDescription = "Previous track", tint = Color.White, modifier = Modifier.size(34.dp))
                        }
                        GlassButton(onTogglePlay, if (state.isPlaying) "Pause" else "Play", size = 56.dp, filled = true) {
                            MorphIcon(
                                if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = if (state.isPlaying) "Pause" else "Play",
                                tint = palette.onAccent,
                                size = 34.dp
                            )
                        }
                        IconButton(enabled = state.hasNext || remote, onClick = onNext) {
                            Icon(Icons.Rounded.FastForward, contentDescription = "Next track", tint = Color.White, modifier = Modifier.size(34.dp))
                        }
                    }
                }
                DeckLyrics(vm, deck, extras, position, onSeek, Modifier.weight(0.6f).fillMaxHeight())
            }
        } else Box(
            Modifier
                .fillMaxSize()
        ) {
            // The words run the full height and slip behind the header and controls.
            Box(Modifier.fillMaxSize().glassSource(backdrop).deckBackground(deck, palette)) {
                DeckLyrics(vm, deck, extras, position, onSeek, Modifier.fillMaxSize())
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .topSafePadding()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
                    .fillMaxWidth()
                    .height(62.dp)
                    .glass(palette.glass)
                    .padding(start = 18.dp, end = 6.dp)
            ) {
                DeckStrip(
                    deck,
                    artwork = { vm.repo.resolveUrl(it.artworkUrl) },
                    animate = !settings.reducedMotion,
                    modifier = Modifier.weight(1f).fillMaxHeight().clipToBounds(),
                    coverSize = 44.dp,
                    titleColor = Color.White
                )
                IconButton(onClick = onClose) {
                    Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = "Close lyrics", tint = Color.White)
                }
            }

            Column(
                Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AnimatedVisibility(!extras.instrumental, enter = fadeIn() + scaleIn(initialScale = 0.8f), exit = fadeOut()) { SingCapsule(vm) }
                Row(
                    Modifier
                        .fillMaxWidth()
                        .height(66.dp)
                        .glass(palette.glass)
                        .padding(horizontal = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onPrevious) {
                        Icon(Icons.Rounded.FastRewind, contentDescription = "Previous track", tint = Color.White, modifier = Modifier.size(30.dp))
                    }
                    IconButton(onClick = onTogglePlay) {
                        Icon(
                            if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (state.isPlaying) "Pause" else "Play",
                            tint = palette.accent,
                            modifier = Modifier.size(36.dp)
                        )
                    }
                    IconButton(enabled = state.hasNext || remote, onClick = onNext) {
                        Icon(Icons.Rounded.FastForward, contentDescription = "Next track", tint = Color.White, modifier = Modifier.size(30.dp))
                    }
                    SeekBar(position, onSeek, songId = track.id, modifier = Modifier.weight(1f).padding(start = 8.dp, end = 14.dp).offset(y = 5.dp))
                }
            }
        }
    }
}

/** The words of each song on their own page of the deck, so they leave with it. */
@Composable
private fun DeckLyrics(
    vm: MusicyViewModel,
    deck: TrackDeck,
    extras: MusicyViewModel.SongExtras,
    position: PlaybackPosition,
    onSeek: (Long) -> Unit,
    modifier: Modifier
) {
    DeckLayer(deck, modifier) { card ->
        // The next song's words are only worth laying out once it is on its way in.
        if (card.slot != 0 && !card.seen) return@DeckLayer
        // A song that is leaving stays at the line it was on.
        val held = remember { arrayOf(position) }
        if (card.slot == 0) held[0] = position
        if (card.slot == 0 && extras.instrumental) {
            Column(
                Modifier.fillMaxSize().padding(40.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text("Instrumental", style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black), color = Color.White)
                Text(
                    "No words in this one. Lyrics are back with the next song that has them.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = Color.White.copy(alpha = 0.72f),
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 8.dp)
                )
            }
        } else {
            LyricsPanel(vm = vm, track = card.track, position = held[0], onSeek = onSeek, fillHeight = true)
        }
    }
}
