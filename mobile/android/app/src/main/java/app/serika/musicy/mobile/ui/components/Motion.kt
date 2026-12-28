package app.serika.musicy.mobile.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.BoundsTransform
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** False when the user asked for less motion; moving parts then stay put. */
val LocalMotion = staticCompositionLocalOf { true }

@OptIn(ExperimentalSharedTransitionApi::class)
val LocalSharedScope = staticCompositionLocalOf<SharedTransitionScope?> { null }

/** The page (or panel) whose coming and going drives a shared movement. */
val LocalPageScope = compositionLocalOf<AnimatedVisibilityScope?> { null }

/** What a tapped cover already knows, so its page can open on it immediately. */
data class CoverHandoff(
    val key: String,
    val title: String,
    val imageUrl: String?,
    val source: String
)

/**
 * Carries a cover from the card you tapped into the page it opens.
 *
 * The same record is often on screen several times, so only the card that was
 * actually touched takes part. That is what [CoverHandoff.source] is for.
 */
object CoverTransition {
    var active by mutableStateOf<CoverHandoff?>(null)
        private set

    fun begin(handoff: CoverHandoff) { active = handoff }
    fun preview(key: String): CoverHandoff? = active?.takeIf { it.key == key }

    fun album(id: String) = "album:$id"
    fun artist(id: String) = "artist:$id"
    fun playlist(id: String) = "playlist:$id"
    fun mix(id: String) = "mix:$id"
    fun genre(name: String) = "genre:$name"
    const val NOW_PLAYING = "now-playing"
}

@OptIn(ExperimentalSharedTransitionApi::class)
private val CoverMovement = BoundsTransform { _, _ -> spring(dampingRatio = 0.86f, stiffness = 340f) }

/** Lets this element fly to or from another one with the same [key]. */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun Modifier.sharedCover(key: String?, corner: Dp = 0.dp, enabled: Boolean = true): Modifier {
    val shared = LocalSharedScope.current
    val page = LocalPageScope.current
    if (!enabled || key == null || shared == null || page == null || !LocalMotion.current) return this
    return with(shared) {
        this@sharedCover.sharedBounds(
            sharedContentState = rememberSharedContentState(key),
            animatedVisibilityScope = page,
            boundsTransform = CoverMovement,
            clipInOverlayDuringTransition = OverlayClip(RoundedCornerShape(corner))
        )
    }
}

/** For a card: the modifier for its cover, and a click that hands the cover on. */
class CoverSource(val modifier: Modifier, val open: () -> Unit)

@Composable
fun rememberCoverSource(
    key: String?,
    title: String,
    imageUrl: String?,
    corner: Dp,
    onClick: () -> Unit
): CoverSource {
    // Survives leaving the page, so going back finds the same card again.
    val source = rememberSaveable { java.util.UUID.randomUUID().toString() }
    val scope = rememberCoroutineScope()
    val mine = CoverTransition.active.let { it != null && it.key == key && it.source == source }
    return CoverSource(
        modifier = Modifier.sharedCover(key, corner, enabled = mine),
        open = {
            if (key == null) onClick() else scope.launch {
                CoverTransition.begin(CoverHandoff(key, title, imageUrl, source))
                // One frame for the card to report where it is.
                withFrameNanos { }
                onClick()
            }
        }
    )
}

/** Swaps icons with a small pop instead of a hard cut. */
@Composable
fun MorphIcon(
    icon: ImageVector,
    contentDescription: String?,
    tint: Color,
    size: Dp,
    modifier: Modifier = Modifier
) {
    if (!LocalMotion.current) {
        Icon(icon, contentDescription, modifier.size(size), tint)
        return
    }
    AnimatedContent(
        targetState = icon,
        transitionSpec = {
            val pop = spring<Float>(dampingRatio = 0.55f, stiffness = Spring.StiffnessMedium)
            (scaleIn(pop, initialScale = 0.5f) + fadeIn()) togetherWith (scaleOut(targetScale = 0.5f) + fadeOut())
        },
        contentAlignment = Alignment.Center,
        label = "morphIcon",
        modifier = modifier
    ) { shown ->
        Icon(shown, contentDescription, Modifier.size(size), tint)
    }
}
