import UIKit

/// Pictures for the car: covers and symbol tiles, drawn at the size and scale
/// CarPlay asks for. It scales nothing itself, so a wrong size looks blurred.
enum CarPlayArt {
    static func cover(_ artwork: String?, size: CGSize, scale: CGFloat, round: Bool = false) async -> UIImage? {
        guard let url = MusicyAPI.shared.absoluteURL(artwork) else { return nil }
        let pixels = Int((max(size.width, size.height) * scale).rounded(.up))
        guard let image = await ImageStore.shared.load(url, maxPixel: max(pixels, 1)) else { return nil }
        return draw(size: size, scale: scale, round: round) { bounds in
            // Fill the tile and crop, whatever the shape of the picture.
            let ratio = max(bounds.width / max(image.size.width, 1), bounds.height / max(image.size.height, 1))
            let width = image.size.width * ratio
            let height = image.size.height * ratio
            image.draw(in: CGRect(
                x: bounds.midX - width / 2,
                y: bounds.midY - height / 2,
                width: width,
                height: height
            ))
        }
    }

    /// Stands in until a cover arrives, and is the picture for rows without one.
    static func tile(_ symbol: String, size: CGSize, scale: CGFloat, round: Bool = false) -> UIImage {
        draw(size: size, scale: scale, round: round) { bounds in
            UIColor(red: 0.29, green: 0.17, blue: 0.52, alpha: 1).setFill()
            UIRectFill(bounds)
            let configuration = UIImage.SymbolConfiguration(pointSize: bounds.height * 0.42, weight: .semibold)
            guard let glyph = UIImage(systemName: symbol, withConfiguration: configuration)?
                .withTintColor(.white, renderingMode: .alwaysOriginal) else { return }
            glyph.draw(at: CGPoint(
                x: bounds.midX - glyph.size.width / 2,
                y: bounds.midY - glyph.size.height / 2
            ))
        }
    }

    private static func draw(
        size: CGSize,
        scale: CGFloat,
        round: Bool,
        _ content: (CGRect) -> Void
    ) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        format.opaque = false
        let bounds = CGRect(origin: .zero, size: size)
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in
            let shape = round
                ? UIBezierPath(ovalIn: bounds)
                : UIBezierPath(roundedRect: bounds, cornerRadius: min(size.width, size.height) * 0.1)
            shape.addClip()
            content(bounds)
        }
    }
}
