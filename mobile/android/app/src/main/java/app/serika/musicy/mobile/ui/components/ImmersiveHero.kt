package app.serika.musicy.mobile.ui.components

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest

data class HeroArtist(
    val name: String,
    val imageUrl: String?,
    val verified: Boolean,
    val onClick: (() -> Unit)?
)

/**
 * The header of every album, artist, playlist and mix: the cover runs edge to
 * edge behind the status bar, goes out of focus towards its lower edge and
 * dissolves into the page colour, with the title sitting on the dissolve.
 */
@Composable
fun ImmersiveHero(
    title: String,
    artworkUrl: String?,
    listState: LazyListState,
    meta: String?,
    isPlaying: Boolean,
    onPlay: () -> Unit,
    onShuffle: () -> Unit,
    modifier: Modifier = Modifier,
    tags: List<String> = emptyList(),
    artist: HeroArtist? = null,
    subtitle: String? = null,
    coverKey: String? = null,
    actions: @Composable RowScope.() -> Unit = {}
) {
    val palette = LocalArtPalette.current
    val screen = LocalConfiguration.current
    val artHeight = heroArtHeight(screen)
    val textTop = artHeight - 92.dp

    Box(modifier.fillMaxWidth()) {
        MeltingArtwork(
            url = artworkUrl,
            palette = palette,
            modifier = Modifier
                .sharedCover(coverKey, enabled = coverKey != null && CoverTransition.preview(coverKey) != null)
                .fillMaxWidth()
                .height(artHeight)
                .graphicsLayer {
                    // The cover trails the text while scrolling. Read here, in
                    // the draw phase, so scrolling never recomposes the header.
                    if (listState.firstVisibleItemIndex == 0) {
                        translationY = listState.firstVisibleItemScrollOffset * 0.35f
                    }
                }
        )
        Column(Modifier.fillMaxWidth().padding(top = textTop, start = 20.dp, end = 20.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.displayMedium.copy(
                    fontWeight = FontWeight.Black,
                    fontSize = if (title.length > 22) 28.sp else 36.sp,
                    lineHeight = if (title.length > 22) 32.sp else 40.sp,
                    brush = Brush.horizontalGradient(
                        listOf(lerp(palette.accent, Color.White, 0.25f), Color.White)
                    )
                ),
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.semantics { heading() }
            )
            if (tags.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { tags.forEach { HeroTag(it) } }
            }
            if (artist != null) {
                Spacer(Modifier.height(4.dp))
                HeroArtistRow(artist)
            }
            if (!subtitle.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.86f),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (!meta.isNullOrBlank()) {
                Spacer(Modifier.height(4.dp))
                Text(
                    meta,
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                    color = palette.soft
                )
            }
            Spacer(Modifier.height(14.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                actions()
                Spacer(Modifier.weight(1f))
                IconButton(onClick = onShuffle) {
                    Icon(Icons.Rounded.Shuffle, contentDescription = "Shuffle", tint = palette.accent)
                }
                GlassButton(
                    onClick = onPlay,
                    label = if (isPlaying) "Pause" else "Play",
                    size = 66.dp,
                    filled = true
                ) {
                    MorphIcon(
                        if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                        contentDescription = if (isPlaying) "Pause" else "Play",
                        tint = palette.onAccent,
                        size = 38.dp
                    )
                }
            }
            Spacer(Modifier.height(16.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .drawWithContent { drawRect(palette.soft.copy(alpha = 0.45f)) }
            )
            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun HeroTag(label: String) {
    val palette = LocalArtPalette.current
    Text(
        label,
        style = MaterialTheme.typography.labelMedium,
        color = palette.soft,
        modifier = Modifier
            .clip(CircleShape)
            .drawWithContent {
                drawRect(Color.White.copy(alpha = 0.08f))
                drawContent()
            }
            .border(1.dp, palette.soft.copy(alpha = 0.5f), CircleShape)
            .padding(horizontal = 9.dp, vertical = 3.dp)
    )
}

@Composable
private fun HeroArtistRow(artist: HeroArtist) {
    val palette = LocalArtPalette.current
    Row(
        modifier = Modifier
            .clip(CircleShape)
            .then(if (artist.onClick != null) Modifier.clickable(onClick = artist.onClick) else Modifier)
            .heightIn(min = 44.dp)
            .padding(end = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Artwork(
            url = artist.imageUrl,
            contentDescription = null,
            shape = CircleShape,
            icon = Icons.Rounded.Person,
            modifier = Modifier.size(26.dp)
        )
        Spacer(Modifier.width(9.dp))
        Text(
            artist.name,
            style = MaterialTheme.typography.titleSmall,
            color = palette.accent,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
        if (artist.verified) {
            Spacer(Modifier.width(4.dp))
            Icon(
                Icons.Rounded.Check,
                contentDescription = "Verified artist",
                tint = palette.accent,
                modifier = Modifier.size(15.dp)
            )
        }
    }
}

/**
 * Tall on a phone, but never more than about half the screen, so landscape and
 * tablets still show songs without scrolling.
 */
fun heroArtHeight(screen: android.content.res.Configuration): androidx.compose.ui.unit.Dp =
    minOf(screen.screenWidthDp * 1.3f, screen.screenHeightDp * 0.52f).dp

/** A cover that loses focus towards its lower edge and dissolves into the page. */
@Composable
fun MeltingArtwork(
    url: String?,
    palette: ArtPalette,
    modifier: Modifier = Modifier,
    /** Darkness behind anything laid over the top of the cover. */
    topShade: Float = 0.38f,
    /** Dissolve to the right instead of downwards, for a screen lying on its side. */
    sideways: Boolean = false
) {
    val context = LocalContext.current
    fun melt(vararg stops: Pair<Float, Color>): Brush =
        if (sideways) Brush.horizontalGradient(*stops) else Brush.verticalGradient(*stops)
    Box(
        modifier
            .clipToBounds()
            // Dissolves into whatever is behind it instead of fading to a fixed
            // colour, so there can be no seam against a page gradient.
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithCache {
                val dissolve = melt((if (sideways) 0.6f else 0.72f) to Color.Black, 1f to Color.Transparent)
                onDrawWithContent {
                    drawContent()
                    drawRect(dissolve, blendMode = BlendMode.DstIn)
                }
            }
    ) {
        if (url.isNullOrBlank()) {
            Box(
                Modifier.fillMaxSize().drawWithCache {
                    val wash = Brush.verticalGradient(listOf(palette.accent.copy(alpha = 0.7f), palette.background))
                    onDrawBehind { drawRect(wash) }
                }
            )
        } else {
            AsyncImage(
                model = ImageRequest.Builder(context).data(url).crossfade(180).build(),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
            // The same cover, tiny: scaled up it is already soft, so the blur on
            // top stays cheap and Android versions without blur look right too.
            AsyncImage(
                model = ImageRequest.Builder(context).data(url).size(40).build(),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithCache {
                        val mask = melt(
                            0.56f to Color.Transparent,
                            0.8f to Color.Black
                        )
                        onDrawWithContent {
                            drawContent()
                            drawRect(mask, blendMode = BlendMode.DstIn)
                        }
                    }
                    .blur(18.dp)
            )
        }
        Box(
            Modifier.fillMaxSize().drawWithCache {
                val fade = melt(
                    0.5f to palette.background.copy(alpha = 0f),
                    0.78f to palette.background.copy(alpha = 0.55f),
                    1f to palette.background
                )
                // Keeps the clock and battery readable over a white cover.
                val top = Brush.verticalGradient(
                    0f to Color.Black.copy(alpha = topShade),
                    (if (topShade > 0.5f) 0.34f else 0.16f) to Color.Transparent
                )
                onDrawBehind {
                    drawRect(top)
                    drawRect(fade)
                }
            }
        )
    }
}
