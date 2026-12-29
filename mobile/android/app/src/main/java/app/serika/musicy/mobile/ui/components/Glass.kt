package app.serika.musicy.mobile.ui.components

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.CompositingStrategy as LayerCompositing
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlin.math.ceil

/**
 * Musicy's liquid glass.
 *
 * One layer records the page ([glassSource]); each control ([glass]) replays
 * that recording behind itself, blurs it, and bends it around its rim. Nothing
 * is copied to a bitmap, so scrolling under the glass stays on the GPU.
 *
 *  - Android 13+: blur, edge refraction and a touch of colour fringing.
 *  - Android 12: blur only.
 *  - Older: a nearly solid tint, which is legible and costs nothing.
 */
@Stable
class GlassBackdrop internal constructor(internal val layer: GraphicsLayer) {
    internal var origin by mutableStateOf(Offset.Zero)
    internal var coordinates: LayoutCoordinates? = null
}

val LocalGlassBackdrop = staticCompositionLocalOf<GlassBackdrop?> { null }

@Composable
fun rememberGlassBackdrop(): GlassBackdrop {
    val layer = rememberGraphicsLayer()
    return remember(layer) { GlassBackdrop(layer) }
}

/**
 * Marks the content that glass controls see through to.
 *
 * Only provide [LocalGlassBackdrop] to controls drawn *over* this content, never
 * to the content itself. A control that samples a recording it is part of sends
 * the renderer into endless recursion and takes the app down.
 */
fun Modifier.glassSource(backdrop: GlassBackdrop): Modifier = this
    .onGloballyPositioned {
        backdrop.coordinates = it
        backdrop.origin = it.positionInRoot()
    }
    .drawWithContent {
        // Kept as one picture. Otherwise every control replays all of the page's
        // drawing for itself, on every frame, even when nothing behind it moved.
        if (canBlur) backdrop.layer.compositingStrategy = LayerCompositing.Offscreen
        backdrop.layer.record { this@drawWithContent.drawContent() }
        drawLayer(backdrop.layer)
    }

/**
 * How finely the glass is computed. What it shows is blurred, so half the detail
 * looks the same for a quarter of the work.
 */
private const val DETAIL = 0.5f

private val canBlur = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
private val canRefract = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU

@Composable
fun Modifier.glass(
    tint: Color,
    cornerRadius: Dp = 100.dp,
    blur: Dp = 14.dp,
    tintAlpha: Float = 0.52f
): Modifier {
    val backdrop = LocalGlassBackdrop.current
    val lens = rememberGraphicsLayer()
    var origin by remember { mutableStateOf(Offset.Zero) }
    val place = remember { arrayOfNulls<LayoutCoordinates>(1) }
    val fillTint by rememberUpdatedState(tint)

    return this
        .onGloballyPositioned {
            origin = it.positionInRoot()
            place[0] = it
        }
        .drawWithCache {
            val radius = minOf(cornerRadius.toPx(), size.minDimension / 2f)
            val outline = Path().apply {
                addRoundRect(RoundRect(0f, 0f, size.width, size.height, CornerRadius(radius)))
            }
            val live = backdrop != null && canBlur && size.minDimension > 0f
            if (live) {
                lens.renderEffect = when {
                    canRefract -> LensEffect.create(size * DETAIL, radius * DETAIL, blur.toPx() * DETAIL, 20.dp.toPx() * DETAIL)
                    else -> BlurEffect.create(blur.toPx() * DETAIL)
                }.asComposeRenderEffect()
            }
            // With nothing to sample the control sits on a plain page, where a clear
            // tint is enough. Over moving content without blur it must be opaque.
            val fillAlpha = if (live) tintAlpha else if (backdrop == null) 0.6f else 0.94f
            val sheen = Brush.verticalGradient(
                listOf(Color.White.copy(alpha = 0.13f), Color.White.copy(alpha = 0.02f))
            )
            // Lit from the top left, with a fainter return along the bottom right.
            val rim = Brush.linearGradient(
                0f to Color.White.copy(alpha = 0.5f),
                0.35f to Color.White.copy(alpha = 0.1f),
                0.7f to Color.White.copy(alpha = 0.06f),
                1f to Color.White.copy(alpha = 0.3f),
                start = Offset.Zero,
                end = Offset(size.width, size.height)
            )
            val stroke = Stroke(1.dp.toPx())
            onDrawBehind {
                if (live && backdrop != null) {
                    // Both may ride on something that slides, like the player on its
                    // way up, where only their distance to each other counts.
                    val shift = distance(backdrop, place[0]) ?: (backdrop.origin - origin)
                    val small = IntSize(ceil(size.width * DETAIL).toInt(), ceil(size.height * DETAIL).toInt())
                    lens.record(small) {
                        scale(DETAIL, pivot = Offset.Zero) {
                            translate(shift.x, shift.y) { drawLayer(backdrop.layer) }
                        }
                    }
                    clipPath(outline) { scale(1f / DETAIL, pivot = Offset.Zero) { drawLayer(lens) } }
                }
                drawPath(outline, fillTint.copy(alpha = fillAlpha))
                drawPath(outline, sheen)
                drawPath(outline, rim, style = stroke)
            }
        }
        .clip(RoundedCornerShape(cornerRadius))
}

