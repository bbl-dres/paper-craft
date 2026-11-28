# Design review: touch and mobile interaction

Specialist report of 28 November 2026, one of five behind the [design review](2026-11-28-design-review.md). That document records what was done about each finding; the numbers here are the ones it uses (P1 to P14).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's scripts, screenshots and trial style sheets were throw-away and are not kept.

**Method.** Real touch through CDP `Input.dispatchTouchEvent` in Playwright Chromium (mobile emulation, DPR 2) at 390×844, 844×390, 820×1180 and 1180×820, plus mouse and pen at desktop size; results asserted on `paperCraft.state` and the sheet transform. No WebKit run, so iOS claims are "read". Scripts and screenshots: the reviewer's scratch folder.

## Task results

| Task | Touch | What happens (all ran) | Cause |
|---|---|---|---|
| 1 Pan / pinch / fit | partly | One-finger pan is exact. Pinch 60→240 px: zoom stays 0.777, the view pans with the first finger, the browser does not zoom either. Fit button works. | view2d.js:217, :208 |
| 2 Select / move / rotate / deselect | works, fragile | All work with a still finger. A tap travelling 4 px no longer deselects; a 5 px wobble on a part moves it 5 mm and adds an undo step. | view2d.js:226–228, :242 |
| 3 Edges tool | fails on a phone | A tap acts at once (parts 2→3); no highlight or hint before or while the finger is down. Tolerance ±7 px. | view2d.js:287–291, :303 |
| 4 3D orbit / pinch / pick | partly | Orbit works. Pinch does not zoom; the model jumps 215–256 px per event. Tap picks only if total travel is under 5 px. | view3d.js:415–427, :436 |
| 5 Divider, sliders, switches | works | Divider 50→38 (it exists only above 960 px). Both sliders, label taps and box taps work. | – |
| 6 Dialogs, size form | partly | All four open and close on a backdrop tap; comma decimals accepted. The size dialog (1106 px content in 810) does not scroll when swiped on its 420 px preview. | styles.css:359, :330 |
| 7 Page scroll / zoom | works, but traps | No scroll, browser zoom or double-tap zoom inside the panes. In phone landscape, swipes at 5 of 5 heights scroll the page 0 px. | styles.css:359, :467 |
| 8 Undo, redo, arrange, tools | works | All on 44 px buttons; two quick Undo taps both count; Edges is left by tapping it again. | – |

## Findings

Must-haves for a usable phone: 1–6. The rest are refinements.

**P1.** **[high] view2d.js:217, :208 – no zoom-in by touch.** Ran: pinch does nothing at all four sizes; only "fit" exists, which is 21 % on a phone (median edge 10.6 px long). Fix: keep `pointers = new Map(id → [x, y])`. When a second pointer lands, cancel the one-finger gesture uncommitted and store distance and midpoint. On each move call `zoomAt(mid, d / d0)`, then add the midpoint delta to `vp.x/y`. Add − and + buttons beside the % button.

**P2.** **[high] styles.css:359, :467, :330 – scroll trap.** `.stage { touch-action: none }` sits in a stacked, scrolling page. Ran: in phone landscape the 3D stage is 389 px of a 390 px window and the 2D stage is 461 px, so the page cannot be scrolled by touch; in portrait the stages block 46–55 % of the window. Fix: below 961 px make the editor a non-scrolling shell (`height: 100dvh; overflow: hidden`) with a 3D | Pattern | Options switch. At minimum cap `.pane .stage` at `calc(100dvh - 150px)` (ran with injected CSS: scrolling returns). For the import and dialog previews use `.sizecard__preview { touch-action: pan-y }` (ran: the dialog scrolls 165 px, horizontal orbit still works).

**P3.** **[high] view2d.js:287–291, :303 – Edges tool cannot be aimed with a finger.** Ran at phone fit zoom: 95 of 120 edges are under 24 px long, and 112 have another edge within 14 px of their middle. Of 60 simulated taps within 6 px of a short fold's middle, 23 hit the intended edge, 19 another edge, 18 nothing. Fix: for `pointerType !== 'mouse'` use a 20 px tolerance, and make the first tap a preview only: set `hover`, draw `.edge-hi` and the arrow, and show a 44 px pill "Split here" / "Join these" beside it. The pill confirms; a tap elsewhere re-picks. Say "Tap", not "Click" (view2d.js:143).

**P4.** **[high] view2d.js:226–228 – touching a part edits it.** Selection and move start on pointerdown. Ran: a pinch whose first finger lands on a part moves it 51 mm; a pan that starts on a part moves the part. Fix for touch: select on lift, let a drag move only an already selected part (otherwise pan), and drop an uncommitted move when a second pointer lands.

