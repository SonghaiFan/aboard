# Unified document view

`src/document-view.js` is the only full-page view controller for documents and images. `src/app.js` creates one instance, using one dialog, page scroller, body projection, selection toolbar lifecycle, save callback, and presentation motion. An image supplies its original `<img>` as an optional lead; its Markdown body follows the same reading geometry as a document.

`src/text-editor.js` provides the shared body editor and physical reading layout. `src/image-viewer.js` now contains only image metadata; it no longer creates a viewer, editor, scroll surface, or transition. The former `createDocumentTransition` and `createImageViewer` controllers have been removed.

Both types retain their actual canvas nodes. The canvas anchor is measured before reparenting, then the same spring projects the anchor and body into the page. Closing temporarily measures the return slot and returns the same nodes in the completion frame. One scroll value unwinds page scrolling during dismissal. Long text grows the common page; neither type has an independently scrolling text area. Closing destroys toolbar listeners; subsequent opens reuse the editor nodes without duplicate active bodies or toolbar IDs.

The shared spring uses the confirmed document profiles: stiffness 100; opening mass .48; dismissal mass .32; critical damping; zero initial velocity at restart. These document profiles are reused for the optional image, not asserted as newly recovered native image-specific parameters.

The expanded view has no duplicate/download/delete dock; canvas actions remain available outside it. Only the top-right × and Escape dismiss the common view. Image Edit note and context-menu Edit use the same body and `item.text`. Existing title metadata is preserved. Resolution and known filenames are sourced from the asset; absent creation dates remain Unknown.

Validation includes `browser-unified-document-view.scenario.js`: repeated document → image → document → image switching on desktop and mobile; identical view/scroller/body DOM; one active body/toolbar; equal rendered glyphs; opening at page top; long whole-page scrolling; no first-frame closing jump; toolbar listener cleanup; and unaffected legacy object editing. Existing document handoff, text continuity, MDXEditor, image note, reading width, and scrolled-close scenarios cover the other contracts. Build and 29 model/physics tests pass.
