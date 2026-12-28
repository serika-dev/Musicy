package app.serika.musicy.mobile.player

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.util.Log
import app.serika.musicy.mobile.BuildConfig
import app.serika.musicy.mobile.data.MusicyRepository
import java.io.File
import java.io.FileNotFoundException
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.TimeUnit
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import okhttp3.OkHttpClient
import okhttp3.Request

/**
 * Hands covers to the car.
 *
 * Android Auto doesn't load web addresses in browse lists, only files an app on
 * the phone gives it, so rows used to be blank. Each cover gets a local address
 * here and is fetched, small, the first time the car asks for it.
 *
 * Any app may ask, so an address only works if we signed it. Otherwise this would
 * be a way to make Musicy fetch whatever someone likes.
 */
class CarArtProvider : ContentProvider() {

    override fun onCreate() = true

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val context = context ?: throw FileNotFoundException()
        if (mode != "r") throw SecurityException("read only")
        val address = addressOf(context, uri) ?: throw FileNotFoundException("not one of ours")
        val folder = File(context.cacheDir, "car_art").apply { mkdirs() }
        val file = File(folder, uri.lastPathSegment!!)
        if (file.length() == 0L) {
            try {
                fetch(context, address, file)
            } catch (problem: Exception) {
                Log.w("MusicyCar", "no cover for the car", problem)
                throw FileNotFoundException("couldn't fetch the cover")
            }
            trim(folder, keep = file)
        } else {
            file.setLastModified(System.currentTimeMillis())
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    private fun fetch(context: Context, address: String, to: File) {
        val base = MusicyRepository.get(context).config.value.baseUrl.trimEnd('/')
        val sized = "$base/_next/image?url=${Uri.encode(address.removePrefix(base))}&w=384&q=75"
        val fresh = File.createTempFile("art", ".new", to.parentFile)
        try {
            // The original, if this server doesn't resize.
            if (!(base.isNotBlank() && copy(sized, fresh)) && !copy(address, fresh)) throw FileNotFoundException(address)
            fresh.renameTo(to)
        } finally {
            fresh.delete()
        }
    }

    private fun copy(address: String, to: File): Boolean =
        client.newCall(Request.Builder().url(address).build()).execute().use { response ->
            val body = response.body
            if (!response.isSuccessful || body == null || body.contentType()?.type != "image") return false
            to.outputStream().use { body.byteStream().copyTo(it) } > 0
        }

    private fun trim(folder: File, keep: File) {
        folder.listFiles().orEmpty().sortedByDescending { it.lastModified() }.drop(MAX_FILES)
            .forEach { if (it != keep) it.delete() }
    }

    override fun getType(uri: Uri) = "image/*"
    override fun query(uri: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, s: String?, a: Array<String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, s: String?, a: Array<String>?) = 0

    companion object {
        private const val AUTHORITY = "${BuildConfig.APPLICATION_ID}.carart"
        private const val MAX_FILES = 400
        private const val ENCODING = Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        private val client by lazy { OkHttpClient.Builder().callTimeout(8, TimeUnit.SECONDS).build() }

        @Volatile
        private var key: ByteArray? = null

        /** The local address of a cover. Null stays null. */
        fun uriFor(context: Context, address: String?): Uri? {
            if (address.isNullOrBlank() || !address.startsWith("http")) return address?.let(Uri::parse)
            return Uri.Builder().scheme("content").authority(AUTHORITY)
                .appendPath(Base64.encodeToString(address.toByteArray(), ENCODING))
                .appendPath(sign(context, address))
                .build()
        }

        /** A white symbol from the app itself, for the car's tabs. */
        fun icon(drawable: String): Uri =
            Uri.parse("android.resource://${BuildConfig.APPLICATION_ID}/drawable/$drawable")

        private fun addressOf(context: Context, uri: Uri): String? = runCatching {
            val (encoded, signature) = uri.pathSegments
            val address = String(Base64.decode(encoded, ENCODING))
            address.takeIf { MessageDigest.isEqual(sign(context, it).toByteArray(), signature.toByteArray()) }
        }.getOrNull()

        private fun sign(context: Context, address: String): String {
            val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(key(context), "HmacSHA256")) }
            return Base64.encodeToString(mac.doFinal(address.toByteArray()), ENCODING)
        }

        private fun key(context: Context): ByteArray = key ?: synchronized(this) {
            key ?: run {
                val prefs = context.getSharedPreferences("car_art", Context.MODE_PRIVATE)
                val saved = prefs.getString("key", null)?.let { Base64.decode(it, ENCODING) }
                (saved ?: ByteArray(32).also {
                    SecureRandom().nextBytes(it)
                    prefs.edit().putString("key", Base64.encodeToString(it, ENCODING)).apply()
                }).also { key = it }
            }
        }
    }
}
