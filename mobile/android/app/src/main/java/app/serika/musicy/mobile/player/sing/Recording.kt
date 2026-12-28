package app.serika.musicy.mobile.player.sing

import android.media.MediaDataSource
import java.io.Closeable
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile

/**
 * A recording that can be read while it is still coming in. Reading past what is
 * there waits for it, so decoding starts with the first bytes rather than after
 * the last.
 */
class Recording(file: File, readOnly: Boolean = false) : Closeable {
    private val lock = Object()
    private val disk = RandomAccessFile(file, if (readOnly) "r" else "rw")
    private var have = 0L
    private var total = -1L
    private var started = false
    private var done = false
    private var problem: IOException? = null

    /** Copies [input] in; [length] is -1 when the sender didn't say. */
    fun fill(input: InputStream, length: Long) {
        synchronized(lock) {
            total = length
            started = true
            lock.notifyAll()
        }
        val buffer = ByteArray(64 * 1024)
        while (true) {
            if (Thread.interrupted()) throw InterruptedException()
            val n = input.read(buffer)
            if (n < 0) break
            synchronized(lock) {
                disk.seek(have)
                disk.write(buffer, 0, n)
                have += n
                lock.notifyAll()
            }
        }
        if (have == 0L || (length > 0 && have != length)) throw IOException("The connection dropped")
        complete()
    }

    /** For a file that was already here. */
    fun complete() = synchronized(lock) {
        if (have == 0L) have = disk.length()
        total = have
        started = true
        done = true
        lock.notifyAll()
    }

    fun fail(cause: Throwable) = synchronized(lock) {
        if (!done) problem = cause as? IOException ?: IOException(cause)
        lock.notifyAll()
    }

    /** One reader's view. Closing it frees only that reader, not the download. */
    fun open(): MediaDataSource = object : MediaDataSource() {
        private var closed = false

        override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int = synchronized(lock) {
            if (size == 0) return 0
            // Part of what was asked is enough to go on with.
            waitUntil { have > position || (total in 0..position) }
            val n = minOf(size.toLong(), have - position).toInt()
            if (n <= 0) return -1
            disk.seek(position)
            disk.read(buffer, offset, n)
        }

        override fun getSize(): Long = synchronized(lock) {
            waitUntil { started }
            total
        }

        override fun close() = synchronized(lock) {
            closed = true
            lock.notifyAll()
        }

        private fun waitUntil(ready: () -> Boolean) {
            while (!ready() && !done) {
                problem?.let { throw it }
                if (closed) throw IOException("closed")
                lock.wait()
            }
            if (closed) throw IOException("closed")
        }
    }

    override fun close() = disk.close()
}
