// Lifts the subject out of a photo with the Vision framework (the same model
// as "Copy Subject" in Photos) and writes its mask as a 16-bit greyscale PNG
// the size of the photo. macOS 14 or later.
//
// Usage: mask <photo> <mask.png>
import CoreImage
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count == 3 else {
  FileHandle.standardError.write("Usage: mask <photo> <mask.png>\n".data(using: .utf8)!)
  exit(2)
}

let handler = VNImageRequestHandler(url: URL(fileURLWithPath: args[1]))
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let result = request.results?.first, !result.allInstances.isEmpty else {
  FileHandle.standardError.write("No subject found in the photo.\n".data(using: .utf8)!)
  exit(1)
}

let mask = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
try CIContext().writePNGRepresentation(
  of: CIImage(cvPixelBuffer: mask),
  to: URL(fileURLWithPath: args[2]),
  format: .L16,
  colorSpace: CGColorSpaceCreateDeviceGray()
)
