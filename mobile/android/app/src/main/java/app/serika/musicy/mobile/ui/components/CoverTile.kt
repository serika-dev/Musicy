package app.serika.musicy.mobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.data.model.Genre
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.ui.theme.ArtTheme
import coil.compose.AsyncImage
import coil.request.ImageRequest
import java.text.NumberFormat

/** Categories without a cover get a stable colour from their name. */
internal fun categoryColors(name: String): List<Color> {
    // Picked by hand: every one of these stays rich with white text on it.
    val hues = listOf(258f, 282f, 312f, 338f, 6f, 22f, 172f, 196f, 212f, 232f)
    val hue = hues[(name.lowercase().hashCode().toLong() and 0xFFFFFFFFL).mod(hues.size)]
    return listOf(Color.hsl(hue, 0.48f, 0.36f), Color.hsl((hue + 24f) % 360f, 0.52f, 0.2f))
}

/** "1,545 songs", "1 song". */
fun songCount(count: Int): String =
    "${NumberFormat.getIntegerInstance().format(count)} ${if (count == 1) "song" else "songs"}"

/**
 * A cover that melts into its own colour, with something written on it. The
 * shade is always dark enough for white text, whatever the cover is.
 */
@Composable
fun CoverTile(
    title: String,
    coverUrl: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    coverKey: String? = null,
    corner: Dp = 22.dp,
    /** Where the cover starts to turn into its colour, from the top. */
    meltFrom: Float = 0.12f,
    content: @Composable BoxScope.() -> Unit
) {
    val fallback = remember(title) { categoryColors(title) }
    val palette = rememberArtPalette(coverUrl)
    val shade = lerp(palette?.background ?: fallback[1], Color.Black, 0.3f)
    val interaction = remember { MutableInteractionSource() }
    val source = rememberCoverSource(coverKey, title, coverUrl, corner, onClick)
    ArtTheme(palette ?: LocalArtPalette.current) {
        Box(
            modifier
                .pressScale(interaction, 0.965f)
                .clip(RoundedCornerShape(corner))
                .background(Brush.linearGradient(fallback))
                .clickable(
                    interactionSource = interaction,
                    indication = null,
                    onClickLabel = "Open $title",
                    role = Role.Button,
                    onClick = source.open
                )
        ) {
            if (!coverUrl.isNullOrBlank()) {
                AsyncImage(
                    model = ImageRequest.Builder(LocalContext.current).data(coverUrl).crossfade(180).build(),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    // Faces sit in the upper half of most covers.
                    alignment = BiasAlignment(0f, -0.4f),
                    modifier = source.modifier.matchParentSize()
                )
            }
            Box(
                Modifier.matchParentSize().drawWithCache {
                    val melt = Brush.verticalGradient(
                        meltFrom to Color.Transparent,
                        meltFrom + (1f - meltFrom) * 0.52f to shade.copy(alpha = 0.82f),
                        1f to shade
                    )
                    onDrawBehind { drawRect(melt) }
                }
            )
            content()
        }
    }
}

/** A category, wearing the cover of one of its most played albums. */
@Composable
fun GenreTile(
    genre: Genre,
    coverUrl: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    large: Boolean = false
) {
    CoverTile(genre.name, coverUrl, onClick, modifier, coverKey = CoverTransition.genre(genre.name)) {
        Column(Modifier.align(Alignment.BottomStart).padding(if (large) 18.dp else 14.dp)) {
            Text(
                genre.name,
                style = if (large) MaterialTheme.typography.displayMedium else MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                songCount(genre.count),
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.8f)
            )
        }
    }
}

/** A mix or album given room: its cover, its name and a way to start it. */
@Composable
fun PlayableCover(
    title: String,
    subtitle: String?,
    coverUrl: String?,
    coverKey: String?,
    onOpen: () -> Unit,
    onPlay: () -> Unit,
    modifier: Modifier = Modifier
) {
    CoverTile(title, coverUrl, onOpen, modifier, coverKey = coverKey, corner = 26.dp, meltFrom = 0.34f) {
        Row(
            Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.8f),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            Spacer(Modifier.width(12.dp))
            GlassButton(onPlay, "Play $title", size = 50.dp, filled = true) {
                Icon(
                    Icons.Rounded.PlayArrow,
                    contentDescription = "Play $title",
                    tint = LocalArtPalette.current.onAccent,
                    modifier = Modifier.size(30.dp)
                )
            }
        }
    }
}

/** Songs four to a page, swiped sideways, so a long list costs little height. */
@Composable
fun SongPages(
    tracks: List<Track>,
    currentTrackId: String?,
    isPlaying: Boolean,
    likedIds: Set<String>,
    chrome: TrackListChrome,
    resolveArtwork: (Track) -> String?,
    onPlay: (Int) -> Unit,
    onToggleLike: (Track) -> Unit,
    onMore: (Track) -> Unit,
    perPage: Int = 4
) {
    val state = rememberLazyListState()
    val pages = remember(tracks) { tracks.chunked(perPage) }
    val screen = LocalConfiguration.current.screenWidthDp
    // The next page peeks in, which is what says there is one.
    val width = if (pages.size == 1) screen.dp else minOf(screen - 44, 420).dp
    LazyRow(state = state, flingBehavior = rememberSnapFlingBehavior(state)) {
        itemsIndexed(pages, key = { index, _ -> index }) { page, songs ->
            Column(Modifier.width(width)) {
                songs.forEachIndexed { row, track ->
                    val index = page * perPage + row
                    TrackRow(
                        track = track,
                        artworkUrl = resolveArtwork(track),
                        isCurrent = track.id == currentTrackId,
                        isPlaying = isPlaying,
                        isLiked = track.id in likedIds,
                        isDownloaded = track.id in chrome.downloadedIds,
                        isDownloading = track.id in chrome.downloadingIds,
                        selected = chrome.selectedIds?.let { track.id in it },
                        onClick = {
                            val toggle = chrome.onToggleSelect
                            if (toggle != null && chrome.selectedIds != null) toggle(track) else onPlay(index)
                        },
                        onLongClick = chrome.onToggleSelect?.let { toggle -> { toggle(track) } },
                        onToggleLike = { onToggleLike(track) },
                        onMore = { onMore(track) }
                    )
                }
            }
        }
    }
}
