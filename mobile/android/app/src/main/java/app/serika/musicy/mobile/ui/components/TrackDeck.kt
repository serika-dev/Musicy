package app.serika.musicy.mobile.ui.components

import androidx.compose.animation.core.AnimationState
import androidx.compose.animation.core.animateTo
import androidx.compose.animation.core.spring
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitTouchSlopOrCancellation
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.input.pointer.util.addPointerInputChange
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.player.PlaybackUiState
import kotlin.math.abs
import kotlin.math.floor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** A song lying in the deck: 0 is the one playing, 1 the next, -1 the previous. */
@Immutable
data class DeckCard(
    val id: String,
    val track: Track,
    val slot: Int,
    /** Has been the playing song, so it is worth drawing in full while it leaves. */
    val seen: Boolean = false
)

/** The songs either side of the one that is playing, as the player reports them. */
@Immutable
data class DeckSongs(val index: Int, val current: Track, val previous: Track?, val next: Track?)

fun PlaybackUiState.deckSongs(): DeckSongs? = currentTrack?.let { track ->
    DeckSongs(
        index = currentIndex,
        current = track,
        // A queue of one that repeats would otherwise swipe to itself.
        previous = queue.getOrNull(previousIndex).takeIf { previousIndex != currentIndex },
        next = queue.getOrNull(nextIndex).takeIf { nextIndex != currentIndex }
    )
}

/**
 * Lays out the deck for [songs], keeping the identity of cards that are already
 * there so their covers don't load again.
 */
internal fun dealCards(old: List<DeckCard>, songs: DeckSongs): List<DeckCard> {
    val taken = mutableSetOf<String>()
    fun card(slot: Int, track: Track): DeckCard {
        val kept = old.firstOrNull { it.slot == slot && it.track.id == track.id && it.id !in taken }
        var id = kept?.id ?: "$slot:${track.id}"
        while (id in taken || (kept == null && old.any { it.id == id })) id += "'"
        taken += id
        return DeckCard(id, track, slot, seen = slot == 0)
    }
    // The playing song first: it has the strongest claim to its own card.
    val middle = card(0, songs.current)
    return listOfNotNull(songs.previous?.let { card(-1, it) }, middle, songs.next?.let { card(1, it) })
}

/**
 * The deck just after the song changed in [direction]: everything has moved up a
 * place, and the song that was playing is still there to be seen leaving.
 */
internal fun advanceCards(old: List<DeckCard>, songs: DeckSongs, direction: Int): List<DeckCard> {
    val moved = old.map { it.copy(slot = it.slot - direction) }.filter { abs(it.slot) <= 3 }
    val dealt = dealCards(moved, songs)
    val arriving = dealt.filter { it.slot == 0 || it.slot == direction }
    val ids = arriving.map { it.id }.toSet()
    return moved.filter { it.slot * direction < 0 && it.id !in ids } + arriving
}

/**
 * Previous, current and next song side by side, sliding as one.
 *
 * Swiping, the skip buttons and a song simply ending all go through here, so
 * every song change looks the same: the next one comes in from the side it lies
 * on. The mini player, the full player and the lyrics share one deck and can
 * never disagree about where it is.
 *
 * [offset] and [cards] always change together. When a song becomes the current
 * one, its card moves to slot 0 and the offset by exactly one page, so on screen
 * nothing jumps, whatever moment of a swipe or an animation that falls in.
 */
@Stable
class TrackDeck(private val scope: CoroutineScope) {
    var cards by mutableStateOf<List<DeckCard>>(emptyList())
        private set

    /** In pages: 0 at rest, -0.5 halfway to the next song. */
    var offset by mutableFloatStateOf(0f)
        private set

    /** Colours of every card, for a page that blends from one song to the next. */
    val palettes = mutableStateMapOf<String, ArtPalette>()

    /** Off when the listener asked for less motion. */
    var animated = true

    private var songs: DeckSongs? = null
    private var motion: Job? = null
    private var expiry: Job? = null
    private var velocity = 0f
    private var held = false
    private var pull = 0f

    /** Which way the song is about to change, once the player confirms it. */
    private var expected = 0

