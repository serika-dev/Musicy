import SwiftUI

/// One serika.art artwork for the sign-in screen, always shown with its artist.
struct SignInArt: Codable, Equatable {
    let post_id: Int
    let url: String
    let thumbnail_url: String
    let artist: String

    var pageURL: URL? { URL(string: "https://serika.art/image/\(post_id)") }
}

/// Same behaviour as serika.art's own sign-in page: show the artwork picked last
/// time straight away, then quietly line up the next one. The feed only holds
/// hand-made art that has been checked as safe.
enum SignInArtSource {
    private static let key = "musicy_sign_in_art"

    static func current() async -> SignInArt? {
        if let data = UserDefaults.standard.data(forKey: key),
           let saved = try? JSONDecoder().decode(SignInArt.self, from: data) {
            return saved
        }
        return await fetch(excluding: nil)
    }

    static func prepareNext(showing: SignInArt?) async {
        guard let next = await fetch(excluding: showing?.post_id) else { return }
        if let data = try? JSONEncoder().encode(next) { UserDefaults.standard.set(data, forKey: key) }
        if let url = URL(string: next.url) { _ = try? await URLSession.shared.data(from: url) }
    }

    /// Nil when offline: the screen then keeps its plain background.
    private static func fetch(excluding id: Int?) async -> SignInArt? {
        var address = "https://serika.art/api/art/random"
        if let id { address += "?exclude=\(id)" }
        guard let url = URL(string: address) else { return nil }
        var request = URLRequest(url: url)
        request.timeoutInterval = 8
        guard let data = try? await URLSession.shared.data(for: request).0,
              let art = try? JSONDecoder().decode(SignInArt.self, from: data),
              art.url.hasPrefix("https://") else { return nil }
        return art
    }
}

/// The Serika sign-in palette, shared with serika.art and the other Serika apps.
private enum SignInStyle {
    static let backdrop = Color(.sRGB, red: 0.02, green: 0.02, blue: 0.02, opacity: 1)
    static let sheet = Color(.sRGB, red: 0.039, green: 0.039, blue: 0.047, opacity: 1)
    static let field = Color(.sRGB, red: 0.067, green: 0.067, blue: 0.078, opacity: 1)
    static let fieldBorder = Color(.sRGB, red: 0.184, green: 0.169, blue: 0.227, opacity: 1)
    static let violet = Color(.sRGB, red: 0.486, green: 0.227, blue: 0.929, opacity: 1)
    static let violetLight = Color(.sRGB, red: 0.655, green: 0.545, blue: 0.980, opacity: 1)
    static let muted = Color(.sRGB, red: 0.612, green: 0.639, blue: 0.686, opacity: 1)
    static let danger = Color(.sRGB, red: 0.984, green: 0.443, blue: 0.522, opacity: 1)
}

/// Serika's signature sign-in: a serika.art artwork fills the screen, credited
/// to its artist, with the form on a sheet along the bottom. The server is
/// already filled in, so most people only ever see two fields.
struct SetupView: View {
    @State private var art: SignInArt?
    @State private var entered = false

