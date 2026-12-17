import Foundation
import PDFKit
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

struct PageReport: Codable {
    let pageNumber: Int
    let widthPt: Double
    let heightPt: Double
    let widthIn: Double
    let heightIn: Double
    let pixelWidth: Int
    let pixelHeight: Int
    let textLength: Int
    let wordCount: Int
    let inkCoveragePct: Double
    let whitespacePct: Double
    let colorPng: String
    let grayscalePng: String?
}

struct InspectionReport: Codable {
    let pdfPath: String
    let outDir: String
    let dpi: Double
    let grayscaleGenerated: Bool
    let pageCount: Int
    let totalTextLength: Int
    let totalWordCount: Int
    let pages: [PageReport]
}

func usageAndExit(_ message: String? = nil) -> Never {
    if let message = message {
        fputs("Error: \(message)\n", stderr)
    }
    fputs("Usage: inspect-pdf --pdf <path> --out-dir <dir> [--dpi 180] [--grayscale]\n", stderr)
    exit(1)
}

var pdfPath: String?
var outDir: String?
var dpi: Double = 180.0
var generateGrayscale = false

var i = 1
let args = CommandLine.arguments
while i < args.count {
    let arg = args[i]
    switch arg {
    case "--pdf":
        i += 1
        guard i < args.count else { usageAndExit("Missing value for --pdf") }
        pdfPath = args[i]
    case "--out-dir":
        i += 1
        guard i < args.count else { usageAndExit("Missing value for --out-dir") }
        outDir = args[i]
    case "--dpi":
        i += 1
        guard i < args.count, let val = Double(args[i]), val > 0 else {
            usageAndExit("Invalid value for --dpi")
        }
        dpi = val
    case "--grayscale":
        generateGrayscale = true
    default:
        usageAndExit("Unknown argument: \(arg)")
    }
    i += 1
}

guard let pdfPath = pdfPath, let outDir = outDir else {
    usageAndExit("Both --pdf and --out-dir are required.")
}

let pdfURL = URL(fileURLWithPath: pdfPath)
let outURL = URL(fileURLWithPath: outDir, isDirectory: true)

do {
    try FileManager.default.createDirectory(at: outURL, withIntermediateDirectories: true)
} catch {
    usageAndExit("Failed to create output directory: \(error)")
}

guard let document = PDFDocument(url: pdfURL) else {
    usageAndExit("Failed to load PDF at \(pdfPath)")
}

func writePNG(image: CGImage, to url: URL) throws {
    guard let destination = CGImageDestinationCreateWithURL(
        url as CFURL,
        UTType.png.identifier as CFString,
        1,
        nil
    ) else {
        throw NSError(domain: "inspect-pdf", code: 2, userInfo: [NSLocalizedDescriptionKey: "Cannot create PNG destination at \(url.path)"])
    }
    CGImageDestinationAddImage(destination, image, nil)
    if !CGImageDestinationFinalize(destination) {
        throw NSError(domain: "inspect-pdf", code: 3, userInfo: [NSLocalizedDescriptionKey: "Failed to write PNG at \(url.path)"])
    }
}

