package app.serika.musicy.mobile.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AlternateEmail
import androidx.compose.material.icons.rounded.Brush
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Mail
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.serika.musicy.mobile.ui.topSafePadding
import app.serika.musicy.mobile.data.SignInArt
import app.serika.musicy.mobile.data.SignInArtSource
import app.serika.musicy.mobile.data.api.ApiClient
import app.serika.musicy.mobile.data.model.*
import app.serika.musicy.mobile.ui.components.LocalGlassBackdrop
import app.serika.musicy.mobile.ui.components.glass
import app.serika.musicy.mobile.ui.components.glassSource
import app.serika.musicy.mobile.ui.components.rememberGlassBackdrop
import coil.compose.AsyncImage
import coil.imageLoader
import coil.request.ImageRequest
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val DEFAULT_SERVER = "https://music.serika.dev"

/** The Serika sign-in palette, shared with serika.art and the other Serika apps. */
private object SignIn {
    val Backdrop = Color(0xFF050505)
    val Sheet = Color(0xFF0A0A0C)
    val Field = Color(0xFF111114)
    val FieldBorder = Color(0xFF2F2B3A)
    val Violet = Color(0xFF7C3AED)
    val VioletLight = Color(0xFFA78BFA)
    val Muted = Color(0xFF9CA3AF)
    val Danger = Color(0xFFFB7185)
}

/**
 * Serika's signature sign-in: a serika.art artwork fills the screen, credited to
 * its artist, with the form on a sheet along the bottom. The server is already
 * filled in, so most people only ever see two fields.
 */
@Composable
fun SetupScreen(onSave: (baseUrl: String, apiKey: String, userName: String?) -> Unit) {
    val context = LocalContext.current
    var art by remember { mutableStateOf<SignInArt?>(null) }
    LaunchedEffect(Unit) {
        // A phone that has only just found its connection gets a few chances.
        for (wait in listOf(0L, 1_500L, 4_000L, 10_000L)) {
            delay(wait)
            art = SignInArtSource.current(context) ?: continue
            break
        }
        SignInArtSource.prepareNext(context, art)?.let { next ->
            context.imageLoader.enqueue(ImageRequest.Builder(context).data(next.url).build())
        }
    }

    val backdrop = rememberGlassBackdrop()
    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }

    CompositionLocalProvider(LocalGlassBackdrop provides backdrop) {
        Box(Modifier.fillMaxSize().background(SignIn.Backdrop)) {
            SignInArtwork(art, Modifier.fillMaxSize().glassSource(backdrop))

            Column(Modifier.fillMaxSize().imePadding()) {
                Box(
                    Modifier.weight(1f).fillMaxWidth().topSafePadding(),
                    contentAlignment = Alignment.TopCenter
                ) {
                    art?.let { ArtistCredit(it, Modifier.padding(top = 12.dp)) }
                }
                AnimatedVisibility(
                    visible = entered,
                    enter = slideInVertically(spring(stiffness = Spring.StiffnessLow)) { it / 3 } + fadeIn()
                ) {
                    SignInSheet(onSave)
                }
            }
        }
    }
}

@Composable
private fun SignInArtwork(art: SignInArt?, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Box(modifier.background(SignIn.Backdrop)) {
        if (art == null) return@Box
        // The small version shows instantly, out of focus, while the full one loads.
        AsyncImage(
            model = art.thumbnailUrl,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize().scale(1.1f).blur(22.dp)
        )
        AsyncImage(
            model = ImageRequest.Builder(context).data(art.url).crossfade(600).build(),
            contentDescription = "Artwork by ${art.artist}",
            contentScale = ContentScale.Crop,
            alignment = Alignment.TopCenter,
            modifier = Modifier.fillMaxSize()
        )
    }
}

