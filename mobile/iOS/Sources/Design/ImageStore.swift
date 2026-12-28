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

    private init() {
        cache.totalCostLimit = 96 * 1024 * 1024
    }

    func cached(_ url: URL, maxPixel: Int) -> UIImage? {
        cache.object(forKey: key(url, maxPixel))
    }

    func load(_ url: URL, maxPixel: Int) async -> UIImage? {
        if let hit = cached(url, maxPixel: maxPixel) { return hit }
        guard let data = await download(url).value else { return nil }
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
            let data = try? await URLSession.shared.data(from: url).0
            self?.finished(url)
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
