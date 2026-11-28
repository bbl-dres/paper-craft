# Design review: responsive layout

Specialist report of 28 November 2026, one of five behind the [design review](2026-11-28-design-review.md). That document records what was done about each finding; the numbers here are the ones it uses (L1 to L14).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's scripts, screenshots and trial style sheets were throw-away and are not kept.

**Method.** Playwright/Chromium. Current app: 19 viewports × 12 states = 228 screenshots, each measured by script (page overflow both ways, element boxes against the viewport and clipping ancestors, input text width, overlaps, px of each stage in the first screen, tool-bar rows, dialog box against content), plus touch-swipe tests, rotate/resize without reload and a 66-character name. The proposal was then applied to the running app as an injected stylesheet and markup patch (repository untouched) and measured the same way at 15 viewports × 12 states = 180, no errors.

The screenshots named below (`shots/` for the app as it was, `proto/` for the proposal) and the trial files `proposal.css` and `proposal_dom.js` were in the reviewer's scratch folder.

**Not verified.** Desktop Chromium emulation only. `dvh`, `env(safe-area-inset-*)`, the on-screen keyboard and Safari's handling of `:has()` and `overflow: clip` are specified, not tested on a real phone. The three JS changes are specified, not written.

## Findings (current app)

**L1.** **[high] ≤960 px wide, Editor.** Panes stack at a fixed 560 px; the page is 1,712–1,866 px tall. Pattern visible in the first screen: 0 px at 320×568, 360×740, 844×390 and 640×360; 47 px at 390×844; 309 px at 768×1024. The header takes 251 px at 320 (5 rows), 199 px at 360–390, 117 px at 600–844; at 400 % zoom the first screen is header only. `0390x844_editor_view.png`, `zoom400_320x256_editor_view.png`. Fix: proposal.

**L2.** **[high] same sizes, touch.** `.stage { touch-action: none }` covers 49–90 % of the screen. A swipe starting on either stage scrolls the page 0 px (control swipe on the header: 135 px); the same holds on the `#dlg-size` and Import previews. `0390x844_trap-editor-at-2d.png`. Fix: the editor does not scroll as a page; previews at most 260 px high on phones.

**L3.** **[high] every size.** The pattern is fitted once: `fit()` in `js/view2d.js` clears `wantFit`, and the `ResizeObserver` refits only when it is set. Rotating a tablet to landscape leaves 505 px of pages in a 340 px stage (page 2 cut by 297 px). Hiding the panel at 1280 widens the stage from 468 to 628 px while the pages stay 420 px, left-aligned. `resize_tabletportrait_to_landscape.png`, `1280x720_editor-nopanel_view.png`. Fix: refit on resize until the user pans or zooms.

**L4.** **[high] phones, `#dlg-size`.** 1,106–1,304 px of content in a 534–898 px box; the 420 px preview fills the first view. "Apply" is out of view at all 8 viewports ≤844 px wide. Export also scrolls at 320×568 and 844×390. `0390x844_dlg-size_view.png`.

**L5.** **[high] 961–1365 px, panel open.** The 2D pane is 309–468 px; the tool bar needs 466 px and wraps to two rows (104 px, 18–25 % of the stage) with a stray separator; pages at 16–25 %. First single row at 1366. `x0961x700_editor_view.png`.

**L6.** **[medium] panes under 378 px** (≤360 px phones; 961–1099 px windows). Playback bar cut 9–35 px on each side, Play/Pause by up to 29 px. `1024x768_editor-playbar_view.png`. Fix: `.playbar { min-width: 0 }`.

**L7.** **[medium] Import, loaded.** Preview fixed at 420 px. Phones: "Unfold model" is 0 px in the first screen; header 95–147 px because the name appears twice. Desktop: the page is 818 px, so the button is cut at 1280×720 (19 px visible) and out of view at 1024×600. `0320x568_import-loaded_full.png`.

**L8.** **[medium] Import, empty, low screens.** Drop zone `min-height: 420px`: both buttons at y 453–497 on 844×390; the second is cut by the fold at 320×568. `0844x390land_import-empty_view.png`.

**L9.** **[medium] phones, pattern scale.** "Fit" lays all pages side by side: a page is 130×184 px (16 %) at 320 and 163×231 px (21 %) at 390. The selection widget is larger than the part, and the arrange menu covers the pattern it rearranges. `0390x844_editor-selected_view.png`, `0320x568_editor-arrange_view.png`.

**L10.** **[medium] long name.** Header grows to 117 px at 1024–1280 and 147 px at 768; at 390 and 320 the text is clipped with no ellipsis (needs 436 px, has 327 / 257). `longname_1280x720.png`.

**L11.** **[medium] `height: 100vh; min-height: 640px`.** 1024×600 scrolls 40 px. No `dvh`, `env(safe-area-inset-*)` or `viewport-fit` anywhere.

