package app.serika.musicy.mobile.ui.components

import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.Canvas
import androidx.compose.animation.core.animateFloatAsState
import android.view.HapticFeedbackConstants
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
    SingStatus.LOADING -> "Turn the vocals down and sing along."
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

private fun percent(vocals: Float) = "${(vocals * 100).roundToInt()}%"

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
                    Text(percent(vocals), style = MaterialTheme.typography.bodyLarge, color = OnSurfaceVariant)
                }
                Slider(
                    value = vocals,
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
                        "This song's vocal-free version is a different recording, so its vocals are off below 70% and fully on above it.",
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
fun SingCapsule(vm: MusicyViewModel, modifier: Modifier = Modifier, sideways: Boolean = false) {
    val state by Sing.state.collectAsState()
    val on by Sing.on.collectAsState()
    val haptics = vm.settings.collectAsState().value.hapticFeedback
    var sheet by remember { mutableStateOf(false) }
    val singing = state.status == SingStatus.SINGING && !vm.isRemoteControlling

    val mic: @Composable () -> Unit = {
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
    if (sideways) {
        Row(modifier, verticalAlignment = Alignment.CenterVertically) {
            if (singing) VocalRow(vm, Modifier.width(210.dp))
            Spacer(Modifier.width(8.dp))
            mic()
        }
    } else {
        Column(
            modifier = modifier,
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (singing) {
                val vocals by Sing.vocals.collectAsState()
                Text(percent(vocals), style = MaterialTheme.typography.labelLarge, color = Color.White)
                VocalSlider(onChange = vm::setSingVocals, onDone = vm::saveSingVocals)
            }
            mic()
        }
    }
    if (sheet) SingSheet(vm, onDismiss = { sheet = false })
}

/** The mic. Never a spinner: Sing is on the moment it is tapped. */
@Composable
fun SingIcon(state: SingState, contentDescription: String?, modifier: Modifier = Modifier.size(22.dp)) {
    Icon(Icons.Default.MicExternalOn, contentDescription = contentDescription, modifier = modifier)
}

@Composable
private fun VocalSlider(onChange: (Float) -> Unit, onDone: () -> Unit) {
    val vocals by Sing.vocals.collectAsState()
    val shown = vocals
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
                stateDescription = percent(vocals)
                progressBarRangeInfo = ProgressBarRangeInfo(shown, 0f..1f, 0)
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

/**
 * The vocal volume, right in the player while Sing is on: slide or tap anywhere
 * on the bar. It ticks at both ends, so silent and full are easy to find by feel.
 */
@Composable
fun VocalRow(vm: MusicyViewModel, modifier: Modifier = Modifier) {
    val vocals by Sing.vocals.collectAsState()
    val palette = LocalArtPalette.current
    val view = LocalView.current
    var held by remember { mutableStateOf(false) }
    val thickness = animateFloatAsState(if (held) 16f else 9f, label = "vocalBar")
    fun put(value: Float) {
        // Close to an end means that end.
        val next = if (value < 0.02f) 0f else if (value > 0.98f) 1f else value
        val before = Sing.vocals.value
        if (next != before && (next == 0f || next == 1f)) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        vm.setSingVocals(next)
    }
    Row(modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Vocals", style = MaterialTheme.typography.labelLarge, color = Color.White)
        Canvas(
            Modifier
                .weight(1f)
                .padding(horizontal = 14.dp)
                .fillMaxHeight()
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        held = true
                        put((down.position.x / size.width).coerceIn(0f, 1f))
                        horizontalDrag(down.id) { change ->
                            change.consume()
                            put((change.position.x / size.width).coerceIn(0f, 1f))
                        }
                        held = false
                        vm.saveSingVocals()
                    }
                }
                .semantics {
                    contentDescription = "Vocal volume"
                    stateDescription = percent(vocals)
                    progressBarRangeInfo = ProgressBarRangeInfo(vocals, 0f..1f)
                    setProgress {
                        put(it.coerceIn(0f, 1f))
                        vm.saveSingVocals()
                        true
                    }
                }
        ) {
            val height = thickness.value.dp.toPx()
            val top = (size.height - height) / 2f
            val bar = Path().apply { addRoundRect(RoundRect(0f, top, size.width, top + height, CornerRadius(height / 2f))) }
            clipPath(bar) {
                drawRect(Color.White.copy(alpha = 0.22f), Offset(0f, top), Size(size.width, height))
                drawRect(palette.accent, Offset(0f, top), Size(size.width * vocals, height))
            }
        }
        Text(
            percent(vocals),
            style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum"),
            color = palette.accent,
            textAlign = TextAlign.End,
            modifier = Modifier.width(44.dp)
        )
    }
}
