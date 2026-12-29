import SwiftUI

/// Every credited artist as its own link, joined exactly as credited.
struct ArtistLinks: View {
    let track: Track
    var font: Font = .body.weight(.medium)
    let color: Color

    var body: some View {
        // Only scrolls when the names don't fit; otherwise a swipe is a swipe.
        ViewThatFits(in: .horizontal) {
            names
            ScrollView(.horizontal, showsIndicators: false) { names }
        }
    }

    private var names: some View {
            HStack(spacing: 0) {
                ForEach(Array(track.performers.enumerated()), id: \.offset) { _, credit in
                    if credit.artist.id.isEmpty {
                        Text(credit.artist.name).foregroundStyle(color)
                    } else {
                        Button { AppNavigator.shared.open(.artist(credit.artist.id)) } label: {
                            Text(credit.artist.name)
                                .foregroundStyle(color)
                                // Finger room, rather than a target as thin as the letters.
                                .padding(.vertical, 9)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(PressableStyle())
                        .accessibilityHint("Opens the artist")
                    }
                    if let join = credit.joinPhrase, !join.isEmpty {
                        Text(join).foregroundStyle(color.opacity(0.7))
                    }
                }
            }
            .font(font)
            .lineLimit(1)
            .fixedSize()
    }
}

/// Says why there is nothing to read.
struct InstrumentalTag: View {
    var body: some View {
        Text("Instrumental")
            .font(.caption2.bold())
            .foregroundStyle(Color.white.opacity(0.85))
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(Color.white.opacity(0.14), in: Capsule())
            .fixedSize()
            .transition(.scale(scale: 0.8).combined(with: .opacity))
    }
}

/// Cover, title and artist on one line, for the capsules. Slides with the deck.
struct DeckStrip: View {
    var coverSize: CGFloat = 46
    var titleColor: Color?

    var body: some View {
        DeckLayer(gap: 20, look: .fade) { card in
            PaletteReader(artwork: card.track.artworkUrl) { palette in
                HStack(spacing: 12) {
                    Artwork(url: card.track.artworkUrl, cornerRadius: 9)
                        .frame(width: coverSize, height: coverSize)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(card.track.title)
                            .font(.subheadline.bold())
                            .foregroundStyle(titleColor ?? palette.accent)
                            .lineLimit(1)
                        Text(card.track.artistLine)
                            .font(.caption)
                            .foregroundStyle(Color.white.opacity(0.74))
                            .lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                .frame(maxHeight: .infinity)
            }
        }
    }
}

/// Hands its content the colours of one particular cover.
struct PaletteReader<Content: View>: View {
    let artwork: String?
    @ViewBuilder let content: (ArtPalette) -> Content
    @State private var loaded: ArtPalette?

    var body: some View {
        content(ArtPaletteStore.cached(artwork) ?? loaded ?? ArtPalette.standard)
            .task(id: artwork) { loaded = await ArtPaletteStore.load(artwork) }
    }
}
