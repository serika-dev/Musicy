import SwiftUI

/// Everywhere the app can navigate. One enum keeps `navigationDestination`
/// declarations in a single place.
enum Route: Hashable {
    case album(String)
    case artist(String)
    case artistTracks(String)
    case playlist(String)
    case mix(String)
    case genre(String)
    case liked
    case settings
    case profile
    case downloads
    case collection(CollectionKind)
}

enum CollectionKind: String, Hashable {
    case albums, artists, playlists, mixes, recent, followed, newReleases, genres

    var title: String {
        switch self {
        case .albums: return "Albums"
        case .artists: return "Artists"
        case .playlists: return "Playlists"
        case .mixes: return "Daily Mixes"
        case .recent: return "Recently played"
        case .followed: return "Followed artists"
        case .newReleases: return "New releases"
        case .genres: return "Categories"
        }
    }
}

/// mm:ss, or h:mm:ss past an hour.
func formatDuration(_ seconds: Int?) -> String {
    guard let total = seconds, total > 0 else { return "--:--" }
    let hours = total / 3600
    let minutes = (total % 3600) / 60
    let secs = total % 60
    if hours > 0 { return String(format: "%d:%02d:%02d", hours, minutes, secs) }
    return String(format: "%d:%02d", minutes, secs)
}

func formatDuration(_ seconds: Double) -> String {
    formatDuration(seconds.isFinite ? Int(seconds) : nil)
}

/// Cover art with a violet-tinted placeholder when a URL is missing.
struct Artwork: View {
    let url: String?
    var systemImage: String = "music.note"
    var cornerRadius: CGFloat = 10
    var circular: Bool = false

    var body: some View {
        CoverImage(url: MusicyAPI.shared.absoluteURL(url)) { placeholder }
            .clipShape(shape)
    }

    private var placeholder: some View {
        LinearGradient(
            colors: [Color.accentColor.opacity(0.35), Color("Surface")],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
        .overlay(
            Image(systemName: systemImage)
                .font(.title2)
                .foregroundColor(.secondary)
        )
    }

    private var shape: AnyShape {
        circular
            ? AnyShape(Circle())
            : AnyShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
    }
}

struct SectionHeader: View {
    let title: String
    var subtitle: String?
    var seeAll: Route?

    init(_ title: String, subtitle: String? = nil, seeAll: Route? = nil) {
        self.title = title
        self.subtitle = subtitle
        self.seeAll = seeAll
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.title3.bold())
                if let subtitle {
                    Text(subtitle).font(.caption).foregroundColor(.secondary)
                }
            }
            Spacer()
            if let seeAll {
                NavigationLink(value: seeAll) {
                    Text("See all").font(.caption.bold()).foregroundColor(.accentColor)
                }
            }
        }
        .padding(.horizontal)
    }
}

/// The square (or circular, for artists) tile used in every carousel.
struct MediaCard: View {
    let imageURL: String?
    let title: String
    var subtitle: String?
    var circular: Bool = false
    var systemImage: String = "square.stack"
    var width: CGFloat = 150
    var playAction: (() -> Void)?

    var body: some View {
        VStack(alignment: circular ? .center : .leading, spacing: 8) {
            ZStack(alignment: .bottomTrailing) {
                Artwork(url: imageURL, systemImage: systemImage, cornerRadius: 12, circular: circular)
                    .frame(width: width, height: width)

                if let playAction {
                    Button(action: playAction) {
                        Image(systemName: "play.fill")
                            .font(.subheadline)
                            .foregroundColor(.white)
                            .padding(10)
                            .background(Color.accentColor)
                            .clipShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .padding(6)
                }
            }

            Text(title)
                .font(.subheadline.bold())
                .lineLimit(1)
                .foregroundColor(.primary)
            if let subtitle, !subtitle.isEmpty {
                Text(subtitle)
                    .font(.caption)
                    .foregroundColor(.secondary)
                    .lineLimit(1)
            }
        }
        .frame(width: width)
        .multilineTextAlignment(circular ? .center : .leading)
    }
}

/// One row in a track list. Takes its colours from the page it is on.
struct TrackRow: View {
    let track: Track
    var index: Int?
    var isCurrent: Bool = false
    var showArtwork: Bool = true
    var action: () -> Void
    var onMore: (() -> Void)?

    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var downloads = DownloadStore.shared
    @Environment(\.artPalette) private var palette

    var body: some View {
        HStack(spacing: 4) {
            Button(action: action) {
                HStack(spacing: 12) {
                    if let index, !showArtwork {
                        Text("\(index)")
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(isCurrent ? palette.accent : palette.soft)
                            .frame(width: 26)
                    }
                    if showArtwork {
                        Artwork(url: track.artworkUrl, cornerRadius: 8)
                            .frame(width: 50, height: 50)
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(track.title)
                            .font(.subheadline.bold())
                            .foregroundStyle(isCurrent || palette.fromArt ? palette.accent : Color.primary)
                            .lineLimit(1)
                        Text(track.artistLine)
                            .font(.caption)
                            .foregroundStyle(palette.soft)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    if downloads.isDownloading(track.id) {
                        ProgressView().scaleEffect(0.7)
                    } else if downloads.isDownloaded(track.id) {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.caption)
                            .foregroundStyle(palette.accent)
                            .accessibilityLabel("Downloaded")
                    }
                    Text(formatDuration(track.duration))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(palette.soft)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            // Liking lives in the row's menu; the heart only appears once it
            // means something, which leaves the title room to breathe.
            if store.isLiked(track.id) {
                Button {
                    store.toggleLike(track)
                } label: {
                    Image(systemName: "heart.fill")
                        .font(.footnote)
                        .foregroundStyle(palette.fromArt ? palette.accent : Color.red)
                        .frame(width: 34, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Remove from Liked Songs")
            }

            if let onMore {
                Button(action: onMore) {
                    Image(systemName: "ellipsis")
                        .foregroundStyle(palette.soft)
                        .frame(width: 34, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("More options")
            }
        }
        .frame(minHeight: 60)
    }
}

struct EmptyStateView: View {
    let title: String
    let message: String
    var systemImage: String = "music.note"

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: systemImage)
                .font(.largeTitle)
                .foregroundColor(.secondary)
            Text(title).font(.headline)
            Text(message)
                .font(.subheadline)
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(32)
    }
}

/// The round picture at the top right of every tab. Profile lives behind it.
struct ProfileButton: View {
    @ObservedObject private var store = LibraryStore.shared

    var body: some View {
        NavigationLink(value: Route.profile) {
            Artwork(url: store.profile?.avatarUrl, systemImage: "person.fill", circular: true)
                .frame(width: 32, height: 32)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Profile")
    }
}
