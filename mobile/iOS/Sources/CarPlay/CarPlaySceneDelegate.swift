import CarPlay
import Combine
import UIKit

/// The car interface: Home, Library and Browse, each opening into lists with
/// covers, and a Now Playing screen with like, shuffle, repeat and the queue.
///
/// Mirrors Android Auto. Pages show what is saved on the phone first and update
/// once the server answers, because a car is often where the signal is worst.
class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    var interfaceController: CPInterfaceController?

    private let home = CPListTemplate(title: "Home", sections: [])
    private let library = CPListTemplate(title: "Library", sections: [])
    private let browse = CPListTemplate(title: "Browse", sections: [])
    private weak var queuePage: CPListTemplate?

    private var subscriptions: Set<AnyCancellable> = []
    private var rootSignature = ""
    /// Covers for an older version of Home must not overwrite a newer one.
    private var homeVersion = 0
    private var lastPush: (title: String, at: Date)?

    /// CarPlay raises an exception beyond this many stacked pages.
    private static let maximumDepth = 5

    // MARK: - Connecting

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didConnect interfaceController: CPInterfaceController
    ) {
        // The variant with a window is only ever called for navigation apps.
        self.interfaceController = interfaceController

        home.tabTitle = "Home"
        home.tabImage = UIImage(systemName: "house.fill")
        library.tabTitle = "Library"
        library.tabImage = UIImage(systemName: "square.stack.fill")
        browse.tabTitle = "Browse"
        browse.tabImage = UIImage(systemName: "square.grid.2x2.fill")

        setUpNowPlaying()
        observe()
        refreshRoot(force: true)
        interfaceController.setRootTemplate(
            CPTabBarTemplate(templates: [home, library, browse]),
            animated: false,
            completion: nil
        )

        // The car can start the app without its phone screen ever opening.
        Task { @MainActor in
            await LibraryStore.shared.loadIfNeeded()
            SyncClient.shared.start()
        }
    }

    func templateApplicationScene(
        _ templateApplicationScene: CPTemplateApplicationScene,
        didDisconnectInterfaceController interfaceController: CPInterfaceController
    ) {
        subscriptions = []
        CPNowPlayingTemplate.shared.remove(self)
        self.interfaceController = nil
        rootSignature = ""
    }

    /// `@Published` announces a change just before it happens, so everything is
    /// read one turn of the main queue later.
    private func observe() {
        subscriptions = []
        LibraryStore.shared.objectWillChange
            .debounce(for: .milliseconds(250), scheduler: DispatchQueue.main)
            .sink { [weak self] _ in
                Task { @MainActor in
                    self?.refreshRoot(force: false)
                    self?.refreshNowPlayingButtons()
                }
            }
            .store(in: &subscriptions)
        AudioPlayer.shared.$currentTrack
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in
                Task { @MainActor in self?.trackChanged() }
            }
            .store(in: &subscriptions)
        AudioPlayer.shared.$queue
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in
                Task { @MainActor in
                    self?.refreshNowPlayingButtons()
                    self?.refreshQueuePage()
                }
            }
            .store(in: &subscriptions)
        MusicyAPI.shared.$apiKey
            .removeDuplicates()
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in
                Task { @MainActor in self?.refreshRoot(force: false) }
            }
            .store(in: &subscriptions)
    }

    // MARK: - Rows

    /// One line of any list that is not a song.
    private struct Row {
        let title: String
        var detail: String?
        var artwork: String?
        var symbol: String = "music.note"
        var round: Bool = false
        let open: () -> Void
    }

    private struct PendingCover {
        let item: CPListItem
        let artwork: String
        let round: Bool
    }

    private var scale: CGFloat {
        max(interfaceController?.carTraitCollection.displayScale ?? 2, 1)
    }

    private func listItem(_ row: Row) -> CPListItem {
        let image = CarPlayArt.tile(row.symbol, size: CPListItem.maximumImageSize, scale: scale, round: row.round)
        let item = CPListItem(text: row.title, detailText: row.detail, image: image)
        item.accessoryType = .disclosureIndicator
        item.handler = { _, completion in
            Task { @MainActor in
                row.open()
                completion()
            }
        }
        return item
    }

    private func listItems(_ rows: [Row], limit: Int) -> [CPListItem] {
        var items: [CPListItem] = []
        var pending: [PendingCover] = []
        for row in rows.prefix(max(limit, 0)) {
            let item = listItem(row)
            items.append(item)
            if let artwork = row.artwork {
                pending.append(PendingCover(item: item, artwork: artwork, round: row.round))
            }
        }
        loadCovers(pending)
        return items
    }

    /// A few at a time, top of the list first, so what is on screen comes first.
    private func loadCovers(_ covers: [PendingCover]) {
        guard !covers.isEmpty else { return }
        let size = CPListItem.maximumImageSize
        let scale = self.scale
        let lanes = min(4, covers.count)
        for lane in 0..<lanes {
            Task { @MainActor [weak self] in
                for index in stride(from: lane, to: covers.count, by: lanes) {
                    guard self?.interfaceController != nil else { return }
                    let cover = covers[index]
                    let image = await CarPlayArt.cover(cover.artwork, size: size, scale: scale, round: cover.round)
                    if let image { cover.item.setImage(image) }
                }
            }
        }
    }

    // MARK: - Tabs

    private func refreshRoot(force: Bool) {
        guard interfaceController != nil else { return }
        let store = LibraryStore.shared
        let signedIn = MusicyAPI.shared.isAuthenticated
        // The store also changes for toasts and hearts, which mean nothing here.
        var parts: [String] = [String(signedIn), String(store.isLoading), store.errorMessage ?? ""]
        parts += store.dailyMixes.map { $0.id }
        parts += recentTracks.map { $0.id }
        parts += newReleases.map { $0.id }
        parts += store.playlists.map { $0.id }
        parts += store.genres.map { $0.name }
        parts.append(String(store.likedSongs.count))
        parts.append(String(DownloadStore.shared.items.count))
        let signature = parts.joined(separator: "|")
        guard force || signature != rootSignature else { return }
        rootSignature = signature

        guard signedIn else {
            homeVersion += 1
            for template in [home, library, browse] {
                show("Sign in on your iPhone", "Open Musicy on your phone to get started.", on: template)
            }
            // Whatever is open belongs to the account that just left.
            if let controller = interfaceController, controller.templates.count > 1 {
                controller.popToRootTemplate(animated: false, completion: nil)
            }
            return
        }
        refreshHome()
        refreshLibrary()
        refreshBrowse()
    }

    private var recentTracks: [Track] {
        LibraryStore.shared.feed?.recentlyPlayed ?? LibraryStore.shared.recentlyPlayed
    }

    private var newReleases: [Album] {
        LibraryStore.shared.feed?.newReleases ?? LibraryStore.shared.albums
    }

    // MARK: Home

    /// A titled row of covers. Tapping the title opens the full list.
    private struct Shelf {
        let title: String
        let covers: [String?]
        let open: (Int) -> Void
        let openAll: () -> Void
    }

    private func makeShelves() -> [Shelf] {
        let limit = Int(CPMaximumNumberOfGridImages)
        let mixes: [DailyMix] = LibraryStore.shared.dailyMixes
        let recent: [Track] = recentTracks
        let releases: [Album] = newReleases
        let mixCovers: [String?] = mixes.prefix(limit).map { $0.coverImageUrl ?? $0.tracks?.first?.artworkUrl }
        let recentCovers: [String?] = recent.prefix(limit).map { $0.artworkUrl }
        let releaseCovers: [String?] = releases.prefix(limit).map { $0.coverImageUrl }

        let all: [Shelf] = [
            Shelf(
                title: "Made for you",
                covers: mixCovers,
                open: { [weak self] index in
                    guard mixes.indices.contains(index) else { return }
                    self?.openMix(mixes[index])
                },
                openAll: { [weak self] in self?.openMixes() }
            ),
            Shelf(
                title: "Jump back in",
                covers: recentCovers,
                open: { [weak self] index in
                    guard recent.indices.contains(index) else { return }
                    self?.play(recent, at: index)
                },
                openAll: { [weak self] in self?.openRecent() }
            ),
            Shelf(
                title: "New releases",
                covers: releaseCovers,
                open: { [weak self] index in
                    guard releases.indices.contains(index) else { return }
                    self?.openAlbum(releases[index])
                },
                openAll: { [weak self] in self?.openNewReleases() }
            )
        ]
        return all.filter { !$0.covers.isEmpty }
    }

    private func refreshHome() {
        homeVersion += 1
        let version = homeVersion
        let shelves = makeShelves()
        var resumable: SavedQueue?
        if AudioPlayer.shared.currentTrack == nil, let saved = AudioPlayer.shared.savedQueue, saved.isUsable {
            resumable = saved
        }

        if shelves.isEmpty, resumable == nil {
            if LibraryStore.shared.isLoading {
                show("Loading your music…", nil, on: home)
            } else if LibraryStore.shared.errorMessage != nil {
                showRetry(on: home) { [weak self] in self?.reloadLibrary() }
            } else {
                show("Nothing here yet", "Play something and it will show up here.", on: home)
            }
            return
        }

        let size = CPListImageRowItem.maximumImageSize
        let scale = self.scale
        let placeholder = CarPlayArt.tile("music.note", size: size, scale: scale)
        let blanks: [[UIImage]] = shelves.map { shelf in shelf.covers.map { _ in placeholder } }
        layOutHome(shelves, images: blanks, resumable: resumable)

        // Lay the rows out once more when every cover is in, rather than
        // shuffling pictures about while someone is driving.
        Task { @MainActor [weak self] in
            var images = blanks
            var found = false
            await withTaskGroup(of: (Int, Int, UIImage?).self) { group in
                for (row, shelf) in shelves.enumerated() {
                    for (column, artwork) in shelf.covers.enumerated() {
                        group.addTask {
                            (row, column, await CarPlayArt.cover(artwork, size: size, scale: scale))
                        }
                    }
                }
                for await (row, column, image) in group {
                    guard let image else { continue }
                    images[row][column] = image
                    found = true
                }
            }
            guard let self, self.homeVersion == version, self.interfaceController != nil else { return }
            // No pictures at all: rows of identical tiles help nobody.
            self.layOutHome(shelves, images: found ? images : nil, resumable: resumable)
        }
    }

    private func layOutHome(_ shelves: [Shelf], images: [[UIImage]]?, resumable: SavedQueue?) {
        var items: [CPListTemplateItem] = []
        if let resumable {
            let track = resumable.tracks[resumable.index]
            let row = Row(
                title: "Continue listening",
                detail: "\(track.title) · \(track.artistLine)",
                artwork: track.artworkUrl,
                open: { [weak self] in
                    AudioPlayer.shared.resumeSavedQueue()
                    self?.showNowPlaying()
                }
            )
            for item in listItems([row], limit: 1) { items.append(item) }
        }
        for (index, shelf) in shelves.enumerated() {
            if let images, images.indices.contains(index), !images[index].isEmpty {
                let row = CPListImageRowItem(text: shelf.title, images: images[index])
                row.listImageRowHandler = { _, tapped, completion in
                    Task { @MainActor in
                        shelf.open(tapped)
                        completion()
                    }
                }
                row.handler = { _, completion in
                    Task { @MainActor in
                        shelf.openAll()
                        completion()
                    }
                }
                items.append(row)
            } else {
                items.append(listItem(Row(title: shelf.title, open: shelf.openAll)))
            }
        }
        home.updateSections([CPListSection(items: items)])
    }

    // MARK: Library and Browse

    /// Rows under an optional heading.
    private struct Group {
        var header: String?
        let rows: [Row]
    }

    private func refreshLibrary() {
        let store = LibraryStore.shared
        let quick: [Row] = [
            Row(title: "Liked Songs", detail: countLabel(store.likedSongs.count), symbol: "heart.fill", open: { [weak self] in
                self?.openLiked()
            }),
            Row(title: "Downloads", detail: countLabel(DownloadStore.shared.items.count), symbol: "arrow.down", open: { [weak self] in
                self?.openDownloads()
            }),
            Row(title: "Recently played", detail: countLabel(recentTracks.count), symbol: "clock.arrow.circlepath", open: { [weak self] in
                self?.openRecent()
            }),
            Row(title: "Artists you follow", symbol: "person.2.fill", open: { [weak self] in
                self?.openFollowed()
            })
        ]
        let playlists: [Row] = store.playlists.map { playlistRow($0) }
        setSections([Group(rows: quick), Group(header: "Playlists", rows: playlists)], on: library)
    }

    private func refreshBrowse() {
        let quick: [Row] = [
            Row(title: "Daily Mixes", detail: "Made for you", symbol: "sparkles", open: { [weak self] in self?.openMixes() }),
            Row(title: "Albums", symbol: "square.stack.fill", open: { [weak self] in self?.openAlbums() }),
            Row(title: "Artists", symbol: "person.fill", open: { [weak self] in self?.openArtists() }),
            Row(title: "Playlists", symbol: "music.note.list", open: { [weak self] in self?.openPlaylists() })
        ]
        let genres: [Row] = LibraryStore.shared.genres.map { genre in
            Row(
                title: genre.name,
                detail: genre.count.map { countLabel($0) },
                symbol: "guitars.fill",
                open: { [weak self] in self?.openGenre(genre) }
            )
        }
        setSections([Group(rows: quick), Group(header: "Genres", rows: genres)], on: browse)
    }

    /// Cars differ in how much they allow; anything over the limit is refused.
    private func setSections(_ groups: [Group], on template: CPListTemplate) {
        var room = Int(CPListTemplate.maximumItemCount)
        var sections: [CPListSection] = []
        for group in groups where !group.rows.isEmpty {
            guard room > 0, sections.count < Int(CPListTemplate.maximumSectionCount) else { break }
            let items: [CPListItem] = listItems(group.rows, limit: room)
            room -= items.count
            sections.append(CPListSection(items: items, header: group.header, sectionIndexTitle: nil))
        }
        template.updateSections(sections)
    }

    // MARK: - Pages of things

    private func openMixes() {
        pushRows(
            "Daily Mixes",
            saved: { () -> [DailyMix] in LibraryStore.shared.dailyMixes },
            load: { () async throws -> [DailyMix] in try await MusicyAPI.shared.getDailyMixes() },
            row: { (mix: DailyMix) -> Row in
                Row(
                    title: mix.name,
                    detail: mix.description ?? "Made for you",
                    artwork: mix.coverImageUrl ?? mix.tracks?.first?.artworkUrl,
                    open: { [weak self] in self?.openMix(mix) }
                )
            }
        )
    }

    private func openAlbums() {
        pushRows(
            "Albums",
            saved: { () -> [Album] in LibraryStore.shared.albums },
            load: { () async throws -> [Album] in try await MusicyAPI.shared.getAlbums(limit: 100).albums },
            row: { (album: Album) -> Row in self.albumRow(album) }
        )
    }

    private func openNewReleases() {
        let releases: [Album] = newReleases
        pushRows(
            "New releases",
            saved: { () -> [Album] in releases },
            load: { () async throws -> [Album] in releases },
            row: { (album: Album) -> Row in self.albumRow(album) }
        )
    }

    private func openArtists() {
        pushRows(
            "Artists",
            saved: { () -> [Artist] in [] },
            load: { () async throws -> [Artist] in try await MusicyAPI.shared.getArtists(limit: 100).artists },
            row: { (artist: Artist) -> Row in self.artistRow(artist) }
        )
    }

    private func openFollowed() {
        pushRows(
            "Artists you follow",
            saved: { () -> [Artist] in LibraryStore.shared.followedArtists },
            load: { () async throws -> [Artist] in try await MusicyAPI.shared.getFollowedArtists(limit: 100) },
            row: { (artist: Artist) -> Row in self.artistRow(artist) }
        )
    }

    private func openPlaylists() {
        pushRows(
            "Playlists",
            saved: { () -> [Playlist] in LibraryStore.shared.playlists },
            load: { () async throws -> [Playlist] in try await MusicyAPI.shared.getPlaylists(limit: 100).playlists },
            row: { (playlist: Playlist) -> Row in self.playlistRow(playlist) }
        )
    }

    private func albumRow(_ album: Album) -> Row {
        Row(
            title: album.title,
            detail: album.artist?.name,
            artwork: album.coverImageUrl,
            symbol: "square.stack.fill",
            open: { [weak self] in self?.openAlbum(album) }
        )
    }

    private func artistRow(_ artist: Artist) -> Row {
        Row(
            title: artist.name,
            artwork: artist.imageUrl,
            symbol: "person.fill",
            round: true,
            open: { [weak self] in self?.openArtist(artist) }
        )
    }

    private func playlistRow(_ playlist: Playlist) -> Row {
        Row(
            title: playlist.name,
            detail: countLabel(playlist.trackCount),
            artwork: playlist.coverImageUrl,
            symbol: "music.note.list",
            open: { [weak self] in self?.openPlaylist(playlist) }
        )
    }

    /// Opens the page at once and fills it in: saved first, then fresh.
    private func pushRows<Value>(
        _ title: String,
        saved: @escaping () -> [Value],
        load: @escaping () async throws -> [Value],
        row: @escaping (Value) -> Row
    ) {
        let page = CPListTemplate(title: title, sections: [])
        fill(page, saved: saved, load: load, display: { [weak self] (values: [Value]) in
            self?.setSections([Group(rows: values.map(row))], on: page)
        })
        push(page, title: title)
    }

    private func fill<Value>(
        _ page: CPListTemplate,
        saved: @escaping () -> [Value],
        load: @escaping () async throws -> [Value],
        display: @escaping ([Value]) -> Void
    ) {
        let known: [Value] = saved()
        if known.isEmpty {
            show("Loading…", nil, on: page)
        } else {
            display(known)
        }
        Task { @MainActor [weak self] in
            do {
                let fresh: [Value] = try await load()
                if !fresh.isEmpty {
                    display(fresh)
                } else if known.isEmpty {
                    self?.show("Nothing here yet", nil, on: page)
                }
            } catch {
                // What was saved is still worth more than an error.
                guard known.isEmpty else { return }
                self?.showRetry(on: page) { [weak self] in
                    self?.fill(page, saved: saved, load: load, display: display)
                }
            }
        }
    }

    // MARK: - Pages of songs

    private func openMix(_ mix: DailyMix) {
        pushTracks(
            mix.name,
            saved: { mix.tracks ?? [] },
            load: { try await MusicyAPI.shared.getDailyMix(id: mix.id).tracks ?? [] }
        )
    }

    private func openAlbum(_ album: Album) {
        openAlbum(id: album.id, title: album.title)
    }

    private func openAlbum(id: String, title: String) {
        pushTracks(
            title,
            saved: { CatalogueCache.read(Album.self, key: CatalogueCache.album(id))?.tracks ?? [] },
            load: { try await MusicyAPI.shared.getAlbum(id: id).tracks ?? [] }
        )
    }

    private func openArtist(_ artist: Artist) {
        openArtist(id: artist.id, title: artist.name)
    }

    private func openArtist(id: String, title: String) {
        pushTracks(
            title,
            saved: { CatalogueCache.read([Track].self, key: CatalogueCache.artistTracks(id)) ?? [] },
            load: { try await MusicyAPI.shared.getArtistTracks(id: id).tracks }
        )
    }

    private func openPlaylist(_ playlist: Playlist) {
        let id = playlist.id
        pushTracks(
            playlist.name,
            saved: { CatalogueCache.read(Playlist.self, key: CatalogueCache.playlist(id))?.trackList ?? [] },
            load: { try await MusicyAPI.shared.getPlaylist(id: id).trackList }
        )
    }

    private func openGenre(_ genre: Genre) {
        pushTracks(
            genre.name,
            saved: { [] },
            load: { try await MusicyAPI.shared.getTracks(limit: 100, genre: genre.name).tracks }
        )
    }

    private func openLiked() {
        pushTracks(
            "Liked Songs",
            saved: { LibraryStore.shared.likedSongs },
            load: { try await MusicyAPI.shared.getLikedSongs(limit: 200).tracks }
        )
    }

    private func openRecent() {
        let recent: [Track] = recentTracks
        pushTracks(
            "Recently played",
            saved: { recent },
            load: { try await MusicyAPI.shared.getRecentlyPlayed() }
        )
    }

    private func openDownloads() {
        // Newest first, and never a request: this page is for driving offline.
        let tracks: [Track] = DownloadStore.shared.items.reversed().map { $0.track }
        pushTracks("Downloads", saved: { tracks }, load: { tracks })
    }

    private func pushTracks(
        _ title: String,
        saved: @escaping () -> [Track],
        load: @escaping () async throws -> [Track]
    ) {
        let page = CPListTemplate(title: title, sections: [])
        fill(page, saved: saved, load: load, display: { [weak self] (tracks: [Track]) in
            self?.showTracks(tracks, on: page)
        })
        push(page, title: title)
    }

    /// Play all and Shuffle on top, then the songs, so a driver can start the
    /// whole list with one tap or pick from it.
    private func showTracks(_ tracks: [Track], on page: CPListTemplate) {
        let imageSize = CPListItem.maximumImageSize
        let playAll = CPListItem(
            text: "Play all",
            detailText: countLabel(tracks.count),
            image: CarPlayArt.tile("play.fill", size: imageSize, scale: scale)
        )
        playAll.handler = { [weak self] _, completion in
            Task { @MainActor in
                self?.play(tracks, at: 0)
                completion()
            }
        }
        let shuffle = CPListItem(
            text: "Shuffle",
            detailText: "Random order",
            image: CarPlayArt.tile("shuffle", size: imageSize, scale: scale)
        )
        shuffle.handler = { [weak self] _, completion in
            Task { @MainActor in
                self?.play(tracks.shuffled(), at: 0)
                completion()
            }
        }

        let room = max(Int(CPListTemplate.maximumItemCount) - 2, 0)
        let songs: [CPListItem] = trackItems(Array(tracks.prefix(room))) { [weak self] index in
            self?.play(tracks, at: index)
        }
        let top: [CPListItem] = [playAll, shuffle]
        if Int(CPListTemplate.maximumSectionCount) >= 2 {
            page.updateSections([CPListSection(items: top), CPListSection(items: songs)])
        } else {
            page.updateSections([CPListSection(items: top + songs)])
        }
    }

    private func trackItems(_ tracks: [Track], choose: @escaping (Int) -> Void) -> [CPListItem] {
        let current = AudioPlayer.shared.currentTrack?.id
        let placeholder = CarPlayArt.tile("music.note", size: CPListItem.maximumImageSize, scale: scale)
        var items: [CPListItem] = []
        var pending: [PendingCover] = []
        for (index, track) in tracks.enumerated() {
            let item = CPListItem(text: track.title, detailText: track.artistLine, image: placeholder)
            // Lets `markPlaying` find the row again when the song changes.
            item.userInfo = track.id
            item.isPlaying = track.id == current
            item.handler = { _, completion in
                Task { @MainActor in
                    choose(index)
                    completion()
                }
            }
            items.append(item)
            if let artwork = track.artworkUrl {
                pending.append(PendingCover(item: item, artwork: artwork, round: false))
            }
        }
        loadCovers(pending)
        return items
    }

    private func play(_ tracks: [Track], at index: Int) {
        guard !tracks.isEmpty else { return }
        AudioPlayer.shared.play(tracks: tracks, startAt: index)
        showNowPlaying()
    }

    // MARK: - Page states

    private func show(_ title: String, _ detail: String?, on template: CPListTemplate) {
        template.emptyViewTitleVariants = [title]
        template.emptyViewSubtitleVariants = detail.map { [$0] } ?? []
        template.updateSections([])
    }

    /// A row rather than the empty view: something to tap beats an apology.
    private func showRetry(on template: CPListTemplate, retry: @escaping () -> Void) {
        let item = CPListItem(
            text: "Couldn't load this",
            detailText: "Tap to try again",
            image: CarPlayArt.tile("arrow.clockwise", size: CPListItem.maximumImageSize, scale: scale)
        )
        item.handler = { _, completion in
            Task { @MainActor in
                retry()
                completion()
            }
        }
        template.updateSections([CPListSection(items: [item])])
    }

    private func reloadLibrary() {
        show("Loading your music…", nil, on: home)
        Task { @MainActor [weak self] in
            await LibraryStore.shared.reload()
            self?.refreshRoot(force: true)
        }
    }

    private func countLabel(_ count: Int) -> String { count == 1 ? "1 song" : "\(count) songs" }

    // MARK: - Moving between pages

    private func push(_ page: CPTemplate, title: String) {
        guard let controller = interfaceController,
              !controller.templates.contains(where: { $0 === page }) else { return }
        // A second tap while the page is still sliding in would stack it twice.
        if let last = lastPush, last.title == title, Date().timeIntervalSince(last.at) < 0.7 { return }
        lastPush = (title: title, at: Date())

        if controller.templates.count >= Self.maximumDepth {
            pushFromRoot(page)
        } else {
            controller.pushTemplate(page, animated: true, completion: nil)
        }
    }

    private func pushFromRoot(_ page: CPTemplate) {
        interfaceController?.popToRootTemplate(animated: false) { [weak self] _, _ in
            Task { @MainActor in
                self?.interfaceController?.pushTemplate(page, animated: true, completion: nil)
            }
        }
    }

    private func showNowPlaying() {
        guard let controller = interfaceController else { return }
        let nowPlaying = CPNowPlayingTemplate.shared
        let stack = controller.templates
        guard let position = stack.firstIndex(where: { $0 === nowPlaying }) else {
            push(nowPlaying, title: "Now Playing")
            return
        }
        // Already open: go back to it instead of opening it again.
        if position == stack.count - 1 { return }
        if position == stack.count - 2 {
            controller.popTemplate(animated: true, completion: nil)
        } else {
            pushFromRoot(nowPlaying)
        }
    }

    // MARK: - Now Playing

    private func setUpNowPlaying() {
        let nowPlaying = CPNowPlayingTemplate.shared
        nowPlaying.remove(self)
        nowPlaying.add(self)
        nowPlaying.upNextTitle = "Up Next"
        refreshNowPlayingButtons()
    }

    private func refreshNowPlayingButtons() {
        let nowPlaying = CPNowPlayingTemplate.shared
        let track = AudioPlayer.shared.currentTrack
        nowPlaying.isUpNextButtonEnabled = AudioPlayer.shared.queue.count > 1
        nowPlaying.isAlbumArtistButtonEnabled = track?.album?.id != nil || track?.artist?.id != nil

        var buttons: [CPNowPlayingButton] = [
            CPNowPlayingShuffleButton(handler: { _ in
                Task { @MainActor in AudioPlayer.shared.toggleShuffle() }
            }),
            CPNowPlayingRepeatButton(handler: { _ in
                Task { @MainActor in AudioPlayer.shared.cycleRepeat() }
            })
        ]
        if let track {
            let liked = LibraryStore.shared.isLiked(track.id)
            if let heart = UIImage(systemName: liked ? "heart.fill" : "heart") {
                let like = CPNowPlayingImageButton(image: heart, handler: { _ in
                    Task { @MainActor in LibraryStore.shared.toggleLike(track) }
                })
                like.isSelected = liked
                buttons.append(like)
            }
        }
        nowPlaying.updateNowPlayingButtons(buttons)
    }

    private func trackChanged() {
        refreshNowPlayingButtons()
        markPlaying()
        refreshQueuePage()
    }

    private func markPlaying() {
        guard let controller = interfaceController else { return }
        let current = AudioPlayer.shared.currentTrack?.id
        for template in controller.templates {
            guard let page = template as? CPListTemplate else { continue }
            for section in page.sections {
                for entry in section.items {
                    guard let item = entry as? CPListItem, let id = item.userInfo as? String else { continue }
                    item.isPlaying = id == current
                }
            }
        }
    }

    private func openQueue() {
        let page = CPListTemplate(title: "Up Next", sections: [])
        queuePage = page
        refreshQueuePage()
        push(page, title: "Up Next")
    }

    /// Starts at the current song: what has been played is not what "next" means.
    private func refreshQueuePage() {
        guard let page = queuePage else { return }
        let player = AudioPlayer.shared
        let start = min(player.currentIndex, player.queue.count)
        let upcoming = Array(player.queue.dropFirst(start).prefix(Int(CPListTemplate.maximumItemCount)))
        guard !upcoming.isEmpty else {
            show("Nothing queued", nil, on: page)
            return
        }
        let items: [CPListItem] = trackItems(upcoming) { [weak self] index in
            AudioPlayer.shared.skip(to: start + index)
            self?.showNowPlaying()
        }
        page.updateSections([CPListSection(items: items)])
    }
}

extension CarPlaySceneDelegate: CPNowPlayingTemplateObserver {
    func nowPlayingTemplateUpNextButtonTapped(_ nowPlayingTemplate: CPNowPlayingTemplate) {
        openQueue()
    }

    func nowPlayingTemplateAlbumArtistButtonTapped(_ nowPlayingTemplate: CPNowPlayingTemplate) {
        guard let track = AudioPlayer.shared.currentTrack else { return }
        if let album = track.album, !album.id.isEmpty {
            openAlbum(id: album.id, title: album.title)
        } else if let artist = track.artist, !artist.id.isEmpty {
            openArtist(id: artist.id, title: artist.name)
        }
    }
}
