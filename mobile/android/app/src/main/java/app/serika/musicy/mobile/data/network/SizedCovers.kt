package app.serika.musicy.mobile.data.network

import android.net.Uri
import coil.intercept.Interceptor
import coil.request.ErrorResult
import coil.request.ImageResult
import coil.size.Dimension
import coil.size.pxOrElse

/**
 * Asks the server for a cover at the size it will be shown. The originals are
 * hundreds of kilobytes; a thumbnail is fifteen, and lists fill in at once.
 *
 * A server that can't resize, or won't for that address, simply gets asked for
 * the original instead.
 */
class SizedCovers(private val baseUrl: () -> String?) : Interceptor {
    override suspend fun intercept(chain: Interceptor.Chain): ImageResult {
        val request = chain.request
        val original = request.data as? String
        val base = baseUrl()?.trimEnd('/')
        if (original == null || base.isNullOrBlank() || !original.startsWith("http") ||
            "/_next/image" in original || original.endsWith(".svg", ignoreCase = true) || original.endsWith(".gif", ignoreCase = true)
        ) return chain.proceed(request)

        val shown = maxOf(chain.size.width.px(), chain.size.height.px())
        val width = WIDTHS.firstOrNull { it >= shown } ?: return chain.proceed(request)
        // Addresses on the server itself are passed as paths, as its resizer expects.
        val source = original.removePrefix(base).ifBlank { return chain.proceed(request) }
        val sized = "$base/_next/image?url=${Uri.encode(source)}&w=$width&q=75"
        val result = chain.proceed(request.newBuilder().data(sized).build())
        return if (result is ErrorResult) chain.proceed(request) else result
    }

    private fun Dimension.px() = pxOrElse { Int.MAX_VALUE }

    private companion object {
        /** Sizes Next.js serves without being configured for them. */
        val WIDTHS = listOf(128, 256, 384, 640, 828, 1080, 1200)
    }
}
