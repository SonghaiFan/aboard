// Selected-window Spatial recorder. Does not activate or capture other applications.
import AppKit
import ApplicationServices
import ScreenCaptureKit
import CoreMedia
import CoreImage

struct ProbeError: Error, CustomStringConvertible { let description: String; init(_ value: String) { description = value } }
let args = CommandLine.arguments
func usage() -> Never {
    fputs("Usage: spatial-record PID WINDOW_ID OUTPUT_DIR [--duration SECONDS] [capture | click X Y [COUNT] | drag X1 Y1 X2 Y2 MILLISECONDS]\nCoordinates are local to the selected window. Spatial must already be frontmost.\n", stderr)
    exit(2)
}
guard args.count >= 4, let pid = Int32(args[1]), let windowID = UInt32(args[2]) else { usage() }
let directory = URL(fileURLWithPath: args[3], isDirectory: true)
var rest = Array(args.dropFirst(4))
var duration = 3.0
if rest.first == "--duration" {
    guard rest.count >= 2, let value = Double(rest[1]), value >= 1, value <= 10 else { usage() }
    duration = value; rest.removeFirst(2)
}
let mode = rest.first ?? "capture"
func number(_ index: Int) throws -> Double {
    guard rest.count > index, let result = Double(rest[index]), result.isFinite else { throw ProbeError("Invalid action coordinates") }
    return result
}
func identity() throws {
    guard let app = NSRunningApplication(processIdentifier: pid), app.bundleIdentifier == "com.44x.spatial", app.executableURL?.path == "/Applications/Spatial.app/Contents/MacOS/Spatial" else { throw ProbeError("Spatial identity mismatch") }
}
func frontmost() throws {
    try identity()
    guard NSWorkspace.shared.frontmostApplication?.processIdentifier == pid else { throw ProbeError("Spatial is not frontmost; no input posted") }
}
func monotonic() -> Double { ProcessInfo.processInfo.systemUptime }

final class Recorder: NSObject, SCStreamOutput, SCStreamDelegate {
    let writeQueue = DispatchQueue(label: "spatial.record.png")
    let context = CIContext(options: [.cacheIntermediates: false])
    let directory: URL
    let started: Double
    var frames: [[String: Any]] = []
    var failure: Error?
    var index = 0
    init(directory: URL, started: Double) { self.directory = directory; self.started = started }
    func stream(_ stream: SCStream, didStopWithError error: Error) { failure = error }
    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, sample.isValid,
              let info = (CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
              let status = info[.status] as? Int, status == SCFrameStatus.complete.rawValue,
              let buffer = sample.imageBuffer else { return }
        let callback = monotonic()
        let pts = CMTimeGetSeconds(sample.presentationTimeStamp)
        let ci = CIImage(cvPixelBuffer: buffer)
        guard let image = context.createCGImage(ci, from: ci.extent) else { return }
        let filename = String(format: "frame-%05d.png", index); index += 1
        let entry: [String: Any] = ["file": filename, "callback_monotonic_seconds": callback, "callback_elapsed_ms": (callback - started) * 1000, "presentation_timestamp_seconds": pts]
        writeQueue.async { [self] in
            do {
                guard let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else { throw ProbeError("PNG conversion failed") }
                try png.write(to: directory.appendingPathComponent(filename), options: .atomic)
                frames.append(entry)
            } catch { failure = error }
        }
    }
}

