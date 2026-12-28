import SwiftUI

/// Musicy's glass. On iOS 26 this is Apple's own Liquid Glass; before that it is
/// a tinted material with a lit rim. With Reduce Transparency on it is solid.
private struct LiquidGlass<S: InsettableShape>: ViewModifier {
    let tint: Color
    let shape: S
    let interactive: Bool

    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    func body(content: Content) -> some View {
        if reduceTransparency {
            content
                .background { shape.fill(tint) }
                .overlay { rim }
        } else {
            glass(content)
        }
    }

    @ViewBuilder
    private func glass(_ content: Content) -> some View {
        // The compiler check keeps Xcode versions without the iOS 26 SDK building.
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.tint(tint.opacity(0.42)).interactive(interactive), in: shape)
        } else {
            material(content)
        }
        #else
        material(content)
        #endif
    }

    private func material(_ content: Content) -> some View {
        content
            .background {
                ZStack {
                    shape.fill(.ultraThinMaterial)
                    shape.fill(tint.opacity(0.5))
                    shape.fill(
                        LinearGradient(
                            colors: [.white.opacity(0.13), .white.opacity(0.02)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                }
            }
            .overlay { rim }
    }

    /// Lit from the top left, with a fainter return at the bottom right.
    private var rim: some View {
        shape
            .strokeBorder(
                LinearGradient(
                    stops: [
                        .init(color: .white.opacity(0.5), location: 0),
                        .init(color: .white.opacity(0.1), location: 0.35),
                        .init(color: .white.opacity(0.06), location: 0.7),
                        .init(color: .white.opacity(0.3), location: 1)
                    ],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ),
                lineWidth: 1
            )
            .allowsHitTesting(false)
    }
}

extension View {
    func liquidGlass<S: InsettableShape>(_ tint: Color, in shape: S, interactive: Bool = false) -> some View {
        modifier(LiquidGlass(tint: tint, shape: shape, interactive: interactive))
    }
}

/// Lets neighbouring glass shapes blend into each other where the system can.
struct GlassGroup<Content: View>: View {
    var spacing: CGFloat = 10
    @ViewBuilder let content: () -> Content

    var body: some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) { content() }
        } else {
            content()
        }
        #else
        content()
        #endif
    }
}

/// Shrinks a little under the finger and springs back.
struct PressableStyle: ButtonStyle {
    var pressedScale: CGFloat = 0.92

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? pressedScale : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.6), value: configuration.isPressed)
    }
}

/// Round control floating over content.
struct GlassCircleButton: View {
    let systemImage: String
    let label: String
    var size: CGFloat = 54
    var color: Color?
    let action: () -> Void

    @Environment(\.artPalette) private var palette

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: size * 0.36, weight: .semibold))
                .foregroundStyle(color ?? palette.accent)
                .frame(width: size, height: size)
                .contentShape(Circle())
                .liquidGlass(palette.glass, in: Circle(), interactive: true)
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel(label)
    }
}

/// Round control that sits on the page itself, where there is nothing behind it
/// to see through to. Fills with the accent once it is "on".
struct PageCircleButton: View {
    let systemImage: String
    let label: String
    var size: CGFloat = 48
    var filled: Bool = false
    var busy: Bool = false
    let action: () -> Void

    @Environment(\.artPalette) private var palette

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle().fill(filled ? palette.accent : palette.glass.opacity(0.6))
                if !filled {
                    Circle().strokeBorder(Color.white.opacity(0.18), lineWidth: 1)
                }
                if busy {
                    ProgressView().tint(palette.accent)
                } else {
                    Image(systemName: systemImage)
                        .font(.system(size: size * 0.38, weight: .semibold))
                        .foregroundStyle(filled ? palette.onAccent : palette.accent)
                }
            }
            .frame(width: size, height: size)
            .contentShape(Circle())
        }
        .buttonStyle(PressableStyle())
        .disabled(busy)
        .accessibilityLabel(label)
    }
}
