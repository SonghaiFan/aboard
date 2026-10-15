# MDXEditor lite integration

The canvas remains vanilla DOM. Only the document/sticky Markdown surface mounts
React and MDXEditor 4.3.3. The previous hand-written Markdown parser has been
removed from the runtime and source tree.

Enabled: headings, lists (including nested, ordered, and task lists), quotes,
links, thematic breaks, inline formatting, Markdown input shortcuts, and fenced
code blocks. Code blocks use a small plain textarea descriptor. No CodeMirror,
Sandpack, image uploads, table editing UI, JSX component execution, source/diff
panels, or full stock toolbar is enabled.

The app's existing eight-button toolbar dispatches to Lexical/MDXEditor. Editor
state, undo, import/export, input conversion and rich paste belong to MDXEditor;
app code handles card identity, read-only toggling, auto-save and canvas events.
Unsupported HTML/JSX and image nodes are imported as inert source text. Links use
Lexical's protocol sanitization. Unedited files retain their original Markdown;
after edits, MDXEditor's serializer produces the Markdown.

Each card keeps one mounted editor and the actual Lexical contenteditable node.
Opening moves its ancestor document-content node into the animated paper. The
React root is not recreated, and restoring the card retains selection-independent
text identity. Destroying an item unmounts its React root and realm; parking a
card in a folder retains the editor for reuse.

MDXEditor 4 initializes its realm in a React effect. The adapter flushes that
pending initialization before exposing the actual editable node to the canvas.
The initial editor host is attached during this synchronous setup and restored
before paint. No duplicated preview renderer is used.

`npm run build` bundles `src/mdx-lite.jsx` with esbuild into `dist/mdx-lite.js`
and CSS. The local server also builds at startup. Assets are served locally;
no runtime CDN or account is required. The measured JS bundle is approximately
835 KiB minified / 266 KiB gzip. Build metadata confirms zero CodeMirror and
Sandpack modules in the emitted JS. This is a reduced plugin configuration, not
a claim that the full dependency package is small.

Top-level list markers align with the paragraph/heading edge; nested lists keep
their relative indent. Checkbox size and tick use the same marker box, vertically
centered on the first line box with the CSS `lh` unit. Wrapped lines remain in
the text column. Checked and unchecked markers use identical sizing and gap.

Validation:
- browser-mdx-lite: real library rendering, nested lists, code, inert HTML,
  sanitized links, exact source before edit, real typing, toolbar, persistence.
- browser-document-handoff and browser-text-continuity: shared node, first/last
  glyph bounds, both directions, phone/desktop, scroll, reduced/rapid motion.
- browser-document-paper: white rounded paper and independent backdrop fade.
- browser-stack and browser-sticky-inline: canvas interaction and inline edits.
- Unit tests cover model, physics and resize anchors.

Historical browser scenarios that mutate the former parser's internal DOM or
assert its private formatting classes are superseded by browser-mdx-lite. They
are retained as historical native-comparison cases, not evidence for MDXEditor.

Sources checked: https://github.com/mdx-editor/editor and its current installed
TypeScript declarations/implementation; Context7 /mdx-editor/editor for refs,
plugins, readOnly, Markdown shortcuts and styling APIs.
