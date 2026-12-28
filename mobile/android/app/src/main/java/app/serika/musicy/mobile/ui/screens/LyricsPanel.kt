package app.serika.musicy.mobile.ui.screens

import androidx.compose.ui.platform.LocalConfiguration
import app.serika.musicy.mobile.ui.components.isLowScreen
import android.os.Build
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.lyrics.LyricWord
import app.serika.musicy.mobile.lyrics.RomajiAligner
import app.serika.musicy.mobile.player.PlaybackPosition
import app.serika.musicy.mobile.ui.components.LocalArtPalette
import app.serika.musicy.mobile.ui.components.rememberSmoothPosition
import app.serika.musicy.mobile.ui.theme.OnSurfaceVariant
import app.serika.musicy.mobile.ui.theme.Primary
import app.serika.musicy.mobile.ui.viewmodel.Async
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** One line of an LRC file. */
data class LyricLine(val timeMs: Long, val text: String)

/**
 * The lyrics pane: big left-aligned lines, the active one bright and the rest
 * dimmed, tap a line to jump there, and optional romanization either replacing
 * the original or sitting under the word it belongs to.
 */
@Composable
fun LyricsPanel(
    vm: MusicyViewModel,
    track: Track,
    position: PlaybackPosition,
    onSeek: (Long) -> Unit,
    modifier: Modifier = Modifier,
    /** When true the lyric list fills the space it is given instead of a fixed
     *  box — used by the fullscreen big-player view. */
    fillHeight: Boolean = false
) {
    // Frame-accurate playhead: the active line lands on the beat instead of
    // stepping with the quarter-second session reports.
    val smoothPosition = rememberSmoothPosition(position)
    val settings by vm.settings.collectAsState()
    val lyrics by loadAsync(track.id) { vm.repo.lyrics(track.id) }
    val data = lyrics.valueOrNull

    val synced = remember(data, settings.preferSyncedLyrics) {
        if (settings.preferSyncedLyrics) parseLrc(data?.syncedLyrics) else emptyList()
    }
    val useSynced = synced.isNotEmpty()

    // Romanization is fetched lazily and only when the user asked for it. The
    // server caches per track, so this is a single round-trip per song.
    var romanized by remember(track.id, settings.autoRomanizeLyrics, settings.romanizeLanguage) {
        mutableStateOf<String?>(null)
    }
    var romanizing by remember(track.id) { mutableStateOf(false) }

    LaunchedEffect(track.id, settings.autoRomanizeLyrics, settings.romanizeLanguage, useSynced, data) {
        romanized = null
        if (!settings.autoRomanizeLyrics || data?.hasAnything != true) return@LaunchedEffect
        romanizing = true
        romanized = withContext(Dispatchers.IO) {
            vm.repo.romanizedLyrics(track.id, if (useSynced) "synced" else "plain")
        }
        romanizing = false
    }

    /** Romanized text keyed by the original line's timestamp. */
    val romanizedByTime = remember(romanized, useSynced) {
        if (!useSynced) emptyMap() else parseLrc(romanized).associate { it.timeMs to it.text }
    }

    Column(modifier = if (fillHeight) modifier.fillMaxSize() else modifier.fillMaxWidth()) {
        when {
            lyrics is Async.Loading -> Box(
                modifier = Modifier.fillMaxWidth().padding(24.dp),
                contentAlignment = Alignment.Center
            ) { CircularProgressIndicator(color = Primary) }

            data == null || !data.hasAnything -> Text(
                "No lyrics found for this track.",
                style = MaterialTheme.typography.bodyMedium,
                color = OnSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp)
            )

            useSynced -> SyncedLyrics(
                lines = synced,
                romanizedByTime = romanizedByTime,
                positionProvider = { smoothPosition.value },
                showBoth = settings.showRomanizationAlongside,
                animate = !settings.reducedMotion,
                fillHeight = fillHeight,
                onSeek = onSeek
            )

            else -> PlainLyrics(
                original = data.plainLyrics ?: data.syncedLyrics.orEmpty(),
                romanized = romanized,
                showBoth = settings.showRomanizationAlongside,
                fillHeight = fillHeight
            )
        }

        if (romanizing) {
            Text(
                "Romanizing…",
                style = MaterialTheme.typography.labelMedium,
                color = OnSurfaceVariant,
                modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp)
            )
        }
    }
}

