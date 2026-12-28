package app.serika.musicy.mobile.ui.components

import androidx.compose.ui.platform.LocalConfiguration
import android.view.HapticFeedbackConstants
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.selection.selectable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.IntOffset
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.launch
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBackIosNew
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * What the current page asks of the floating controls: colours to match and,
 * optionally, a "more" menu.
 *
 * During a page transition both pages exist at once, so a page may only clear
 * what it set itself.
 */
@Stable
class ChromeState {
    private var owner: Any? = null
    var palette by mutableStateOf<ArtPalette?>(null)
        private set
    var onMore by mutableStateOf<(() -> Unit)?>(null)
        private set

    fun claim(key: Any, palette: ArtPalette?, onMore: (() -> Unit)?) {
        owner = key
        this.palette = palette
        this.onMore = onMore
    }

    fun release(key: Any) {
        if (owner !== key) return
        owner = null
        palette = null
        onMore = null
    }
}

val LocalChromeState = staticCompositionLocalOf { ChromeState() }

/** Space scrolling content must leave at the bottom to clear the floating controls. */
val LocalChromeInset = staticCompositionLocalOf { 0.dp }

/** Dresses the floating controls for as long as the calling page is on screen. */
@Composable
fun PageChrome(palette: ArtPalette?, onMore: (() -> Unit)? = null) {
    val chrome = LocalChromeState.current
    val key = remember { Any() }
    val latestMore by rememberUpdatedState(onMore)
    val hasMore = onMore != null
    DisposableEffect(palette, hasMore) {
        chrome.claim(key, palette, if (hasMore) ({ latestMore?.invoke() }) else null)
        onDispose { }
    }
    DisposableEffect(Unit) { onDispose { chrome.release(key) } }
}

object ChromeMetrics {
    val NavHeight = 54.dp
    val PlayerHeight = 66.dp
    val Gap = 10.dp
    val Edge = 16.dp
    val Bottom = 8.dp

    fun height(hasTrack: Boolean, oneRow: Boolean): Dp = when {
        !hasTrack -> NavHeight + Bottom
        oneRow -> PlayerHeight + Bottom
        else -> NavHeight + Bottom + PlayerHeight + Gap
    }
}

@Composable
fun animatedPalette(target: ArtPalette): ArtPalette {
    val spec = spring<Color>(stiffness = Spring.StiffnessLow)
    val background by animateColorAsState(target.background, spec, label = "bg")
    val deep by animateColorAsState(target.backgroundDeep, spec, label = "bgDeep")
    val accent by animateColorAsState(target.accent, spec, label = "accent")
    val onAccent by animateColorAsState(target.onAccent, spec, label = "onAccent")
    val soft by animateColorAsState(target.soft, spec, label = "soft")
    val glass by animateColorAsState(target.glass, spec, label = "glass")
    return ArtPalette(background, deep, accent, onAccent, soft, glass)
}

data class NavTab(val route: String, val label: String, val icon: ImageVector)

/**
 * Back and "more" on the left, the tabs on the right. On a top-level page the
 * left pair folds away and the tabs take the full width.
 */
@Composable
fun FloatingNav(
    tabs: List<NavTab>,
    selectedRoute: String?,
    showBack: Boolean,
    onBack: () -> Unit,
    onMore: (() -> Unit)?,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth().height(ChromeMetrics.NavHeight),
        verticalAlignment = Alignment.CenterVertically
    ) {
        AnimatedVisibility(
            visible = showBack,
            enter = expandHorizontally() + fadeIn(),
            exit = shrinkHorizontally() + fadeOut()
        ) {
            Row {
                GlassButton(onBack, "Back", size = ChromeMetrics.NavHeight) {
                    Icon(
                        Icons.Rounded.ArrowBackIosNew,
                        contentDescription = "Back",
                        tint = LocalArtPalette.current.accent,
                        modifier = Modifier.size(20.dp)
                    )
                }
                if (onMore != null) {
                    Spacer(Modifier.width(ChromeMetrics.Gap))
                    GlassButton(onMore, "More options", size = ChromeMetrics.NavHeight) {
                        Icon(
                            Icons.Rounded.MoreHoriz,
                            contentDescription = "More options",
                            tint = LocalArtPalette.current.accent
                        )
                    }
                }
            }
        }
        if (showBack) Spacer(Modifier.widthIn(min = ChromeMetrics.Gap).weight(1f))
        TabPill(
            tabs = tabs,
            selectedRoute = selectedRoute,
            onSelect = onSelect,
            modifier = if (showBack) Modifier.widthIn(max = 196.dp).weight(4f, fill = true) else Modifier.weight(1f)
        )
    }
}