@Composable
private fun ArtistCredit(art: SignInArt, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Row(
        modifier = modifier
            .glass(tint = Color(0xFF121215), tintAlpha = 0.62f)
            .clickable {
                runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(art.pageUrl))) }
            }
            .heightIn(min = 40.dp)
            .padding(horizontal = 15.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Rounded.Brush, contentDescription = null, tint = SignIn.VioletLight, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(8.dp))
        Text(
            "Art by ${art.artist}",
            style = MaterialTheme.typography.labelLarge,
            color = Color.White,
            maxLines = 1
        )
    }
}

@Composable
private fun SignInSheet(onSave: (baseUrl: String, apiKey: String, userName: String?) -> Unit) {
    var server by rememberSaveable { mutableStateOf(DEFAULT_SERVER) }
    var editServer by rememberSaveable { mutableStateOf(false) }
    var creating by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    var username by rememberSaveable { mutableStateOf("") }
    var displayName by rememberSaveable { mutableStateOf("") }
    // Deliberately not saveable: a password should not be written to disk.
    var password by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val sheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)

    fun submit() {
        val problem = when {
            server.isBlank() -> "Enter your server's address"
            email.isBlank() || password.isBlank() -> "Enter your email and password"
            creating && (username.isBlank() || displayName.isBlank()) -> "Choose a username and a display name"
            else -> null
        }
        if (problem != null) {
            error = problem
            return
        }
        focus.clearFocus()
        scope.launch {
            loading = true
            error = null
            val base = server.trim().trimEnd('/')
            runCatching {
                val api = ApiClient.create(ServerConfig(base))
                if (creating) {
                    val made = api.register(
                        RegisterRequest(email.trim(), password.trim(), username.trim(), displayName.trim())
                    )
                    if (!made.isSuccessful) throw SignInProblem(serverMessage(made.errorBody()?.string()))
                }
                val response = api.login(LoginRequest(email.trim(), password.trim()))
                val key = response.apiKey ?: throw SignInProblem(response.message)
                val user = response.user ?: throw SignInProblem(response.message)
                onSave(base, key, user.displayName ?: user.username ?: user.email)
            }.onFailure { error = it.explain(base) }
            loading = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(sheetShape)
            .background(SignIn.Sheet)
            .border(1.dp, Color.White.copy(alpha = 0.14f), sheetShape)
            .animateContentSize(spring(stiffness = Spring.StiffnessMediumLow))
            .verticalScroll(rememberScrollState())
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 26.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        AnimatedContent(
            targetState = creating,
            transitionSpec = { fadeIn() togetherWith fadeOut() },
            label = "signInTitle"
        ) { isCreating ->
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                Text(
                    if (isCreating) "Join Musicy" else "Welcome Back",
                    style = MaterialTheme.typography.displayMedium.copy(fontWeight = FontWeight.Bold),
                    color = Color.White,
                    modifier = Modifier.semantics { heading() }
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    if (isCreating) "Create your Musicy account" else "Sign in to Musicy",
                    style = MaterialTheme.typography.bodyLarge,
                    color = SignIn.Muted
                )
            }
        }
        Spacer(Modifier.height(22.dp))

        error?.let {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(SignIn.Danger.copy(alpha = 0.1f))
                    .border(1.dp, SignIn.Danger.copy(alpha = 0.3f), RoundedCornerShape(12.dp))
                    .padding(14.dp)
            ) {
                Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = SignIn.Danger, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(10.dp))
                Text(it, style = MaterialTheme.typography.bodyMedium, color = SignIn.Danger)
            }
            Spacer(Modifier.height(14.dp))
        }

        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            if (editServer) {
                SignInField(
                    server, { server = it }, "Server address", Icons.Rounded.Dns, !loading,
                    KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next)
                )
            }
            SignInField(
                email, { email = it }, "Email address", Icons.Rounded.Mail, !loading,
                KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next)
            )
            if (creating) {
                SignInField(username, { username = it }, "Username", Icons.Rounded.AlternateEmail, !loading)
                SignInField(displayName, { displayName = it }, "Display name", Icons.Rounded.Person, !loading)
            }
            SignInField(
                password, { password = it }, "Password", Icons.Rounded.Lock, !loading,
                KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                secret = true,
                onDone = ::submit
            )
        }

        Spacer(Modifier.height(18.dp))
        Button(
            onClick = ::submit,
            enabled = !loading,
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = SignIn.Violet,
                contentColor = Color.White,
                disabledContainerColor = SignIn.Violet.copy(alpha = 0.6f),
                disabledContentColor = Color.White
            ),
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            if (loading) {
                CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
            }
            Text(
                when {
                    loading && creating -> "Creating account…"
                    loading -> "Signing in…"
                    creating -> "Create account"
                    else -> "Sign In"
                },
                style = MaterialTheme.typography.titleMedium
            )
        }

        Spacer(Modifier.height(6.dp))
        TextButton(onClick = { creating = !creating; error = null }, enabled = !loading) {
            Text(
                if (creating) "Already have an account? Sign in" else "Need an account? Sign up",
                color = Color.White
            )
        }
        TextButton(onClick = { editServer = !editServer }, enabled = !loading) {
            Text(
                if (editServer) "Done" else "Server: ${server.removePrefix("https://").trimEnd('/')}",
                style = MaterialTheme.typography.labelMedium,
                color = SignIn.Muted,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
private fun SignInField(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    icon: ImageVector,
    enabled: Boolean,
    options: KeyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
    secret: Boolean = false,
    onDone: () -> Unit = {}
) {
    var revealed by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        // A real label, not just a placeholder: it stays visible while typing
        // and is what screen readers announce.
        label = { Text(label) },
        leadingIcon = { Icon(icon, contentDescription = null, modifier = Modifier.size(20.dp)) },
        trailingIcon = if (secret) {
            {
                IconButton(onClick = { revealed = !revealed }) {
                    Icon(
                        if (revealed) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                        contentDescription = if (revealed) "Hide password" else "Show password",
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        } else null,
        visualTransformation = if (secret && !revealed) PasswordVisualTransformation() else VisualTransformation.None,
        singleLine = true,
        enabled = enabled,
        keyboardOptions = options,
        keyboardActions = if (options.imeAction == ImeAction.Done) KeyboardActions(onDone = { onDone() }) else KeyboardActions.Default,
        shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = SignIn.Field,
            unfocusedContainerColor = SignIn.Field,
            disabledContainerColor = SignIn.Field,
            focusedBorderColor = SignIn.VioletLight,
            unfocusedBorderColor = SignIn.FieldBorder,
            focusedLabelColor = SignIn.VioletLight,
            unfocusedLabelColor = SignIn.Muted,
            focusedLeadingIconColor = SignIn.VioletLight,
            unfocusedLeadingIconColor = SignIn.Muted,
            unfocusedTrailingIconColor = SignIn.Muted,
            cursorColor = SignIn.VioletLight
        ),
        modifier = Modifier.fillMaxWidth()
    )
}

private class SignInProblem(message: String?) : Exception(message ?: "That didn't work. Try again.")

/** The API answers errors as `{"message": "…"}`; anything else is not for people. */
private fun serverMessage(body: String?): String? =
    body?.let { Regex(""""message"\s*:\s*"([^"]+)"""").find(it)?.groupValues?.get(1) }

private fun Throwable.explain(server: String): String = when (this) {
    is SignInProblem -> message.orEmpty()
    is retrofit2.HttpException -> when (code()) {
        401 -> "That email and password don't match."
        404 -> "There's no Musicy server at $server."
        else -> serverMessage(response()?.errorBody()?.string()) ?: "The server had a problem. Try again in a moment."
    }
    is java.io.IOException -> "Can't reach $server. Check the address and your connection."
    is IllegalArgumentException -> "That server address isn't valid."
    else -> "Something went wrong. Try again."
}
