package app.serika.musicy.mobile.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.PlaybackUiState
import kotlin.math.abs

/**
 * The floating now-playing capsule. The capsule stays put and the song inside it
 * slides along with a swipe; pulled upwards it grows into the full player. It
 * fills with colour as the song plays, so there is no separate progress line.
 *
 * [progress] is a lambda on purpose: it is read while drawing, so the position
 * tick repaints this one shape instead of recomposing the app around it.
 */
@Composable
fun MiniPlayer(
    state: PlaybackUiState,
    deck: TrackDeck,
    sheet: PlayerSheetState,
    progress: () -> Float,
    artwork: (Track) -> String?,
    onTogglePlay: () -> Unit,
    onNext: () -> Unit,
    onSwipe: (Int) -> Unit,
    modifier: Modifier = Modifier,
    animate: Boolean = true
) {
    val palette = LocalArtPalette.current
    val interaction = remember { MutableInteractionSource() }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(ChromeMetrics.PlayerHeight)
            .onGloballyPositioned {
                // While the player is out, this is where it has to come back to.
                sheet.capsule = it.boundsInRoot()
            }
            // Gives way to the player that grows out of it.
            .graphicsLayer { alpha = (1f - sheet.progress * 10f).coerceAtLeast(0f) }
            .pressScale(interaction, 0.98f)
            .glass(palette.glass)
            .drawBehind {
                // Fades with the song it belongs to, instead of leaping back to zero.
                val here = (1f - abs(deck.offset) * 2.2f).coerceIn(0f, 1f)
                drawRect(
                    color = palette.accent.copy(alpha = 0.13f * here),
                    size = Size(size.width * progress().coerceIn(0f, 1f), size.height)
                )
            }
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClickLabel = "Open player",
                onClick = sheet::open
            )
            .playerGestures(
                deck = deck,
                vertical = { sheet },
                onSkip = onSwipe,
                onPress = { sheet.expecting = it }
            )
            .padding(end = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        DeckStrip(
            deck = deck,
            artwork = artwork,
            animate = animate,
            modifier = Modifier.weight(1f).fillMaxHeight().clipToBounds().padding(start = 22.dp),
            coverModifier = Modifier.onGloballyPositioned { if (deck.offset == 0f) sheet.thumb = it.boundsInRoot() }
        )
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
