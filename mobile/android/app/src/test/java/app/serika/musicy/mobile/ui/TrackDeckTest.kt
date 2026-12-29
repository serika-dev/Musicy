package app.serika.musicy.mobile.ui

import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.data.model.ArtistCredit
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.data.network.SizedCovers
import app.serika.musicy.mobile.player.PlaybackUiState
import app.serika.musicy.mobile.ui.components.DeckCard
import app.serika.musicy.mobile.ui.components.DeckSongs
import app.serika.musicy.mobile.ui.components.advanceCards
import app.serika.musicy.mobile.ui.components.dealCards
import app.serika.musicy.mobile.ui.components.deckSongs
import app.serika.musicy.mobile.ui.components.landsOpen
import app.serika.musicy.mobile.ui.components.swipeDirection
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TrackDeckTest {
    private val songs = List(6) { Track(id = "s$it", title = "Song $it") }
    private fun at(i: Int) = DeckSongs(i, songs[i], songs.getOrNull(i - 1), songs.getOrNull(i + 1))
    private fun List<DeckCard>.slots() = sortedBy { it.slot }.map { it.slot to it.track.id }
    private fun List<DeckCard>.id(slot: Int) = first { it.slot == slot }.id

    @Test
    fun `the next card becomes the current one without being rebuilt`() {
        val before = dealCards(emptyList(), at(2))
        assertEquals(listOf(-1 to "s1", 0 to "s2", 1 to "s3"), before.slots())
        val after = advanceCards(before, at(3), 1)
        assertEquals(before.id(1), after.id(0))
        assertEquals(before.id(0), after.id(-1))
        assertEquals(listOf(-2 to "s1", -1 to "s2", 0 to "s3", 1 to "s4"), after.slots())
        assertEquals(listOf(-1 to "s2", 0 to "s3", 1 to "s4"), dealCards(after, at(3)).slots())
        assertEquals(after.id(0), dealCards(after, at(3)).id(0))
    }

    @Test
    fun `going back mirrors going forward`() {
        val before = dealCards(emptyList(), at(2))
        val after = advanceCards(before, at(1), -1)
        assertEquals(before.id(-1), after.id(0))
        assertEquals(listOf(-1 to "s0", 0 to "s1", 1 to "s2", 2 to "s3"), after.slots())
    }

    @Test
    fun `a jump shows the song you leave, not the one that lay beside it`() {
        val after = advanceCards(dealCards(emptyList(), at(0)), at(4), 1)
        assertEquals("s0", after.first { it.slot == -1 }.track.id)
        assertEquals("s4", after.first { it.slot == 0 }.track.id)
    }

    @Test
    fun `every card has its own name, even in a queue of two that repeats`() {
        val two = DeckSongs(0, songs[0], songs[1], songs[1])
        var cards = dealCards(emptyList(), two)
        repeat(8) { turn ->
            assertEquals(cards.size, cards.map { it.id }.toSet().size)
            val (now, other) = if (turn % 2 == 0) songs[1] to songs[0] else songs[0] to songs[1]
            cards = advanceCards(cards, DeckSongs(turn % 2, now, other, other), 1)
            assertEquals(cards.size, cards.map { it.id }.toSet().size)
            assertEquals(now.id, cards.single { it.slot == 0 }.track.id)
        }
    }

    @Test
    fun `quick skipping never piles up cards`() {
        var cards = dealCards(emptyList(), at(0))
        for (i in 1..5) cards = advanceCards(cards, at(i), 1)
        assertTrue(cards.size <= 5)
        assertEquals("s5", cards.single { it.slot == 0 }.track.id)
    }

    @Test
    fun `a single song on repeat has nothing beside it`() {
        val state = PlaybackUiState(currentTrack = songs[0], queue = songs.take(1), nextIndex = 0, previousIndex = 0)
        assertNull(state.deckSongs()!!.next)
        assertNull(state.deckSongs()!!.previous)
    }

    @Test
    fun `what a swipe means`() {
        assertEquals(1, swipeDirection(-0.5f, 0f))
        assertEquals("a short flick", 1, swipeDirection(-0.06f, -2f))
        assertEquals("a slow nudge", 0, swipeDirection(-0.2f, 0f))
        assertEquals("changed their mind", 0, swipeDirection(-0.5f, 2f))
        assertEquals(-1, swipeDirection(0.5f, 0f))
        assertEquals(0, swipeDirection(0f, 0f))
    }

    @Test
    fun `where the player ends up`() {
        assertFalse("flicked down", landsOpen(wasOpen = true, progress = 0.95f, speed = -2f))
        assertTrue("barely moved", landsOpen(wasOpen = true, progress = 0.9f, speed = 0f))
        assertFalse("pulled well down", landsOpen(wasOpen = true, progress = 0.6f, speed = 0f))
        assertTrue("flicked up", landsOpen(wasOpen = false, progress = 0.05f, speed = 2f))
    }

    @Test
    fun `artists are credited in order with their own joins`() {
        val people = listOf(Artist("a", "A"), Artist("b", "B"), Artist("c", "C"))
        assertEquals("A, B & C", Track("1", "t", artist = people[0], featuredArtists = people.drop(1)).artistLine)
        assertEquals("A feat. C", Track("1", "t", credits = listOf(ArtistCredit(people[0], joinPhrase = " feat. "), ArtistCredit(people[2]))).artistLine)
        assertEquals("Unknown artist", Track("1", "t").artistLine)
    }

    @Test
    fun `cover addresses match the website's`() {
        val b2 = "https://f003.backblazeb2.com/file/SerikaMusic/"
        assertEquals("/art/384/SerikaMusic/covers/a_b(1).jpg.webp", SizedCovers.storedCover("${b2}covers/a_b(1).jpg", 384))
        assertEquals("/art/128/SerikaMusic/%E8%8A%B1%201.png.webp", SizedCovers.storedCover("${b2}花 1.png", 128))
        assertNull(SizedCovers.storedCover("https://example.com/a.jpg", 384))
        assertNull(SizedCovers.storedCover("${b2}song.flac", 384))
    }
}
