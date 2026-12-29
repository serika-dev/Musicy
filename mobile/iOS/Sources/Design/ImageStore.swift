import ImageIO
import SwiftUI
import UIKit

/// Covers, decoded at the size they are shown and kept in memory.
///
/// `AsyncImage` keeps nothing, so every row scrolled back into view flashed its
/// placeholder and decoded the full-size file again.
final class ImageStore {
    static let shared = ImageStore()

    private let cache = NSCache<NSString, UIImage>()
    private let lock = NSLock()
    /// One download per address, however many views ask for it at once.
    private var downloads: [URL: Task<Data?, Never>] = [:]

    /// Room for covers on disk. The shared session keeps 20 MB of everything
    /// together, which a single evening of browsing pushes out again.
    private let session: URLSession = {
        let setup = URLSessionConfiguration.default
        setup.urlCache = URLCache(memoryCapacity: 16 * 1024 * 1024, diskCapacity: 256 * 1024 * 1024)
        setup.httpMaximumConnectionsPerHost = 16
        setup.timeoutIntervalForRequest = 30
        return URLSession(configuration: setup)
    }()

    private init() {
        cache.totalCostLimit = 96 * 1024 * 1024
    }

    func cached(_ url: URL, maxPixel: Int) -> UIImage? {
        cache.object(forKey: key(url, maxPixel))
    }

    func load(_ url: URL, maxPixel: Int) async -> UIImage? {
        if let hit = cached(url, maxPixel: maxPixel) { return hit }
        var data: Data?
        // At the size it's shown, from close by; the original only as a last resort.
        for source in SizedCover.sources(for: url, maxPixel: maxPixel) {
            data = await download(source).value
            if data != nil { break }
        }
        guard let data else { return nil }
        let image: UIImage? = await Task.detached(priority: .userInitiated) {
            ImageStore.downsample(data, maxPixel: maxPixel)
        }.value
        if let image {
            let cost = Int(image.size.width * image.size.height * 4)
            cache.setObject(image, forKey: key(url, maxPixel), cost: cost)
        }
        return image
    }

    private func key(_ url: URL, _ maxPixel: Int) -> NSString {
        "\(maxPixel)|\(url.absoluteString)" as NSString
    }

    private func download(_ url: URL) -> Task<Data?, Never> {
        lock.lock()
        defer { lock.unlock() }
        if let running = downloads[url] { return running }
        let task = Task<Data?, Never> { [weak self] in
            defer { self?.finished(url) }
            guard let session = self?.session,
                  let (data, response) = try? await session.data(from: url) else { return nil }
            if let status = (response as? HTTPURLResponse)?.statusCode, status >= 400 { return nil }
            return data
        }
        downloads[url] = task
        return task
    }

    private func finished(_ url: URL) {
        lock.lock()
        downloads[url] = nil
        lock.unlock()
    }

    private static func downsample(_ data: Data, maxPixel: Int) -> UIImage? {
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, sourceOptions) else { return nil }
        let options = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel
        ] as [CFString: Any] as CFDictionary
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else { return nil }
        return UIImage(cgImage: image)
    }
}

/// Addresses of a cover at the size it is shown.
///
/// The originals are up to several megabytes and storage sends them without any
/// caching. The server keeps resized ones at /art, where Cloudflare holds on to
/// them; the website builds the same addresses (art-path.ts).
enum SizedCover {
    private static let widths = [128, 256, 384, 640, 828, 1080, 1200]
    private static let stores = [
        "https://f003.backblazeb2.com/file/",
        "https://s3.eu-central-003.backblazeb2.com/"
    ]
    private static let pictures: Set<String> = ["jpg", "jpeg", "png", "webp", "avif"]

    /// Best first. The original is always the last of them.
    static func sources(for url: URL, maxPixel: Int) -> [URL] {
        let address = url.absoluteString
        guard
            let width = widths.first(where: { $0 >= maxPixel }),
            pictures.contains(url.pathExtension.lowercased()),
            url.query == nil,
            let store = stores.first(where: { address.hasPrefix($0) })
        else { return [url] }
        let key = String(address.dropFirst(store.count))
        let base = MusicyAPI.shared.normalizedBaseURL
        guard key.hasPrefix("SerikaMusic/"), !base.isEmpty,
              let sized = URL(string: "\(base)/art/\(width)/\(key).webp")
        else { return [url] }
        return [sized, url]
    }
}

/// Fills whatever space it is given with a cover, cropping rather than stretching.
struct CoverImage<Placeholder: View>: View {
    let url: URL?
    var maxPixel: Int = 480
    @ViewBuilder let placeholder: () -> Placeholder

    @State private var loaded: UIImage?
    @State private var loadedURL: URL?

    var body: some View {
        Color.clear
            .overlay {
                if let image = current {
                    Image(uiImage: image)
                        .resizable()
                        .aspectRatio(contentMode: .fill)
                        .transition(.opacity)
                } else {
                    placeholder()
                }
            }
            .clipped()
            .task(id: url) {
                guard let url, current == nil else { return }
                let image = await ImageStore.shared.load(url, maxPixel: maxPixel)
                guard !Task.isCancelled else { return }
                withAnimation(.easeOut(duration: 0.18)) {
                    loaded = image
                    loadedURL = url
                }
            }
    }

    private var current: UIImage? {
        guard let url else { return nil }
        if loadedURL == url, let loaded { return loaded }
        return ImageStore.shared.cached(url, maxPixel: maxPixel)
    }
}
