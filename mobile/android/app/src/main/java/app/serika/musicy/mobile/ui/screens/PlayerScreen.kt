package app.serika.musicy.mobile.ui.screens

import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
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
import kotlin.math.abs
import kotlin.math.roundToInt

/** Distance a drag on the artwork has to cover to count, in pixels. */
private const val ARTWORK_SWIPE_THRESHOLD = 120f

@Composable
fun PlayerScreen(vm: MusicyViewModel, nav: Nav) {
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
    // Survives turning the phone.
    var lyricsFullscreen by rememberSaveable { mutableStateOf(false) }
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

    if (track == null) {
        EmptyState(
            title = "Nothing playing",
            message = "Pick a song, album or mix and it will show up here.",
            icon = Icons.Default.QueueMusic,
            modifier = Modifier.fillMaxSize().wrapContentHeight()
        )
        return
    }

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
    val artworkUrl = vm.repo.resolveUrl(track.artworkUrl)
    // The whole screen takes its colours from the cover.
    val palette = rememberArtPalette(artworkUrl) ?: ArtPalette.Default

    // The big-player lyrics view takes over the whole screen, so it is its own
    // layout rather than a section wedged into this one.
    if (lyricsFullscreen) {
        BackHandler { lyricsFullscreen = false }
        CompositionLocalProvider(LocalArtPalette provides palette) {
            FullscreenLyrics(vm = vm, onClose = { lyricsFullscreen = false })
        }
        return
    }

    val onTogglePlay = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("toggle") else vm.player.togglePlayPause()
    }
    val onNext = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("next") else vm.player.next()
    }
    val onPrevious = rememberHapticClick(haptics) {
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

    // Artwork drag: sideways changes track, downwards dismisses the player.
    var dragX by remember { mutableFloatStateOf(0f) }
    var dragY by remember { mutableFloatStateOf(0f) }
    val artOffset by animateFloatAsState(targetValue = dragX / 2.5f, label = "artworkDrag")

    val backdrop = rememberGlassBackdrop()
    ArtTheme(palette) {
    CompositionLocalProvider(LocalGlassBackdrop provides backdrop) {
        BoxWithConstraints(
            Modifier
                .fillMaxSize()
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
            Box(Modifier.fillMaxSize().glassSource(backdrop).paletteBackground(palette)) {
                // A new song's cover fades through instead of snapping in.
                Crossfade(
                    targetState = artworkUrl,
                    animationSpec = tween(if (animate) 520 else 0),
                    label = "playerCover",
                    modifier = Modifier
                        .sharedCover(CoverTransition.NOW_PLAYING)
                        .fillMaxWidth(if (wide) 0.56f else 1f)
                        .height(artHeight)
                        .nudge(artOffset)
                ) { url ->
                    MeltingArtwork(url = url, palette = palette, modifier = Modifier.fillMaxSize(), sideways = wide)
                }
            }

            val topBar: @Composable (Modifier) -> Unit = { place ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = place
                ) {
                    GlassButton(nav::back, "Close player", size = 44.dp) {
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
            val gestures: @Composable (Modifier) -> Unit = { place ->
                // The artwork itself is the gesture area.
                Box(
                    place
                        .pointerInput(track.id, remote) {
                            detectDragGestures(
                                onDragEnd = {
                                    val vertical = abs(dragY) > abs(dragX)
                                    when {
                                        vertical && dragY > ARTWORK_SWIPE_THRESHOLD -> nav.back()
                                        !vertical && dragX <= -ARTWORK_SWIPE_THRESHOLD -> onNext()
                                        !vertical && dragX >= ARTWORK_SWIPE_THRESHOLD -> onPrevious()
                                    }
                                    dragX = 0f
                                    dragY = 0f
                                },
                                onDragCancel = {
                                    dragX = 0f
                                    dragY = 0f
                                },
                                onDrag = { change, amount ->
                                    change.consume()
                                    dragX += amount.x
                                    dragY += amount.y
                                }
                            )
                        }
                )
            }
            // Clear of the camera, which sits at one end when the phone is turned.
            val clear = Modifier.windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))
            if (wide) {
                gestures(Modifier.fillMaxWidth(0.46f).fillMaxHeight())
                // Both buttons over the cover, away from the ones beside the title.
                topBar(clear.fillMaxWidth(0.46f).topSafePadding().padding(horizontal = 16.dp, vertical = 10.dp))
            }

            Column(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .fillMaxWidth(if (wide) 0.54f else 1f)
                    .then(if (wide) Modifier.wrapContentHeight().padding(top = 40.dp) else Modifier.fillMaxHeight())
                    .then(if (wide) clear else Modifier.topSafePadding())
                    .navigationBarsPadding()
                    .padding(horizontal = if (wide) 24.dp else 20.dp)
            ) {
                if (!wide) {
                    topBar(Modifier.fillMaxWidth().padding(top = 6.dp))
                    gestures(Modifier.weight(1f).fillMaxWidth())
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
                    Column(modifier = Modifier.weight(1f)) {
                        FittedTitle(track.title, color = Color.White, animate = animate)
                        Text(
                            track.artistLine,
                            style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium),
                            color = palette.accent,
                            maxLines = 1,
                            modifier = Modifier.marquee(animate)
                        )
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

                Spacer(Modifier.height(6.dp))
                SeekBar(position, onSeek)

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
                    DockButton("Lyrics", { lyricsFullscreen = true }, share) {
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
            onOpenAlbum = track.album?.id?.takeIf { it.isNotBlank() }?.let { id -> { nav.album(id) } },
            onOpenArtist = track.artist?.id?.takeIf { it.isNotBlank() }?.let { id -> { nav.artist(id) } },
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
    }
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
    icon: @Composable () -> Unit
) {
    val tint = if (active) LocalArtPalette.current.accent else Color.White
    Column(
        modifier = modifier
            .fillMaxHeight()
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        CompositionLocalProvider(LocalContentColor provides tint) {
            icon()
            Text(label, style = MaterialTheme.typography.labelMedium, color = tint, maxLines = 1)
        }
    }
}

/** Horizontal drag feedback that stays out of the layout pass. */
private fun Modifier.nudge(value: Float): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    layout(placeable.width, placeable.height) {
        placeable.placeRelative(value.roundToInt(), 0)
    }
}

/**
 * The big-player lyrics view: cover art shrinks to a header line and the lyrics
 * fill the screen, matching the web app's expanded player. Transport stays at
 * the bottom so you can still control playback while reading along.
 */
@Composable
private fun FullscreenLyrics(vm: MusicyViewModel, onClose: () -> Unit) {
    val state by vm.playback.collectAsState()
    val position by vm.position.collectAsState()
    val settings by vm.settings.collectAsState()
    val track = state.currentTrack

    if (track == null) {
        onClose()
        return
    }

    val remote = vm.isRemoteControlling
    val haptics = settings.hapticFeedback
    val palette = LocalArtPalette.current

    val onTogglePlay = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("toggle") else vm.player.togglePlayPause()
    }
    val onNext = rememberHapticClick(haptics) {
        if (remote) vm.sendRemoteCommand("next") else vm.player.next()
    }
    val onPrevious = rememberHapticClick(haptics) {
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
                    .paletteBackground(palette)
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
                        SingCapsule(vm, sideways = true)
                    }
                    BoxWithConstraints(Modifier.weight(1f).padding(vertical = 8.dp), contentAlignment = Alignment.BottomStart) {
                    val side = minOf(maxHeight, maxWidth * 0.42f)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Artwork(
                            url = vm.repo.resolveUrl(track.artworkUrl),
                            contentDescription = null,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.size(side)
                        )
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            ScrollingLabel(track.title, MaterialTheme.typography.titleLarge, Color.White, !settings.reducedMotion)
                            Text(
                                track.artistLine,
                                style = MaterialTheme.typography.bodyMedium,
                                color = palette.accent,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    }
                    SeekBar(position, onSeek)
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
                LyricsPanel(
                    vm = vm,
                    track = track,
                    position = position,
                    onSeek = onSeek,
                    fillHeight = true,
                    modifier = Modifier.weight(0.6f)
                )
            }
        } else Box(
            Modifier
                .fillMaxSize()
        ) {
            // The words run the full height and slip behind the header and controls.
            Box(Modifier.fillMaxSize().glassSource(backdrop).paletteBackground(palette)) {
                LyricsPanel(vm = vm, track = track, position = position, onSeek = onSeek, fillHeight = true)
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
                Artwork(
                    url = vm.repo.resolveUrl(track.artworkUrl),
                    contentDescription = null,
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.size(44.dp)
                )
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        track.title,
                        style = MaterialTheme.typography.titleSmall,
                        color = Color.White,
                        maxLines = 1,
                        modifier = Modifier.marquee(!settings.reducedMotion)
                    )
                    Text(
                        track.artistLine,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.72f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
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
                SingCapsule(vm)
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
                    SeekBar(position, onSeek, Modifier.weight(1f).padding(start = 8.dp, end = 14.dp).offset(y = 5.dp))
                }
            }
        }
    }
}
