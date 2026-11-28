# Code review: accessibility, HTML and CSS

Specialist report of 28 November 2026, one of five behind the [code review](2026-11-28-code-review.md). That document records what was done about each finding; the numbers here are the ones it uses (A1 to A15).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the fixes. The reviewer's test scripts were throw-away and are not kept; the checks that guard the fixes are in [tests/review.test.mjs](../../tests/review.test.mjs).

Method: a reading review of `index.html`, both style sheets and the three view modules; contrast ratios and layout widths were computed from the tokens by script. Nothing was run in a browser.

## Findings

**A1.** [high] js/view2d.js:262-282 (`click`, `findHover`) – Join and split work only through pointer hover plus click; the Edges tool can be switched on by keyboard but then does nothing. Also pointer-only: 2D pan and zoom (182-237), turning the 3D model (view3d.js:375-402), deselecting. Affects: keyboard, switch and screen-reader users. Criterion: 2.1.1. Verified by: reading. Suggested fix: Join/Split buttons per edge of the selected part; +, − and arrow keys on the focused SVG and canvas; Esc deselects.

**A2.** [high] js/view2d.js:61 (`partsG.innerHTML`) with app.js:377-386 – every nudge, R or undo rebuilds all `.part` nodes, so focus falls to `body` after the first arrow key. Affects: keyboard and screen-reader users. Criterion: 2.4.3, 2.4.7. Verified by: reading. Suggested fix: update `transform` in place, or refocus `.part[data-id]` after rendering.

**A3.** [high] js/app.js:36-46, 97-101, 169-187, 341-349 – focused controls are hidden without moving focus: Browse, Sample, Unfold model, Start fresh (screen change, nothing announced), "Play unfolding", popover Done/Cancel/Esc. The `role="dialog"` popovers never receive or return focus. Affects: keyboard and screen-reader users. Criterion: 2.4.3, 4.1.2. Verified by: reading. Suggested fix: focus the first field on open, the trigger on close, the screen's `h1` (`tabindex="-1"`) on a switch, `#btn-playpause` on play.

**A4.** [medium] css/styles.css:466, 477 (`.part`) and 353 (`.divider`) – `.part { outline: none }` has the same specificity as `:focus-visible` (27), comes later and wins; the only cue is the cut line going from 1.2 to 2.5 px. The divider's ring lies outside the 24 px button, under the positioned `.pane` siblings, which Chromium paints later (inferred from paint order; confirm in a browser). Affects: sighted keyboard users. Criterion: 2.4.7; the design's "visible focus ring". Verified by: reading. Suggested fix: delete `outline: none`; `outline-offset: -4px` on the divider.

**A5.** [medium] css/styles.css:104 (`.tool[aria-pressed="true"]`) – the active tool differs by a tint of 1.18:1 and an icon colour shift of 1.07:1. Affects: low-vision users. Criterion: 1.4.11. Verified by: computed. Suggested fix: 2 px inset ring in `--c-action` (7.08:1).

**A6.** [medium] js/app.js:300-324; view2d.js:84 – no live region: selection, part count, `#foot-warn`, `#foot-flaps` and undo results change silently, and `.part` has no selected state. Affects: screen-reader users. Criterion: 4.1.3, 4.1.2. Verified by: reading. Suggested fix: `role="status"` on `.panel__foot` and around `#selected`; `aria-pressed` on parts.

**A7.** [medium] js/app.js:361-386 – `R` and the arrow keys act whenever a part is selected and focus is outside an input, for example on a header button. Affects: speech-input and keyboard users. Criterion: 2.1.4. Verified by: reading. Suggested fix: handle them only while focus is inside `#pattern`.

**A8.** [medium] css/styles.css:333, 408, 444 – the editor needs 300 + 24 + 300 + 320 = 944 px but stacks only at 760 px; from 761 to 943 px (1366 px at 150 %) it overflows sideways by up to 183 px. Affects: zoom users. Criterion: layout defect; 1.4.10 by judgement. Verified by: computed. Suggested fix: breakpoint at 944 px.

