import AppKit
import ApplicationServices
let apps = NSRunningApplication.runningApplications(withBundleIdentifier: "com.44x.spatial")
let pids = Set(apps.map { $0.processIdentifier })
let windows = (CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [[String: Any]] ?? []).filter { row in pids.contains((row[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value ?? -1) && (row[kCGWindowLayer as String] as? Int) == 0 }
let result: [String: Any] = ["apps": apps.map { ["pid": $0.processIdentifier, "bundle": $0.bundleIdentifier ?? "", "executable": $0.executableURL?.path ?? ""] as [String: Any] }, "windows": windows, "screenCapture":CGPreflightScreenCaptureAccess(),"accessibility":AXIsProcessTrusted()]
let data = try JSONSerialization.data(withJSONObject: result, options: [.prettyPrinted, .sortedKeys])
print(String(decoding:data,as:UTF8.self))
