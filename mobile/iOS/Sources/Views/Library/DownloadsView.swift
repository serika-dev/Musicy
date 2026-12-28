import SwiftUI

/// Everything kept on this phone, newest first, under the newest one's cover.
struct DownloadsView: View {
    @ObservedObject private var downloads = DownloadStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @State private var actionTrack: Track?
    @State private var confirmClear = false

    var body: some View {
        let entries: [DownloadedTrack] = Array(downloads.items.reversed())
        let tracks: [Track] = entries.map { $0.track }
        ZStack {
            if entries.isEmpty {
                nothingYet
            } else {
                ArtPage(
                    hero: HeroInfo(
                        title: "Downloads",
                        artwork: tracks.first?.artworkUrl,
                        subtitle: "Plays without a connection",
                        meta: "\(songCount(entries.count)) · \(sizeLabel) on this device"
                    ),
                    isPlaying: isPlayingAny(of: tracks),
                    onPlay: { playOrToggle(tracks) },
                    onShuffle: { player.play(tracks: tracks.shuffled()) },
                    actions: {
                        PageCircleButton(systemImage: "trash", label: "Remove all downloads") { confirmClear = true }
                    }
                ) {
                    ForEach(Array(entries.enumerated()), id: \.element.id) { index, entry in
                        DownloadRow(
                            entry: entry,
                            isCurrent: player.currentTrack?.id == entry.track.id,
                            onPlay: { player.play(tracks: tracks, startAt: index) },
                            onMore: { actionTrack = entry.track }
                        )
                    }
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
        .alert("Remove all downloads?", isPresented: $confirmClear) {
            Button("Remove", role: .destructive) { downloads.clear() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("\(songCount(entries.count)) will be removed from this phone. They stay in your library.")
        }
    }

    /// Nothing to play, so no big header and no buttons that do nothing.
    private var nothingYet: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Downloads")
                    .font(.largeTitle.bold())
                    .accessibilityAddTraits(.isHeader)
                EmptyStateView(
                    title: "Nothing downloaded yet",
                    message: "Use the download button on a song, album or playlist to keep it on this phone.",
                    systemImage: "arrow.down.circle"
                )
                Button("Find something") { AppNavigator.shared.select(.search) }
                    .buttonStyle(.borderedProminent)
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .clearsChrome()
        }
        .pageChrome()
    }

    private var sizeLabel: String {
        ByteCountFormatter.string(fromByteCount: downloads.totalBytes, countStyle: .file)
    }
}

private struct DownloadRow: View {
    let entry: DownloadedTrack
    let isCurrent: Bool
    let onPlay: () -> Void
    let onMore: () -> Void

    @ObservedObject private var downloads = DownloadStore.shared
    @Environment(\.artPalette) private var palette

    var body: some View {
        HStack(spacing: 0) {
            TrackRow(track: entry.track, isCurrent: isCurrent, action: onPlay, onMore: onMore)
            Button { downloads.remove(entry.track.id) } label: {
                Image(systemName: "trash")
                    .font(.footnote)
                    .foregroundStyle(palette.soft)
                    .frame(width: 38, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Remove \(entry.track.title) from downloads")
        }
    }
}
