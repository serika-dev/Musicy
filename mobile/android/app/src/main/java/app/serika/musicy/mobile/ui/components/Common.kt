package app.serika.musicy.mobile.ui.components

import kotlinx.coroutines.launch
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.getValue
import androidx.compose.material.icons.rounded.AddToQueue
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.util.VelocityTracker
import kotlinx.coroutines.delay
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.Animatable
import android.view.HapticFeedbackConstants
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Album
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.DownloadDone
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import app.serika.musicy.mobile.ui.topSafePadding
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.PlaybackPosition
import app.serika.musicy.mobile.ui.theme.OnAccent
import app.serika.musicy.mobile.ui.theme.OnSurfaceVariant
import app.serika.musicy.mobile.ui.theme.Outline
import app.serika.musicy.mobile.ui.theme.Primary
import app.serika.musicy.mobile.ui.theme.SurfaceVariant

/**
 * A playhead value that advances every frame while playing, extrapolated from
 * the last session report. Lyrics read this so the active line lands on the
 * beat instead of stepping a quarter-second at a time.
 *
 * Only the returned [State] changes each frame — read it from inside a
 * `derivedStateOf` so the frame updates don't recompose anything until the
 * value you actually derive from it (like the active line index) changes.
 */
@Composable
fun rememberSmoothPosition(position: PlaybackPosition): State<Long> {
    val out = remember { mutableLongStateOf(position.positionMs) }
    LaunchedEffect(position) {
        if (!position.isPlaying) {
            out.longValue = position.positionMs
            return@LaunchedEffect
        }
        while (true) {
            withFrameMillis { out.longValue = position.currentMs() }
        }
    }
    return out
}

/** mm:ss, or h:mm:ss for anything over an hour. */
fun formatDuration(seconds: Int?): String {
    val total = seconds ?: return "--:--"
    val hours = total / 3600
    val minutes = (total % 3600) / 60
    val secs = total % 60
    return if (hours > 0) "%d:%02d:%02d".format(hours, minutes, secs) else "%d:%02d".format(minutes, secs)
}

fun formatDurationMs(ms: Long): String = formatDuration((ms / 1000).toInt())

/**
 * Scrolls a title that is too long to fit instead of cutting it off with an
 * ellipsis. Honours the reduced-motion preference, where a permanently moving
 * label is exactly the thing the user asked us not to do.
 */
@OptIn(ExperimentalFoundationApi::class)
fun Modifier.marquee(enabled: Boolean = true): Modifier =
    if (enabled) this.basicMarquee(iterations = Int.MAX_VALUE, repeatDelayMillis = 1_500, initialDelayMillis = 1_500) else this

