package app.serika.musicy.mobile.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.player.PlaybackUiState
import kotlin.math.abs

/** How far a drag has to travel before it counts as a gesture. */
private val SwipeThreshold = 34.dp

/**
 * The floating now-playing capsule. Sideways changes track, upwards opens the
 * full player. The capsule itself fills with colour as the song plays, so there
 * is no separate progress line to fit in.
 *
 * [progress] is a lambda on purpose: it is read while drawing, so the position
 * tick repaints this one shape instead of recomposing the app around it.
 */
@Composable
fun MiniPlayer(
    state: PlaybackUiState,
    progress: () -> Float,
    artworkUrl: String?,
    onOpen: () -> Unit,
    onTogglePlay: () -> Unit,
    onNext: () -> Unit,
    onPrevious: () -> Unit,
    modifier: Modifier = Modifier,
    animate: Boolean = true
) {
    val track = state.currentTrack ?: return
    val palette = LocalArtPalette.current
    val interaction = remember { MutableInteractionSource() }
    var dragX by remember { mutableFloatStateOf(0f) }
    var dragY by remember { mutableFloatStateOf(0f) }
    // Follows the finger at a third of the distance: enough to show the
    // gesture landed, not so much that the bar leaves the screen.
    val shift = animateFloatAsState(
        targetValue = dragX / 3f,
        animationSpec = spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMedium),
        label = "miniPlayerDrag"
    )

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(ChromeMetrics.PlayerHeight)
            .graphicsLayer { translationX = shift.value }
            .pressScale(interaction, 0.98f)
            .glass(palette.glass)
            .drawBehind {
                drawRect(
                    color = palette.accent.copy(alpha = 0.13f),
                    size = Size(size.width * progress().coerceIn(0f, 1f), size.height)
                )
            }
            .pointerInput(track.id) {
                val threshold = SwipeThreshold.toPx()
                detectDragGestures(
                    onDragEnd = {
                        val vertical = abs(dragY) > abs(dragX)
                        when {
                            vertical && dragY < -threshold -> onOpen()
                            !vertical && dragX <= -threshold -> onNext()
                            !vertical && dragX >= threshold -> onPrevious()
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
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClickLabel = "Open player",
                onClick = onOpen
            )
            .padding(start = 22.dp, end = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Artwork(
            url = artworkUrl,
            contentDescription = null,
            modifier = Modifier.sharedCover(CoverTransition.NOW_PLAYING, 9.dp).size(46.dp),
            shape = RoundedCornerShape(9.dp)
        )
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            ScrollingLabel(track.title, MaterialTheme.typography.titleSmall, palette.accent, animate)
            Text(
                track.artistLine,
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.76f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        IconButton(onClick = onTogglePlay) {
            MorphIcon(
                if (state.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                contentDescription = if (state.isPlaying) "Pause" else "Play",
                tint = palette.accent,
                size = 32.dp
            )
        }
        IconButton(onClick = onNext, enabled = state.hasNext) {
            Icon(
                Icons.Rounded.FastForward,
                contentDescription = "Next track",
                tint = palette.accent.copy(alpha = if (state.hasNext) 1f else 0.35f),
                modifier = Modifier.size(32.dp)
            )
        }
    }
}
