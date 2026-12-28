import SwiftUI

private enum LibraryTab: String, CaseIterable, Identifiable {
    case playlists = "Playlists"
    case artists = "Artists"
    case albums = "Albums"
    case songs = "Songs"

    var id: String { rawValue }
}

struct LibraryView: View {
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var nav = AppNavigator.shared
    @ObservedObject private var downloads = DownloadStore.shared
    @State private var tab: LibraryTab = .playlists
    @State private var showCreate = false
    @State private var newPlaylistName = ""
    @State private var actionTrack: Track?

    var body: some View {
        NavigationStack(path: nav.path(for: .library)) {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 8) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(LibraryTab.allCases) { option in
                                Button { tab = option } label: {
                                    Text(option.rawValue)
                                        .font(.subheadline.bold())
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 8)
                                        .background(option == tab ? Color.accentColor : Color("Surface"))
                                        .foregroundColor(option == tab ? .white : .primary)
                                        .clipShape(Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal)
                    }

                    HStack(spacing: 10) {
                        placeTile(
                            "Liked Songs",
                            count: store.likedSongs.count,
                            symbol: "heart.fill",
                            cover: store.likedSongs.first?.artworkUrl,
                            route: .liked
                        )
                        placeTile(
                            "Downloads",
                            count: downloads.items.count,
                            symbol: "arrow.down",
                            // The store keeps them oldest first.
                            cover: downloads.items.last?.track.artworkUrl,
                            route: .downloads
                        )
                        placeTile(
                            "Recent",
                            count: store.recentlyPlayed.count,
                            symbol: "clock.arrow.circlepath",
                            cover: store.recentlyPlayed.first?.artworkUrl,
                            route: .collection(.recent)
                        )
                    }
                    .padding(.top, 4)
                    .padding(.bottom, 10)

                    switch tab {
                    case .playlists:
                        if store.playlists.isEmpty {
                            EmptyStateView(
                                title: "No playlists yet",
                                message: "Create one and start collecting the songs you love.",
                                systemImage: "music.note.list"
                            )
                        }
                        ForEach(store.playlists) { playlist in
                            NavigationLink(value: Route.playlist(playlist.id)) {
                                row(playlist.name, "Playlist · \(playlist.trackCount) tracks", playlist.coverImageUrl, systemImage: "music.note.list")
                            }
                            .buttonStyle(.plain)
                        }

                    case .artists:
                        if store.followedArtists.isEmpty {
                            EmptyStateView(
                                title: "You're not following anyone",
                                message: "Follow artists to see their new releases here.",
                                systemImage: "person.2"
                            )
                        }
                        ForEach(store.followedArtists) { artist in
                            NavigationLink(value: Route.artist(artist.id)) {
                                row(artist.name, "Artist", artist.imageUrl, systemImage: "person.fill", circular: true)
                            }
                            .buttonStyle(.plain)
                        }

                    case .albums:
                        ForEach(store.albums) { album in
                            NavigationLink(value: Route.album(album.id)) {
                                row(
                                    album.title,
                                    ["Album", album.artist?.name, album.year].compactMap { $0 }.joined(separator: " · "),
                                    album.coverImageUrl
                                )
                            }
                            .buttonStyle(.plain)
                        }

                    case .songs:
                        if store.likedSongs.isEmpty {
                            EmptyStateView(
                                title: "No liked songs",
                                message: "Tap the heart on any track to save it here.",
                                systemImage: "heart"
                            )
                        }
                        ForEach(Array(store.likedSongs.enumerated()), id: \.element.id) { index, track in
                            TrackRow(
                                track: track,
                                isCurrent: player.currentTrack?.id == track.id,
                                action: { player.play(tracks: store.likedSongs, startAt: index) },
                                onMore: { actionTrack = track }
                            )
                        }
                    }
                }
                .padding(.horizontal)
                .clearsChrome()
            }
            .navigationTitle("Your Library")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showCreate = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("New playlist")
                }
                ToolbarItem(placement: .topBarTrailing) { ProfileButton() }
            }
            .refreshable { await store.reload() }
            .task { await store.loadIfNeeded() }
            .musicyDestinations()
            .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
            .alert("New playlist", isPresented: $showCreate) {
                TextField("Playlist name", text: $newPlaylistName)
                Button("Create") {
                    let name = newPlaylistName.trimmingCharacters(in: .whitespaces)
                    newPlaylistName = ""
                    guard !name.isEmpty else { return }
                    Task { _ = await store.createPlaylist(named: name) }
                }
                Button("Cancel", role: .cancel) { newPlaylistName = "" }
            }
        }
    }

    /// One of the places that are always in the library, under its newest cover.
    private func placeTile(_ title: String, count: Int, symbol: String, cover: String?, route: Route) -> some View {
        NavigationLink(value: route) {
            CoverTile(title: title, cover: cover, corner: 20) {
                VStack(alignment: .leading, spacing: 2) {
                    Image(systemName: symbol)
                        .font(.system(size: 19, weight: .semibold))
                    Spacer(minLength: 0)
                    Text(title)
                        .font(.subheadline.bold())
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                        .multilineTextAlignment(.leading)
                    Text(songCount(count))
                        .font(.caption)
                        .opacity(0.8)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .foregroundStyle(Color.white)
                .padding(12)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
            .frame(height: 138)
        }
        .buttonStyle(PressableStyle(pressedScale: 0.965))
    }

    private func row(
        _ title: String,
        _ subtitle: String,
        _ imageURL: String?,
        systemImage: String = "square.stack",
        circular: Bool = false
    ) -> some View {
        HStack(spacing: 12) {
            Artwork(url: imageURL, systemImage: systemImage, cornerRadius: 8, circular: circular)
                .frame(width: 52, height: 52)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.subheadline.bold()).lineLimit(1)
                Text(subtitle).font(.caption).foregroundColor(.secondary).lineLimit(1)
            }
            Spacer()
        }
        .padding(.vertical, 4)
    }
}