/** Cover art with a violet-tinted placeholder when a URL is missing. */
@Composable
fun Artwork(
    url: String?,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    shape: androidx.compose.ui.graphics.Shape = RoundedCornerShape(10.dp),
    icon: ImageVector = Icons.Default.MusicNote
) {
    Box(
        modifier = modifier
            .clip(shape)
            .background(
                Brush.linearGradient(
                    listOf(Primary.copy(alpha = 0.28f), SurfaceVariant)
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        if (url.isNullOrBlank()) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = OnSurfaceVariant,
                modifier = Modifier.fillMaxSize(0.36f)
            )
        } else {
            AsyncImage(
                // Crossfade so a cover fades in instead of popping, which reads
                // as much smoother on a carousel that is still loading.
                model = ImageRequest.Builder(LocalContext.current)
                    .data(url)
                    .crossfade(true)
                    .build(),
                contentDescription = contentDescription,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}

/**
 * A section's title. When there is more to see the title itself is the way in,
 * marked with an arrow: a bigger target than a separate "View all", and quieter.
 */
@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (onAction != null) {
                    Modifier.clickable(onClickLabel = actionLabel ?: "See all", role = Role.Button, onClick = onAction)
                } else Modifier
            )
            .padding(horizontal = 16.dp, vertical = 8.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = MaterialTheme.typography.headlineSmall, color = Color.White)
            if (onAction != null) {
                Icon(
                    Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = OnSurfaceVariant,
                    modifier = Modifier.padding(start = 2.dp).size(26.dp)
                )
            }
        }
        if (subtitle != null) {
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = OnSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * Slide a song to the right to queue it. The same thing is in the song's menu,
 * so nobody has to discover or perform the gesture.
 */
@Composable
fun SwipeToQueue(onQueue: (() -> Unit)?, content: @Composable () -> Unit) {
    if (onQueue == null) {
        content()
        return
    }
    val palette = LocalArtPalette.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val offset = remember { Animatable(0f) }
    val queue by rememberUpdatedState(onQueue)
    Box {
        Icon(
            Icons.Rounded.AddToQueue,
            contentDescription = null,
            tint = palette.accent,
            modifier = Modifier
                .align(Alignment.CenterStart)
                .padding(start = 22.dp)
                .size(24.dp)
                .graphicsLayer {
                    val pull = (offset.value / 72.dp.toPx()).coerceIn(0f, 1f)
                    alpha = pull
                    scaleX = 0.6f + 0.4f * pull
                    scaleY = scaleX
                }
        )
        Box(
            Modifier
                .graphicsLayer { translationX = offset.value }
                .pointerInput(Unit) {
                    val enough = 72.dp.toPx()
                    var armed = false
                    detectHorizontalDragGestures(
                        onDragStart = { armed = false },
                        onDragEnd = {
                            if (armed) queue()
                            scope.launch { offset.animateTo(0f, spring(dampingRatio = 0.7f, stiffness = 420f)) }
                        },
                        onDragCancel = { scope.launch { offset.animateTo(0f) } }
                    ) { change, amount ->
                        // Only to the right; past the mark it gets heavier.
                        val drag = if (offset.value > enough) amount * 0.3f else amount
                        val next = (offset.value + drag).coerceAtLeast(0f)
                        if (next > 0f) change.consume()
                        if ((next >= enough) != armed) {
                            armed = next >= enough
                            if (armed) view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                        }
                        scope.launch { offset.snapTo(next) }
                    }
                }
        ) { content() }
    }
}

/** Slide a row to the left to take it out. It leaves with the finger, and the rest close up. */
@Composable
fun SwipeToRemove(onRemove: (() -> Unit)?, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    if (onRemove == null) {
        Box(modifier) { content() }
        return
    }
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val offset = remember { Animatable(0f) }
    val remove by rememberUpdatedState(onRemove)
    val palette = LocalArtPalette.current
    Box(modifier) {
        Icon(
            Icons.Rounded.Delete,
            contentDescription = null,
            tint = palette.accent,
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .padding(end = 26.dp)
                .size(24.dp)
                .graphicsLayer {
                    val pull = (-offset.value / 96.dp.toPx()).coerceIn(0f, 1f)
                    alpha = pull
                    scaleX = 0.6f + 0.4f * pull
                    scaleY = scaleX
                }
        )
        Box(
            Modifier
                .graphicsLayer { translationX = offset.value }
                .pointerInput(Unit) {
                    val enough = 96.dp.toPx()
                    val flick = 900.dp.toPx()
                    val speed = VelocityTracker()
                    var travelled = 0f
                    var armed = false
                    fun back() { scope.launch { offset.animateTo(0f, spring(dampingRatio = 0.8f, stiffness = 420f)) } }
                    detectHorizontalDragGestures(
                        onDragStart = {
                            speed.resetTracking()
                            travelled = offset.value
                            armed = false
                        },
                        onDragEnd = {
                            val pace = speed.calculateVelocity().x
                            if (travelled < -enough || (pace < -flick && travelled < 0f)) scope.launch {
                                offset.animateTo(-size.width.toFloat(), spring(stiffness = 500f), initialVelocity = pace)
                                remove()
                                // Only seen if the row turned out to have to stay.
                                delay(600)
                                offset.animateTo(0f)
                            } else back()
                        },
                        onDragCancel = { back() }
                    ) { change, amount ->
                        // The row moves under the finger, so measure where the finger really is.
                        travelled = (travelled + amount).coerceAtMost(0f)
                        speed.addPosition(change.uptimeMillis, Offset(travelled, 0f))
                        if (travelled < 0f) change.consume()
                        if ((travelled < -enough) != armed) {
                            armed = !armed
                            if (armed) view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                        }
                        scope.launch { offset.snapTo(travelled) }
                    }
                }
        ) { content() }
    }
}

/**
 * The square (or circular, for artists) tile used in every carousel — the
 * mobile counterpart of the web app's `media-card`.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun MediaCard(
    title: String,
    subtitle: String?,
    imageUrl: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    width: Dp = 148.dp,
    circular: Boolean = false,
    icon: ImageVector = Icons.Default.Album,
    onPlay: (() -> Unit)? = null,
    coverKey: String? = null
) {
    val source = rememberCoverSource(coverKey, title, imageUrl, if (circular) width / 2 else 14.dp, onClick)
    Column(
        modifier = modifier
            .width(width)
            .clip(RoundedCornerShape(12.dp))
            // Holding a card starts it, so the small play badge is a shortcut
            // rather than the only way in.
            .combinedClickable(onClick = source.open, onLongClick = onPlay)
            .padding(6.dp)
    ) {
        Box {
            Artwork(
                url = imageUrl,
                contentDescription = title,
                shape = if (circular) CircleShape else RoundedCornerShape(14.dp),
                icon = icon,
                modifier = source.modifier
                    .size(width - 12.dp)
                    .aspectRatio(1f)
            )
            if (onPlay != null) {
                FilledIconButton(
                    onClick = onPlay,
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(6.dp)
                        .size(38.dp),
                    colors = IconButtonDefaults.filledIconButtonColors(
                        containerColor = Primary,
                        contentColor = OnAccent
                    )
                ) {
                    Icon(Icons.Default.PlayArrow, contentDescription = "Play $title")
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = title,
            style = MaterialTheme.typography.titleSmall,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = if (circular) TextAlign.Center else TextAlign.Start,
            modifier = if (circular) Modifier.fillMaxWidth() else Modifier
        )
        if (!subtitle.isNullOrBlank()) {
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = OnSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = if (circular) TextAlign.Center else TextAlign.Start,
                modifier = if (circular) Modifier.fillMaxWidth() else Modifier
            )
        }
    }
}

/** Full-width cover used in 2- and 3-column album/artist grids. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun GridCover(
    title: String,
    subtitle: String?,
    imageUrl: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    circular: Boolean = false,
    icon: ImageVector = Icons.Default.Album,
    coverKey: String? = null
) {
    val source = rememberCoverSource(coverKey, title, imageUrl, if (circular) 200.dp else 14.dp, onClick)
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .combinedClickable(onClick = source.open)
            .padding(8.dp),
        horizontalAlignment = if (circular) Alignment.CenterHorizontally else Alignment.Start
    ) {
        Artwork(
            url = imageUrl,
            contentDescription = title,
            shape = if (circular) CircleShape else RoundedCornerShape(14.dp),
            icon = icon,
            modifier = source.modifier
                .fillMaxWidth()
                .aspectRatio(1f)
        )
        Spacer(Modifier.height(8.dp))
        Text(
            title,
            style = MaterialTheme.typography.titleSmall,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            textAlign = if (circular) TextAlign.Center else TextAlign.Start,
            modifier = Modifier.fillMaxWidth()
        )
        if (!subtitle.isNullOrBlank()) {
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = OnSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = if (circular) TextAlign.Center else TextAlign.Start,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

/** One row in a track list. Takes its colours from the page it is on. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun TrackRow(
    track: Track,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    index: Int? = null,
    isCurrent: Boolean = false,
    isPlaying: Boolean = false,
    isLiked: Boolean = false,
    isDownloaded: Boolean = false,
    isDownloading: Boolean = false,
    selected: Boolean? = null,
    showArtwork: Boolean = true,
    artworkUrl: String? = null,
    onLongClick: (() -> Unit)? = null,
    onToggleLike: (() -> Unit)? = null,
    onMore: (() -> Unit)? = null
) {
    val palette = LocalArtPalette.current
    // Numbered lists belong to one cover, so their titles take its colour.
    val onArtPage = index != null
    Row(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 60.dp)
            .background(if (selected == true) palette.accent.copy(alpha = 0.14f) else Color.Transparent)
            // Long-press starts multi-select; otherwise it opens the overflow menu.
            .combinedClickable(onClick = onClick, onLongClick = onLongClick ?: onMore)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (selected != null) {
            androidx.compose.material3.Checkbox(
                checked = selected,
                onCheckedChange = null,
                modifier = Modifier.padding(end = 4.dp)
            )
        }
        if (index != null && !showArtwork) {
            Box(modifier = Modifier.width(28.dp), contentAlignment = Alignment.Center) {
                if (isCurrent && isPlaying) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null, tint = palette.accent, modifier = Modifier.size(18.dp))
                } else {
                    Text(
                        "$index",
                        style = MaterialTheme.typography.bodyMedium,
                        color = if (isCurrent) palette.accent else palette.soft
                    )
                }
            }
            Spacer(Modifier.width(10.dp))
        }
        if (showArtwork) {
            Artwork(
                url = artworkUrl,
                contentDescription = track.title,
                modifier = Modifier.size(48.dp),
                shape = RoundedCornerShape(8.dp)
            )
            Spacer(Modifier.width(12.dp))
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = track.title,
                style = MaterialTheme.typography.titleSmall,
                color = if (isCurrent || onArtPage) palette.accent else MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = track.artistLine,
                style = MaterialTheme.typography.bodySmall,
                color = palette.soft,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        when {
            isDownloading -> CircularProgressIndicator(
                modifier = Modifier
                    .padding(end = 4.dp)
                    .size(14.dp),
                strokeWidth = 2.dp,
                color = palette.accent
            )
            isDownloaded -> Icon(
                Icons.Default.DownloadDone,
                contentDescription = "Downloaded",
                tint = palette.accent,
                modifier = Modifier.size(16.dp)
            )
        }
        Text(
            text = formatDuration(track.duration),
            style = MaterialTheme.typography.bodySmall,
            color = palette.soft,
            modifier = Modifier.padding(horizontal = 8.dp)
        )
        // Liking lives in the row's menu; the heart only appears once it means
        // something, which leaves the title room to breathe.
        if (isLiked && onToggleLike != null) {
            IconButton(onClick = onToggleLike, modifier = Modifier.size(36.dp)) {
                Icon(
                    Icons.Default.Favorite,
                    contentDescription = "Remove from Liked Songs",
                    tint = palette.accent,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
        if (onMore != null) {
            IconButton(onClick = onMore, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Default.MoreVert, contentDescription = "More options", tint = palette.soft, modifier = Modifier.size(19.dp))
            }
        }
    }
}

@Composable
fun VerifiedBadge(modifier: Modifier = Modifier) {
    Icon(
        imageVector = Icons.Default.Verified,
        contentDescription = "Verified artist",
        tint = Primary,
        modifier = modifier.size(16.dp)
    )
}

@Composable
fun EmptyState(
    title: String,
    message: String,
    modifier: Modifier = Modifier,
    icon: ImageVector = Icons.Default.MusicNote,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(64.dp)
                .clip(CircleShape)
                .background(SurfaceVariant),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = OnSurfaceVariant, modifier = Modifier.size(28.dp))
        }
        Spacer(Modifier.height(16.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(
            message,
            style = MaterialTheme.typography.bodyMedium,
            color = OnSurfaceVariant,
            textAlign = TextAlign.Center
        )
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(16.dp))
            Button(onClick = onAction) { Text(actionLabel) }
        }
    }
}

@Composable
fun ScreenLoader(modifier: Modifier = Modifier) {
    Box(modifier = modifier.fillMaxSize().padding(48.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = Primary)
    }
}

@Composable
fun ErrorBox(message: String, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            message,
            style = MaterialTheme.typography.bodyMedium,
            color = OnSurfaceVariant,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(12.dp))
        OutlinedButton(onClick = onRetry) {
            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Try again")
        }
    }
}

/** Sticky bar while multi-selecting tracks to download. */
@Composable
fun SelectModeBar(
    count: Int,
    onDownload: () -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(SurfaceVariant)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onCancel) {
            Icon(Icons.Default.Close, contentDescription = "Cancel selection")
        }
        Text(
            if (count == 0) "Select tracks" else "$count selected",
            style = MaterialTheme.typography.titleSmall,
            modifier = Modifier.weight(1f)
        )
        FilledTonalButton(onClick = onDownload, enabled = count > 0) {
            Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Download")
        }
    }
}

