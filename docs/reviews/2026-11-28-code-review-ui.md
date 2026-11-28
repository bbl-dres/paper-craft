# Code review: UI state and interaction

Specialist report of 28 November 2026, one of five behind the [code review](2026-11-28-code-review.md). That document records what was done about each finding; the numbers here are the ones it uses (U1 to U13).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the fixes. The reviewer's test scripts were throw-away and are not kept; the checks that guard the fixes are in [tests/review.test.mjs](../../tests/review.test.mjs).

Method: five Node scripts. T1 and T2 drive the store; T3 to T5 load the real `app.js`, `view2d.js` and `view3d.js` on a stub DOM.

## Findings

**U1.** [high] js/app.js:36-45, js/state.js:149 – The screen listener also runs on topic `model` and calls `closePopovers()`; every size edit emits `model`. Steps: editor → Size and paper → type "2" (of "250") into Height. Result: menu closes after one character; the model is now 2 mm, parts are re-arranged, undo history is gone. A paper change closes it too. Expected: menu stays open until Done. Verified by: ran T3 (A). Suggested fix: close popovers on `screen` only.

**U2.** [high] js/app.js:87-95 – Drops are handled on `#screen-import` only, and there is no `beforeunload`. Steps: in the editor drop a `.papercraft.json` on the window, or press F5. Result: the browser opens the file in the tab, or reloads; the pattern is lost without a question. Expected: drop handled or blocked; leaving asks while work is unsaved. Verified by: reading (browser default). Suggested fix: document-level dragover/drop guard; `beforeunload` once the pattern has edits.

**U3.** [medium] js/state.js:140-152, js/app.js:126-141 – `setSize` never compares with the current value and runs on every `input`. Steps: place parts by hand; untick and re-tick "Keep aspect ratio". Result: nothing changed, yet history is cleared and every part re-arranged. Expected: no effect. Verified by: ran T1. Suggested fix: return early when scale and paper are unchanged; in the editor commit on `change`/Enter.

**U4.** [medium] js/app.js:377-386, js/state.js:67-72 – Every key repeat is one undo step; the cap is 100. Steps: split an edge, hold an arrow key about 4 s. Result: the split cannot be undone any more; each repeat also re-derives the layout, rebuilds the SVG and re-uploads six WebGL buffers. A `movePart` to the same place (ring dragged under 22.5°) also adds a step and clears redo. Expected: one step per nudge run; no-ops ignored. Verified by: ran T1, T4, T5. Suggested fix: coalesce repeats on one part; skip unchanged edits.

**U5.** [medium] js/view2d.js:262-266, 218, 50 – The Edges click uses `hover` cached from the last free `pointermove`; every re-render clears it. Steps: (a) tap a fold with touch or pen; (b) click a fold, click again without moving. Result: (a) nothing ever splits or joins; (b) the second click does nothing. Expected: the click acts on the edge under it. Verified by: ran T3 (B1, B2). Suggested fix: `findHover(p)` on pointerdown and after a re-render.

**U6.** [medium] js/view2d.js:234, 224, 182-190 – Drag offsets are screen pixels since gesture start divided by the current zoom. Steps: drag a part 200 px, wheel-zoom ×2, move on. Result: the part sits 199 px from the pointer and is dropped there; a pan jumps the same way (reading). Expected: part stays under the pointer. Verified by: ran T3 (D). Suggested fix: keep the grab point in sheet mm; re-base the gesture on wheel.

**U7.** [low] js/view2d.js:194-214, 239-257, js/app.js:369 – One `gesture`, no pointerId, no guard against store changes. Steps: (a) a second finger lands during a part drag; (b) Ctrl+Z during a drag. Result: (a) the part stays drawn at the drag position while the store keeps the old one; (b) release commits the pre-undo position plus the drag and clears redo. Verified by: ran T3 (E, C). Suggested fix: ignore other pointers; cancel the gesture on `pattern`.

**U8.** [low] js/view2d.js:195, 244-245, js/view3d.js:375-395 – The middle button counts as a click (splits or joins in Edges, deselects in Select); in 3D any button picks, so a right-click selects. Verified by: ran T3 (B4), T4. Suggested fix: require `ev.button === 0`.

**U9.** [low] js/app.js:367 – Shortcuts are skipped for every `input`. Steps: toggle "Flaps", press Ctrl+Z or an arrow key. Result: nothing, until focus moves elsewhere. Expected: only text fields and the slider keep their keys. Verified by: ran T3 (F). Suggested fix: narrow the selector.

**U10.** [low] js/app.js:127-136, 152 – No blur handling, no upper bound. "", "0" or "abc" stay in the field while the old size stays in force; "1,000" becomes 1 mm; "1e400" is accepted. Height 1e6 mm gives 7,016 pages, 1e8 gives 701,546 (js/unfold.js:546 takes the page from the box centre), and js/view2d.js:54-59 and the exports build one entry per page: the tab freezes. Verified by: ran T2, T5. Suggested fix: clamp, `Number.isFinite`, rewrite the field on `change`.

**U11.** [low] js/app.js:331 – The time step is not clamped. Steps: play the preview, leave the tab for 8 s, return. Result: the animation is at the end. Verified by: simulated frames in T3 (G). Suggested fix: clamp the step or pause on `visibilitychange`.

**U12.** [low] js/app.js:57-72 – No "latest load wins", no busy state. Steps: pick a slow file, meanwhile open the sample and unfold. Result: when the read ends the editor is replaced, or closed by `closeModel()` (:69) if the file is bad. Verified by: ran T5 (2). Suggested fix: sequence token.

**U13.** [low] js/view3d.js:59 – No `webglcontextlost`/`webglcontextrestored` handling; programs and buffers are created once. After a context loss the 3D pane stays blank until a reload, which discards the pattern. Verified by: reading. Suggested fix: preventDefault on loss, rebuild on restore.

## Traced and found sound

3,000 random join, split, move, undo, redo, arrange, unfold-again, size and paper operations on the store (every face in exactly one part, no empty parts, valid selection; patterns never changed in place; mutators finish before they emit); the resets of tool, selection, preview and history across new model, second file, project file and failed load; the preview loop under pause, scrub, close, new model, and unfold again, undo or resize while playing; view3d diffing, hidden and zero-size canvas and picking against a stand-in GL; pointercancel, pointer capture, the drag threshold, the rotation pivot, click after pan; outside click on menus and the modal blocking shortcuts; no leaked listeners, blob URLs or unbounded history.
