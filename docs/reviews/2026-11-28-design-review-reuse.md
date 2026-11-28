# Design review: reuse, complexity and consistency

Specialist report of 28 November 2026, one of five behind the [design review](2026-11-28-design-review.md). That document records what was done about each finding; the numbers here are the ones it uses (M1 to M15).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's scripts, screenshots and trial style sheets were throw-away and are not kept.

**Method.** Scripts parsed the CSS (213 rules, 770 declarations), HTML and JS; Playwright at 1440×900 measured computed styles and states on both screens, the popover and all four dialogs; the low-risk merges were then applied to a scratch copy (repository untouched) and both suites run. Tags: [S] script, [B] browser measurement, [R] reading, [P] prototyped — 55/55 node tests and 128/128 browser checks pass, 5,032 → 4,962 lines, and a before/after diff of computed styles shows only the intended changes. No proposal renames a selector the tests use: `run.mjs` references ids, `data-*`, the `hidden` property and pattern/label classes (`.part`, `.edge-arrow`, `.tag--dark`, `.dim` …), never `.btn`, `.tool`, `.modal` or `.popover` [S].

## Findings

**M1.** [high value] [low risk] `css/styles.css:234, 320–321, 436` – `.modal p` and `.dropzone p` outrank the utilities `.error` and `.hint`. Patched twice (`.dropzone .error`, `.panel__foot .error`), missed in dialogs: size-form errors and the export warning render grey `rgb(58,64,70)` instead of red, while the same warning is red in the side panel [B]. Merge: `:where(.modal) p`, `:where(.dropzone) p`, delete both patches (−2 lines) [P].

**M2.** [high] [low] `styles.css:79, 104–105, 137, 260–261` – five "disabled" looks. `.btn[disabled]` is really the busy state, so "Reset" shows `cursor: progress` when there is nothing to reset [B]; a disabled switch keeps pointer cursor and full-ink text [B]; `.option--off` is a hand-set class beside a `disabled` radio. Merge: disabled = muted + default cursor; `.btn[aria-busy]` for busy (`app.js:135`); `.switch:has(input:disabled)`, `.option:has(input:disabled)` [P, except the option].

**M3.** [medium] [low] `styles.css:195–218`, `app.js:313–335, 539`, `index.html:153` – popover code is still shaped for several header menus that became dialogs: a `menus` array and loops for one entry; `.menu` relative, then `.toolbar .menu` static; base `.popover` position, width and gap always overridden by `.popover--up`. Merge into one `.popover` rule and one `showPopover(open)` (−6 CSS, −9 JS lines) [P]. Keep `#pop-arrange.hidden`.

**M4.** [medium] [low] `export.js:68–72`, `unfold.js:1195–1198`, `view2d.js:184–189` – sheet extent computed three ways. Merge: `sheetSize(layout)` exported from `unfold.js` (−8 lines) [P]. `U.tableFor` keeps its signature.

**M5.** [medium] [low] `unfold.js:867–874` vs `1056–1063` (96 % equal [S]); `nest.js:108–121` vs `180–190` (99 % [S]) – "part as triangles, flap = two triangles" and "grow a grid by the gap" each written twice. Merge: `shapeOnSheet(lp, at = lp.part)`; `grown(cells, cols, rows, halo)` inside `nest.js` (−16 lines) [P]. Hazard the prototype hit: `near.map(shapeOnSheet)` then passes the index as `at`; two node tests and one browser check fail until it is wrapped.

**M6.** [medium] [low] `view2d.js:85–90`, `export.js:33–37` – letter/name label layout (constants −0.3, 0.85, 1.8, 0.36) written twice, so screen and files agree only by hand. Merge: `partLabels(lp)` exported from `unfold.js` (lines ±0, one definition) [P]. Not into `drawing()`: `tests/geometry.test.mjs:191` asserts `texts.length === 0` with part names on.

**M7.** [medium] [low] `state.js:18, 26–28, 162–166`, `export.js:245, 283–285, 310`, `app.js:461` – size limits (1, 3000, 100), threshold range (0–180) and the ten view-switch names are constants in one file and literals in another. Merge: `SIZE_LIMITS`, `sizeAllowed(mesh, scale)`, `THRESHOLD_LIMITS`, `VIEW_DEFAULTS` in `unfold.js`, beside `ARRANGE_DEFAULTS` and `GAP_LIMITS` (lines ±0, four facts defined once) [P]. No test imports `state.js`.

**M8.** [medium] [low] `view3d.js:167–175` vs `391–401` (98 % equal [S]), `:367`, `:384` – area-weighted centroid twice; private copies of `fmt` (`app.js:15`) and `partLabel` (`state.js:227`). Merge: `middleOf(lp, at)`; export `fmt` and `partLabel` from `unfold.js`, which every view already imports (−11 lines) [P].

**M9.** [medium] [low] `state.js:92–108` and `:96, 105, 127, 193, 212` – undo and redo are twins; `lastMerge.key = null` follows `setHistory` five times. Merge: reset inside `setHistory`, one `step()` (−9 lines) [P].

**M10.** [medium] [low] `app.js:70–73, 136/142–143, 217–218, 239, 347–349, 491–493, 495–496` – "set text, hide if empty" seven times; the beyond-page sentence twice. Merge: `say(el, message)` in `app.js` (−5 lines) [P].

**M11.** [medium] [medium] `app.js:396–406`, `view2d.js:208–285, 315–327`, `view3d.js:405–449` – three pointer-drag implementations with different rules [R]: click slop 3 px distance (2D) vs 5 px path length (3D); a second pointer is ignored (2D), overwrites the drag (3D), registers listeners twice (divider); wheel 0.0015 vs 0.0012; key zoom ×1.25 vs ×1.15. A shared `drag()` saves about 12 lines, needs a tenth file, and about a third of the browser checks drive gestures. Recommendation: align the four rules in place. **No `js/dom.js` now**: besides `drag()` it would hold only `$` and `say`, which `app.js` alone uses; shared text helpers fit `unfold.js`.