/** Pill-shaped filter chip used for genres and library tabs. */
@Composable
fun MusicyChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.clip(CircleShape).clickable(onClick = onClick),
        color = if (selected) Primary else SurfaceVariant,
        contentColor = if (selected) OnAccent else MaterialTheme.colorScheme.onSurface
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge,
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp)
        )
    }
}

/** Big round play/pause used on detail headers and the full player. */
@Composable
fun PlayPauseButton(
    isPlaying: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 56.dp
) {
    FilledIconButton(
        onClick = onClick,
        modifier = modifier.size(size),
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = Primary,
            contentColor = OnAccent
        )
    ) {
        MorphIcon(
            if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
            contentDescription = if (isPlaying) "Pause" else "Play",
            tint = OnAccent,
            size = size * 0.5f
        )
    }
}

@Composable
fun BackButton(onBack: () -> Unit, modifier: Modifier = Modifier) {
    IconButton(onClick = onBack, modifier = modifier) {
        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
    }
}

@Composable
fun MusicyDivider(modifier: Modifier = Modifier) {
    HorizontalDivider(modifier = modifier, color = Outline)
}

/**
 * The top of a main page: a large title that scrolls away with the content,
 * and your picture, which leads to your profile.
 */
@Composable
fun RootHeader(
    title: String,
    avatarUrl: String?,
    onProfile: () -> Unit,
    modifier: Modifier = Modifier,
    actions: @Composable RowScope.() -> Unit = {}
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .topSafePadding()
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            title,
            style = MaterialTheme.typography.displayMedium,
            color = Color.White,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        actions()
        GlassButton(onClick = onProfile, label = "Your profile", size = 44.dp) {
            Artwork(
                url = avatarUrl,
                contentDescription = "Your profile",
                shape = CircleShape,
                icon = Icons.Default.Person,
                modifier = Modifier.size(38.dp)
            )
        }
    }
}