    val current: DeckCard? get() = cards.firstOrNull { it.slot == 0 }
    private fun has(slot: Int) = cards.any { it.slot == slot }
    fun slotOf(id: String): Int? = cards.firstOrNull { it.id == id }?.slot

    /** Tells the deck what is playing now. */
    fun update(now: DeckSongs?) {
        val before = songs
        songs = now
        val middle = current
        if (now == null) {
            motion?.cancel()
            motion = null
            offset = 0f
            cards = emptyList()
            return
        }
        if (before == null || middle == null) {
            cards = dealCards(cards, now)
            return
        }
        val moved = now.current.id != middle.track.id || (expected != 0 && now.index != before.index)
        if (!moved) {
            if (motion == null && !held) settle()
            return
        }
        val direction = when {
            expected != 0 -> expected
            now.current.id == cards.firstOrNull { it.slot == 1 }?.track?.id -> 1
            now.current.id == cards.firstOrNull { it.slot == -1 }?.track?.id -> -1
            now.index < before.index -> -1
            else -> 1
        }
        expected = 0
        expiry?.cancel()
        cards = advanceCards(cards, now, direction)
        offset += direction
        pull += direction
        if (!held) glide(0f) { settle() }
    }

    /** A skip button was pressed: the change that follows goes this way. */
    fun expect(direction: Int) {
        expected = direction
        expiry?.cancel()
        expiry = scope.launch {
            delay(1_500)
            expected = 0
        }
    }

    fun grab() {
        motion?.cancel()
        motion = null
        velocity = 0f
        held = true
        pull = offset
    }

    /** Follows the finger exactly; where there is no song it gives way less and less. */
    fun drag(pages: Float) {
        pull += pages
        offset = when {
            pull > 0f && !has(-1) -> resist(pull)
            pull < 0f && !has(1) -> -resist(-pull)
            else -> pull.coerceIn(-1f, 1f)
        }
    }

    /**
     * Lets go at [speed] pages a second. Returns which way to change song, or 0
     * when the finger didn't mean it and the song slides back.
     */
    fun release(speed: Float): Int {
        held = false
        velocity = speed
        val direction = swipeDirection(offset, speed).takeIf { it != 0 && has(it) } ?: 0
        if (direction == 0) {
            glide(0f) { settle() }
            return 0
        }
        expiry?.cancel()
        expected = direction
        // Keeps moving while the player changes song. If it never does, for
        // instance because the other device is gone, the old song comes back.
        glide(-direction.toFloat()) {
            delay(1_500)
            expected = 0
            motion = null
            glide(0f) { settle() }
        }
        return direction
    }

    private fun settle() {
        motion = null
        offset = 0f
        velocity = 0f
        songs?.let { cards = dealCards(cards, it) }
        palettes.keys.retainAll(cards.map { it.id }.toSet())
    }

    private fun glide(target: Float, then: suspend () -> Unit) {
        motion?.cancel()
        motion = scope.launch {
            if (animated) {
                AnimationState(offset, velocity).animateTo(target, GLIDE) {
                    offset = value
                    this@TrackDeck.velocity = velocity
                }
            }
            offset = target
            velocity = 0f
            then()
        }
    }

    /** The colours between the two songs in view, and how far between them. */
    internal fun blend(fallback: ArtPalette): Triple<ArtPalette, ArtPalette, Float> {
        val at = -offset
        val low = floor(at).toInt()
        fun colours(slot: Int) = (cards.firstOrNull { it.slot == slot } ?: current)?.let { palettes[it.id] } ?: fallback
        return Triple(colours(low), colours(low + 1), at - low)
    }

    private companion object {
        val GLIDE = spring(dampingRatio = 0.92f, stiffness = 300f, visibilityThreshold = 0.0008f)
        fun resist(pull: Float) = 0.28f * pull / (1f + pull)
    }
}

/**
 * Whether a swipe that ends at [offset] pages with [speed] pages a second means
 * the next song (1), the previous one (-1) or neither. A flick counts however
 * short it is; a slow drag has to cover some ground; turning back cancels.
 */