Task { @MainActor in
    var stream: SCStream?
    do {
        try identity()
        guard CGPreflightScreenCaptureAccess() else { throw ProbeError("Screen recording permission is unavailable") }
        if mode != "capture" { try frontmost() }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let window = content.windows.first(where: { $0.windowID == windowID && $0.owningApplication?.processID == pid }) else { throw ProbeError("Selected Spatial window is unavailable") }
        let frame = window.frame
        func point(_ x: Double, _ y: Double) throws -> CGPoint {
            guard x >= 0, y >= 0, x < frame.width, y < frame.height else { throw ProbeError("Action coordinate outside selected window") }
            return CGPoint(x: frame.minX + x, y: frame.minY + y)
        }
        var startPoint: CGPoint?; var endPoint: CGPoint?; var dragMs = 0.0; var count = 1
        if mode == "click" || mode == "drag" { startPoint = try point(number(1), number(2)) }
        if mode == "click", rest.count > 3 {
            guard let n = Int(rest[3]), (1...2).contains(n) else { throw ProbeError("Click count must be 1 or 2") }; count = n
        } else if mode == "drag" {
            endPoint = try point(number(3), number(4)); dragMs = try number(5)
            guard dragMs >= 50, dragMs <= 3000, dragMs / 1000 + 0.6 < duration else { throw ProbeError("Drag duration must be 50–3000 ms and fit the recording") }
        } else if mode != "click" && mode != "capture" { throw ProbeError("Unknown mode") }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        guard !FileManager.default.fileExists(atPath: directory.appendingPathComponent("manifest.json").path) else { throw ProbeError("Output directory already contains a recording") }
        let config = SCStreamConfiguration()
        config.width = Int(frame.width); config.height = Int(frame.height)
        config.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        config.queueDepth = 8; config.showsCursor = false
        config.ignoreShadowsSingleWindow = true
        let began = monotonic()
        let recorder = Recorder(directory: directory, started: began)
        let captureQueue = DispatchQueue(label: "spatial.record.capture", qos: .userInitiated)
        let active = SCStream(filter: SCContentFilter(desktopIndependentWindow: window), configuration: config, delegate: recorder)
        stream = active
        try active.addStreamOutput(recorder, type: .screen, sampleHandlerQueue: captureQueue)
        try await active.startCapture()
        try await Task.sleep(nanoseconds: 400_000_000)
        var events: [[String: Any]] = []
        func post(_ type: CGEventType, _ location: CGPoint, _ clickCount: Int = 1) throws {
            try frontmost()
            guard let event = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: location, mouseButton: .left) else { throw ProbeError("Unable to create pointer event") }
            event.setIntegerValueField(.mouseEventClickState, value: Int64(clickCount))
            event.setIntegerValueField(.mouseEventWindowUnderMousePointer, value: Int64(windowID))
            event.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent, value: Int64(windowID))
            event.post(tap: .cghidEventTap)
            events.append(["type": type.rawValue, "monotonic_seconds": monotonic(), "x": location.x - frame.minX, "y": location.y - frame.minY])
        }
        if let from = startPoint {
            try frontmost(); CGWarpMouseCursorPosition(from)
            try post(.mouseMoved, from)
            try await Task.sleep(nanoseconds: 60_000_000)
            if mode == "click" {
                for n in 1...count {
                    try post(.leftMouseDown, from, n)
                    try await Task.sleep(nanoseconds: 40_000_000)
                    try post(.leftMouseUp, from, n)
                    if n < count { try await Task.sleep(nanoseconds: 60_000_000) }
                }
            } else if let to = endPoint {
                try post(.leftMouseDown, from)
                let dragStart = monotonic(); let steps = max(3, Int(dragMs / 1000 * 60))
                for n in 1...steps {
                    let ratio = Double(n) / Double(steps)
                    let wait = dragStart + ratio * dragMs / 1000 - monotonic()
                    if wait > 0 { try await Task.sleep(nanoseconds: UInt64(wait * 1e9)) }
                    try post(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio))
                }
                try post(.leftMouseUp, to)
            }
        }
        let remaining = duration - (monotonic() - began)
        if remaining > 0 { try await Task.sleep(nanoseconds: UInt64(remaining * 1e9)) }
        try await active.stopCapture(); stream = nil
        captureQueue.sync {}; recorder.writeQueue.sync {}
        if let error = recorder.failure { throw error }
        let manifest: [String: Any] = ["pid": pid, "window_id": windowID, "width": config.width, "height": config.height, "requested_fps": 60, "duration_seconds": duration, "started_monotonic_seconds": began, "action": rest, "events": events, "frames": recorder.frames, "notes": "Only complete frames delivered by ScreenCaptureKit are saved. Requested 60 fps is not a guarantee of delivered cadence. Callback and presentation timestamps are recorded independently; use callback clock with input event clock."]
        try JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys]).write(to: directory.appendingPathComponent("manifest.json"), options: .atomic)
        print("Saved \(recorder.frames.count) selected-window frames to \(directory.path)")
        exit(0)
    } catch {
        if let active = stream { try? await active.stopCapture() }
        fputs("spatial-record: \(error)\n", stderr); exit(1)
    }
}
RunLoop.main.run()
