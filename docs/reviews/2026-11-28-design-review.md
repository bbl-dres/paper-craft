# Design review

Review of the Paper Craft prototype by a design and UX lead, 28 November 2026. It followed the [code review](2026-11-28-code-review.md).

**Scope.** The look and the handling of the app: `css/tokens.css`, `css/styles.css`, `index.html`, and the parts of the scripts that decide what the user sees and how the pointer behaves. Five topics: tokens instead of hard-coded styles, colour and contrast, layout on every screen size, touch, and merging similar code.

**Result.** 70 findings: 17 high, 33 medium, 20 low. 64 are fixed, 5 are fixed in part, 1 is open. The three that matter most:

- **Phones.** The app was built for a 1440 px desktop. On a 390 px phone the header took 199 px and 47 px of the pattern showed in the first screen; zooming in by touch was impossible. The editor now fills the screen without scrolling, the pattern has 713 px, and every task can be done with fingers.
- **Tokens.** About forty spacing and size values in the style sheet were off the scale or repeated a sum of tokens. None is left. The style sheet contains no colour value.
- **Contrast.** Two colour tokens were darkened, and two faults came out that no token could show: the dark outline of the selected part in 3D was never drawn, and the 3D canvases had no visible focus ring.

The open points and what is yours to decide are in [section 5](#5-open-points).

**Since then.** Three simplifications were asked for after this review and are built: the "More options" section of the side panel is replaced by a settings button beside the switch it belongs to, which opens a dialog; the arrange settings moved from a menu at the tool bar into the side panel; and the "Selected part" section of the side panel is removed. This touches three statements below. The popover of finding M3 and the "arrange menu" of section 3.1 no longer exist: dialogs are the only kind of menu. In the deferred point "the arrange sheet covers the pattern on a phone" (L9) it is now the side panel that lies over the lower part of the pattern while the gap is set. And P7 loses a part of its fix: the two buttons that turned a part by 45° went with "Selected part", so a finger turns a part by dragging its handle only. The counts in this document are as they stood when the review ended.

A [text review](2026-11-28-text-review.md) followed. It changed names that this document uses ("Edge IDs" is "Edge numbers", "Save paper" is "Pack parts closely" and is on from the start, "Colours" is "Part colours" and sits in the side panel with "Part names"), moved the gap between parts into a dialog, and replaced the tooltips made by the style sheet with one tooltip placed by script. The names of the tools on a touch screen (P9) are still open. The browser run now has 206 checks.

## 1. Method

Each topic went to its own reviewer, who worked alone, could read but not change the repository, and measured in a real browser (Chromium, driven by Playwright) wherever a number could be had. Their reports are stored as they were delivered:

| Topic | Report | Findings |
|---|---|---|
| Tokens and hard-coded styles | [2026-11-28-design-review-tokens.md](2026-11-28-design-review-tokens.md) | T1 to T14 |
| Colour and contrast | [2026-11-28-design-review-contrast.md](2026-11-28-design-review-contrast.md) | C1 to C13 |
| Layout on every screen size | [2026-11-28-design-review-layout.md](2026-11-28-design-review-layout.md) | L1 to L14 |
| Touch and mobile interaction | [2026-11-28-design-review-touch.md](2026-11-28-design-review-touch.md) | P1 to P14 |
| Reuse, complexity and consistency | [2026-11-28-design-review-reuse.md](2026-11-28-design-review-reuse.md) | M1 to M15 |

What they did, in short: an inventory of all 770 declarations of the style sheet and a patch test that compares every element box before and after; contrast computed from the tokens and sampled from the pixels of screenshots, with colour-vision loss simulated; 228 screenshots at 19 screen sizes, each measured by script; real touch input (taps, drags, pinches) with the result checked in the app's state; and a search for duplicated code whose merges were tried on a copy with both test suites run.

As lead I decided what to do about each finding, made the changes, and added a check for each behaviour to the browser tests. Where I chose differently from a reviewer's proposal, section 3 says so.

| Topic | High | Medium | Low | Fixed | In part | Open |
|---|---|---|---|---|---|---|
| Tokens | 2 | 6 | 6 | 14 | 0 | 0 |
| Contrast | 3 | 5 | 5 | 11 | 2 | 0 |
| Layout | 5 | 6 | 3 | 12 | 1 | 1 |
| Touch | 5 | 6 | 3 | 12 | 2 | 0 |
| Reuse | 2 | 10 | 3 | 15 | 0 | 0 |
| **Total** | **17** | **33** | **20** | **64** | **5** | **1** |

For reuse the reviewer ranked by value, not by severity; the three columns hold high, medium and low value.

## 2. Findings and what was done

Each row gives the finding in one line. The full text, with the measurements, is in the topic's report.

### 2.1 Tokens and hard-coded styles

| | Severity | Finding | Done |
|---|---|---|---|
| T1 | high | A rule for paragraphs in dialogs outranked `.error` and `.hint`: errors in the size dialog and the export warning showed in grey. | Fixed. The rule no longer counts for more than the utilities; two patches that had worked around it elsewhere are gone. |
| T2 | high | Bar measures were bare numbers off the scale: 6 px six times, 56 px three times, 61 px twice, a header of 65 px. | Fixed. `--bar-pad`, and `--bar-h` and `--strip-h` as sums of tokens. The header uses `--strip-h` like the strips under the panes, so it is 61 px, 4 px lower than before. |
| T3 | medium | Gaps of 10 px and 2 px off the scale. | Fixed. Each is the nearest step now; nothing moves by more than 2 px. |
| T4 | medium | Numbers that were sums of tokens (30, 76, 32, 48 px; 18 px four times; 960 px twice), and a width computed in JavaScript from the style sheet's padding. | Fixed. Written as sums; `--check` and `--content-w` added; the script hands over the number of characters and the style sheet does the sum. |
| T5 | medium | Literals in declarations that never applied. | Fixed. Deleted, not turned into tokens. |
| T6 | medium | The focus ring existed three times with two geometries. | Fixed. The ring around a part of the pattern sits as close as on every control. |
| T7 | medium | "1.6 px icon stroke" did not hold: three icons drew 1.28, 1.92 and 2 px. | Fixed. `--icon-stroke: 1.6px` with a stroke that does not scale; every icon measures 1.6 px. Icons are 16 px beside text and 20 px alone; the GitHub mark is the one exception. |
| T8 | medium | Heading styles repeated and drifting apart. | Fixed. One rule for each of the three sizes. |
| T9 | low | The legend drew its lines thicker than the lines it explains. | Fixed. The legend uses the classes of the pattern's lines. |
| T10 | low | Token names and comments that no longer fitted their use. | Fixed. `--c-action-hover` is `--c-action-strong`, `--sh-page-colour` is `--c-page-shadow`; comments say what each token is used for. |
| T11 | low | The breakpoint existed only as a number. | Fixed. The breakpoints are listed in a comment in `tokens.css`, with where each is repeated. |
| T12 | low | Visual constants hidden in the scripts. | Fixed. They are named at the top of `view2d.js` and `view3d.js`; the size of page numbers is one constant for screen and files. |
| T13 | low | Near-duplicate strokes in what is drawn over the pattern: 1.8, 2 and 2.5 px lines, 5 and 6 px halos. | Fixed. Three strokes: 2 px lines, 6 px halos, 5 px highlights. |
| T14 | low | The token table in the implementation plan disagreed with `tokens.css`. | Fixed. The plan describes the groups and the rules and points to the file. |

What stays a number, by rule: borders and strokes (1 px, and 2 px for a state), breakpoints, and measures that belong to one place, such as the width of a dialog. Of the 104 pixel values in the style sheet now, 49 are such lines, 17 are breakpoints and 38 are one-place measures.

### 2.2 Colour and contrast

| | Severity | Finding | Done |
|---|---|---|---|
| C1 | high | In "Colours" mode the fold lines and cut edges reached 1.5 to 2.9:1 on the colours of the parts. | Fixed. In this mode both are drawn in the text colour: 3.7:1 at worst, on the darkest face of a darker part. |
| C2 | high | The dark outline of the selected part in 3D was never drawn: it repeats lines at the same depth and failed the depth test. Selection showed as a tint of 1.55:1 only. | Fixed. A line at equal depth now replaces the one below. The outline measures 7 to 10:1. |
| C3 | high | No visible focus on the three 3D canvases: the ring was cut off by its container. | Fixed. The ring lies inside the edge, as on the divider. |
| C4 | medium | The same fault as T1, seen from here. | Fixed with T1. |
| C5 | medium | Fold lines on the model fell to 2.0:1 on the faces of a selected part, and as thin lines to 2.6 on plain ones. | Fixed. `--c-model-line` is `#3A4046`: 3.4:1 or more everywhere. |
| C6 | medium | The edge of controls was 2.87:1 on the pane, 2.85 on the tint, 2.72 on a flap. | Fixed. `--c-border` is `#7C838B`: 3.11:1 or more on every surface. A test computes this. |
| C7 | medium | Colour meaning: orange marked hover, and blue marked things that do nothing. | Fixed. The highlight of the Edges tool is blue; what only informs is dark; edge numbers are dark; the "Prototype" tag is plain. Cut edges on the model stay blue, as the design study has them, and `tokens.css` records that second meaning. |
| C8 | medium | The edge of a page was a hairline of 1.13:1. | Fixed. It uses the control border: 3.3:1 against the pane. |
| C9 | low | Guide lines at 2.1 to 2.6:1. | Fixed. They use the hint colour: 5.1:1 or more. |
| C10 | low | Mountain and valley folds differ by dash pattern only, and weakly. | Fixed. The valley pattern is 8 3 2 3: a long and a short mark, clearly apart. |
| C11 | low | The colours of the parts rely on hue. | In part. Every other part is a little darker. Outlines and part names carry the rest. |
| C12 | low | Native controls: the empty slider track at 1.15:1, a switched-off checkbox nearly invisible. | In part. A switched-off switch has a muted label and no pointer cursor. The slider track is left as the browser draws it (section 5). |
| C13 | low | Fold angles in the hint colour at 7 px. | Fixed. They use the darker text colour. |

Text was sound before and is now: every text pair in 20 states reaches 5.18:1 or more.

### 2.3 Layout on every screen size

| | Severity | Finding | Done |
|---|---|---|---|
| L1 | high | Up to 960 px the panes stacked at a fixed 560 px each and the page grew to 1,700 to 1,900 px. The pattern had 0 to 47 px of the first screen on phones; the header took up to five rows. | Fixed. Four arrangements by screen size (section 3.1). |
| L2 | high | The panes swallow touch gestures, and they covered 49 to 90 % of a scrolling page: the page could not be scrolled by touch. | Fixed. The editor does not scroll as a page at any size. Previews beside a form let a finger scroll across them. |
| L3 | high | The pattern was fitted once. Turning a tablet left the pages cut off. | Fixed. It is fitted again when the window changes size, until the user zooms or pans. |
| L4 | high | On phones the "Size and paper" dialog had 1,100 to 1,300 px of content; "Apply" was out of view. | Fixed. Dialogs come up from the bottom edge as sheets with their buttons kept in view; the preview takes its height from the screen. |
| L5 | high | Between 961 and 1365 px the tool bar wrapped to two rows. | Fixed. In a pane narrower than 500 px the bar leaves out the two tools that do nothing yet. |
| L6 | medium | The playback bar was cut off in panes under 378 px. | Fixed. |
| L7 | medium | Import with a model loaded: "Unfold model" below the first screen, also at 1280 × 720. | Fixed. The preview takes its height from the screen; on a phone the button stays in view. |
| L8 | medium | Import, empty, on a low screen: the buttons of the drop zone below the first screen. | Fixed. The drop zone takes its height from the screen. |
| L9 | medium | On phones "fit" showed all pages side by side at 16 to 21 %. | In part. A narrow pane fits one page: 43 % on a 390 px phone. The arrange sheet still covers the lower half of the pattern it arranges. |
| L10 | medium | A long project name made the header grow, or was cut without an ellipsis. | Fixed. The name shrinks and ends in an ellipsis. |
| L11 | medium | `100vh` with a least height of 640 px; no `dvh`, no safe areas. | Fixed. |
| L12 | low | The page behind an open dialog scrolled. | Fixed. |
| L13 | low | At 360 px the GitHub button covered part of the legend. | Fixed. Below 1120 px the button is not shown in the editor; it stays on the Import screen. |
| L14 | low | On very wide screens the 3D model gets as much room as the pattern. | Open. A different split from 1600 px was suggested and not tried (section 5). |

Measured before and after:

| Screen | Before | After |
|---|---|---|
| 320 × 568 | header 251 px, pattern 0 px in the first screen | header 101 px, pattern 437 px |
| 390 × 844 | header 199 px, pattern 47 px, page 1,795 px high | header 101 px, pattern 713 px, no scrolling |
| 844 × 390 | header 117 px, pattern 0 px | header 53 px, pattern 337 px |
| 768 × 1024 | page 1,712 px high, pattern 309 px in the first screen | no scrolling; model 267 px, pattern 498 px |
| 1024 × 768 | pattern pane 340 px wide, tool bar in two rows | 500 px wide, one row |
| 1280 × 720 | tool bar in two rows, 104 px | one row, 56 px, side panel in place |

### 2.4 Touch and mobile interaction

| | Severity | Finding | Done |
|---|---|---|---|
| P1 | high | No way to zoom in by touch: a pinch did nothing. | Fixed. Two fingers zoom about the point between them and move the view. Plus and minus buttons appear where a screen is touched. |
| P2 | high | The scroll trap of L2. | Fixed with L2. |
| P3 | high | The Edges tool acted at once on a tap, within 7 px: of 60 taps near a short fold, 23 hit the intended edge. | Fixed. A first tap marks the edge, within 20 px, and shows a button, "Split here" or "Join these edges". The button does it; a tap elsewhere takes the offer back. |
| P4 | high | Touching a part edited it: a pinch or a pan that began on a part moved it. | Fixed. A tap selects when the finger is lifted; only the selected part is dragged; a second finger drops a move in progress. |
| P5 | high | A pinch on the 3D model spun it. | Fixed. One finger turns, two zoom. |
| P6 | medium | A tap had to stay within 3 px in 2D and 5 px of path in 3D. | Fixed. 3 px for a mouse, 6 for a pen, 10 for a finger, measured from where the press began, the same in both panes. |
| P7 | medium | The rotate handle was 15 px; free rotation needed Shift; a 45° turn needed the R key. | In part. For a finger the ring and the handle take a press over a band of 36 and 44 px; a finger turns freely and catches within 7° of each 45° step; two buttons in the side panel turn by 45°. There are no buttons to nudge a part. |
| P8 | medium | Functions without a touch route. | In part. Free rotation and zoom have one now. Still without: nudging by 1 mm, zoom buttons in the 3D pane, and the Select tool's hint of which edges belong together. |
| P9 | medium | Hover styles stuck after a tap. | Fixed. Hover styles apply only where a pointer can hover; every button shows a pressed state. |
| P10 | medium | With a mouse, a dialog closed when a drag that began in a field ended beside the dialog; the draft was lost. | Fixed. A dialog closes on a click beside it only if the press began there too. |
| P11 | medium | Fields had 14 px type, at which iOS zooms the page on focus. | Fixed. 16 px where a finger is the main pointer; the keyboard offers "done"; a field selects its content when entered. |
| P12 | low | Pulling the page down could reload it and lose the pattern. | Fixed. |
| P13 | low | After a pan, the next tap on a button was sometimes lost. Not explained by the reviewer. | Fixed. The cause: to the browser a finger that drags the view is a flick, and it spends the next tap on stopping the flick. The panes now take such touches away from the browser. With the test that showed it failing every time, it passes. |
| P14 | low | Wording: "Click a part…". | Fixed. "Select a part…"; the descriptions of the canvases name pinch and tap. |

### 2.5 Reuse, complexity and consistency

| | Value | Finding | Done |
|---|---|---|---|
| M1 | high | The same fault as T1. | Fixed with T1. |
| M2 | high | Five different looks for "switched off"; a disabled button showed a "wait" cursor. | Fixed. Switched off is muted and not clickable, everywhere; busy is its own state. |
| M3 | medium | The popover code was still shaped for several header menus that had become dialogs. | Fixed. One rule and one function for the one popover. |
| M4 | medium | The size of the sheet computed three ways. | Fixed. `sheetSize()` in `unfold.js`. |
| M5 | medium | "A part as triangles" and "grow a grid by the gap" each written twice. | Fixed. One function each. |
| M6 | medium | The layout of a part's letter and name written twice, for screen and for files. | Fixed. `partLabels()` in `unfold.js`. |
| M7 | medium | Size limits, the threshold range and the list of view switches were constants in one file and numbers in another. | Fixed. Defined once in `unfold.js`, beside the arrange defaults. |
| M8 | medium | The middle of a part computed twice; private copies of two text helpers. | Fixed. |
| M9 | medium | Undo and redo were twins. | Fixed. One function for a step in either direction. |
| M10 | medium | "Set a text, hide the place if it is empty" seven times. | Fixed. One function. |
| M11 | medium | Three pointer-drag implementations with different rules. | Fixed in place, as advised: the rules are one constant used by both panes, and the divider takes one pointer at a time. No shared drag module, which would have needed a tenth file for about twelve lines. |
| M12 | medium | `.tool` restated half of `.btn`; two different hover greys. | Fixed. One base rule for both, one hover grey. |
| M13 | low | Five selectors for two heading sizes; identical rules for checkboxes, ranges and two grids. | Fixed. Grouped. |
| M14 | low | Each tool wrote its name twice, as label and as tooltip; three pairs differed. | Fixed. The tooltip is the label, shown by the style sheet. |
| M15 | low | Wording: "preview" named both the 3D pane and the animation; numbers with trailing zeros; "1 parts on 1 pages". | Fixed. The pane is "3D model"; numbers and plurals follow one rule. |

Dead code removed: the style rules that matched nothing or changed nothing, the functions `dims()` and `invertRigid()`, and comments that described the header menus.

Left as it is, with the reviewer's reasons: flex utility classes (they would move layout into thirty class attributes to delete five rules), an icon sprite (only two icons are used more than once), generated dialog heads (twelve lines saved, headings dependent on script), and helpers inside the hot loops of the unfolder (they would allocate memory inside loops that the tests time).

## 3. Decisions

### 3.1 Four arrangements of the editor

| Arrangement | When | What it looks like |
|---|---|---|
| Wide | 1120 px and wider | 3D pane, divider, 2D pane, side panel, side by side. |
| Medium | below 1120 px | The side panel lies over the panes. It starts closed, and closes on its X, on Esc, or on a press beside it. |
| Upright | below 800 px, or an upright screen below 1120 px | The 3D pane above the 2D pane. |
| Compact | below 700 px, or a phone on its side | One pane at a time, chosen with a switch in the header. The tool bar sits at the bottom edge. The side panel, the arrange menu and all dialogs come up from the bottom edge. |

Below 1024 px the buttons of the header show icons only and open the same dialogs; their labels stay for screen readers.

### 3.2 Where I chose differently from the reviewers

| Proposal | What was built | Why |
|---|---|---|
| The side panel lies over the panes below 1366 px, so that the tool bar keeps one row. | It does so below 1120 px. The tool bar keeps one row because it leaves out the two idle tools when its pane is narrow. | At 1280 × 720, a common laptop size, the panel would have started closed and, opened, covered half the tool bar. The reviewer named this weakness and this way out. |
| The 3D pane above the 2D pane below 1024 px. | Above each other on an upright screen below 1120 px; side by side on one held sideways, from 800 px. | A tablet held sideways has room for both panes at full height, and the pages of the pattern are upright. |
| Minus and plus buttons beside the zoom button, always. | A pair of buttons at the side of the pane, shown where a screen is touched. | With a mouse there is the wheel, and at the usual split the tool bar has no room for two more buttons. |
| A bar for the selected part with turn, free turn, nudge and deselect. | Two turn buttons in the side panel; a finger turns freely by the handle. | Enough to turn a part without dragging. Nudging by buttons waits (section 5). |
| A styled slider track. | The browser's own. | Styling a range input needs a set of rules per browser engine and loses the filled part of the track in two of them. |

### 3.3 Browsers

The style sheet uses `:has()`, container queries and `dvh`. That means Chrome and Edge 108, Safari 16 and Firefox 121, or newer: every browser released since the end of 2023.

## 4. Verification

**Tests.** `node --test` runs 55 tests, unchanged in number: the merges did not alter what the geometry does. `node tests/browser/run.mjs` now runs 171 checks, 43 of them new: eight window sizes from 1280 × 720 to 320 × 568 without scrolling in either direction; the side panel beside and over the panes; refitting on resize; the colour of an error in a dialog; the drag that must not close a dialog; the contrast of the control border computed from the tokens; and a phone driven by touch through pinch, pan, tap, drag, the Edges tool with its button, the side panel, the 3D pane and a dialog. All pass, and the browser console stays clean.

**Layout.** A script opened 11 screen sizes in 11 states each and measured every one: 121 states, none with sideways scrolling, a control outside the window, two controls overlapping or a dialog larger than the screen. The "before" numbers in section 2.3 are the layout reviewer's, from 228 screenshots of the app as it was.

**Looked at.** Screenshots of every state at phone, tablet and desktop size, and of the 3D pane with a selected part and in "Colours" mode.

**Not verified.** Everything ran in Chromium, with a phone emulated. No real phone or tablet was used, and neither Safari nor Firefox. The handling of safe areas, of `dvh` and of the on-screen keyboard on iOS is built to the specification and untested. No screen reader was run.

## 5. Open points

**For you to decide**

1. **Test on real devices.** The phone layout and the touch gestures are verified in emulation only. An iPhone and an Android phone, each for ten minutes, would settle the points under "Not verified". I recommend this before the app is made public.
2. **The font.** Still open from the code review: Inter comes from Google Fonts. On a phone on a slow network the system font shows first and the page then changes typeface. Hosting the font files removes both that and the request to Google.
3. **A dark theme.** Not asked for and not built. Because the style sheet now holds no colour value, a dark theme is a second set of values in `tokens.css` plus a check of the contrast pairs.

**Deferred, with the reason**

| Point | Why it waits |
|---|---|
| Names of the tools on a touch screen (P9) | The tools show icons only, and a finger cannot hover. A line of text that names the active tool would help; it needs a place in the compact layout. |
| Buttons to nudge a part (P7, P8) | Dragging works by touch. Nudging by 1 mm is fine work that few will do on a phone. |
| Zoom buttons in the 3D pane (P8) | The model is fitted to its pane; a pinch zooms it. |
| The Select tool's hint of which edges belong together, by touch (P8) | It is a hover hint. The Edges tool shows the same when an edge is tapped. |
| The arrange sheet covers the pattern on a phone (L9) | The effect of the gap slider shows only when the sheet is closed. A slimmer sheet needs a redesign of its content. |
| The split on very wide screens (L14) | A suggestion that nobody has tried. The divider is there for it. |
| The slider track (C12) | See 3.2. |
| Part colours for eyes that tell few hues apart (C11) | Lightness now alternates. A palette built for this purpose would be the full answer. |

**From the code review**

Two points that the code review handed to this one are done: buttons and larger handles for turning a part (A11, in part: no nudge buttons), and the pixel values of the style sheet (A15). One is still open: tooltips cannot be hovered or dismissed (A12); on a touch screen they do not appear at all, which is the first point of the table above.