internal fun swipeDirection(offset: Float, speed: Float): Int {
    val lands = offset + speed * 0.14f
    return when {
        offset < 0f && (lands < -0.38f || (speed < -0.9f && offset < -0.015f)) && speed < 0.5f -> 1
        offset > 0f && (lands > 0.38f || (speed > 0.9f && offset > 0.015f)) && speed > -0.5f -> -1
        else -> 0
    }
}

/** Draws [content] once for every song in the deck, each in its own place. */
@Composable
fun DeckLayer(
    deck: TrackDeck,
    modifier: Modifier = Modifier,
    /** Room between two songs. */
    gap: Dp = 0.dp,
    /** Fades songs as they leave, for text that shares its line with buttons. */
    fade: Boolean = false,
    content: @Composable (DeckCard) -> Unit
) {
    Box(modifier) {
        deck.cards.forEach { card ->
            key(card.id) {
                Box(
                    Modifier
                        .matchParentSize()
                        .graphicsLayer {
                            val at = (deck.slotOf(card.id) ?: card.slot) + deck.offset
                            translationX = at * (size.width + gap.toPx())
                            alpha = when {
                                abs(at) >= 1f -> 0f
                                fade -> (1f - abs(at) * 1.25f).coerceAtLeast(0f)
                                else -> 1f
                            }
                        }
                        // Only the playing song exists for a screen reader.
                        .then(if (card.slot == 0) Modifier else Modifier.clearAndSetSemantics { })
                ) { content(card) }
            }
        }
    }
}

/** A page in the colours of its song, turning into the next one's as you swipe. */
fun Modifier.deckBackground(deck: TrackDeck, fallback: ArtPalette): Modifier = drawBehind {
    val (from, to, share) = deck.blend(fallback)
    drawRect(
        Brush.verticalGradient(
            listOf(
                lerp(from.background, to.background, share),
                lerp(from.backgroundDeep, to.backgroundDeep, share)
            )
        )
    )
}

/** What a vertical drag moves: the player over the app, or the lyrics over the player. */
interface VerticalDrag {
    /** Whether a drag starting in this direction is any use here. */
    fun accepts(upwards: Boolean): Boolean
    fun grab()
    fun drag(pixels: Float)
    fun release(pixelsPerSecond: Float)
}

/**
 * Sideways through the songs, up and down through the player. The direction is
 * decided once, at the start, so a slightly slanted swipe doesn't wobble.
 *
 * Belongs on something that stays where it is. On a part that moves along with
 * the finger, the finger would seem to stand still.
 */
fun Modifier.playerGestures(
    deck: TrackDeck,
    vertical: () -> VerticalDrag,
    onSkip: (Int) -> Unit,
    onPress: (Boolean) -> Unit = {}
): Modifier = pointerInput(deck) {
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false)
        onPress(true)
        try {
            followFinger(down.id, deck, vertical(), onSkip)
        } finally {
            onPress(false)
        }
    }
}

private suspend fun AwaitPointerEventScope.followFinger(
    pointer: androidx.compose.ui.input.pointer.PointerId,
    deck: TrackDeck,
    vertical: VerticalDrag,
    onSkip: (Int) -> Unit
) {
    var sideways = false
    var first = 0f
    val start = awaitTouchSlopOrCancellation(pointer) { change, past ->
        sideways = abs(past.x) > abs(past.y)
        first = if (sideways) past.x else past.y
        if (sideways || vertical.accepts(upwards = past.y < 0f)) change.consume()
    } ?: return

    val width = size.width.coerceAtLeast(1).toFloat()
    val speed = VelocityTracker()
    speed.addPointerInputChange(start)
    var finished = false
    if (sideways) { deck.grab(); deck.drag(first / width) } else { vertical.grab(); vertical.drag(first) }
    try {
        finished = drag(start.id) { change ->
            speed.addPointerInputChange(change)
            val moved = change.positionChange()
            if (sideways) deck.drag(moved.x / width) else vertical.drag(moved.y)
            change.consume()
        }
    } finally {
        // Also when the gesture is taken away, or the song would hang in between.
        val left = if (finished) speed.calculateVelocity() else null
        if (sideways) {
            val direction = deck.release((left?.x ?: 0f) / width)
            if (direction != 0) onSkip(direction)
        } else {
            vertical.release(left?.y ?: 0f)
        }
    }
}