**A9.** [medium] css/styles.css:324, 145 (`.sizeform__dims`) – three fixed columns: at 320 px the text box is 12 px wide on Import and 23 px in the popover; "100" needs about 26 px. Affects: users at 400 % zoom. Criterion: 1.4.10. Verified by: computed (digit width estimated). Suggested fix: `repeat(auto-fit, minmax(120px, 1fr))`.

**A10.** [medium] js/app.js:126-137, 288-291 – invalid, zero or out-of-range entries are ignored silently; the field keeps the rejected text while the model keeps the old value. Affects: everyone. Criterion: 3.3.1. Verified by: reading. Suggested fix: `aria-invalid` and a message via `aria-describedby`; restore on blur.

**A11.** [medium] js/view2d.js:145-148, 194-259; styles.css:484-487 – move, rotate and pan need dragging; widget hit bands are 16–18 px (handle 15.5 px) against the design's 44 px. Affects: users who cannot drag. Criterion: 2.5.7, 2.5.8 (judgement). Verified by: reading. Suggested fix: nudge, rotate and zoom buttons in the "Selected part" section, which also helps finding 1.

**A12.** [low] css/styles.css:109-124 (`.tip`) – the tooltip has `pointer-events: none` and Esc does not dismiss it. Affects: magnifier users. Criterion: 1.4.13. Verified by: reading. Suggested fix: allow hovering it; hide on Esc.

**A13.** [low] index.html:146, 111, 30, 168 – the divider is a `button` with slider behaviour and no value; the editor has no `main`; `#btn-new` exposes `aria-expanded` but acts at once on Import (app.js:181); visible "100%" is missing from the name "Zoom, 100 percent. Click to fit all pages.". Affects: screen-reader and speech users. Criterion: 4.1.2, 1.3.1, 2.5.3. Verified by: parsed. Suggested fix: `role="separator"` with `aria-valuenow`; a `main` per screen; names that contain the visible text.

**A14.** [low] css/styles.css:104, 190-220, 368-398 – in forced-colours mode the pressed tool and the edges of tool bar, playback bar, popover and modal vanish (background and `box-shadow` only). Affects: high-contrast users. Criterion: 1.4.11. Verified by: reading. Suggested fix: transparent 1 px borders; an outline for the pressed tool under `@media (forced-colors: active)`.

**A15.** [low] css/styles.css:2 – "every size comes from tokens" does not hold: 104 px literals (58, 61, 76 px …), `z-index: 2` twice (338, 373), `#DCDFDA` in tokens.css:71, 73, dash arrays repeated in index.html:173-174. Unused: `::placeholder` (33). The `.pg` drop shadow (462) scales with the zoom. Affects: maintainers. Criterion: the file's own rule. Verified by: parsed. Suggested fix: use tokens, or delete.

## Contrast (computed from tokens.css)

| Pair | Ratio | Result |
|---|---|---|
| `--c-ink-3` on white / bg / pane / tint / flap | 6.26 / 5.67 / 5.36 / 5.31 / 5.07 | pass |
| White on action / orange / ink | 7.08 / 5.18 / 17.82 | pass |
| Orange X/Y text on pane, ignoring its white halo | 4.43 | borderline |
| Border `#868D95` on white / bg / pane | 3.36 / 3.04 / 2.87 | pass / pass / fail (outer edge only) |
| Pressed tool: tint on white; icon colours | 1.18; 1.07 | fail |
| 3D fold line on a face at shade 1.0 / 0.87 / 0.74 | 3.62 / 2.70 / 1.93 | fail below shade 0.91 |
| 3D selection outline on its own tinted face | 2.41 to 1.36 | fail (the name tag compensates) |

## Checked and sound

Every control has an accessible name, no id is duplicated even after the template is cloned twice, and all `aria-controls` and `aria-labelledby` targets exist (parsed). Text pairs reach 4.5:1 apart from the borderline row. The export `<dialog>`, the side-panel toggle and "Close preview" manage focus correctly. `[hidden]` and the `role="alert"` error hold. No token is undefined or unused. There are no CSS transitions; the one animation is user-started and pausable.