@Composable
private fun SyncedLyrics(
    lines: List<LyricLine>,
    romanizedByTime: Map<Long, String>,
    positionProvider: () -> Long,
    showBoth: Boolean,
    animate: Boolean,
    fillHeight: Boolean,
    onSeek: (Long) -> Unit
) {
    val listState = rememberLazyListState()

    // -1 until the first line's timestamp is reached — before anything is sung,
    // and while the playhead sits before line zero, nothing is highlighted, the
    // way the web player leaves it blank. (The old coerceAtLeast(0) lit up the
    // first line during the intro.)
    val activeIndex by remember(lines) {
        derivedStateOf { lines.indexOfLast { it.timeMs <= positionProvider() } }
    }

    // Only a real finger-drag should pause the auto-scroll. Keying the effect
    // on isScrollInProgress instead was self-defeating: our own programmatic
    // scroll flips that flag, which cancelled the scroll the instant it began,
    // so the lyrics never moved.
    val userDragging by listState.interactionSource.collectIsDraggedAsState()

    // Keep the active line pinned to the middle of the viewport, smoothly.
    LaunchedEffect(activeIndex) {
        if (activeIndex < 0 || userDragging) return@LaunchedEffect
        if (animate) listState.centerItemAnimated(activeIndex) else listState.centerItemInstant(activeIndex)
    }

    val palette = LocalArtPalette.current
    // Lining readings up with words takes a little work per line, so it is done
    // once per song and off the main thread.
    val words by produceState(emptyMap<Int, List<LyricWord>>(), lines, romanizedByTime, showBoth) {
        value = if (!showBoth) emptyMap() else withContext(Dispatchers.Default) {
            buildMap {
                lines.forEachIndexed { index, line ->
                    romanizedByTime[line.timeMs]
                        ?.let { RomajiAligner.align(line.text, it) }
                        ?.let { put(index, it) }
                }
            }
        }
    }

    LazyColumn(
        state = listState,
        modifier = (if (fillHeight) Modifier.fillMaxSize() else Modifier.fillMaxWidth().height(340.dp))
            .fadingEdges(top = 0.2f, bottom = 0.24f),
        // Enough room that the first and last lines can reach the resting spot.
        contentPadding = when {
            !fillHeight -> PaddingValues(vertical = 120.dp)
            isLowScreen() -> LocalConfiguration.current.screenHeightDp.let { PaddingValues(top = (it * 0.3f).dp, bottom = (it * 0.6f).dp) }
            else -> PaddingValues(top = 220.dp, bottom = 420.dp)
        }
    ) {
        // Keys are positional: LRC files legitimately repeat a timestamp (think
        // choruses), and duplicate keys crash LazyColumn.
        items(lines.size, key = { it }) { index ->
            val line = lines[index]
            val romanizedText = romanizedByTime[line.timeMs]?.takeIf { it.isNotBlank() && it != line.text }
            LyricRow(
                text = if (romanizedText != null && !showBoth) romanizedText else line.text,
                reading = romanizedText.takeIf { showBoth },
                words = words[index],
                // How far this line is from the one being sung.
                distance = if (activeIndex < 0) 1 else kotlin.math.abs(index - activeIndex),
                accent = palette.accent,
                large = fillHeight,
                animate = animate,
                onClick = { onSeek(line.timeMs) }
            )
        }
    }
}

/**
 * One lyric line. The line being sung is sharp and white; the others dim and,
 * where the phone can do it, drift out of focus the further away they are.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LyricRow(
    text: String,
    reading: String?,
    words: List<LyricWord>?,
    distance: Int,
    accent: Color,
    large: Boolean,
    animate: Boolean,
    onClick: () -> Unit
) {
    // An empty LRC line marks an instrumental break; a pause in the text is right.
    if (text.isBlank()) {
        Spacer(Modifier.height(if (large) 44.dp else 24.dp))
        return
    }
    val active = distance == 0
    val spec = if (animate) spring<Float>(dampingRatio = 0.85f, stiffness = 160f) else snap()
    val alpha = animateFloatAsState(if (active) 1f else if (distance == 1) 0.46f else 0.3f, spec, label = "lyricAlpha")
    val scale = animateFloatAsState(if (active) 1f else 0.94f, spec, label = "lyricScale")
    val blur = animateFloatAsState(
        if (active || !animate) 0f else (distance - 1).coerceIn(0, 4) * 1.1f, spec, label = "lyricBlur"
    )
    val size = if (large) 30.sp else 22.sp
    val style = MaterialTheme.typography.headlineLarge.copy(
        fontSize = size,
        lineHeight = size * 1.24f,
        fontWeight = FontWeight.Bold,
        color = Color.White
    )
    val readingStyle = MaterialTheme.typography.bodyMedium.copy(
        fontSize = size * 0.46f,
        fontWeight = FontWeight.Medium,
        color = accent
    )

    Box(
        Modifier
            .fillMaxWidth()
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClickLabel = "Jump to this line",
                onClick = onClick
            )
            .padding(horizontal = 24.dp, vertical = if (large) 13.dp else 8.dp)
            .graphicsLayer {
                this.alpha = alpha.value
                scaleX = scale.value
                scaleY = scale.value
                transformOrigin = TransformOrigin(0f, 0.5f)
                val radius = blur.value.dp.toPx()
                renderEffect = if (radius > 0.5f && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    BlurEffect(radius, radius, TileMode.Decal)
                } else null
            }
    ) {
        if (words != null) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(if (large) 9.dp else 6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                // Read out as one sentence instead of word, reading, word, reading.
                modifier = Modifier.clearAndSetSemantics { contentDescription = text }
            ) {
                words.forEach { word ->
                    Column {
                        Text(word.text, style = style, maxLines = 1, modifier = Modifier.onSharedBaseline(style.lineHeight))
                        Text(word.reading.orEmpty(), style = readingStyle, maxLines = 1)
                    }
                }
            }
        } else {
            Column {
                Text(text, style = style)
                if (reading != null) Text(reading, style = readingStyle, modifier = Modifier.padding(top = 2.dp))
            }
        }
    }
}

/**
 * Kanji, kana and Latin letters come from different fonts with different
 * metrics, so equal text sizes still sit at different heights. This pins every
 * word to one baseline in a box of one height.
 */