    var body: some View {
        ZStack(alignment: .bottom) {
            SignInStyle.backdrop.ignoresSafeArea()
            artwork.ignoresSafeArea()

            VStack(spacing: 0) {
                if let art { credit(art).padding(.top, 12) }
                Spacer(minLength: 12)
                if entered {
                    SignInSheet().transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
        }
        .task {
            withAnimation(.spring(response: 0.6, dampingFraction: 0.85)) { entered = true }
            guard art == nil else { return }
            let picked = await SignInArtSource.current()
            withAnimation(.easeOut(duration: 0.6)) { art = picked }
            await SignInArtSource.prepareNext(showing: picked)
        }
    }

    @ViewBuilder
    private var artwork: some View {
        if let art {
            ZStack {
                // The small version shows at once, out of focus, while the full
                // one loads.
                CoverImage(url: URL(string: art.thumbnail_url), maxPixel: 320) { Color.clear }
                    .scaleEffect(1.1)
                    .blur(radius: 22)
                CoverImage(url: URL(string: art.url), maxPixel: 2000) { Color.clear }
                // Keeps the clock readable over a bright picture.
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.4), location: 0),
                        .init(color: .black.opacity(0), location: 0.14)
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            .accessibilityElement()
            .accessibilityLabel("Artwork by \(art.artist)")
            .transition(.opacity)
        }
    }

    @ViewBuilder
    private func credit(_ art: SignInArt) -> some View {
        if let url = art.pageURL {
            Link(destination: url) {
                Label("Art by \(art.artist)", systemImage: "paintbrush.pointed.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.white)
                    .lineLimit(1)
                    .padding(.horizontal, 15)
                    .frame(height: 40)
                    .liquidGlass(SignInStyle.sheet, in: Capsule())
            }
        }
    }
}

@MainActor
private struct SignInSheet: View {
    private enum Field: Hashable { case server, email, username, displayName, password }

    @State private var server = "https://music.serika.dev"
    @State private var editServer = false
    @State private var creating = false
    @State private var email = ""
    @State private var username = ""
    @State private var displayName = ""
    @State private var password = ""
    @State private var revealed = false
    @State private var loading = false
    @State private var problem: String?
    @State private var formHeight: CGFloat = 460
    @FocusState private var focus: Field?

    var body: some View {
        // As tall as the form, and scrollable once the keyboard leaves less room.
        ScrollView(showsIndicators: false) {
            form.background {
                GeometryReader { proxy in
                    Color.clear
                        .onAppear { formHeight = proxy.size.height }
                        .onChange(of: proxy.size.height) { _, height in formHeight = height }
                }
            }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: formHeight)
        .frame(maxWidth: 520)
        .background {
            UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
                .fill(SignInStyle.sheet)
                .overlay {
                    UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)
                        .strokeBorder(Color.white.opacity(0.14), lineWidth: 1)
                }
                .ignoresSafeArea(edges: .bottom)
        }
        .animation(.spring(response: 0.4, dampingFraction: 0.85), value: creating)
        .animation(.spring(response: 0.4, dampingFraction: 0.85), value: editServer)
        .animation(.spring(response: 0.4, dampingFraction: 0.85), value: problem)
    }

    private var form: some View {
        VStack(spacing: 14) {
            VStack(spacing: 6) {
                Text(creating ? "Join Musicy" : "Welcome Back")
                    .font(.largeTitle.bold())
                    .foregroundStyle(Color.white)
                    .accessibilityAddTraits(.isHeader)
                Text(creating ? "Create your Musicy account" : "Sign in to Musicy")
                    .foregroundStyle(SignInStyle.muted)
            }
            .padding(.bottom, 8)

            if let problem {
                Label(problem, systemImage: "exclamationmark.circle")
                    .font(.subheadline)
                    .foregroundStyle(SignInStyle.danger)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(SignInStyle.danger.opacity(0.1))
                    }
            }

            if editServer {
                field("Server address", icon: "server.rack", id: .server) {
                    TextField("", text: $server, prompt: prompt("Server address"))
                        .textContentType(.URL)
                        .keyboardType(.URL)
                        .submitLabel(.next)
                }
            }
            field("Email address", icon: "envelope", id: .email) {
                // `.username` is what password managers match a sign-in on.
                TextField("", text: $email, prompt: prompt("Email address"))
                    .textContentType(.username)
                    .keyboardType(.emailAddress)
                    .submitLabel(.next)
            }
            if creating {
                field("Username", icon: "at", id: .username) {
                    TextField("", text: $username, prompt: prompt("Username"))
                        .textContentType(.nickname)
                        .submitLabel(.next)
                }
                field("Display name", icon: "person", id: .displayName) {
                    TextField("", text: $displayName, prompt: prompt("Display name"))
                        .textContentType(.name)
                        .submitLabel(.next)
                }
            }
            field("Password", icon: "lock", id: .password) {
                HStack {
                    Group {
                        if revealed {
                            TextField("", text: $password, prompt: prompt("Password"))
                        } else {
                            SecureField("", text: $password, prompt: prompt("Password"))
                        }
                    }
                    .textContentType(creating ? .newPassword : .password)
                    .submitLabel(.go)
                    Button { revealed.toggle() } label: {
                        Image(systemName: revealed ? "eye.slash" : "eye")
                            .foregroundStyle(SignInStyle.muted)
                            .frame(width: 32, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(revealed ? "Hide password" : "Show password")
                }
            }

            Button(action: submit) {
                HStack(spacing: 10) {
                    if loading { ProgressView().tint(.white) }
                    Text(buttonTitle).font(.headline)
                }
                .foregroundStyle(Color.white)
                .frame(maxWidth: .infinity)
                .frame(height: 50)
                .background {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(SignInStyle.violet.opacity(loading ? 0.6 : 1))
                }
            }
            .buttonStyle(PressableStyle(pressedScale: 0.98))
            .disabled(loading)
            .padding(.top, 4)

            Button(creating ? "Already have an account? Sign in" : "Need an account? Sign up") {
                creating.toggle()
                problem = nil
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(Color.white)
            .frame(minHeight: 40)

            Button(editServer ? "Done" : "Server: \(server.replacingOccurrences(of: "https://", with: ""))") {
                editServer.toggle()
            }
            .font(.footnote)
            .foregroundStyle(SignInStyle.muted)
        }
        .buttonStyle(.plain)
        .disabled(loading)
        .padding(.horizontal, 24)
        .padding(.top, 28)
        .padding(.bottom, 16)
        .onSubmit(advance)
    }

    private var buttonTitle: String {
        if loading { return creating ? "Creating account…" : "Signing in…" }
        return creating ? "Create account" : "Sign In"
    }

    private func prompt(_ text: String) -> Text {
        Text(text).foregroundColor(SignInStyle.muted)
    }

    private func field<Input: View>(
        _ label: String,
        icon: String,
        id: Field,
        @ViewBuilder input: () -> Input
    ) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .foregroundStyle(focus == id ? SignInStyle.violetLight : SignInStyle.muted)
                .frame(width: 22)
                .accessibilityHidden(true)
            input()
                .focused($focus, equals: id)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .foregroundStyle(Color.white)
                .accessibilityLabel(label)
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 50)
        .background {
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(SignInStyle.field)
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(focus == id ? SignInStyle.violetLight : SignInStyle.fieldBorder, lineWidth: 1)
                }
        }
    }