/** Dissolves a scrolling label at both ends instead of slicing through letters. */
fun Modifier.fadingSides(width: Dp = 18.dp): Modifier = this
    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithCache {
        val edge = (width.toPx() / size.width).coerceAtMost(0.2f)
        val mask = Brush.horizontalGradient(
            0f to Color.Transparent,
            edge to Color.Black,
            1f - edge to Color.Black,
            1f to Color.Transparent
        )
        onDrawWithContent {
            drawContent()
            drawRect(mask, blendMode = BlendMode.DstIn)
        }
    }

/**
 * One line that takes the largest size at which it fits. Only a title too long
 * for even the smallest size scrolls, and then with soft edges.
 */
@Composable
fun FittedTitle(text: String, color: Color, animate: Boolean, modifier: Modifier = Modifier) {
    val base = MaterialTheme.typography.headlineLarge.copy(fontWeight = FontWeight.Black)
    val measurer = rememberTextMeasurer()
    BoxWithConstraints(modifier) {
        val width = constraints.maxWidth
        val fitting = remember(text, width, base) {
            listOf(32, 29, 26, 23, 21).firstOrNull { size ->
                measurer.measure(text, base.copy(fontSize = size.sp), maxLines = 1, softWrap = false).size.width <= width
            }
        }
        if (fitting != null) {
            Text(text, style = base.copy(fontSize = fitting.sp), color = color, maxLines = 1, softWrap = false)
        } else {
            Text(
                text,
                style = base.copy(fontSize = 23.sp),
                color = color,
                maxLines = 1,
                overflow = if (animate) TextOverflow.Clip else TextOverflow.Ellipsis,
                modifier = if (animate) {
                    // The nudge keeps the first letter out of the faded edge at rest.
                    Modifier
                        .layout { measurable, limits ->
                            val lead = 18.dp.roundToPx()
                            val placeable = measurable.measure(limits.copy(minWidth = 0, maxWidth = limits.maxWidth + lead))
                            layout(limits.maxWidth, placeable.height) { placeable.place(-lead, 0) }
                        }
                        .fadingSides()
                        .marquee(true)
                        .padding(start = 18.dp)
                } else Modifier
            )
        }
    }
}

/** A single line that scrolls only if it has to, and then with soft ends. */
@Composable
fun ScrollingLabel(
    text: String,
    style: androidx.compose.ui.text.TextStyle,
    color: Color,
    animate: Boolean,
    modifier: Modifier = Modifier
) {
    val measurer = rememberTextMeasurer()
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val width = constraints.maxWidth
        val fits = remember(text, width, style) {
            measurer.measure(text, style, maxLines = 1, softWrap = false).size.width <= width
        }
        if (fits || !animate) {
            Text(text, style = style, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
        } else {
            Text(
                text,
                style = style,
                color = color,
                maxLines = 1,
                modifier = Modifier
                    .layout { measurable, limits ->
                        // Reaches into the gap on the left, so the first letter
                        // rests in line with the text below it, clear of the fade.
                        val lead = 10.dp.roundToPx()
                        val placeable = measurable.measure(limits.copy(minWidth = 0, maxWidth = limits.maxWidth + lead))
                        layout(limits.maxWidth, placeable.height) { placeable.place(-lead, 0) }
                    }
                    .fadingSides(10.dp)
                    .marquee(true)
                    .padding(start = 10.dp)
            )
        }
    }
}
