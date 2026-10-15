import AppKit
import ApplicationServices
import ScreenCaptureKit

let args = CommandLine.arguments
let expectedPID:Int32 = 24690
let windowID:CGWindowID = 44649
func ax(_ e:AXUIElement,_ key:String)->CFTypeRef?{var v:CFTypeRef?;AXUIElementCopyAttributeValue(e,key as CFString,&v);return v}
guard let app=NSRunningApplication(processIdentifier:expectedPID),app.bundleIdentifier=="com.44x.spatial", app.executableURL?.path=="/Applications/Spatial.app/Contents/MacOS/Spatial" else {fatalError("Spatial identity mismatch")}
let application=AXUIElementCreateApplication(expectedPID)
let axWindows=ax(application,kAXWindowsAttribute) as? [AXUIElement] ?? []
let mode=args.count>1 ? args[1] : "capture"
app.activate(options:[])
RunLoop.current.run(until:Date().addingTimeInterval(0.4))
if (mode=="resize" || mode=="restore-window"), let w=axWindows.first {
 var size=mode=="restore-window" ? CGSize(width:3037,height:1410) : CGSize(width:1440,height:960);var point=mode=="restore-window" ? CGPoint(x:93,y:30) : CGPoint(x:150,y:80)
 AXUIElementSetAttributeValue(w,kAXSizeAttribute as CFString,AXValueCreate(.cgSize,&size)!)
 AXUIElementSetAttributeValue(w,kAXPositionAttribute as CFString,AXValueCreate(.cgPoint,&point)!)
}
func click(_ x:Double,_ y:Double,_ count:Int=1){
 let pos=CGPoint(x:x,y:y)
 CGWarpMouseCursorPosition(pos)
 CGEvent(mouseEventSource:nil,mouseType:.mouseMoved,mouseCursorPosition:pos,mouseButton:.left)!.postToPid(expectedPID)
 usleep(100000)
 for n in 1...count {
  let down=CGEvent(mouseEventSource:nil,mouseType:.leftMouseDown,mouseCursorPosition:pos,mouseButton:.left)!
  let up=CGEvent(mouseEventSource:nil,mouseType:.leftMouseUp,mouseCursorPosition:pos,mouseButton:.left)!
  down.setIntegerValueField(.mouseEventClickState,value:Int64(n));up.setIntegerValueField(.mouseEventClickState,value:Int64(n))
  down.setIntegerValueField(.mouseEventWindowUnderMousePointer,value:Int64(windowID));up.setIntegerValueField(.mouseEventWindowUnderMousePointer,value:Int64(windowID))
  down.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent,value:Int64(windowID));up.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent,value:Int64(windowID))
  if mode=="physical-click" || mode=="sequence-click" { guard NSWorkspace.shared.frontmostApplication?.processIdentifier==expectedPID else {fatalError("Spatial not frontmost")};down.post(tap:.cghidEventTap);usleep(60000);up.post(tap:.cghidEventTap) } else {down.postToPid(expectedPID);usleep(50000);up.postToPid(expectedPID)}
 }
}
if mode=="click" || mode=="physical-click"{click(Double(args[2])!,Double(args[3])!,args.count>4 ? Int(args[4])! : 1)}
if mode=="key"{
 let key=CGKeyCode(args[2])!;var flags:CGEventFlags=[]
 if args.count>3{if args[3].contains("cmd"){flags.insert(.maskCommand)};if args[3].contains("shift"){flags.insert(.maskShift)}}
 let down=CGEvent(keyboardEventSource:nil,virtualKey:key,keyDown:true)!,up=CGEvent(keyboardEventSource:nil,virtualKey:key,keyDown:false)!
 down.flags=flags;up.flags=flags;down.postToPid(expectedPID);up.postToPid(expectedPID)
}
let output=args.last!.hasSuffix(".png") ? args.last! : "research/evidence/native-current.png"
Task {
 try await Task.sleep(nanoseconds:500_000_000)
 let content=try await SCShareableContent.excludingDesktopWindows(false,onScreenWindowsOnly:false)
 guard let window=content.windows.first(where:{$0.windowID==windowID && $0.owningApplication?.processID==expectedPID}) else {fatalError("Window missing")}
 let filter=SCContentFilter(desktopIndependentWindow:window)
 let config=SCStreamConfiguration();config.width=Int(window.frame.width);config.height=Int(window.frame.height);config.showsCursor=false;config.ignoreShadowsSingleWindow=true
 if mode=="sequence-click" {
  let start=Date();click(Double(args[2])!,Double(args[3])!,1)
  var frames:[[String:Any]]=[]
  for target in [0,40,80,140,220,360,600,900] {
   let wait=Double(target)/1000-Date().timeIntervalSince(start)
   if wait>0 {try await Task.sleep(nanoseconds:UInt64(wait*1e9))}
   let begin=Date().timeIntervalSince(start)*1000
   let image=try await SCScreenshotManager.captureImage(contentFilter:filter,configuration:config)
   let data=NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])!
   let filename=output.replacingOccurrences(of:".png",with:"-\(target).png")
   try data.write(to:URL(fileURLWithPath:filename));frames.append(["target_ms":target,"capture_started_ms":begin,"capture_finished_ms":Date().timeIntervalSince(start)*1000,"path":filename])
  }
  let manifest=try JSONSerialization.data(withJSONObject:frames,options:.prettyPrinted)
  try manifest.write(to:URL(fileURLWithPath:output.replacingOccurrences(of:".png",with:"-frames.json")));print("Captured selected-window sequence: \(output)")
 } else {
  let image=try await SCScreenshotManager.captureImage(contentFilter:filter,configuration:config)
  let data=NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])!
  try data.write(to:URL(fileURLWithPath:output));print("Saved \(output), selected Spatial window \(windowID), \(config.width)x\(config.height)")
 }
 exit(0)
}
RunLoop.main.run()