**P5.** **[high] view3d.js:415–427, :436 – 3D pinch spins instead of zooming.** One `drag` object is shared by all pointers, with no `pointerId` check; zoom is wheel and keys only (read). Ran: see task 4. Fix: pointer map; one pointer orbits; two call `zoomBy(prevDist / dist)`; on going from two to one, reset the drag origin to the remaining pointer.

**P6.** **[medium] view2d.js:242, view3d.js:422/427 – tap slop too tight.** 3 px in 2D; 5 px of summed path in 3D (ran: a 2 px wobble over two moves picks nothing). Fix: 10 px for touch, 6 for pen, measured as distance from the start point.

**P7.** **[medium] view2d.js:163–166, :251; app.js:561–567 – rotate widget small, no touch equivalents.** Ran: under a 44 px pad centred on the handle, 52 % rotates, 22 % moves, 26 % is empty (a miss deselects). Free rotation needs Shift; 45° turn is the R key; nudge is arrow keys. Fix: under `@media (pointer: coarse)` set `.widget__ring-hit { stroke-width: 36px }`, add an invisible `r=22` circle under the handle, and drop or lengthen the axis handles. Show a bar for the selected part: ⟲ 45°, ⟳ 45°, "Free turn" toggle, nudge arrows, Deselect (`turnPart` and `movePart` already exist).

**P8.** **[medium] Functions with no touch route (read; hover rows ran).** Shift free rotation; arrow nudge 1/10 mm; + − zoom in both panes; middle-button pan over parts; the Select tool's partner-edge highlight (view2d.js:240); the Edges hover hint. Have a route: R (handle), 0 (button), Esc (toggle, tap empty, Done), Ctrl+Z/Y (buttons).

**P9.** **[medium] styles.css:123, :72, :102 – hover styles stick.** Ran: after a tap the tooltip of Edges and Arrange stays at opacity 1, so a name shows only after the action fired. Fix: wrap hover rules in `@media (hover: hover)`, add `:active` styles, and on coarse pointers show one status line: tool name plus instruction.

**P10.** **[medium] app.js:274 – mouse: dialog closes on a drag released outside.** Ran: press in Height, drag-select left, release on the scrim: dialog closed, draft lost. Fix: close only if pointerdown also started on the dialog element.

**P11.** **[medium] styles.css:14, :26 – fields are 14 px.** Ran: computed 14 px. iOS Safari zooms the page on focus below 16 px (read). Fix: `@media (pointer: coarse) { input, select { font-size: 16px } }`. Also add `enterkeyhint="done"` and select-all on focus (ran: the caret lands after "75.7").

**P12.** **[low] No `overscroll-behavior` (ran: `auto`).** Pull-to-refresh can reload and lose the pattern (read). Fix: `html, body { overscroll-behavior-y: none }` and `.modal { overscroll-behavior: contain }`. Add `-webkit-tap-highlight-color: transparent` and `user-select: none; -webkit-touch-callout: none` on `.stage` (the canvas has `user-select: auto`).

**P13.** **[low] Lost first tap after a flick.** Ran, Chromium emulation only, intermittent: after a pan released while moving, the next toolbar tap gave pointerdown and pointerup but no click, even 3 s later. Not root-caused; check on a real Android device.

**P14.** **[low] index.html:194, :101 – wording.** "Click a part…", "Drag or use the arrow keys…" (read). Use "Select" or "Tap".

## Hit targets (390 px wide, measured)

| Target | Size, CSS px | Verdict |
|---|---|---|
| Edge line, Edges tool | 14 px band (±7) | fail < 24 |
| Rotate handle | 15 × 15 | fail < 24 |
| Rotate ring | 17.5 px band, r 31.5–49 | fail < 24 |
| X / Y axis handles | 16 × 25 | fail < 24 |
| Link "download the project file" | 164 × 17 | fail < 24 (inline link) |
| Divider (above 960 px only) | 24 wide | under 44 |

Closer than 8 px: tool-bar buttons 4 px apart (styles.css:396); "Keep aspect ratio" 4 px under the Depth field. Checkbox and radio boxes are 18 × 18 but hit through 44 px-high labels.

## Checked and sound

- Ran: every DOM control is at least 44 × 44 at 390 px (29 of 29 in the editor, plus dialogs, menu, playback bar, import screen).
- Ran: no page scroll or browser zoom during any gesture inside a pane; double tap does not zoom.
- Ran: popover fits the phone window and closes on an outside tap; dialogs keep a 24 px tappable scrim; the GitHub button overlaps no panel control.
- Ran: `inputmode="decimal"` on all numeric fields, including `tpl-size`; "120,5" is accepted.
- Ran: pen hover shows the Edges preview and pen drag moves a part; the mouse baseline at 1440×900 passes every task (wheel zoom, Shift free rotation, hover hints).
- Read: pointer events throughout, with capture and `pointercancel` handled; no mouse-only listeners.
