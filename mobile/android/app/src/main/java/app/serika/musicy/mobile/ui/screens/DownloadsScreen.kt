package app.serika.musicy.mobile.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import app.serika.musicy.mobile.ui.topSafePadding
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.data.model.Track
import app.serika.musicy.mobile.ui.Nav
import app.serika.musicy.mobile.ui.components.*
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import kotlinx.coroutines.launch

/**
 * The offline library. Downloaded files play straight from disk, so this is
 * the one screen that keeps working with no connection at all.
 */
@Composable
fun DownloadsScreen(vm: MusicyViewModel, nav: Nav) {
    val saved by vm.repo.downloads.collectAsState(initial = null)
    val downloads = saved.orEmpty()
    val liked by vm.likedTrackIds.collectAsState()
    val playback by vm.playback.collectAsState()
    var actionTrack by remember { mutableStateOf<Track?>(null) }
    val scope = rememberCoroutineScope()

    var confirmClear by remember { mutableStateOf(false) }
    val tracks = remember(downloads) { downloads.map { it.track } }
    val cover = vm.repo.resolveUrl(tracks.firstOrNull()?.artworkUrl)
    val listState = rememberLazyListState()

    if (downloads.isEmpty()) {
        // Nothing to play, so no big header and no buttons that do nothing.
        Column(Modifier.fillMaxSize().topSafePadding().padding(top = 10.dp)) {
            Text(
                "Downloads",
                style = MaterialTheme.typography.displayMedium,
                color = Color.White,
                modifier = Modifier.padding(horizontal = 16.dp)
            )
            // Null is still reading the list, which is no reason to say it's empty.
            if (saved != null) {
                EmptyState(
                    title = "Nothing downloaded yet",
                    message = "Use the download button on a song, album or playlist to keep it on this phone.",
                    icon = Icons.Default.Download,
                    actionLabel = "Find something",
                    onAction = nav::search
                )
            }
        }
        return
    }

    ArtPage(title = "Downloads", artworkUrl = cover, scrolled = rememberTitleGone(listState)) { padding ->
        LazyColumn(state = listState, contentPadding = padding) {
            item {
                ImmersiveHero(
                    title = "Downloads",
                    subtitle = "Plays without a connection",
                    meta = "${songCount(downloads.size)} · ${formatBytes(downloads.sumOf { it.sizeBytes })} on this device",
                    artworkUrl = cover,
                    listState = listState,
                    isPlaying = playback.isPlaying && tracks.any { it.id == playback.currentTrack?.id },
                    onPlay = { playOrToggle(vm, tracks, null) },
                    onShuffle = { vm.shuffle(tracks) },
                    actions = {
                        GlassButton({ confirmClear = true }, "Remove all downloads") {
                            Icon(
                                Icons.Default.Delete,
                                contentDescription = "Remove all downloads",
                                tint = LocalArtPalette.current.accent
                            )
                        }
                    }
                )
            }
            items(downloads.size, key = { downloads[it].track.id }) { index ->
                val entry = downloads[index]
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TrackRow(
                        track = entry.track,
                        artworkUrl = vm.repo.resolveUrl(entry.track.artworkUrl),
                        isCurrent = entry.track.id == playback.currentTrack?.id,
                        isPlaying = playback.isPlaying,
                        isLiked = entry.track.id in liked,
                        onClick = { vm.play(tracks, index) },
                        onToggleLike = { vm.toggleLike(entry.track) },
                        onMore = { actionTrack = entry.track },
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { scope.launch { vm.repo.removeDownload(entry.track.id) } }) {
                        Icon(
                            Icons.Default.Delete,
                            contentDescription = "Remove ${entry.track.title} from downloads",
                            tint = LocalArtPalette.current.soft,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Remove all downloads?") },
            text = { Text("${songCount(downloads.size)} will be removed from this phone. They stay in your library.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmClear = false
                    scope.launch { vm.repo.clearDownloads() }
                }) { Text("Remove") }
            },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } }
        )
    }

    TrackActionsHost(vm = vm, nav = nav, selected = actionTrack, onDismiss = { actionTrack = null })
}
