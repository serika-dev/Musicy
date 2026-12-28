import SwiftUI
import XCTest
@testable import Musicy

/// The same cases as `RomajiAlignerTest.kt`.
final class RomajiAlignerTests: XCTestCase {
    private func show(_ original: String, _ romanized: String) -> String? {
        RomajiAligner.align(original, romanized)?
            .map { "\($0.text)=\($0.reading ?? "")" }
            .joined(separator: " | ")
    }

    func testWordsSitOverTheirOwnReadings() {
        XCTAssertEqual(show("二人だけみたいだね", "futari dake mitai da ne"), "二人=futari | だけ=dake | みたい=mitai | だ=da | ね=ne")
    }

    func testParticlesAreMatchedByHowTheyAreSaid() {
        XCTAssertEqual(show("私は海へ行く", "watashi wa umi e iku"), "私=watashi | は=wa | 海=umi | へ=e | 行く=iku")
    }

    func testSmallTsuLongVowelsAndDigraphs() {
        XCTAssertEqual(show("ちょっと待って", "chotto matte"), "ちょっと=chotto | 待って=matte")
        XCTAssertNotNil(show("コーヒー", "koohii"))
        XCTAssertEqual(show("正直に", "sho-jiki ni"), "正直=sho-jiki | に=ni")
        XCTAssertEqual(show("もう君は", "mo- kimi wa"), "もう=mo- | 君=kimi | は=wa")
    }

    func testPunctuationStaysWithTheWordBeforeIt() {
        XCTAssertEqual(show("ねえ、君", "nee, kimi"), "ねえ、=nee, | 君=kimi")
    }

    func testEnglishNeedsNoReading() {
        XCTAssertEqual(show("Hello 世界", "Hello sekai"), "Hello= | 世界=sekai")
    }

    func testKoreanPairsWordByWord() {
        XCTAssertEqual(show("안녕 나의 사랑", "annyeong naui sarang"), "안녕=annyeong | 나의=naui | 사랑=sarang")
    }

    func testAnythingThatDoesNotFitIsRefused() {
        XCTAssertNil(show("二人だけ", "kimi no koto"))
        XCTAssertNil(show("안녕 나의 사랑", "annyeong sarang"))
        XCTAssertNil(show("Just English", "Just English"))
    }
}

final class ArtPaletteTests: XCTestCase {
    /// Whatever the cover, text has to stay readable on the page it colours.
    func testContrastHoldsForAwkwardCovers() {
        let covers: [HSL] = [
            HSL(h: 0, s: 1, l: 0.5), HSL(h: 60, s: 1, l: 0.5), HSL(h: 120, s: 0.9, l: 0.8),
            HSL(h: 0, s: 0, l: 1), HSL(h: 0, s: 0, l: 0), HSL(h: 220, s: 0.3, l: 0.5)
        ]
        for base in covers {
            let palette = ArtPalette.build(base: base, candidates: covers.map { ArtSwatch(color: $0, weight: 10) })
            XCTAssertGreaterThan(contrast(palette.accent, palette.background), 4.4)
            XCTAssertGreaterThan(contrast(palette.soft, palette.background), 4.4)
            XCTAssertGreaterThan(contrast(palette.onAccent, palette.accent), 4.4)
        }
    }

    private func contrast(_ first: Color, _ second: Color) -> Double {
        hsl(first).contrast(with: hsl(second))
    }

    private func hsl(_ color: Color) -> HSL {
        var red: CGFloat = 0
        var green: CGFloat = 0
        var blue: CGFloat = 0
        UIColor(color).getRed(&red, green: &green, blue: &blue, alpha: nil)
        return HSL(red: Double(red), green: Double(green), blue: Double(blue))
    }
}
