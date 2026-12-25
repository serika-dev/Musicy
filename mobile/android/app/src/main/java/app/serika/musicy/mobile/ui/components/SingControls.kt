package app.serika.musicy.mobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MicExternalOn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.player.sing.Sing
import app.serika.musicy.mobile.player.sing.SingState
import app.serika.musicy.mobile.player.sing.SingStatus
import app.serika.musicy.mobile.ui.theme.OnSurfaceVariant
import app.serika.musicy.mobile.ui.theme.Outline
import app.serika.musicy.mobile.ui.theme.Primary
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import kotlin.math.roundToInt

private fun SingState.note(): String = when (status) {
    SingStatus.CHECKING -> "Checking this song…"
    SingStatus.READY -> "Turn the vocals down and sing along."
    SingStatus.LOADING -> "Getting the song ready…"
    SingStatus.SINGING -> ""
    SingStatus.FAILED -> "This song couldn't be loaded. Turn Sing off and on to try again."
    SingStatus.OFFLINE -> "Sing needs an internet connection."
    SingStatus.PREPARING -> "The vocals are being removed. This song can be sung soon."
    SingStatus.MISSING -> "There's no version without vocals yet." + when (request) {
        "premium" -> " Premium members can ask for one."
        "signin" -> " Sign in with Premium to ask for one."
        else -> ""
    }
    SingStatus.INSTRUMENTAL -> "This song has no vocals, so just sing along."
    SingStatus.UNAVAILABLE -> "Sing isn't available for this song."
}

/** What the slider shows: some songs only have vocals on or off. */
private fun SingState.shown(vocals: Float) = if (blend) vocals else vocals.roundToInt().toFloat()

private fun SingState.label(vocals: Float) = when {
    blend -> "${(vocals * 100).roundToInt()}%"
    vocals >= 0.5f -> "On"
    else -> "Off"
}

/** Everything about Sing: on or off, vocal volume, asking for a song. */
@Composable
fun SingSheet(vm: MusicyViewModel, onDismiss: () -> Unit) {
    val state by Sing.state.collectAsState()
    val on by Sing.on.collectAsState()
    val vocals by Sing.vocals.collectAsState()
    val remote = vm.isRemoteControlling

    MusicySheet(onDismiss = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Sing", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                Switch(
                    checked = on,
                    onCheckedChange = vm::setSing,
                    modifier = Modifier.semantics { contentDescription = "Sing" }
                )
            }
            if (state.status == SingStatus.SINGING && !remote) {
                Row {
                    Text("Vocals", style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                    Text(state.label(vocals), style = MaterialTheme.typography.bodyLarge, color = OnSurfaceVariant)
                }
                Slider(
                    value = state.shown(vocals),
                    onValueChange = vm::setSingVocals,
                    onValueChangeFinished = vm::saveSingVocals,
                    modifier = Modifier.semantics { contentDescription = "Vocals" },
                    colors = SliderDefaults.colors(
                        thumbColor = Primary,
                        activeTrackColor = Primary,
                        inactiveTrackColor = Outline
                    )
                )
                if (!state.blend) {
                    Text(
                        "This instrumental is a different recording, so the vocals can only be on or off.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = OnSurfaceVariant
                    )
                }
            } else {
                Text(
                    if (remote) "Sing works on the device that plays the music." else state.note(),
                    style = MaterialTheme.typography.bodyMedium,
                    color = OnSurfaceVariant
                )
            }
            if (state.status == SingStatus.MISSING && state.request == "yes" && !remote) {
                FilledTonalButton(enabled = !state.asking, onClick = Sing::ask) { Text("Remove the vocals") }
            }
            state.askError?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

/** Next to the lyrics: the mic, with the vocal volume standing on top of it. */
@Composable
fun SingCapsule(vm: MusicyViewModel, modifier: Modifier = Modifier) {
    val state by Sing.state.collectAsState()
    val on by Sing.on.collectAsState()
    val haptics = vm.settings.collectAsState().value.hapticFeedback
    var sheet by remember { mutableStateOf(false) }
    val singing = state.status == SingStatus.SINGING && !vm.isRemoteControlling

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (singing) VocalSlider(state, onChange = vm::setSingVocals, onDone = vm::saveSingVocals)
        FilledIconButton(
            onClick = rememberHapticClick(haptics) {
                when {
                    singing -> vm.setSing(false)
                    state.status == SingStatus.READY && !on && !vm.isRemoteControlling -> vm.setSing(true)
                    else -> sheet = true
                }
            },
            modifier = Modifier.size(48.dp),
            colors = IconButtonDefaults.filledIconButtonColors(
                containerColor = if (singing) Color.White else Color.White.copy(alpha = 0.15f),
                contentColor = if (singing) Color.Black else Color.White
            )
        ) {
            SingIcon(state, contentDescription = if (singing) "Turn Sing off" else "Sing")
        }
    }
    if (sheet) SingSheet(vm, onDismiss = { sheet = false })
}

/** The mic, or a spinner while the song is being prepared. */
@Composable
fun SingIcon(state: SingState, contentDescription: String?, modifier: Modifier = Modifier.size(22.dp)) {
    if (state.status == SingStatus.LOADING) {
        CircularProgressIndicator(modifier = modifier, strokeWidth = 2.dp, color = LocalContentColor.current)
    } else {
        Icon(Icons.Default.MicExternalOn, contentDescription = contentDescription, modifier = modifier)
    }
}

@Composable
private fun VocalSlider(state: SingState, onChange: (Float) -> Unit, onDone: () -> Unit) {
    val vocals by Sing.vocals.collectAsState()
    val shown = state.shown(vocals)
    val change by rememberUpdatedState(onChange)
    val done by rememberUpdatedState(onDone)
    Box(
        modifier = Modifier
            .size(width = 48.dp, height = 160.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.15f))
            .pointerInput(Unit) {
                detectVerticalDragGestures(onDragEnd = { done() }, onDragCancel = { done() }) { pointer, amount ->
                    pointer.consume()
                    change((Sing.vocals.value - amount / size.height).coerceIn(0f, 1f))
                }
            }
            .pointerInput(Unit) {
                detectTapGestures {
                    change((1f - it.y / size.height).coerceIn(0f, 1f))
                    done()
                }
            }
            .semantics(mergeDescendants = true) {
                contentDescription = "Vocals"
                stateDescription = state.label(vocals)
                progressBarRangeInfo = ProgressBarRangeInfo(shown, 0f..1f, if (state.blend) 0 else 1)
                setProgress {
                    change(it.coerceIn(0f, 1f))
                    done()
                    true
                }
            },
        contentAlignment = Alignment.BottomCenter
    ) {
        Box(Modifier.fillMaxWidth().fillMaxHeight(shown).background(Color.White))
    }
}

/** One of the buttons under the player: an icon with its name below it. */
@Composable
fun PlayerAction(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    active: Boolean = false,
    icon: @Composable () -> Unit
) {
    TextButton(
        onClick = onClick,
        modifier = modifier,
        contentPadding = PaddingValues(vertical = 8.dp),
        colors = ButtonDefaults.textButtonColors(contentColor = if (active) Primary else OnSurfaceVariant)
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            icon()
            Spacer(Modifier.height(4.dp))
            Text(label, style = MaterialTheme.typography.labelMedium, maxLines = 1)
        }
    }
}
