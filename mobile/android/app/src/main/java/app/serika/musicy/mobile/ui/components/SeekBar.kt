package app.serika.musicy.mobile.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.animation.core.Animatable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.player.PlaybackPosition

/**
 * The scrubber: a slim bar without a thumb that swells under the finger. The
 * touch area is a full 48dp tall even though the bar is not.
 *
 * Seeking happens on release, so dragging never makes the audio stutter.
 */
@Composable
fun SeekBar(position: PlaybackPosition, onSeek: (Long) -> Unit, modifier: Modifier = Modifier, songId: String? = null) {
    val palette = LocalArtPalette.current
    var held by remember { mutableStateOf<Float?>(null) }
    val seek by rememberUpdatedState(onSeek)
    val duration by rememberUpdatedState(position.durationMs)
    val thickness = animateFloatAsState(
        if (held != null) 14f else 7f,
        spring(dampingRatio = 0.7f, stiffness = Spring.StiffnessMedium),
        label = "seekBar"
    )
    val smooth = rememberSmoothPosition(position)
    val shown = held ?: position.progress
    val elapsed = (position.durationMs * shown).toLong()

    // A new song runs the bar back to the start instead of cutting to it.
    val leftover = remember { Animatable(0f) }
    val lastShown = remember { floatArrayOf(0f) }
    val motion = LocalMotion.current
    LaunchedEffect(songId) {
        val from = lastShown[0]
        if (motion && songId != null && from > 0.01f) {
            leftover.snapTo(from)
            leftover.animateTo(0f, spring(dampingRatio = 1f, stiffness = 260f))
        }
    }

    Column(modifier.fillMaxWidth()) {
        Canvas(
            Modifier
                .fillMaxWidth()
                .height(48.dp)
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        held = (down.position.x / size.width).coerceIn(0f, 1f)
                        horizontalDrag(down.id) { change ->
                            change.consume()
                            held = (change.position.x / size.width).coerceIn(0f, 1f)
                        }
                        held?.let { seek((duration * it).toLong()) }
                        held = null
                    }
                }
                .semantics {
                    contentDescription = "Position in song"
                    stateDescription = "${formatDurationMs(elapsed)} of ${formatDurationMs(position.durationMs)}"
                    progressBarRangeInfo = ProgressBarRangeInfo(shown, 0f..1f)
                    setProgress { seek((duration * it.coerceIn(0f, 1f)).toLong()); true }
                }
        ) {
            val height = thickness.value.dp.toPx()
            val top = (size.height - height) / 2f
            val radius = CornerRadius(height / 2f)
            val track = Path().apply { addRoundRect(RoundRect(0f, top, size.width, top + height, radius)) }
            val fraction = held
                ?: maxOf(
                    leftover.value,
                    if (position.durationMs > 0) (smooth.value.toFloat() / position.durationMs).coerceIn(0f, 1f) else 0f
                )
            lastShown[0] = fraction
            clipPath(track) {
                drawRect(Color.White.copy(alpha = 0.22f), Offset(0f, top), Size(size.width, height))
                drawRect(palette.accent, Offset(0f, top), Size(size.width * fraction, height))
            }
        }
        Row(Modifier.fillMaxWidth().offset(y = (-8).dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
            // Tabular figures, so the clock doesn't jitter as digits change.
            val clock: TextStyle = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum")
            Text(formatDurationMs(elapsed), style = clock, color = Color.White.copy(alpha = 0.7f))
            Text("-" + formatDurationMs(position.durationMs - elapsed), style = clock, color = Color.White.copy(alpha = 0.7f))
        }
    }
}