    /// Return moves to the next field, and signs in from the last one.
    private func advance() {
        switch focus {
        case .server: focus = .email
        case .email: focus = creating ? .username : .password
        case .username: focus = .displayName
        case .displayName: focus = .password
        default: submit()
        }
    }

    private func submit() {
        let email = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let password = password.trimmingCharacters(in: .whitespacesAndNewlines)
        let username = username.trimmingCharacters(in: .whitespacesAndNewlines)
        let displayName = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        var base = server.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base.removeLast() }

        guard !base.isEmpty else {
            problem = "Enter your server's address"
            return
        }
        guard !email.isEmpty, !password.isEmpty else {
            problem = "Enter your email and password"
            return
        }
        if creating, username.isEmpty || displayName.isEmpty {
            problem = "Choose a username and a display name"
            return
        }

        focus = nil
        problem = nil
        loading = true
        let isNew = creating
        Task {
            let api = MusicyAPI.shared
            api.apiKey = ""
            api.baseURL = base
            do {
                if isNew {
                    try await api.createAccount(
                        email: email,
                        password: password,
                        username: username,
                        displayName: displayName
                    )
                }
                let response = try await api.signIn(email: email, password: password)
                guard let key = response.apiKey, let user = response.user else {
                    throw SignInError(message: response.message ?? "That didn't work. Try again.")
                }
                api.userName = user.label
                // Last, because having a key is what opens the app.
                api.apiKey = key
            } catch {
                problem = Self.explain(error, server: base)
            }
            loading = false
        }
    }

    private static func explain(_ error: Error, server: String) -> String {
        if let known = error as? SignInError { return known.message }
        if let known = error as? APIError {
            switch known {
            case .invalidURL: return "That server address isn't valid."
            case .invalidResponse: return "There's no Musicy server at \(server)."
            case .server(404): return "There's no Musicy server at \(server)."
            case .server: return "The server had a problem. Try again in a moment."
            }
        }
        if error is DecodingError { return "There's no Musicy server at \(server)." }
        return "Can't reach \(server). Check the address and your connection."
    }
}

/// Something the server said that is meant for people.
struct SignInError: Error {
    let message: String
}

extension MusicyAPI {
    /// Unlike the rest of the API, refusals here carry a message worth showing,
    /// so the body is read whatever the status.
    private func authenticate(path: String, body: Data) async throws -> Data {
        guard let request = makeRequest(path: path, method: "POST", body: body) else { throw APIError.invalidURL }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        guard http.statusCode >= 400 else { return data }
        if http.statusCode == 401 { throw SignInError(message: "That email and password don't match.") }
        if http.statusCode < 500, http.statusCode != 404,
           let message = (try? JSONDecoder().decode(AuthResponse.self, from: data))?.message {
            throw SignInError(message: message)
        }
        throw APIError.server(http.statusCode)
    }

    func signIn(email: String, password: String) async throws -> AuthResponse {
        let body = try JSONEncoder().encode(LoginRequest(email: email, password: password))
        let data = try await authenticate(path: "api/mobile/login", body: body)
        return try JSONDecoder().decode(AuthResponse.self, from: data)
    }

    func createAccount(email: String, password: String, username: String, displayName: String) async throws {
        let body = try JSONEncoder().encode(
            RegisterRequest(email: email, password: password, username: username, displayName: displayName)
        )
        _ = try await authenticate(path: "api/auth/register", body: body)
    }
}
