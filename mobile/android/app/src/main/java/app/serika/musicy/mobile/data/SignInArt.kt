package app.serika.musicy.mobile.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

/** One serika.art artwork for the sign-in screen, always shown with its artist. */
@Serializable
data class SignInArt(
    @SerialName("post_id") val postId: Long,
    val url: String,
    @SerialName("thumbnail_url") val thumbnailUrl: String,
    val artist: String
) {
    val pageUrl: String get() = "https://serika.art/image/$postId"
}

/**
 * Same behaviour as serika.art's own sign-in page: show the artwork picked last
 * time straight away, then quietly line up the next one. The feed only holds
 * hand-made art that has been checked as safe.
 */
object SignInArtSource {
    private const val FEED = "https://serika.art/api/art/random"
    private const val PREFS = "sign_in_art"
    private const val NEXT = "next"

    private val json = Json { ignoreUnknownKeys = true }
    private val client by lazy {
        OkHttpClient.Builder().callTimeout(8, TimeUnit.SECONDS).build()
    }

    suspend fun current(context: Context): SignInArt? = withContext(Dispatchers.IO) {
        val stored = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(NEXT, null)
        stored?.let(::decode) ?: fetch(null)
    }

    /** Null when offline: the screen then keeps its plain background. */
    suspend fun prepareNext(context: Context, showing: SignInArt?): SignInArt? = withContext(Dispatchers.IO) {
        fetch(showing?.postId)?.also { art ->
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(NEXT, json.encodeToString(SignInArt.serializer(), art))
                .apply()
        }
    }

    private fun fetch(exclude: Long?): SignInArt? = runCatching {
        val url = if (exclude == null) FEED else "$FEED?exclude=$exclude"
        client.newCall(Request.Builder().url(url).build()).execute().use { response ->
            if (response.isSuccessful) response.body?.string()?.let(::decode) else null
        }
    }.getOrNull()

    private fun decode(raw: String): SignInArt? =
        runCatching { json.decodeFromString(SignInArt.serializer(), raw) }.getOrNull()
            ?.takeIf { it.url.startsWith("https://") }
}
