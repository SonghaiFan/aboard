# NotesToolbar — 2026-10-15

Target Spatial1.0.22(71), ARM64, SHA2568f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887. REA/Hopper static observations, not native execution.

Constructor0x10033daec (ev_189f398f6c12a532a699d4b940ac1ac71fc98998da30e31b8c0d68db2c7cfe96) assembles eight buttons in order: sharpie/highlight, bold, italic, underline, strikethrough, codeSpan, codeBlock, eraser. Export/indent/outdent storage also exists but is not in this initial eight-button array. Callback0x100353cb8→0x10033d0a4→0x10033d338 routes formatting into the active text block; custom delegate actions also update its attributed model via0x1000934f0.

Bundled first-party Shortcuts in Notes literal at0x10635ca20, referenced0x10052cc4c: Cmd1 Display/#; Cmd2 Headline/##; Cmd3 Subheader/###; Cmd4 Normal; CmdT checkbox; CmdL bullet; ShiftCmdE highlight; CmdB bold; CmdI italic; CmdU underline; ShiftCmdX strike; CmdBackspace clear. This is shipped help evidence; every key dispatch was not individually traced.

Selection hook0x100349598 checks selected state; on selection calls0x10033cdcc, sets blockViewWithSelection, updates0x100351a90/351c90/352938 and shows toolbar through0x1001dfe88. No selection clears blockViewWithSelection and hides via0x1001e6f98.0x100352938 inspects paragraph attributes and disables controls in a code block. Complete geometry/placement is not recovered.

Browser: eight controls, preserved selection, formatting through contenteditable undo, keyboard mappings and active bold/italic/underline/strike. Toolbar follows nonempty selection and disables inline controls in code blocks. Fixed readable-column placement, DOM formatting, code-block behavior and selected-range restoration are adaptations. Exact native auto-show/hide animation timing, contextual indentation/export and exact icon/size fidelity remain incomplete.