func renderPage(_ page: PDFPage, dpi: Double, grayscale: Bool) throws -> (CGImage, Double) {
    let mediaBox = page.bounds(for: .mediaBox)
    let scale = dpi / 72.0
    let pixelWidth = max(1, Int((mediaBox.width * scale).rounded()))
    let pixelHeight = max(1, Int((mediaBox.height * scale).rounded()))

    let colorSpace: CGColorSpace = grayscale
        ? CGColorSpaceCreateDeviceGray()
        : CGColorSpaceCreateDeviceRGB()
    let bitmapInfo: UInt32 = grayscale
        ? CGImageAlphaInfo.none.rawValue
        : CGImageAlphaInfo.premultipliedLast.rawValue
    let bytesPerPixel = grayscale ? 1 : 4
    let bytesPerRow = pixelWidth * bytesPerPixel

    guard let context = CGContext(
        data: nil,
        width: pixelWidth,
        height: pixelHeight,
        bitsPerComponent: 8,
        bytesPerRow: bytesPerRow,
        space: colorSpace,
        bitmapInfo: bitmapInfo
    ) else {
        throw NSError(domain: "inspect-pdf", code: 4, userInfo: [NSLocalizedDescriptionKey: "Failed to create CGContext"])
    }

    context.interpolationQuality = .high
    context.setShouldAntialias(true)
    context.setShouldSmoothFonts(true)

    if grayscale {
        context.setFillColor(gray: 1.0, alpha: 1.0)
    } else {
        context.setFillColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
    }
    context.fill(CGRect(x: 0, y: 0, width: pixelWidth, height: pixelHeight))

    context.saveGState()
    context.scaleBy(x: scale, y: scale)
    context.translateBy(x: -mediaBox.origin.x, y: -mediaBox.origin.y)
    page.draw(with: .mediaBox, to: context)
    context.restoreGState()

    var inkPixels = 0
    let totalPixels = pixelWidth * pixelHeight
    if let dataPtr = context.data {
        let buffer = dataPtr.bindMemory(to: UInt8.self, capacity: bytesPerRow * pixelHeight)
        if grayscale {
            for idx in 0..<totalPixels where buffer[idx] < 245 {
                inkPixels += 1
            }
        } else {
            for idx in 0..<totalPixels {
                let offset = idx * 4
                let r = Int(buffer[offset])
                let g = Int(buffer[offset + 1])
                let b = Int(buffer[offset + 2])
                let luma = (299 * r + 587 * g + 114 * b) / 1000
                if luma < 245 {
                    inkPixels += 1
                }
            }
        }
    }
    let inkPct = (Double(inkPixels) / Double(max(1, totalPixels))) * 100.0

    guard let cgImage = context.makeImage() else {
        throw NSError(domain: "inspect-pdf", code: 5, userInfo: [NSLocalizedDescriptionKey: "Failed to create CGImage"])
    }
    return (cgImage, inkPct)
}

var pageReports: [PageReport] = []
var extractedParts: [String] = []
var totalTextLength = 0
var totalWordCount = 0

for idx in 0..<document.pageCount {
    guard let page = document.page(at: idx) else { continue }
    let pageNum = idx + 1
    let box = page.bounds(for: .mediaBox)
    let widthIn = (box.width / 72.0 * 1000.0).rounded() / 1000.0
    let heightIn = (box.height / 72.0 * 1000.0).rounded() / 1000.0

    let text = page.string ?? ""
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let words = trimmed.split { $0.isWhitespace || $0.isNewline }.count
    totalTextLength += text.count
    totalWordCount += words

    extractedParts.append("=== PAGE \(pageNum) ===\n\(text)\n")

    let colorFile = "page-\(pageNum).png"
    let colorURL = outURL.appendingPathComponent(colorFile)
    let (colorImg, inkPct) = try renderPage(page, dpi: dpi, grayscale: false)
    try writePNG(image: colorImg, to: colorURL)

    var grayFile: String? = nil
    if generateGrayscale {
        let gName = "page-\(pageNum)-gray.png"
        let gURL = outURL.appendingPathComponent(gName)
        let (grayImg, _) = try renderPage(page, dpi: dpi, grayscale: true)
        try writePNG(image: grayImg, to: gURL)
        grayFile = gURL.path
    }

    let roundedInk = (inkPct * 100.0).rounded() / 100.0
    let roundedWhite = ((100.0 - inkPct) * 100.0).rounded() / 100.0

    pageReports.append(PageReport(
        pageNumber: pageNum,
        widthPt: Double(box.width),
        heightPt: Double(box.height),
        widthIn: widthIn,
        heightIn: heightIn,
        pixelWidth: colorImg.width,
        pixelHeight: colorImg.height,
        textLength: text.count,
        wordCount: words,
        inkCoveragePct: roundedInk,
        whitespacePct: roundedWhite,
        colorPng: colorURL.path,
        grayscalePng: grayFile
    ))
}

let extractedURL = outURL.appendingPathComponent("extracted.txt")
try extractedParts.joined(separator: "\n").write(to: extractedURL, atomically: true, encoding: .utf8)

let report = InspectionReport(
    pdfPath: pdfURL.path,
    outDir: outURL.path,
    dpi: dpi,
    grayscaleGenerated: generateGrayscale,
    pageCount: document.pageCount,
    totalTextLength: totalTextLength,
    totalWordCount: totalWordCount,
    pages: pageReports
)

let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
let jsonData = try encoder.encode(report)
let reportURL = outURL.appendingPathComponent("report.json")
try jsonData.write(to: reportURL)

if let jsonStr = String(data: jsonData, encoding: .utf8) {
    print(jsonStr)
}
