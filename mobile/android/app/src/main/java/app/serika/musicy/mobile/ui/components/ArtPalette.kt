package app.serika.musicy.mobile.ui.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.BitmapDrawable
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.produceState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.core.graphics.ColorUtils
import androidx.palette.graphics.Palette
import app.serika.musicy.mobile.ui.theme.Background
import app.serika.musicy.mobile.ui.theme.BaseOnSurfaceVariant
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import kotlin.math.abs
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Everything a page needs to dress itself in its cover art.
 *
 * [background] is taken from the lower part of the cover, because that is the
 * edge the page has to continue from. [accent] is a second, contrasting colour
 * from anywhere in the cover. Both are nudged until text on them is readable,
 * so a neon or white sleeve can never produce an illegible page.
 */
@Immutable
data class ArtPalette(
    val background: Color,
    val backgroundDeep: Color,
    /** Titles, icons and filled buttons. */
    val accent: Color,
    /** Content placed on top of [accent]. */
    val onAccent: Color,
    /** Secondary text: the background's own hue, lifted until readable. */
    val soft: Color,
    /** Laid over blurred content inside glass controls. */
    val glass: Color
) {
    companion object {
        val Default = ArtPalette(
            background = Background,
            backgroundDeep = Background,
            // The brand violet, lifted enough to read as text on near-black.
            accent = Color(0xFFC3A6FF),
            onAccent = Color(0xFF1C0B3A),
            soft = BaseOnSurfaceVariant,
            glass = Color(0xFF24222E)
        )
    }
}

/**
 * The same colours for a page that isn't about one cover: a hint of the hue at
 * the top, settling into near-black so long lists stay calm.
 */
fun ArtPalette.ambient(): ArtPalette = copy(
    background = lerp(backgroundDeep, Background, 0.45f),
    backgroundDeep = lerp(backgroundDeep, Background, 0.86f),
    glass = lerp(glass, Background, 0.3f)
)

/** The palette of the page being drawn; Musicy violet when nothing sets one. */
val LocalArtPalette = compositionLocalOf { ArtPalette.Default }

private val paletteCache = LruCache<String, ArtPalette>(64)

/** Null until the cover has been read. A cover seen before resolves on the first frame. */
@Composable
fun rememberArtPalette(imageUrl: String?): ArtPalette? {
    val context = LocalContext.current
    return produceState(initialValue = imageUrl?.let(paletteCache::get), imageUrl) {
        value = if (imageUrl.isNullOrBlank()) null else loadArtPalette(context, imageUrl)
    }.value
}

private suspend fun loadArtPalette(context: Context, url: String): ArtPalette? {
    paletteCache.get(url)?.let { return it }
    return withContext(Dispatchers.Default) {
        runCatching {
            val request = ImageRequest.Builder(context)
                .data(url)
                .allowHardware(false) // Palette needs to read the pixels back.
                .size(112)
                .build()
            val result = context.imageLoader.execute(request) as? SuccessResult
            (result?.drawable as? BitmapDrawable)?.bitmap?.let(::extractPalette)
        }.getOrNull()?.also { paletteCache.put(url, it) }
    }
}

internal fun extractPalette(bitmap: Bitmap): ArtPalette {
    val lower = Palette.from(bitmap)
        .clearFilters()
        .maximumColorCount(12)
        .setRegion(0, (bitmap.height * 0.55f).toInt(), bitmap.width, bitmap.height)
        .generate()
        .swatches
    val all = Palette.from(bitmap).clearFilters().maximumColorCount(24).generate().swatches

    // Favour area, but let a colourful patch beat a slightly larger grey one.
    val base = lower.maxByOrNull { it.population * (0.35f + it.hsl[1]) } ?: return ArtPalette.Default
    return buildPalette(
        base = base.hsl,
        candidates = all.map { it.hsl to it.population.toFloat() }
    )
}

/** Split from the bitmap work so the contrast guarantees can be unit tested. */
internal fun buildPalette(base: FloatArray, candidates: List<Pair<FloatArray, Float>>): ArtPalette {
    val white = Color.White.toArgb()

    val bg = base.copyOf()
    bg[1] = bg[1].coerceAtMost(0.82f)
    // Strong colours can fill a page as they are. Weak ones turn to mud at that
    // brightness, so they go darker and get a little more colour.
    val strength = ((bg[1] - 0.15f) / 0.4f).coerceIn(0f, 1f)
    if (bg[1] in 0.06f..0.4f) bg[1] = (bg[1] * 1.45f).coerceAtMost(0.45f)
    bg[2] = bg[2].coerceIn(0.13f, 0.2f + 0.22f * strength)
    while (contrast(white, bg.toRgb()) < 5.4 && bg[2] > 0.08f) bg[2] -= 0.01f
    val bgRgb = bg.toRgb()

    val total = candidates.sumOf { it.second.toDouble() }.toFloat().coerceAtLeast(1f)
    val pick = candidates
        .filter { it.first[1] > 0.18f && it.first[2] in 0.12f..0.95f }
        .maxByOrNull { (hsl, population) ->
            val hueGap = abs(hsl[0] - bg[0]).let { min(it, 360f - it) } / 180f
            hueGap * 0.9f + hsl[1] * 0.45f + min(population / total, 0.2f) * 1.5f
        }?.first

    val accent = (pick ?: bg).copyOf()
    // A cover with no real colour gets a warm off-white instead of invented neon.
    accent[1] = if (pick == null) min(bg[1], 0.2f) else accent[1].coerceIn(0.35f, 0.92f)
    accent[2] = accent[2].coerceIn(if (pick == null) 0.88f else 0.68f, 0.93f)
    while (contrast(accent.toRgb(), bgRgb) < 4.6 && accent[2] < 0.97f) accent[2] += 0.01f

    val soft = floatArrayOf(bg[0], min(bg[1], 0.6f), 0.62f)
    while (contrast(soft.toRgb(), bgRgb) < 4.5 && soft[2] < 0.97f) soft[2] += 0.01f

    val onAccent = floatArrayOf(bg[0], bg[1], min(bg[2], 0.2f))
    while (contrast(onAccent.toRgb(), accent.toRgb()) < 4.6 && onAccent[2] > 0.02f) onAccent[2] -= 0.01f

    return ArtPalette(
        background = Color(bgRgb),
        backgroundDeep = Color(floatArrayOf(bg[0], bg[1], bg[2] * 0.7f).toRgb()),
        accent = Color(accent.toRgb()),
        onAccent = Color(onAccent.toRgb()),
        soft = Color(soft.toRgb()),
        glass = Color(floatArrayOf(bg[0], bg[1], (bg[2] + 0.07f).coerceAtMost(0.46f)).toRgb())
    )
}

private fun FloatArray.toRgb(): Int = ColorUtils.HSLToColor(this)
private fun contrast(foreground: Int, background: Int): Double =
    ColorUtils.calculateContrast(foreground, background)
