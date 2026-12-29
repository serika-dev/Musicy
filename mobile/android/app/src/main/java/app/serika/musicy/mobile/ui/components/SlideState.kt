package app.serika.musicy.mobile.ui.components

import androidx.compose.animation.core.AnimationState
import androidx.compose.animation.core.animateTo
import androidx.compose.animation.core.spring
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Something that slides up over the page and can be pulled back down: it is
 * wherever the finger puts it, and carries on at the finger's speed when let go.
 */
@Stable
open class SlideState(private val scope: CoroutineScope, open: Boolean = false) : VerticalDrag {
    /** 0 away, 1 fully open. */
    var progress by mutableFloatStateOf(if (open) 1f else 0f)
        private set

    /** Where it is, or is heading. */
    var isOpen by mutableStateOf(open)
        private set

    /** Built ahead of time: a finger is resting on whatever opens it. */
    var expecting by mutableStateOf(false)

    var animated = true

    /** Distance between closed and open, in pixels. */
    var travel = 1_000f

    val isPresent by derivedStateOf { isOpen || expecting || progress > 0f }

    /** Covers everything, so what is behind needn't be drawn. */
    val isFull by derivedStateOf { progress >= 1f }

    private var motion: Job? = null
    private var velocity = 0f

    fun open() = head(true)
    fun close() = head(false)

    /** Gives way a little while the back gesture is held. */
    fun peek(share: Float) {
        motion?.cancel()
        progress = 1f - 0.16f * share.coerceIn(0f, 1f)
    }

    override fun accepts(upwards: Boolean) = upwards != isOpen || progress in 0.001f..0.999f

    override fun grab() {
        motion?.cancel()
        velocity = 0f
    }

    override fun drag(pixels: Float) {
        progress = (progress - pixels / travel.coerceAtLeast(1f)).coerceIn(0f, 1f)
    }

    override fun release(pixelsPerSecond: Float) {
        velocity = -pixelsPerSecond / travel.coerceAtLeast(1f)
        head(landsOpen(isOpen, progress, velocity))
    }

    private fun head(open: Boolean) {
        isOpen = open
        val target = if (open) 1f else 0f
        motion?.cancel()
        motion = scope.launch {
            if (animated) {
                AnimationState(progress, velocity).animateTo(target, RISE) {
                    progress = value.coerceIn(0f, 1f)
                    this@SlideState.velocity = velocity
                }
            }
            progress = target
            velocity = 0f
        }
    }

    private companion object {
        val RISE = spring(dampingRatio = 0.95f, stiffness = 340f, visibilityThreshold = 0.0008f)
    }
}

/** A flick decides by itself; otherwise a third of the way is enough. */
internal fun landsOpen(wasOpen: Boolean, progress: Float, speed: Float): Boolean = when {
    speed > 0.7f -> true
    speed < -0.7f -> false
    wasOpen -> progress > 0.72f
    else -> progress > 0.28f
}

/** The full player, which grows out of the capsule at the bottom of the screen. */
@Stable
class PlayerSheetState(scope: CoroutineScope, open: Boolean = false) : SlideState(scope, open) {
    /** Where the capsule and the cover in it are, for the player to grow out of. */
    var capsule by mutableStateOf(Rect.Zero)
    var thumb by mutableStateOf(Rect.Zero)
}