/**
 * The tabs. Tap one, or hold anywhere on the pill and slide: the highlight lifts,
 * follows the finger, stretches with speed and ticks as it passes each tab, then
 * settles on whichever is nearest when you let go.
 */
@Composable
private fun TabPill(
    tabs: List<NavTab>,
    selectedRoute: String?,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val palette = LocalArtPalette.current
    val moving = LocalMotion.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val selectedIndex = tabs.indexOfFirst { it.route == selectedRoute }.coerceAtLeast(0)
    val select by rememberUpdatedState(onSelect)
    val current by rememberUpdatedState(selectedIndex)

    /** Where the highlight is, counted in tabs: 1.5 is halfway between two. */
    val place = remember { Animatable(selectedIndex.toFloat()) }
    var held by remember { mutableStateOf(false) }
    val lift = animateFloatAsState(
        if (held) 1f else 0f,
        spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMediumLow),
        label = "lift"
    )
    LaunchedEffect(selectedIndex) {
        if (held) return@LaunchedEffect
        if (moving) place.animateTo(selectedIndex.toFloat(), HighlightSpring) else place.snapTo(selectedIndex.toFloat())
    }

    BoxWithConstraints(
        modifier
            .fillMaxHeight()
            .graphicsLayer {
                val grow = 1f + 0.025f * lift.value
                scaleX = grow
                scaleY = grow
            }
            .glass(palette.glass)
            .pointerInput(tabs.size) {
                awaitEachGesture {
                    // Watched on the way down, before the tabs see it, so a plain
                    // tap still reaches them and only a hold or slide is taken over.
                    val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    val inset = 5.dp.toPx()
                    val slot = (size.width - inset * 2) / tabs.size
                    fun toPlace(x: Float) = ((x - inset) / slot - 0.5f).coerceIn(0f, tabs.size - 1f)

                    val start = down.position.x
                    val tookOver = withTimeoutOrNull(HOLD_MS) {
                        while (true) {
                            val event = awaitPointerEvent(PointerEventPass.Initial)
                            val change = event.changes.firstOrNull { it.id == down.id } ?: return@withTimeoutOrNull false
                            if (!change.pressed) return@withTimeoutOrNull false
                            if (abs(change.position.x - start) > viewConfiguration.touchSlop) return@withTimeoutOrNull true
                        }
                        @Suppress("UNREACHABLE_CODE") false
                    } ?: true
                    if (!tookOver) return@awaitEachGesture

                    held = true
                    var over = toPlace(start).roundToInt()
                    view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                    scope.launch { place.animateTo(toPlace(start), FollowSpring) }
                    var x = start
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val change = event.changes.firstOrNull { it.id == down.id } ?: break
                        change.consume()
                        x = change.position.x
                        val target = toPlace(x)
                        scope.launch { place.animateTo(target, FollowSpring) }
                        if (target.roundToInt() != over) {
                            over = target.roundToInt()
                            view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                        }
                        if (!change.pressed) break
                    }
                    val landing = toPlace(x).roundToInt()
                    held = false
                    scope.launch { place.animateTo(landing.toFloat(), HighlightSpring) }
                    if (landing != current) select(tabs[landing].route)
                }
            }
    ) {
        val inset = 5.dp
        val slot = (maxWidth - inset * 2) / tabs.size
        Box(
            Modifier
                .offset { IntOffset((inset + slot * place.value).roundToPx(), inset.roundToPx()) }
                .size(slot, ChromeMetrics.NavHeight - inset * 2)
                .graphicsLayer {
                    // Speed pulls it long and thin; holding lifts it off the glass.
                    val pull = if (moving) (abs(place.velocity) * 0.022f).coerceAtMost(0.24f) else 0f
                    scaleX = 1f + pull + 0.07f * lift.value
                    scaleY = 1f - pull * 0.55f + 0.11f * lift.value
                }
                .clip(CircleShape)
                .drawBehind {
                    drawRect(Color.Black.copy(alpha = 0.42f * (1f - 0.7f * lift.value)))
                    drawRect(Color.White.copy(alpha = 0.16f * lift.value))
                }
        )
        Row(Modifier.fillMaxSize().padding(horizontal = inset)) {
            tabs.forEachIndexed { index, tab ->
                val interaction = remember { MutableInteractionSource() }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .pressScale(interaction, 0.86f)
                        .selectable(
                            selected = index == selectedIndex,
                            interactionSource = interaction,
                            indication = null,
                            role = Role.Tab,
                            onClick = { onSelect(tab.route) }
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    // Colour and size follow the highlight itself, so icons light up
                    // as it slides across them.
                    fun nearness() = (1f - abs(place.value - index)).coerceIn(0f, 1f)
                    Icon(
                        tab.icon,
                        contentDescription = tab.label,
                        tint = Color.White.copy(alpha = 0.62f),
                        modifier = Modifier.size(26.dp).graphicsLayer {
                            alpha = 1f - nearness()
                            val grow = 1f + nearness() * (0.06f + 0.14f * lift.value)
                            scaleX = grow
                            scaleY = grow
                        }
                    )
                    Icon(
                        tab.icon,
                        contentDescription = null,
                        tint = palette.accent,
                        modifier = Modifier.size(26.dp).graphicsLayer {
                            alpha = nearness()
                            val grow = 1f + nearness() * (0.06f + 0.14f * lift.value)
                            scaleX = grow
                            scaleY = grow
                        }
                    )
                }
            }
        }
    }
}

