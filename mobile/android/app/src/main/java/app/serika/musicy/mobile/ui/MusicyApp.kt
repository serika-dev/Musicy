package app.serika.musicy.mobile.ui

import androidx.compose.animation.AnimatedVisibilityScope
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.spring
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.serika.musicy.mobile.data.MusicyRepository
import app.serika.musicy.mobile.data.model.ServerConfig
import app.serika.musicy.mobile.ui.components.*
import app.serika.musicy.mobile.widget.WidgetActions
import app.serika.musicy.mobile.ui.screens.*
import app.serika.musicy.mobile.ui.theme.ArtTheme
import app.serika.musicy.mobile.ui.theme.MusicyTheme
import app.serika.musicy.mobile.ui.viewmodel.MusicyViewModel
import coil.imageLoader
import coil.request.ImageRequest
import kotlinx.coroutines.launch

/** Profile is reached from the avatar at the top, so it needs no tab of its own. */
private val tabs = listOf(
    NavTab(Routes.HOME, "Home", Icons.Rounded.Home),
    NavTab(Routes.LIBRARY, "Library", Icons.Rounded.LibraryMusic),
    NavTab(Routes.SEARCH, "Search", Icons.Rounded.Search)
)

@Composable
fun MusicyApp() {
    MusicyTheme {
        val context = LocalContext.current
        val repo = remember { MusicyRepository.get(context) }
        val config by repo.config.collectAsState(initial = ServerConfig())
        val scope = rememberCoroutineScope()

        if (!config.isConfigured) {
            SetupScreen(onSave = { url, key, userName ->
                scope.launch { repo.serverConfigStore.save(url, key, userName) }
            })
        } else {
            MainScaffold(config = config)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class, ExperimentalSharedTransitionApi::class)
@Composable
private fun MainScaffold(config: ServerConfig) {
    // Keyed on the server config so signing into a different instance rebuilds
    // the whole state tree instead of showing the previous account's data.
    val vm: MusicyViewModel = viewModel(key = "musicy-${config.baseUrl}-${config.apiKey.takeLast(6)}")
    val navController = rememberNavController()
    val nav = remember(navController) { Nav(navController) }

    val playback by vm.playback.collectAsState()
    // Separate flow: the mini-player's progress bar is the only thing here
    // that needs to redraw on the position tick.
    val position = vm.position.collectAsState()
    val settings by vm.settings.collectAsState()
    val haptics = settings.hapticFeedback
    val toast by vm.toast.collectAsState()
    val profile by vm.profile.collectAsState()
    val selecting by vm.selecting.collectAsState()
    val selectedIds by vm.selectedIds.collectAsState()
    val snackbarHost = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    // Null for the first frame, before navigation settles on Home.
    val isRoot = currentRoute == null || tabs.any { it.route == currentRoute }
    // Detail pages sit on top of the tab they were opened from, so that tab
    // stays lit while you are inside an album.
    var lastTab by rememberSaveable { mutableStateOf(Routes.HOME) }
    LaunchedEffect(currentRoute) { if (isRoot) lastTab = currentRoute ?: Routes.HOME }

    LaunchedEffect(toast) {
        toast?.let {
            snackbarHost.showSnackbar(it)
            vm.consumeToast()
        }
    }

    val widgetAction by WidgetActions.pending.collectAsState()
    LaunchedEffect(widgetAction) {
        val action = widgetAction ?: return@LaunchedEffect
        vm.handleWidgetAction(action)
        WidgetActions.consume()
    }

    val context = LocalContext.current
    // Warm the covers on both sides into the image cache, so a swipe brings in a
    // picture and not a placeholder that fills in a beat late.
    LaunchedEffect(playback.currentIndex, playback.nextIndex, playback.queue.size) {
        val near = listOf(playback.nextIndex, playback.previousIndex, playback.currentIndex + 2)
        near.distinct().mapNotNull { playback.queue.getOrNull(it) }.forEach { track ->
            vm.repo.resolveUrl(track.artworkUrl)?.let { url ->
                context.imageLoader.enqueue(ImageRequest.Builder(context).data(url).build())
            }
        }
    }

    // One deck of songs and one player for the whole app, whichever size it is.
    val moving = !settings.reducedMotion
    val deck = remember { TrackDeck(scope) }.apply { animated = moving }
    val songs = playback.deckSongs()
    LaunchedEffect(songs) { deck.update(songs) }
    deck.cards.forEach { card ->
        key(card.id) {
            val colours = rememberArtPalette(vm.repo.resolveUrl(card.track.artworkUrl))
            LaunchedEffect(colours) { colours?.let { deck.palettes[card.id] = it } }
        }
    }
    var playerOpen by rememberSaveable { mutableStateOf(false) }
    val sheet = remember { PlayerSheetState(scope, playerOpen) }.apply { animated = moving }
    LaunchedEffect(sheet.isOpen) { playerOpen = sheet.isOpen }
    LaunchedEffect(sheet.capsule) { if (sheet.capsule.top > 0f) sheet.travel = sheet.capsule.top }

    // Reduced motion collapses everything to a quick fade; otherwise a
    // gentle fade-and-scale on push and a slide-up for the player give the
    // app the same considered feel as the web UI.
    val motion = if (settings.reducedMotion) 90 else 300
    val hasTrack = playback.currentTrack != null
    val artworkUrl = vm.repo.resolveUrl(playback.currentTrack?.artworkUrl)
    val chrome = remember { ChromeState() }
    val backdrop = rememberGlassBackdrop()
    val network by vm.network.collectAsState()
    val offlineLocked = settings.offlineOnly || !network.online
    val navBarInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val oneRow = isLowScreen()
    val chromeInset = ChromeMetrics.height(hasTrack, oneRow) + navBarInset + 20.dp +
        (if (offlineLocked) 44.dp else 0.dp) + (if (selecting) 64.dp else 0.dp)

    CompositionLocalProvider(
        LocalChromeState provides chrome,
        LocalChromeInset provides chromeInset,
        LocalMotion provides !settings.reducedMotion,
        // Scaffold used to set this; without it text falls back to black.
        LocalContentColor provides MaterialTheme.colorScheme.onBackground
    ) {
    SharedTransitionLayout {
    CompositionLocalProvider(LocalSharedScope provides this) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        // Pages without a cover of their own take a hint of colour from the song
        // that is playing. The background is recorded with the page, so the glass
        // never samples a hole.
        val playingPalette = rememberArtPalette(artworkUrl)
        val ambient = remember(playingPalette) { (playingPalette ?: ArtPalette.Default).ambient() }
        ArtTheme(ambient) {
        Column(
            Modifier
                .fillMaxSize()
                .then(if (sheet.isFull) Modifier.clearAndSetSemantics { } else Modifier)
                // Nothing of it shows behind the player, so nothing is drawn.
                .drawWithContent { if (!sheet.isFull) drawContent() }
                .glassSource(backdrop)
                .paletteBackground(ambient, settleAt = 0.5f)
        ) {
        NavHost(
            navController = navController,
            startDestination = Routes.HOME,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            // A page arrives slightly from below its final size while the one it
            // covers sinks back a little; going back plays the same thing reversed.
            enterTransition = { fadeIn(tween(motion)) + scaleIn(pageSpring, initialScale = pageShift(settings.reducedMotion, 1.05f)) },
            exitTransition = { fadeOut(tween(motion)) + scaleOut(pageSpring, targetScale = pageShift(settings.reducedMotion, 0.95f)) },
            popEnterTransition = { fadeIn(tween(motion)) + scaleIn(pageSpring, initialScale = pageShift(settings.reducedMotion, 0.95f)) },
            popExitTransition = { fadeOut(tween(motion)) + scaleOut(pageSpring, targetScale = pageShift(settings.reducedMotion, 1.05f)) }
        ) {
            composable(Routes.HOME) {
                Page { HomeScreen(vm, nav, profile?.label ?: config.userName ?: "there") }
            }
            composable(Routes.SEARCH) { Page { SearchScreen(vm, nav) } }
            composable(Routes.LIBRARY) { Page { LibraryScreen(vm, nav) } }
            composable(Routes.PROFILE) { Page { ProfileScreen(vm, nav) } }
            composable(Routes.SETTINGS) { Page { SettingsScreen(vm, nav) } }
            composable(Routes.LIKED) { Page { LikedSongsScreen(vm, nav) } }
            composable(Routes.DOWNLOADS) { Page { DownloadsScreen(vm, nav) } }

            composable(
                route = Routes.ALBUM,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { AlbumScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.ARTIST,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { ArtistScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.ARTIST_TRACKS,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { ArtistTracksScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.ARTIST_ALBUMS,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { ArtistAlbumsScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.PLAYLIST,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { PlaylistScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.MIX,
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                Page { DailyMixScreen(vm, nav, entry.arguments?.getString("id").orEmpty()) }
            }
            composable(
                route = Routes.GENRE,
                arguments = listOf(navArgument("name") { type = NavType.StringType })
            ) { entry ->
                val encoded = entry.arguments?.getString("name").orEmpty()
                Page { GenreScreen(vm, nav, java.net.URLDecoder.decode(encoded, "UTF-8")) }
            }
            composable(
                route = Routes.COLLECTION,
                arguments = listOf(navArgument("kind") { type = NavType.StringType })
            ) { entry ->
                Page { CollectionScreen(vm, nav, entry.arguments?.getString("kind").orEmpty()) }
            }
        }
        }

        }

        // Pages dress the controls in their own cover; elsewhere they take the
        // colours of whatever is playing.
        val palette = animatedPalette(chrome.palette ?: playingPalette ?: ArtPalette.Default)
        val typing = WindowInsets.isImeVisible
        AnimatedVisibility(
            visible = !typing,
            enter = slideInVertically(tween(motion)) { it } + fadeIn(tween(motion)),
            exit = slideOutVertically(tween(motion)) { it } + fadeOut(tween(motion)),
            modifier = Modifier.align(Alignment.BottomCenter)
        ) {
            // Provided here and not around the pages: a glass control inside the
            // recorded content would have to draw itself into itself, forever.
            ArtTheme(palette) {
            CompositionLocalProvider(LocalGlassBackdrop provides backdrop, LocalPageScope provides this) {
                Column(
                    modifier = Modifier
                        .then(if (sheet.isFull) Modifier.clearAndSetSemantics { } else Modifier)
                        .widthIn(max = if (oneRow) 900.dp else 560.dp)
                        .windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))
                        .navigationBarsPadding()
                        .padding(horizontal = ChromeMetrics.Edge)
                        .padding(bottom = ChromeMetrics.Bottom),
                    verticalArrangement = Arrangement.spacedBy(ChromeMetrics.Gap)
                ) {
                    if (offlineLocked) {
                        Text(
                            if (settings.offlineOnly) "Offline mode: playing downloads only"
                            else "You're offline. Showing your saved library",
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White,
                            modifier = Modifier
                                .align(Alignment.CenterHorizontally)
                                .glass(palette.glass)
                                .padding(horizontal = 16.dp, vertical = 9.dp)
                        )
                    }
                    if (selecting) {
                        SelectModeBar(
                            count = selectedIds.size,
                            onDownload = { vm.downloadSelected() },
                            onCancel = { vm.exitSelectMode() },
                            modifier = Modifier.clip(RoundedCornerShape(20.dp))
                        )
                    }
                    val controls: @Composable (Modifier) -> Unit = { place ->
                        FloatingNav(
                            // Sinks out of the way as the player comes up.
                            modifier = place.graphicsLayer {
                                alpha = (1f - sheet.progress * 2.4f).coerceAtLeast(0f)
                                translationY = sheet.progress * 90.dp.toPx()
                            },
                            tabs = tabs,
                            selectedRoute = if (isRoot) currentRoute else lastTab,
                            showBack = !isRoot,
                            onBack = nav::back,
                            onMore = chrome.onMore,
                            onSelect = { route ->
                                // Land on the tab's own root every time: restoring
                                // saved state brought back whatever page you had
                                // drilled into, so Home could show an album.
                                navController.navigate(route) {
                                    popUpTo(navController.graph.findStartDestination().id) { saveState = false }
                                    launchSingleTop = true
                                    restoreState = false
                                }
                            }
                        )
                    }
                    val playing: @Composable (Modifier) -> Unit = { place ->
                        MiniPlayer(
                            modifier = place,
                            state = playback,
                            deck = deck,
                            sheet = sheet,
                            progress = { position.value.progress },
                            artwork = { vm.repo.resolveUrl(it.artworkUrl) },
                            onTogglePlay = rememberHapticClick(haptics) {
                                if (vm.isRemoteControlling) vm.sendRemoteCommand("toggle") else vm.player.togglePlayPause()
                            },
                            onNext = rememberHapticClick(haptics) {
                                deck.expect(1)
                                if (vm.isRemoteControlling) vm.sendRemoteCommand("next") else vm.player.next()
                            },
                            onSwipe = { vm.swipeTo(it) },
                            animate = moving
                        )
                    }
                    if (oneRow) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(ChromeMetrics.Gap),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            controls(Modifier.weight(1f))
                            if (deck.current != null) playing(Modifier.weight(1f))
                        }
                    } else {
                        controls(Modifier)
                        AnimatedVisibility(
                            visible = deck.current != null,
                            enter = expandVertically(spring(dampingRatio = 0.85f, stiffness = 380f)) + fadeIn(tween(motion)),
                            exit = shrinkVertically() + fadeOut(tween(motion))
                        ) { playing(Modifier) }
                    }
                }
            }
            }
        }
        PlayerScreen(vm, nav, sheet, deck)

        SnackbarHost(
            snackbarHost,
            modifier = Modifier
                .align(if (sheet.isOpen) Alignment.TopCenter else Alignment.BottomCenter)
                .then(if (sheet.isOpen) Modifier.topSafePadding().padding(top = 60.dp) else Modifier.padding(bottom = chromeInset))
        ) { message ->
            ArtTheme(palette) {
                CompositionLocalProvider(LocalGlassBackdrop provides backdrop.takeIf { !sheet.isOpen }) {
                    Text(
                        message.visuals.message,
                        style = MaterialTheme.typography.labelLarge,
                        color = Color.White,
                        modifier = Modifier
                            .padding(horizontal = 24.dp)
                            .glass(palette.glass, cornerRadius = 22.dp, tintAlpha = 0.72f)
                            .padding(horizontal = 18.dp, vertical = 12.dp)
                    )
                }
            }
        }
    }
    }
    }
    }
}

/** Tells everything on a page which transition it belongs to. */
@Composable
private fun AnimatedVisibilityScope.Page(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPageScope provides this, content = content)
}

private val pageSpring = spring<Float>(dampingRatio = 0.9f, stiffness = 420f)
private fun pageShift(reduced: Boolean, scale: Float) = if (reduced) 1f else scale
