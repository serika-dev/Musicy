package app.serika.musicy.mobile.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.data.model.Artist
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel

/** Every credited artist as its own link, joined exactly as credited. */
@Composable
fun ArtistLinks(
    track: Track,
    style: TextStyle,
    color: Color,
    onOpen: ((Artist) -> Unit)?,
    modifier: Modifier = Modifier,
    animate: Boolean = true
) {
    val people = track.performers
    if (onOpen == null || people.none { it.artist.id.isNotBlank() }) {
        Text(track.artistLine, style = style, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = modifier.padding(vertical = 10.dp))
        return
    }
    Row(modifier.marquee(animate), verticalAlignment = Alignment.CenterVertically) {
        people.forEach { credit ->
            Text(
                credit.artist.name,
                style = style,
                color = color,
                maxLines = 1,
                softWrap = false,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .then(
                        if (credit.artist.id.isBlank()) Modifier
                        else Modifier.clickable(
                            onClickLabel = "Go to ${credit.artist.name}",
                            role = Role.Button
                        ) { onOpen(credit.artist) }
                    )
                    // Finger room, rather than a target as thin as the letters.
                    .padding(vertical = 10.dp)
            )
            if (credit.joinPhrase.isNotEmpty()) {
                // Hard spaces: ordinary ones are dropped at the ends of a text.
                Text(credit.joinPhrase.replace(' ', '\u00A0'), style = style, color = color.copy(alpha = 0.7f), maxLines = 1, softWrap = false)
            }
        }
    }
}

/** Cover, title and artist on one line, for the capsules. Slides with the deck. */
@Composable
fun DeckStrip(
    deck: TrackDeck,
    artwork: (Track) -> String?,
    animate: Boolean,
    modifier: Modifier = Modifier,
    coverSize: Dp = 46.dp,
    titleColor: Color? = null,
    coverModifier: Modifier = Modifier
) {
    DeckLayer(deck, modifier, gap = 20.dp, fade = true) { card ->
        val colours = deck.palettes[card.id] ?: LocalArtPalette.current
        Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
            Artwork(
                url = artwork(card.track),
                contentDescription = null,
                modifier = Modifier.then(if (card.slot == 0) coverModifier else Modifier).size(coverSize),
                shape = RoundedCornerShape(9.dp)
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                ScrollingLabel(card.track.title, MaterialTheme.typography.titleSmall, titleColor ?: colours.accent, animate && card.slot == 0)
                Text(
                    card.track.artistLine,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.76f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

/**
 * What [track] has besides sound. Until that is known for a new song the answer
 * for the one before it stands, so buttons don't flicker in and out between two
 * songs of the same kind. The [next] song is looked up in advance.
 */
@Composable
fun rememberSongExtras(vm: MusicyViewModel, track: Track, next: Track?): MusicyViewModel.SongExtras {
    var shown by remember { mutableStateOf(vm.knownExtras(track) ?: MusicyViewModel.SongExtras(instrumental = false, lyrics = true)) }
    LaunchedEffect(track.id, next?.id) {
        vm.loadExtras(track)?.let { shown = it }
        next?.let { vm.loadExtras(it) }
    }
    return vm.knownExtras(track) ?: shown
}
