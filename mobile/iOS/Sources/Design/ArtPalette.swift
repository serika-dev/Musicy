import SwiftUI
import UIKit

/// Hue in degrees, saturation and lightness from 0 to 1.
struct HSL: Equatable {
    var h: Double
    var s: Double
    var l: Double

    init(h: Double, s: Double, l: Double) {
        self.h = h
        self.s = s
        self.l = l
    }

    init(red: Double, green: Double, blue: Double) {
        let high = max(red, green, blue)
        let low = min(red, green, blue)
        let delta = high - low
        let lightness = (high + low) / 2
        var hue = 0.0
        var saturation = 0.0
        if delta > 0.0001 {
            saturation = delta / (1 - abs(2 * lightness - 1))
            if high == red {
                hue = ((green - blue) / delta).truncatingRemainder(dividingBy: 6)
            } else if high == green {
                hue = (blue - red) / delta + 2
            } else {
                hue = (red - green) / delta + 4
            }
            hue *= 60
            if hue < 0 { hue += 360 }
        }
        self.h = hue
        self.s = min(max(saturation, 0), 1)
        self.l = lightness
    }

    var rgb: (red: Double, green: Double, blue: Double) {
        let c = (1 - abs(2 * l - 1)) * s
        let sector = h / 60
        let x = c * (1 - abs(sector.truncatingRemainder(dividingBy: 2) - 1))
        let m = l - c / 2
        let base: (Double, Double, Double)
        switch sector {
        case ..<1: base = (c, x, 0)
        case ..<2: base = (x, c, 0)
        case ..<3: base = (0, c, x)
        case ..<4: base = (0, x, c)
        case ..<5: base = (x, 0, c)
        default: base = (c, 0, x)
        }
        return (base.0 + m, base.1 + m, base.2 + m)
    }

    var color: Color {
        let value = rgb
        return Color(.sRGB, red: value.red, green: value.green, blue: value.blue, opacity: 1)
    }

    /// WCAG relative luminance.
    var luminance: Double {
        func linear(_ value: Double) -> Double {
            value <= 0.03928 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
        }
        let value = rgb
        return 0.2126 * linear(value.red) + 0.7152 * linear(value.green) + 0.0722 * linear(value.blue)
    }

    func contrast(with other: HSL) -> Double {
        let a = luminance
        let b = other.luminance
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }
}

/// Everything a page needs to dress itself in its cover art. The same rules as
/// `ArtPalette.kt`, so an album looks the same on both platforms.
///
/// `background` comes from the lower part of the cover, because that is the
/// edge the page continues from. `accent` is a second, contrasting colour from
/// anywhere in it. Both are nudged until text on them is readable.
struct ArtPalette: Equatable {
    var background: Color
    var backgroundDeep: Color
    /// Titles, icons and filled buttons.
    var accent: Color
    /// Content placed on top of `accent`.
    var onAccent: Color
    /// Secondary text: the background's own hue, lifted until readable.
    var soft: Color
    /// Tint for glass controls.
    var glass: Color
    /// False for the plain Musicy colours used outside art pages.
    var fromArt: Bool

    static let standard = ArtPalette(
        background: Color("Background"),
        backgroundDeep: Color("Background"),
        accent: Color.accentColor,
        onAccent: Color.white,
        soft: Color(.sRGB, red: 0.63, green: 0.63, blue: 0.67, opacity: 1),
        glass: Color(.sRGB, red: 0.14, green: 0.13, blue: 0.18, opacity: 1),
        fromArt: false
    )

    static let liked = ArtPalette(
        background: Color(.sRGB, red: 0.357, green: 0.071, blue: 0.220, opacity: 1),
        backgroundDeep: Color(.sRGB, red: 0.180, green: 0.039, blue: 0.125, opacity: 1),
        accent: Color(.sRGB, red: 1.0, green: 0.702, blue: 0.780, opacity: 1),
        onAccent: Color(.sRGB, red: 0.290, green: 0.047, blue: 0.169, opacity: 1),
        soft: Color(.sRGB, red: 0.898, green: 0.604, blue: 0.722, opacity: 1),
        glass: Color(.sRGB, red: 0.478, green: 0.114, blue: 0.298, opacity: 1),
        fromArt: true
    )

    var pageGradient: LinearGradient {
        LinearGradient(colors: [background, backgroundDeep], startPoint: .top, endPoint: .bottom)
    }