/** Long enough not to trigger on a tap, short enough to feel immediate. */
private const val HOLD_MS = 170L
private val HighlightSpring = spring<Float>(dampingRatio = 0.66f, stiffness = 380f)
private val FollowSpring = spring<Float>(dampingRatio = 0.8f, stiffness = 900f)

/** Adds room for the floating controls to a page's own content padding. */
@Composable
fun PaddingValues.clearOfChrome(): PaddingValues = PaddingValues(
    top = calculateTopPadding(),
    // The inset already includes the system navigation bar.
    bottom = LocalChromeInset.current
)

/**
 * A page's colours, top to bottom. They glide from one cover to the next while
 * drawing; passing changing colours down the page instead would rebuild every
 * row of it on every frame.
 */
@Composable
fun Modifier.paletteBackground(palette: ArtPalette, settleAt: Float = 1f): Modifier {
    val spec = if (LocalMotion.current) spring<Color>(stiffness = Spring.StiffnessLow) else snap()
    val top = animateColorAsState(palette.background, spec, label = "pageTop")
    val bottom = animateColorAsState(palette.backgroundDeep, spec, label = "pageBottom")
    return drawBehind {
        drawRect(
            Brush.verticalGradient(
                0f to top.value,
                settleAt to bottom.value,
                1f to bottom.value
            )
        )
    }
}

/** A phone on its side: too low to stack controls on top of each other. */
@Composable
fun isLowScreen(): Boolean =
    LocalConfiguration.current.let { it.screenHeightDp < 480 && it.screenWidthDp > it.screenHeightDp }
