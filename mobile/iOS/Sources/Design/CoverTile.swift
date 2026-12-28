import SwiftUI

/// "1,545 songs", "1 song".
func songCount(_ count: Int) -> String {
    count == 1 ? "1 song" : "\(count.formatted()) songs"
}

/// Anything without a cover gets a stable colour from its name, the same one as
/// on Android. (`hashValue` will not do: Swift reseeds it on every launch.)
enum NameColors {
    /// Picked by hand: every one of these stays rich with white text on it.
    private static let hues: [Double] = [258, 282, 312, 338, 6, 22, 172, 196, 212, 232]

    static func pair(for name: String) -> (top: Color, bottom: Color, shade: Color) {
        var hash: Int32 = 0
        for unit in name.lowercased().utf16 { hash = hash &* 31 &+ Int32(unit) }
        let hue = hues[Int(UInt32(bitPattern: hash) % UInt32(hues.count))]
        let second = (hue + 24).truncatingRemainder(dividingBy: 360)
        return (
            top: HSL(h: hue, s: 0.48, l: 0.36).color,
            bottom: HSL(h: second, s: 0.52, l: 0.2).color,
            shade: HSL(h: second, s: 0.52, l: 0.14).color
        )
    }
}

/// A cover that melts into its own colour, with something written on it. The
/// shade is always dark enough for white text, whatever the cover is.
///
/// Only the picture: wrap it in a link or button with `PressableStyle`.
struct CoverTile<Content: View>: View {
    let title: String
    let cover: String?
    var corner: CGFloat = 22
    /// Where the cover starts to turn into its colour, from the top.
    var meltFrom: CGFloat = 0.12
    @ViewBuilder let content: () -> Content

    @State private var loadedPalette: ArtPalette?

    var body: some View {
        let plain = NameColors.pair(for: title)
        let palette: ArtPalette? = ArtPaletteStore.cached(cover) ?? loadedPalette
        let shade: Color = palette?.backgroundDeep ?? plain.shade
        let shape = RoundedRectangle(cornerRadius: corner, style: .continuous)
        ZStack(alignment: .bottomLeading) {
            LinearGradient(colors: [plain.top, plain.bottom], startPoint: .topLeading, endPoint: .bottomTrailing)
            if let url = MusicyAPI.shared.absoluteURL(cover) {
                CoverImage(url: url, maxPixel: 800) { Color.clear }
            }
            LinearGradient(
                stops: [
                    .init(color: shade.opacity(0), location: meltFrom),
                    .init(color: shade.opacity(0.82), location: meltFrom + (1 - meltFrom) * 0.52),
                    .init(color: shade, location: 1)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            content()
        }
        .clipShape(shape)
        .contentShape(shape)
        .task(id: cover) { loadedPalette = await ArtPaletteStore.load(cover) }
    }
}

/// A category, wearing the cover of one of its most played albums.
struct GenreTile: View {
    let genre: Genre
    var large: Bool = false

    var body: some View {
        NavigationLink(value: Route.genre(genre.name)) {
            CoverTile(title: genre.name, cover: genre.covers?.first) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(genre.name)
                        .font(large ? .title.weight(.heavy) : .headline.weight(.heavy))
                        .foregroundStyle(Color.white)
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .multilineTextAlignment(.leading)
                    if let count = genre.count {
                        Text(songCount(count))
                            .font(.caption)
                            .foregroundStyle(Color.white.opacity(0.8))
                            .lineLimit(1)
                    }
                }
                .padding(large ? 18 : 14)
            }
        }
        .buttonStyle(PressableStyle(pressedScale: 0.965))
    }
}

/// Every category, the biggest one across the full width. Shared by Search and
/// the "all categories" page.
struct GenreGrid: View {
    let genres: [Genre]

    private let columns = [GridItem(.adaptive(minimum: 150), spacing: 12)]

    var body: some View {
        VStack(spacing: 12) {
            if let first = genres.first {
                GenreTile(genre: first, large: true).frame(height: 132)
            }
            LazyVGrid(columns: columns, spacing: 12) {
                ForEach(Array(genres.dropFirst())) { genre in
                    GenreTile(genre: genre).frame(height: 132)
                }
            }
        }
    }
}

/// A mix or album given room: its cover, its name and a way to start it.
struct PlayableCover: View {
    let title: String
    let subtitle: String?
    let cover: String?
    let route: Route
    let onPlay: () -> Void

    @State private var loadedPalette: ArtPalette?

    var body: some View {
        // Next to the link rather than inside it, so a tap on play never opens
        // the page as well.
        ZStack(alignment: .bottomTrailing) {
            NavigationLink(value: route) {
                CoverTile(title: title, cover: cover, corner: 26, meltFrom: 0.34) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(title)
                            .font(.title3.weight(.heavy))
                            .foregroundStyle(Color.white)
                            .lineLimit(2)
                        if let subtitle, !subtitle.isEmpty {
                            Text(subtitle)
                                .font(.caption)
                                .foregroundStyle(Color.white.opacity(0.8))
                                .lineLimit(2)
                        }
                    }
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, 16)
                    .padding(.trailing, 78)
                    .padding(.bottom, 16)
                }
            }
            .buttonStyle(PressableStyle(pressedScale: 0.965))

            PageCircleButton(systemImage: "play.fill", label: "Play \(title)", size: 50, filled: true, action: onPlay)
                .environment(\.artPalette, ArtPaletteStore.cached(cover) ?? loadedPalette ?? ArtPalette.standard)
                .padding(16)
        }
        .task(id: cover) { loadedPalette = await ArtPaletteStore.load(cover) }
    }
}

/// Songs four to a page, swiped sideways, so a long list costs little height.
struct SongPages: View {
    let tracks: [Track]
    let onMore: (Track) -> Void
    var perPage: Int = 4

    @ObservedObject private var player = AudioPlayer.shared

    var body: some View {
        let starts = Array(stride(from: 0, to: tracks.count, by: perPage))
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 0) {
                ForEach(starts, id: \.self) { start in
                    VStack(spacing: 0) {
                        ForEach(start..<min(start + perPage, tracks.count), id: \.self) { index in
                            TrackRow(
                                track: tracks[index],
                                isCurrent: player.currentTrack?.id == tracks[index].id,
                                action: { player.play(tracks: tracks, startAt: index) },
                                onMore: { onMore(tracks[index]) }
                            )
                        }
                    }
                    .padding(.horizontal, 16)
                    // The next page peeks in, which is what says there is one.
                    .containerRelativeFrame(.horizontal) { length, _ in
                        starts.count == 1 ? length : min(length - 44, 420)
                    }
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned)
    }
}

/// A sideways row that runs to the edges of a page whose content is inset.
struct EdgeRow<Content: View>: View {
    var spacing: CGFloat = 14
    @ViewBuilder let content: () -> Content

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: spacing) { content() }
                .padding(.horizontal, 16)
        }
        .padding(.horizontal, -16)
    }
}
