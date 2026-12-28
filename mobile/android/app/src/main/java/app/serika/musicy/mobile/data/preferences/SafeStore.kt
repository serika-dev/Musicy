package app.serika.musicy.mobile.data.preferences

import android.content.Context
import android.util.Log
import androidx.datastore.core.DataStore
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.preferencesDataStore
import java.io.IOException
import kotlin.properties.ReadOnlyProperty
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * A preferences store for which a failing disk is an inconvenience, not a crash.
 *
 * DataStore throws when it can't write. Settings are saved moments after every
 * launch, so with a phone filled up by downloads that one exception used to
 * close the app each time it was opened, until its data was wiped. Here the
 * change is kept in memory instead: everything works for now, and it is written
 * with the next save that succeeds. A damaged file starts over empty.
 */
fun safePreferencesDataStore(name: String): ReadOnlyProperty<Context, DataStore<Preferences>> {
    val store = preferencesDataStore(name, corruptionHandler = ReplaceFileCorruptionHandler { emptyPreferences() })
    var safe: DataStore<Preferences>? = null
    return ReadOnlyProperty { context, property ->
        synchronized(store) { safe ?: SafeDataStore(store.getValue(context, property), name).also { safe = it } }
    }
}

internal class SafeDataStore(
    private val disk: DataStore<Preferences>,
    private val name: String
) : DataStore<Preferences> {
    /** Set while the disk is behind what the app believes. */
    private val unsaved = MutableStateFlow<Preferences?>(null)
    private val mutex = Mutex()

    private val readable: Flow<Preferences> = disk.data.catch { problem ->
        if (problem !is IOException) throw problem
        Log.w(TAG, "can't read $name", problem)
        emit(emptyPreferences())
    }

    override val data: Flow<Preferences> = combine(readable, unsaved) { stored, pending -> pending ?: stored }

    override suspend fun updateData(transform: suspend (t: Preferences) -> Preferences): Preferences = mutex.withLock {
        val next = transform(unsaved.value ?: readable.first())
        try {
            disk.updateData { next }.also { unsaved.value = null }
        } catch (problem: IOException) {
            Log.w(TAG, "can't save $name; keeping it in memory", problem)
            unsaved.value = next
            next
        }
    }

    private companion object { const val TAG = "MusicyStore" }
}
