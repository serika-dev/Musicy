package app.serika.musicy.mobile

import app.serika.musicy.mobile.data.MusicyRepository
import app.serika.musicy.mobile.data.network.SizedCovers
import android.app.Application
import coil.ImageLoader
import java.util.concurrent.TimeUnit
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import coil.ImageLoaderFactory
import coil.disk.DiskCache
import coil.memory.MemoryCache

/**
 * Configures a single app-wide Coil image loader.
 *
 * The default loader keeps only a small memory cache and no disk cache, so
 * scrolling back to a cover already seen re-downloads it. A real disk cache and
 * a generous memory cache make the catalogue feel instant on a second look, and
 * a global crossfade means art fades in rather than popping.
 */
class MusicyApplication : Application(), ImageLoaderFactory {

    override fun onCreate() {
        super.onCreate()
        CrashReporter.install(this)
        StartGuard.check(this)
    }

    override fun newImageLoader(): ImageLoader =
        ImageLoader.Builder(this)
            .components { add(SizedCovers { MusicyRepository.get(this@MusicyApplication).config.value.baseUrl }) }
            .crossfade(true)
            // Covers all come from one address, where the default is five at a
            // time: a page of tiles then loads in rows instead of together.
            .okHttpClient {
                OkHttpClient.Builder()
                    .dispatcher(Dispatcher().apply { maxRequestsPerHost = 20 })
                    .connectTimeout(15, TimeUnit.SECONDS)
                    .readTimeout(30, TimeUnit.SECONDS)
                    .build()
            }
            .memoryCache {
                MemoryCache.Builder(this)
                    // A quarter of the app's heap for decoded bitmaps: enough
                    // to keep a scrolled-past carousel warm.
                    .maxSizePercent(0.25)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(cacheDir.resolve("image_cache"))
                    .maxSizeBytes(256L * 1024 * 1024)
                    .build()
            }
            // Artwork URLs are content-addressed and effectively immutable, so
            // honouring no-cache headers would only throw away good cache hits.
            .respectCacheHeaders(false)
            .build()
}