private fun Modifier.onSharedBaseline(lineHeight: androidx.compose.ui.unit.TextUnit): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        val height = lineHeight.roundToPx()
        val baseline = placeable[FirstBaseline].takeIf { it != AlignmentLine.Unspecified } ?: placeable.height
        layout(placeable.width, height) { placeable.place(0, (height * 0.79f).toInt() - baseline) }
    }

/** Lets content dissolve at the top and bottom instead of being cut off. */
private fun Modifier.fadingEdges(top: Float, bottom: Float): Modifier = this
    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
    .drawWithCache {
        val mask = Brush.verticalGradient(
            0.06f to Color.Transparent,
            top to Color.Black,
            1f - bottom to Color.Black,
            0.97f to Color.Transparent
        )
        onDrawWithContent {
            drawContent()
            drawRect(mask, blendMode = BlendMode.DstIn)
        }
    }

@Composable
private fun PlainLyrics(original: String, romanized: String?, showBoth: Boolean, fillHeight: Boolean = false) {
    val body = romanized?.takeIf { it.isNotBlank() && it != original }
    Column(
        modifier = (if (fillHeight) Modifier.fillMaxSize() else Modifier.fillMaxWidth().height(340.dp))
            .fadingEdges(top = 0.2f, bottom = 0.24f)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp)
            .padding(top = if (fillHeight) 160.dp else 48.dp, bottom = if (fillHeight) 260.dp else 48.dp)
    ) {
        Text(
            text = if (body != null && !showBoth) body else original,
            style = if (fillHeight) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.bodyLarge,
            color = Color.White.copy(alpha = 0.85f),
            textAlign = TextAlign.Start
        )
        if (body != null && showBoth) {
            Spacer(Modifier.height(16.dp))
            Text(
                text = body,
                style = MaterialTheme.typography.bodyMedium,
                fontStyle = FontStyle.Italic,
                color = OnSurfaceVariant,
                textAlign = TextAlign.Start
            )
        }
    }
}

/** Above the middle, so more of what is coming is visible than what has been. */
private const val RESTING_SPOT = 0.36f

/**
 * Scrolls so item [index] sits at the resting spot.
 *
 * Item heights vary (a one-word line and a long line are not the same size),
 * so we cannot centre with a fixed offset — we measure where the item actually
 * landed and glide the difference.
 */
private suspend fun LazyListState.centerItemAnimated(index: Int) {
    val info = layoutInfo
    val item = info.visibleItemsInfo.firstOrNull { it.index == index }
    if (item == null) {
        // Off-screen after a seek: jump close, then nudge to exact centre.
        animateScrollToItem(index)
        centerItemInstant(index)
        return
    }
    val viewportCenter = info.viewportStartOffset + (info.viewportEndOffset - info.viewportStartOffset) * RESTING_SPOT
    val itemCenter = item.offset + item.size / 2f
    animateScrollBy(itemCenter - viewportCenter, spring(dampingRatio = 0.92f, stiffness = 120f))
}

private suspend fun LazyListState.centerItemInstant(index: Int) {
    val info = layoutInfo
    val item = info.visibleItemsInfo.firstOrNull { it.index == index } ?: run {
        scrollToItem(index)
        return
    }
    val viewportCenter = info.viewportStartOffset + (info.viewportEndOffset - info.viewportStartOffset) * RESTING_SPOT
    val itemCenter = item.offset + item.size / 2f
    scrollBy(itemCenter - viewportCenter)
}

/** Parses `[mm:ss.xx] text` lines out of an LRC payload. */
fun parseLrc(raw: String?): List<LyricLine> {
    if (raw.isNullOrBlank()) return emptyList()
    val pattern = Regex("""\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?]""")
    return raw.lineSequence().mapNotNull { line ->
        val match = pattern.find(line) ?: return@mapNotNull null
        val minutes = match.groupValues[1].toLongOrNull() ?: return@mapNotNull null
        val seconds = match.groupValues[2].toLongOrNull() ?: return@mapNotNull null
        val fraction = match.groupValues[3]
        val millis = when (fraction.length) {
            0 -> 0L
            1 -> fraction.toLong() * 100
            2 -> fraction.toLong() * 10
            else -> fraction.toLong()
        }
        LyricLine(
            timeMs = minutes * 60_000 + seconds * 1_000 + millis,
            text = line.substring(match.range.last + 1).trim()
        )
    }.sortedBy { it.timeMs }.toList()
}