    static func build(base: HSL, candidates: [ArtSwatch]) -> ArtPalette {
        let white = HSL(h: 0, s: 0, l: 1)

        var bg = base
        bg.s = min(bg.s, 0.82)
        // Strong colours can fill a page as they are. Weak ones turn to mud at
        // that brightness, so they go darker and get a little more colour.
        let strength = min(max((bg.s - 0.15) / 0.4, 0), 1)
        if bg.s >= 0.06, bg.s <= 0.4 { bg.s = min(bg.s * 1.45, 0.45) }
        bg.l = min(max(bg.l, 0.13), 0.2 + 0.22 * strength)
        while white.contrast(with: bg) < 5.4, bg.l > 0.08 { bg.l -= 0.01 }

        let total = max(candidates.reduce(0.0) { $0 + $1.weight }, 1)
        var pick: HSL?
        var best = -Double.infinity
        for candidate in candidates {
            let hsl = candidate.color
            guard hsl.s > 0.18, hsl.l >= 0.12, hsl.l <= 0.95 else { continue }
            let distance = abs(hsl.h - bg.h)
            let hueGap = min(distance, 360 - distance) / 180
            let score = hueGap * 0.9 + hsl.s * 0.45 + min(candidate.weight / total, 0.2) * 1.5
            if score > best {
                best = score
                pick = hsl
            }
        }

        var accent = pick ?? bg
        // A cover with no real colour gets a warm off-white, not invented neon.
        if pick == nil {
            accent.s = min(bg.s, 0.2)
            accent.l = min(max(accent.l, 0.88), 0.93)
        } else {
            accent.s = min(max(accent.s, 0.35), 0.92)
            accent.l = min(max(accent.l, 0.68), 0.93)
        }
        while accent.contrast(with: bg) < 4.6, accent.l < 0.97 { accent.l += 0.01 }

        var soft = HSL(h: bg.h, s: min(bg.s, 0.6), l: 0.62)
        while soft.contrast(with: bg) < 4.5, soft.l < 0.97 { soft.l += 0.01 }

        var onAccent = HSL(h: bg.h, s: bg.s, l: min(bg.l, 0.2))
        while onAccent.contrast(with: accent) < 4.6, onAccent.l > 0.02 { onAccent.l -= 0.01 }

        return ArtPalette(
            background: bg.color,
            backgroundDeep: HSL(h: bg.h, s: bg.s, l: bg.l * 0.7).color,
            accent: accent.color,
            onAccent: onAccent.color,
            soft: soft.color,
            glass: HSL(h: bg.h, s: bg.s, l: min(bg.l + 0.07, 0.46)).color,
            fromArt: true
        )
    }

    /// Reads the pixels of an already small image. Call it off the main thread.
    static func extract(from image: UIImage) -> ArtPalette? {
        guard let source = image.cgImage else { return nil }
        let side = 64
        var pixels = [UInt8](repeating: 0, count: side * side * 4)
        let drawn: Bool = pixels.withUnsafeMutableBytes { buffer -> Bool in
            guard let space = CGColorSpace(name: CGColorSpace.sRGB),
                  let context = CGContext(
                    data: buffer.baseAddress,
                    width: side,
                    height: side,
                    bitsPerComponent: 8,
                    bytesPerRow: side * 4,
                    space: space,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                  ) else { return false }
            context.draw(source, in: CGRect(x: 0, y: 0, width: side, height: side))
            return true
        }
        guard drawn else { return nil }

        // The first row in memory is the top of the picture.
        let lower = swatches(pixels, side: side, rows: Int(Double(side) * 0.55)..<side, limit: 12)
        let all = swatches(pixels, side: side, rows: 0..<side, limit: 24)
        // Favour area, but let a colourful patch beat a slightly larger grey one.
        let strongest: ArtSwatch? = lower.max(by: { first, second in
            first.weight * (0.35 + first.color.s) < second.weight * (0.35 + second.color.s)
        })
        guard let found = strongest else { return nil }
        return build(base: found.color, candidates: all)
    }

    /// Groups similar pixels: eight steps per channel, each group averaged.
    private static func swatches(_ pixels: [UInt8], side: Int, rows: Range<Int>, limit: Int) -> [ArtSwatch] {
        var red = [Int](repeating: 0, count: 512)
        var green = [Int](repeating: 0, count: 512)
        var blue = [Int](repeating: 0, count: 512)
        var count = [Int](repeating: 0, count: 512)
        for row in rows {
            for column in 0..<side {
                let offset = (row * side + column) * 4
                guard pixels[offset + 3] > 128 else { continue }
                let r = Int(pixels[offset])
                let g = Int(pixels[offset + 1])
                let b = Int(pixels[offset + 2])
                let bucket = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5)
                red[bucket] += r
                green[bucket] += g
                blue[bucket] += b
                count[bucket] += 1
            }
        }
        var result: [ArtSwatch] = []
        for bucket in 0..<512 where count[bucket] > 0 {
            let n = Double(count[bucket])
            let color = HSL(
                red: Double(red[bucket]) / n / 255,
                green: Double(green[bucket]) / n / 255,
                blue: Double(blue[bucket]) / n / 255
            )
            result.append(ArtSwatch(color: color, weight: n))
        }
        result.sort { $0.weight > $1.weight }
        return Array(result.prefix(limit))
    }
}

struct ArtSwatch {
    let color: HSL
    let weight: Double
}

/// Palettes by cover, so a cover seen before colours its page on the first frame.
enum ArtPaletteStore {
    private final class Box {
        let palette: ArtPalette
        init(_ palette: ArtPalette) { self.palette = palette }
    }

    private static let cache = NSCache<NSString, Box>()

    static func cached(_ artwork: String?) -> ArtPalette? {
        guard let url = MusicyAPI.shared.absoluteURL(artwork) else { return nil }
        return cache.object(forKey: url.absoluteString as NSString)?.palette
    }

    static func load(_ artwork: String?) async -> ArtPalette? {
        if let hit = cached(artwork) { return hit }
        guard let url = MusicyAPI.shared.absoluteURL(artwork),
              let image = await ImageStore.shared.load(url, maxPixel: 128) else { return nil }
        let palette: ArtPalette? = await Task.detached(priority: .userInitiated) {
            ArtPalette.extract(from: image)
        }.value
        if let palette {
            cache.setObject(Box(palette), forKey: url.absoluteString as NSString)
        }
        return palette
    }
}

private struct ArtPaletteKey: EnvironmentKey {
    static let defaultValue = ArtPalette.standard
}

extension EnvironmentValues {
    /// The palette of the page being drawn; plain Musicy outside art pages.
    var artPalette: ArtPalette {
        get { self[ArtPaletteKey.self] }
        set { self[ArtPaletteKey.self] = newValue }
    }
}