**M12.** [medium] [low] `styles.css:86–106` vs `56–79` – `.tool` restates 6 of `.btn`'s 14 declarations [S]; ghost icon buttons hover `#F3F4F1` (panel and dialog ✕), tools hover `#ECEEEA` [B]. Merge: `.tool` as a modifier on `.btn.btn--icon.btn--ghost` (−8 declarations).

**M13.** [low] [low] `styles.css:216, 238, 319, 332, 353` – five descendant selectors for two heading sizes; `.dropzone h2` lacks the −0.2 px letter-spacing of the other 20 px titles [B]. Also `.switch input` ≡ `.option input`, two identical range rules (`:157, 416`), `.sizeform__dims` ≡ `.sizeform__paper` [S]. Merge with grouped selectors and element rules, no HTML change (−4 lines) [P].

**M14.** [low] [low] `index.html:142–167`, `styles.css:108–122` – each of 9 tools writes its name twice (`aria-label` and a `.tip` span); three pairs differ. `.tip` is `.tag--dark` with 4 px instead of 2 px padding and weight 500 instead of 600 [B]. Merge: `data-tip` plus `.tool::after { content: attr(data-tip) }` sharing the tag declarations (−9 spans).

**M15.** [low] [low] Wording [B, R]: "preview" names both the pane (`index.html:97`) and the animation (`:98`, "Close preview" `:114`); `app.js:194` prints `68.0 × 89.8 × 40.0` where every other number drops trailing zeros; "degrees" (`index.html:212`) vs "°" on the pattern; `view2d.js:66` says "1 parts on 1 pages" where the footer pluralises. Sentence case, "part" and "page" are consistent throughout.

For other reviewers: 61 px ×2 and 56 px ×3 are one measure each; `#btn-reunfold` icon stroke 1.28 vs 1.6; `#threshold` text 12 px vs 14 px in every other field.

## Dead code

- CSS matching nothing in markup or generated classes [S, B]: `.popover--confirm` (`:212`), `.popover__foot--end` (`:218`), `.dropzone .error` (`:321`).
- CSS without effect [B, R]: `.panel__foot .error` (`:436`); `.menu` (`:196`) cancelled by `.toolbar .menu` (`:214`); `.btn { text-decoration }` and `color` in three `.btn…:hover` rules (all 26 `.btn` are `<button>`); `.title-input { cursor: text }`; `.divider { padding; border }`.
- JS [S]: `dims()` (`state.js:117–121`), `m4.invertRigid` (`math.js:49–61`). Over-exported, internal use only: `FLAP`, `FLAT`, `dihedralDeg`, `letterFor`, `pageAt`, `toLocal` in `unfold.js`.
- Tokens: none unused (53 defined, all referenced) [S].
- Stale comments describing header menus and a single export dialog: `styles.css:195, 220, 336`, `index.html:316`, `app.js:2, 310`.

## Consistency table

| Component | Variants found | Recommended single definition |
|---|---|---|
| Text button | `.btn` 11, `--primary` 5, `--dark` 2; all 44 px, radius 8, 14 px [B] | keep |
| Icon button | ghost ×6, `.tool` ×9, bordered ×1, dark ×1; two hover greys [B] | `.tool` on top of the ghost icon button |
| Dialog | four identical: padding 24, gap 16, title 20/600, ✕ 44 px inset 24, Cancel left, confirm right; confirm dark ×2, primary ×2 [B] | keep |
| Initial focus | confirm dialogs: Cancel; Size and Export: the ✕; popover: first control [B] | `autofocus` target in Size and Export |
| Popover | padding 16, gap 12, title 16/600, Reset and Done spread, no ✕ [B] | keep as the small density |
| Surface | `.card .popover .modal .option .dropzone .toolbar .playbar` each restate background + radius 12 [S] | one grouped rule |
| Headings | 20 px ×3 selectors, 16 px ×2, `.section-title` [S] | two grouped rules + `.section-title` |
| Switch | 12 identical (44 px, gap 12, 18 px box) [B] | keep; add disabled |
| Hover | buttons, tools, links; none on switch, option, summary, field [B] | add to option and summary |
| Pressed | no `:active` style on any control [S, B] | one rule for `.btn`, `.tool` |
| Focus | one global ring; halo lost on `.github` and the pressed tool (own `box-shadow`) [B] | keep |

## Leave as is

- Flex utilities: `display: flex` ×46, centred row ×28 [S], but utilities move layout into about 30 class attributes and delete only about five rules; no test would catch a layout regression.
- SVG sprite: ✕ is written 6×, play 2×, each of the other 20 icons once [S]; a sprite adds indirection for single-use icons. Same-document `<use href="#id">` would work under the CSP.
- The four dialog heads (6 lines each): generating them saves about 12 lines and makes headings depend on script.
- Hot-loop geometry in `unfold.js` (bounding-box loops, edge normals ×4, point–segment distance ×2): helpers would allocate inside `mergePass`, which the tests time.
- One-liners `esc`/`xml`, `n`/`f`, `segs`/`path` in `view2d.js` and `export.js`: sharing needs an import between unrelated modules.
- Mesh validation in `mesh.js` and `export.js`: two trust levels, and tests match the messages by regex.

Scripts, outputs, screenshots and the prototype: the reviewer's scratch folder (`proto_patch.py`, `proto_patch2.py` hold the exact edits tried).