**L12.** **[low]** The page behind an open dialog scrolls (135 px by touch at 768×1024).

**L13.** **[low]** 360 px, panel hidden: the GitHub button covers 20 px of "Valley fold". `github_on_legend_360x740.png`.

**L14.** **[low] ≥1920.** Nothing breaks. The 50/50 split gives the reference model 788–1,108 px; at 2560 the pages use 716 of 1,276 px. Consider a 40/60 default from 1600 (untested).

## Layout proposal

Delete the 960 px block and append `proposal.css` (121 lines, measured as written).

| Width | Editor | Side panel |
|---|---|---|
| ≥1366 | unchanged (same numbers as today at 1440 and 2560) | in flow |
| 1024–1365 | 3D, divider, 2D | lies over the 2D pane: `.panel { position: absolute; inset: 0 0 0 auto }`, closed at start |
| 700–1023, ≥500 high | 3D above 2D: `.editor { flex-direction: column }`, `.pane--3d { flex: 0 0 38% }`; the 3D pane is a grid so its switches and "Play unfolding" share a row | same |
| compact: <700, or <1024 and <500 high | one pane at a time | bottom sheet below 700 (`position: fixed; inset: auto 0 0; max-height: min(60dvh, 440px)`); right drawer on a phone held sideways |

Decisions for compact:
- **Switch, not stacked panes.** A radio group `.viewswitch` (Pattern, 3D model) in the header, pattern first: `body:has(#view-3d:checked) .pane--2d { visibility: hidden }`. Both panes share one grid cell, so neither canvas changes size. No JS.
- **Header.** Name plus four 44 px icon buttons opening the same dialogs (labels in `.btn__label`, visually hidden below 1024). The switch sits on a second row below 700 and in the same row on a phone held sideways.
- **Tool bar.** Docked to the bottom edge, seven equal slots, the two tools that do nothing yet hidden; no wrapping, no scrolling.
- **Sheets.** The arrange menu and all four dialogs open from the bottom edge with their buttons sticky.
- **Legend and GitHub.** Legend is a 30 px strip, hidden under 500 px high. GitHub is hidden in the editor below 1366 and in flow on Import.
- **All sizes.** `100dvh`, `viewport-fit=cover` with `env()` padding, `.title-input { min-width: 0; text-overflow: ellipsis }`, `html:has(dialog[open]) { overflow: hidden }`.

JS, not written: refit until the user pans or zooms; panel closed at start below 1366; in portrait compact fit one page and derive `padBottom` (now 104) from the tool bar's height.

Measured, today → proposal:

| Viewport | Change |
|---|---|
| 320×568 | header 251 → 101 px; pattern area 0 → 385 px; `#dlg-size` content 1,304 → 842 px with "Apply" in view |
| 390×844 | page 1,795 → 844 px (no scroll); pattern area 47 → 661 px; `#dlg-size` fits (831 px) |
| 844×390 | header 117 → 53 px; pattern area 0 → 285 px |
| 768×1024 | page 1,712 → 1,024 px; header one row |
| 1024×768 | 2D pane 340 → 500 px; tool bar one row; pages 18 → 27 % |
| 1280×720 | 2D pane 468 → 628 px; pages 25 → 35 % |

Where the proposal is weak:
- **1024–1365.** The open panel covers page 2 and half the tool bar (`proto_1280x720_editor-panel.png`). I first set this breakpoint at 1280 and the tool bar still wrapped at 1280×720, hence 1366. An alternative, calculated only: without the two idle tools the bar is about 370 px and the panel could stay in flow from about 1150.
- **400 % zoom.** A fixed shell left 103 px of pattern and 55 px of model, so compact carries `.editor { min-height: 300px }` and the page scrolls there (401 px at 320×256 and 640×360).
- **320×568.** The sheet shows 3 of 5 switches and leaves about 125 px of pattern; the name truncates to "Hall with to…".
- **Import on low screens is not fixed.** At 844×390 the buttons stay below the fold and "Unfold model" is out of view, because those rules sit in the below-700 block. Moving them to all widths is untested.
- **Portrait phones.** Pages stay at 16–23 % until the JS fit change.

## Checked and sound
- No horizontal page scroll in any of the 228 states, including 320 px and 400 % zoom; no dialog wider than the screen.
- No clipped text with the default name.
- Every dialog's buttons can be reached by scrolling inside it; the two confirm dialogs fit everywhere except 400 % zoom.
- 1366–2560: one-row header and tool bar; dialogs keep 420/480/960 px and the Import column 960 px, nothing stretched.
- The 3D canvas redraws on resize; only the pattern does not.
- The GitHub button is clear of legend text and the tool bar at the other eight sizes tested.