private fun distance(backdrop: GlassBackdrop, control: LayoutCoordinates?): Offset? {
    val page = backdrop.coordinates?.takeIf { it.isAttached } ?: return null
    if (control?.isAttached != true || control.findRootCoordinates() !== page.findRootCoordinates()) return null
    return control.localPositionOf(page, Offset.Zero)
}

/** Round glass control. Gives slightly under the finger, like a real button. */
@Composable
fun GlassButton(
    onClick: () -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    enabled: Boolean = true,
    filled: Boolean = false,
    content: @Composable BoxScope.() -> Unit
) {
    val palette = LocalArtPalette.current
    val interaction = remember { MutableInteractionSource() }
    val surface = if (filled) {
        Modifier.clip(CircleShape).drawWithContent {
            drawRect(palette.accent)
            drawContent()
        }
    } else {
        Modifier.glass(palette.glass)
    }
    Box(
        modifier = modifier
            .pressScale(interaction)
            .size(size)
            .then(surface)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                onClickLabel = label,
                role = Role.Button,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center,
        content = content
    )
}

/** Shrinks on press and springs back. Runs in the draw phase only. */
@Composable
fun Modifier.pressScale(interaction: MutableInteractionSource, pressed: Float = 0.92f): Modifier {
    val isPressed by interaction.collectIsPressedAsState()
    val scale = animateFloatAsState(
        targetValue = if (isPressed) pressed else 1f,
        animationSpec = spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow),
        label = "pressScale"
    )
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

@RequiresApi(Build.VERSION_CODES.S)
private object BlurEffect {
    fun create(radius: Float): RenderEffect =
        RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP)
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private object LensEffect {
    /**
     * Treats the control as a slab with a rounded edge: flat in the middle, so
     * what is behind stays put, and increasingly bent over the last [edge]
     * pixels. Red and blue bend by slightly different amounts.
     */
    private const val SOURCE = """
        uniform shader content;
        uniform float2 size;
        uniform float radius;
        uniform float edge;

        float field(float2 p, float2 b) {
            float2 q = abs(p) - b + radius;
            return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
        }

        half4 main(float2 coord) {
            float2 centre = size * 0.5;
            float2 p = coord - centre;
            float depth = -field(p, centre);
            float t = clamp(1.0 - depth / edge, 0.0, 1.0);
            float bend = (1.0 - sqrt(1.0 - t * t * 0.98)) * edge * 1.15;
            float2 grad = float2(
                field(p + float2(1.0, 0.0), centre) - field(p - float2(1.0, 0.0), centre),
                field(p + float2(0.0, 1.0), centre) - field(p - float2(0.0, 1.0), centre)
            );
            float2 n = grad / max(length(grad), 0.001);
            half4 mid = content.eval(coord - n * bend);
            half r = content.eval(coord - n * bend * 1.10).r;
            half b = content.eval(coord - n * bend * 0.90).b;
            half3 c = half3(r, mid.g, b);
            half luma = dot(c, half3(0.2126, 0.7152, 0.0722));
            c = clamp(mix(half3(luma), c, 1.35), 0.0, 1.0);
            return half4(c * mid.a, mid.a);
        }
    """

    fun create(size: Size, radius: Float, blur: Float, edge: Float): RenderEffect {
        val shader = RuntimeShader(SOURCE).apply {
            setFloatUniform("size", size.width, size.height)
            setFloatUniform("radius", radius)
            setFloatUniform("edge", minOf(edge, size.minDimension / 2f))
        }
        return RenderEffect.createChainEffect(
            RenderEffect.createRuntimeShaderEffect(shader, "content"),
            RenderEffect.createBlurEffect(blur, blur, Shader.TileMode.CLAMP)
        )
    }
}
