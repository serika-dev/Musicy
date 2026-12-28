import SwiftUI

private enum SearchFilter: String, CaseIterable, Identifiable {
    case all = "All"
    case songs = "Songs"
    case albums = "Albums"
    case artists = "Artists"
    case playlists = "Playlists"

    var id: String { rawValue }
}

struct SearchView: View {
    @ObservedObject private var store = LibraryStore.shared
    @ObservedObject private var player = AudioPlayer.shared
    @ObservedObject private var nav = AppNavigator.shared
    @State private var query = ""
    @State private var filter: SearchFilter = .all
    @State private var results: SearchResponse?
    @State private var isSearching = false
    @State private var searchTask: Task<Void, Never>?
    @State private var actionTrack: Track?
    @State private var recents: [String] = SearchHistory.load()

    var body: some View {
        NavigationStack(path: nav.path(for: .search)) {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 16) {
                    if query.isEmpty {
                        recentSearches
                        categories
                    } else if isSearching {
                        ProgressView().frame(maxWidth: .infinity).padding(40)
                    } else if let results {
                        if results.isEmpty {
                            EmptyStateView(
                                title: "No results for “\(query)”",
                                message: "Check the spelling, or try a different artist or album.",
                                systemImage: "magnifyingglass"
                            )
                        } else {
                            resultSections(results)
                        }
                    }
                }
                .padding(.vertical)
                .clearsChrome()
            }
            .navigationTitle("Search")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { ProfileButton() }
            }
            .searchable(text: $query, prompt: "Songs, albums, artists, playlists")
            .onChange(of: query) { _, newValue in scheduleSearch(newValue) }
            .onSubmit(of: .search) { recents = SearchHistory.add(query) }
            .safeAreaInset(edge: .top) {
                if !query.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(SearchFilter.allCases) { option in
                                Button {
                                    filter = option
                                } label: {
                                    Text(option.rawValue)
                                        .font(.subheadline.bold())
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 8)
                                        .background(option == filter ? Color.accentColor : Color("Surface"))
                                        .foregroundColor(option == filter ? .white : .primary)
                                        .clipShape(Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal)
                        .padding(.vertical, 6)
                    }
                    .background(.bar)
                }
            }
            .task { await store.loadIfNeeded() }
            .musicyDestinations()
            .sheet(item: $actionTrack) { TrackActionsSheet(track: $0) }
        }
    }

    /// The last few queries, so the tab is useful before you type anything.
    @ViewBuilder
    private var recentSearches: some View {
        if !recents.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Recent searches").font(.title3.bold())
                    Spacer()
                    Button("Clear") { recents = SearchHistory.clear() }
                        .font(.subheadline)
                }
                .padding(.horizontal)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(recents, id: \.self) { entry in recentPill(entry) }
                    }
                    .padding(.horizontal)
                }
            }
        }
    }

    private func recentPill(_ entry: String) -> some View {
        HStack(spacing: 0) {
            Button { query = entry } label: {
                Text(entry)
                    .font(.subheadline)
                    .lineLimit(1)
                    .frame(maxWidth: 200)
                    .fixedSize()
                    .padding(.leading, 16)
                    .frame(height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityHint("Searches again")
            Button { recents = SearchHistory.remove(entry) } label: {
                Image(systemName: "xmark")
                    .font(.caption.bold())
                    .foregroundStyle(.secondary)
                    .frame(width: 42, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Remove \(entry) from recent searches")
        }
        .buttonStyle(.plain)
        .background { Capsule().fill(Color("Surface")) }
    }

    @ViewBuilder
    private var categories: some View {
        if store.genres.isEmpty {
            if recents.isEmpty {
                EmptyStateView(
                    title: "Search Musicy",
                    message: "Find songs, albums, artists and playlists across the library.",
                    systemImage: "magnifyingglass"
                )
            }
        } else {
            VStack(alignment: .leading, spacing: 12) {
                Text("Categories").font(.title3.bold())
                GenreGrid(genres: store.genres)
            }
            .padding(.horizontal)
        }
    }

    @ViewBuilder
    private func resultSections(_ results: SearchResponse) -> some View {
        let tracks = results.tracks?.items ?? []
        if (filter == .all || filter == .songs), !tracks.isEmpty {
            SectionHeader("Songs")
            VStack(spacing: 0) {
                ForEach(Array(tracks.enumerated()), id: \.element.id) { index, track in
                    TrackRow(
                        track: track,
                        isCurrent: player.currentTrack?.id == track.id,
                        action: { player.play(tracks: tracks, startAt: index) },
                        onMore: { actionTrack = track }
                    )
                }
            }
            .padding(.horizontal)
        }

        let albums = results.albums?.items ?? []
        if (filter == .all || filter == .albums), !albums.isEmpty {
            SectionHeader("Albums")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    ForEach(albums) { album in
                        NavigationLink(value: Route.album(album.id)) {
                            MediaCard(imageURL: album.coverImageUrl, title: album.title, subtitle: album.artist?.name)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
            }
        }

        let artists = results.artists?.items ?? []
        if (filter == .all || filter == .artists), !artists.isEmpty {
            SectionHeader("Artists")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    ForEach(artists) { artist in
                        NavigationLink(value: Route.artist(artist.id)) {
                            MediaCard(
                                imageURL: artist.imageUrl,
                                title: artist.name,
                                subtitle: "Artist",
                                circular: true,
                                systemImage: "person.fill"
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
            }
        }

        let playlists = results.playlists?.items ?? []
        if (filter == .all || filter == .playlists), !playlists.isEmpty {
            SectionHeader("Playlists")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    ForEach(playlists) { playlist in
                        NavigationLink(value: Route.playlist(playlist.id)) {
                            MediaCard(
                                imageURL: playlist.coverImageUrl,
                                title: playlist.name,
                                subtitle: "\(playlist.trackCount) tracks",
                                systemImage: "music.note.list"
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal)
            }
        }
    }

    /// Debounced so typing doesn't fire a request per keystroke.
    private func scheduleSearch(_ text: String) {
        searchTask?.cancel()
        guard !text.trimmingCharacters(in: .whitespaces).isEmpty else {
            results = nil
            isSearching = false
            return
        }
        isSearching = true
        searchTask = Task {
            try? await Task.sleep(nanoseconds: 300_000_000)
            guard !Task.isCancelled else { return }
            results = try? await MusicyAPI.shared.search(query: text)
            isSearching = false
        }
    }
}
