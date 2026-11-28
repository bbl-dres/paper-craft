# Code review

Review of the Paper Craft prototype, 28 November 2026.

**Scope.** Everything the app ships: `index.html`, `css/tokens.css`, `css/styles.css` and the JavaScript modules in `js/`, as they were after the prototype was implemented from the [implementation plan](../implementation-plan.md).

**Result.** 62 findings: 7 high, 27 medium, 28 low. 52 are fixed, 8 are fixed in part, 2 are open. Nothing found allows a file to run script in the page. The open points and the decisions that are yours to make are in [section 4](#4-open-points).

**Since then.** A [design review](2026-11-28-design-review.md) followed this one. It replaced the layout for small screens (A8), added touch handling, and closed two points that are listed as open here: A15, and A11 in part. A [text review](2026-11-28-text-review.md) followed in turn: it renamed several controls (for example "Edge IDs" to "Edge numbers"), replaced the tooltips of A12 with one tooltip that also shows on keyboard focus and that Esc hides (it still goes when the pointer leaves the control), and switched close packing on from the start. The counts in this document are as they stood when the code review ended.

## 1. Method

The code was split into five topics. Each went to its own reviewer, who worked alone, could read but not change the repository, and had to back findings with a run or a calculation where that was possible. Their reports are stored as they were delivered:

| Topic | Report | Findings |
|---|---|---|
| Geometry core: reading files, unfolding, flaps, arranging | [2026-11-28-code-review-geometry.md](2026-11-28-code-review-geometry.md) | G1 to G11 |
| Security and input handling | [2026-11-28-code-review-security.md](2026-11-28-code-review-security.md) | S1 to S10 |
| UI state and interaction | [2026-11-28-code-review-ui.md](2026-11-28-code-review-ui.md) | U1 to U13 |
| Accessibility, HTML and CSS | [2026-11-28-code-review-accessibility.md](2026-11-28-code-review-accessibility.md) | A1 to A15 |
| Export file formats | [2026-11-28-code-review-export.md](2026-11-28-code-review-export.md) | E1 to E13 |

As lead I reproduced each finding before acting on it, decided what to do, made the change, and wrote a test that fails without it. I also ran the app in a real browser for the first time under test, which turned up the points in [section 3](#3-found-outside-the-five-reports).

Severity is the reviewers' own: **high** means wrong output without a warning, lost work, or a feature that cannot be used at all by some users; **medium** means a wrong result or a freeze in a situation a normal user can reach; **low** means an edge case or a matter of robustness.

| Topic | High | Medium | Low | Fixed | In part | Open |
|---|---|---|---|---|---|---|
| Geometry | 1 | 5 | 5 | 10 | 1 | 0 |
| Security | 0 | 4 | 6 | 8 | 1 | 1 |
| UI | 2 | 4 | 7 | 13 | 0 | 0 |
| Accessibility | 3 | 8 | 4 | 11 | 3 | 1 |
| Export | 1 | 6 | 6 | 10 | 3 | 0 |
| **Total** | **7** | **27** | **28** | **52** | **8** | **2** |

## 2. Findings and what was done

Each row gives the finding in one line. The full text, with the scenario that shows it, is in the topic's report.

### 2.1 Geometry

| | Severity | Finding | Done |
|---|---|---|---|
| G1 | high | Polygons were cut into triangles as a fan from the first corner, so a face with an inward corner got the wrong surface, without a message. | Fixed. Polygons are cut by ear clipping in their own plane. |
| G2 | medium | Unfolding took 7 to 16 s on some shapes of 5,000 triangles, on the main thread. | Fixed. A grid per piece for the overlap test, outlines built only when needed, a sampled fit test, and a time budget of 1.5 s for the merging. The slow shapes now take 0.4 to 2.7 s (table in section 5). |
| G3 | medium | Which side counts as the outside depended on where the model sat in the file. An open box could come out inside out. | Fixed. Closed pieces use the volume about their own centre; open pieces keep the winding that most of their faces have in the file. |
| G4 | medium | Changing the proportions in the editor kept the old cuts, so faces could overlap inside a part. | Fixed. New proportions unfold the model anew. A new size or paper only arranges again. |
| G5 | medium | A saved pattern could open with more cuts than it was saved with, because two places used different tolerances. | Fixed. One tolerance (0.5 mm) for a fold that closes a ring of faces, used when unfolding, deriving and repairing. |
| G6 | medium | A part larger than a page spilled onto pages that other parts used. A part turned by hand was not turned back when it only fitted that way. | Fixed. An oversized part gets a block of pages to itself, and "Arrange" tries a quarter turn before giving up. |
| G7 | low | A join was allowed across the seam of a one-sided surface (Möbius strip), which laid faces out mirrored. | Fixed. Such an edge cannot be joined, by the same test the unfolder uses. |
| G8 | low | The fit test walked two outlines as one and missed directions. | Fixed. Each outline is tested on its own. |
| G9 | low | A point that no face uses could spoil the welding of all others; near points on two sides of a cell border stayed apart. | Fixed. Tolerances come from the points in use, and welding looks into neighbouring cells. |
| G10 | low | Faces written twice and T-junctions were not cleaned up. | In part. Duplicate faces are dropped, and the case of a polygon that starts at a corner on a straight side is solved by G1. Other T-junctions are left as they are: the edge stays a cut. |
| G11 | low | A flap could reach across the corner of the face it is glued behind. | Fixed. The flap's lean is also limited by the corner angles of the face it meets. |

The reviewer also noted that a binary STL with a coordinate that is not a number was accepted. That is fixed with S8.

### 2.2 Security and input handling

| | Severity | Finding | Done |
|---|---|---|---|
| S1 | medium | A project file could place a part so far away that the page count became unbounded and the tab froze. | Fixed. Placements are clamped on opening, and the page count is capped at 400. |
| S2 | medium | Many group names made reading an OBJ file quadratic: under 4 MB froze the tab for minutes. | Fixed. Names are looked up in a map, and at most 1,000 groups are kept. |
| S3 | medium | The triangle limit was checked after the whole file had been read and indexed, so a large file froze or crashed the tab instead of getting the message. | Fixed. Files over 25 MB are refused before reading, a binary STL from the count in its header, and text formats at triangle 5,001. Reading still runs on the main thread (section 4). |
| S4 | medium | A file dropped on the editor, or a click on the GitHub button, navigated away and lost the pattern without a question. | Fixed. Drops are handled or blocked on the whole window, the browser asks before leaving while there are unsaved changes, and the link opens in a new tab. |
| S5 | low | Google Fonts was loaded, and there was no Content-Security-Policy. | In part. The policy is in place: own scripts and styles only, no connections, the font as the single outside source. Hosting the font ourselves is open (section 4). |
| S6 | low | `"paper": "constructor"` in a project file passed the check and gave a page without a size. | Fixed. Paper keys are parsed, not looked up. |
| S7 | low | Names from files had no limit on length or characters: a 200,000-character name broke the 2D pane, a control character made the SVG unreadable. | Fixed. One clean-up function for all names from files: control and direction characters removed, cut to 80 characters between characters. |
| S8 | low | Numbers that are none, and absurd sizes, passed into the exports. | Fixed. Such coordinates are refused, an empty mesh is refused, and the finished size must lie between 1 mm and 3 m. |
| S9 | low | A crafted model within the limit could make every unfold take 8 s. | Fixed with G2, through the time budget. |
| S10 | low | If GitHub Pages serves the repository root, the design-study pages go live on the app's address and load scripts from a CDN there. | Open: a deployment decision (section 4). |

Checked and found safe by the reviewer: every place where text from a file reaches the page, the escaping in SVG, PDF and DXF, file names, prototype pollution, and the absence of any network or storage call.

### 2.3 UI state and interaction

| | Severity | Finding | Done |
|---|---|---|---|
| U1 | high | The "Size and paper" menu closed after one keystroke, with the model resized to that one digit and the undo history gone. | Fixed, and later replaced: the button now opens a dialog that works on a draft and changes the pattern only on "Apply". |
| U2 | high | Dropping a file on the editor or reloading lost the pattern without a question. | Fixed with S4. |
| U3 | medium | Setting the size to the value it already had cleared the history and re-arranged every part. | Fixed. A change that changes nothing does nothing. |
| U4 | medium | Every key repeat was one undo step, so holding an arrow key pushed real edits out of the history. | Fixed. A run of nudges or turns on one part is one step, and a move to the same place is none. |
| U5 | medium | The Edges tool acted on the edge under the pointer at its last move, so a tap with touch or pen did nothing, nor did a second click without moving. | Fixed. The edge is looked up at the click and again after each redraw. |
| U6 | medium | Zooming during a drag made the part jump away from the pointer. | Fixed. The grab point is kept in sheet millimetres. |
| U7 | low | A second finger, or an undo, during a drag left the drawing and the store out of step. | Fixed. A gesture belongs to one pointer and ends when the pattern changes under it. |
| U8 | low | Middle and right mouse buttons counted as clicks. | Fixed. |
| U9 | low | Shortcuts were dead while a checkbox had the focus. | Fixed. Only text fields and the slider keep their keys. |
| U10 | low | Entries such as "", "0" or "abc" stayed in the field while the old size stayed in force; huge sizes froze the tab. | Fixed. The size is limited, an entry that is refused is marked with a message, and the field is rewritten when it is left. |
| U11 | low | After a pause in another tab the unfolding animation had jumped to its end. | Fixed. The time step is capped at 100 ms. |
| U12 | low | A slow file that finished reading late replaced whatever had been opened in the meantime. | Fixed. The latest request wins, and a file that fails leaves the open model alone. |
| U13 | low | After the browser took the graphics context away the 3D pane stayed blank until a reload. | Fixed. The view rebuilds itself when the context returns. |

### 2.4 Accessibility, HTML and CSS

| | Severity | Finding | Done |
|---|---|---|---|
| A1 | high | Join and split, pan and zoom in 2D, turning the model and deselecting worked with a pointer only. | In part. Keyboard: plus, minus and 0 zoom the pattern, arrow keys pan it or nudge the selected part, arrow keys turn the model, Esc deselects. Join and split by keyboard are open (section 4). |
| A2 | high | The focus fell back to the page after the first arrow key, because each redraw rebuilt the parts. | Fixed. The focus returns to the same part after a redraw. |
| A3 | high | Controls with the focus were hidden without moving it; menus never took or returned the focus. | Fixed. A screen change moves the focus to the screen's heading, dialogs and the one menu take it and give it back to their button. |
| A4 | medium | A focused part had no visible ring; the divider's ring was hidden under its neighbours. | Fixed. A focused part gets a frame drawn over the pattern, and the divider's ring lies inside it. |
| A5 | medium | The active tool differed from the others by a contrast of 1.18:1. | Fixed. It carries a 2 px ring in the action colour (7.08:1). |
| A6 | medium | Selection, part count and warnings changed without telling a screen reader; parts had no selected state. | Fixed. The selected-part block and the footer are status regions, and parts report whether they are selected. |
| A7 | medium | R and the arrow keys acted on the selected part from anywhere on the page. | Fixed. They act only while the focus is in the pattern or nowhere in particular. |
| A8 | medium | Between 761 and 943 px the editor overflowed sideways. | Fixed. The layout stacks below 960 px. |
| A9 | medium | The three size fields kept three fixed columns and shrank to 12 px on a narrow screen. | Fixed. The columns wrap. |
| A10 | medium | Entries that were refused were ignored without a word. | Fixed with U10: marked as invalid, with a message tied to the field. |
| A11 | medium | Moving, turning and panning need dragging; the handles are 16 to 18 px wide. | In part. Each has a keyboard way (A1). Buttons on screen and larger handles are open; they belong to the work on touch screens in the design review. |
| A12 | low | Tooltips cannot be hovered and Esc does not dismiss them. | Open (section 4). |
| A13 | low | The divider was a button without a value, the editor had no `main`, "New model" claimed a menu it did not always have, and the zoom button's name did not contain its text. | Fixed, all four. |
| A14 | low | In forced-colours mode the pressed tool and the edges of bars, menus and dialogs vanished. | Fixed, with a block of rules for that mode. |
| A15 | low | "Every size comes from tokens" did not hold: over a hundred pixel values in the style sheet, layer numbers and a colour written out. | In part. Layers, the repeated colour and the page shadow use tokens now, and the comment says what is true. The pixel values are the subject of the design review. |

Contrast, from the reviewer's table: the pressed tool (A5) and the fold lines on the 3D model are fixed; the model lines went from 1.93:1 to above 3:1 on the darkest face. The selected part in 3D is now outlined in the text colour. Two rows stay as they were and go to the design review: the control border on the pane background (2.87:1) and the orange axis letters (4.43:1).

### 2.5 Export

| | Severity | Finding | Done |
|---|---|---|---|
| E1 | high | A part that reached beyond its page was cut off in the PDF, without a message. | In part. The export dialog and the side panel say how many parts reach beyond a page, and every page shows all parts that touch it, so a part lying across two pages is complete over the two. A part larger than a page is still not tiled with marks for joining (section 4). |
| E2 | medium | SVG and DXF laid the pages out in a row, the editor in a grid, so a part parked beside the pages landed on another page. | Fixed. Both files use the editor's sheet, one to one. |
| E3 | medium | The PDF did not ask for printing at actual size, and the page number sat in the margin that printers cannot reach. | Fixed. `PrintScaling None` is set, and the number sits inside the 10 mm margin. |
| E4 | medium | The base of a flap on a cut through a flat area was written as a valley fold. | Fixed. It is a guide line: dotted, neither cut nor fold, in a group of its own in the SVG and on its own layer in the DXF. |
| E5 | medium | PDF text lost dashes, curly quotes and the euro sign, and every character outside Latin-1. | In part. All characters of the font's Windows code page are written. Other scripts need an embedded font (section 4). |
| E6 | medium | In the SVG, cuts and folds differed by dash pattern only, which cutter software ignores. | Fixed. Cut black, mountain red, valley blue, as in the DXF; page frames and flap fills are in a group of their own. |
| E7 | medium | The same cut line was written twice where two faces of a part touch. | Fixed. Lines are written once. |
| E8 | low | The DXF named no version and declared no layers. | Fixed. Version R12, a layer table with colours, Windows line ends. |
| E9 | low | Thousands of lines shorter than 0.05 mm, from flaps on short edges. | Fixed. They are dropped. |
| E10 | low | Labels in the PDF were centred with guessed widths, up to 7 mm off. | Fixed. Helvetica's own width table. |
| E11 | low | The version of a project file was never read, and `names3d` was not restored. | Fixed. A newer version is refused with a message, and all view switches return. |
| E12 | low | Control characters broke the SVG; file names such as "CON.pdf" were possible. | Fixed with S7, and file names avoid reserved names and trailing dots. |
| E13 | low | The PDF lacked the marker for binary content, a line end before `endstream`, and a title. | In part. All three are there. The file has no `/ID` and does not embed Helvetica, so it is not PDF/A; readers and printers do not need either. |

## 3. Found outside the five reports

These came up while fixing, or when the app first ran under test in a real browser.

| Finding | Done |
|---|---|
| The page stayed blank while Google Fonts could not be reached: the font's style sheet blocked rendering. | The app adds the font after it has started, so a slow font server costs nothing but the typeface. |
| A frame appeared around the whole 2D pane after a click. Chromium makes an SVG that listens for focus focusable. | The listeners sit on the pane instead. A browser check guards it. |
| Flat shapes finer than the reviewers tried were slower still: a flat cone of 5,000 triangles took 71 s. | Covered by the same changes as G2; it now takes 2.7 s. |
| The settings menu above the tool bar was cut off by the side panel. | It is anchored to the right end of the tool bar. |
| A piece cut off with the Edges tool was moved clear of the other parts, but could land beyond the page. | It now looks for a free place on its own page first. For the sample, all 76 possible splits land on the page. When a page is full the piece lies beside it, the side panel says so, and "Arrange" tidies up. |
| Edge numbers placed outside the model could land on a neighbouring face. | Such a number stays on its own face. |
| `node --test tests/` does not find the tests in Node 24. | The README gives `node --test`. |

## 4. Open points

**For you to decide**

1. **Font.** Inter comes from Google Fonts, so every visit sends the visitor's address to Google. Hosting the font files in the repository removes that and tightens the policy to own sources only, at the cost of a few font files in the repository. I recommend doing it before the app is made public.
2. **What GitHub Pages publishes (S10).** Publishing the repository root also publishes `docs/wireframes`. I recommend publishing only `index.html`, `css` and `js`, through a Pages workflow.
3. **A packing library.** The [research note](../research/mesh-unfolding-and-layout.md) names one MIT-licensed candidate. The app's own arranging, with "Save paper", has so far been enough, so I would not add it.

**Deferred, with the reason**

| Point | Why it waits |
|---|---|
| Join and split by keyboard (A1) | Needs a design first: how to move between the edges of a part and how to show which one is active. |
| Buttons for move and turn, larger handles (A11) | Handed to the design review, which added turn buttons and, for touch, wider handles. Buttons to nudge a part are still open there. |
| Tooltips that can be hovered and dismissed (A12) | Small, and tied to the same work: touch screens have no hover. Still open after the design review. |
| Unfolding in a worker (G2, S3, S9) | The longest unfold is now under 3 s and the file limits hold. A worker would need the data model to cross a thread border; worth it when the triangle limit is raised. |
| Tiling a part larger than a page (E1) | Needs registration marks and an overlap for gluing: a feature, not a fix. The app warns instead. |
| Other scripts in the PDF (E5) | Needs a font embedded in the file. SVG and DXF are not affected. |
| T-junctions (G10) | Rare in files from modelling programs. The edge stays a cut, which is safe. |

## 5. Verification

**Tests.** `node --test` runs 55 tests: 28 on the geometry as before the review, and 27 in [tests/review.test.mjs](../../tests/review.test.mjs), named after the findings they guard. `node tests/browser/run.mjs` drives the real app in a headless browser through 128 checks, from import to export, including the dialogs, keyboard use, a lost graphics context and a narrow window. Both pass, and the browser console stays clean.

**Exports.** The files of five patterns were opened with programs that are not ours. PyMuPDF reads every PDF without repair, with exact page sizes including a custom 320 × 250 mm, and finds a part name with dash, umlaut and euro sign. A 50 mm edge measures 50.000 mm in the PDF and in the DXF. ezdxf reads every DXF as R12 in millimetres with the four layers and reports no error. lxml parses every SVG.

**Speed.** Unfolding in Node, in seconds:

| Shape, triangles | Before | After |
|---|---|---|
| Flat cone, 5,000 | 71 | 2.7 |
| Top hat, 5,000 | 16 | 0.4 |
| Column, 4,800 | 10 | 0.7 |
| Capped cylinder, 5,000 | 7.6 | 1.5 |
| Sphere, 4,900 | 0.6 | 0.7 |

**Not verified.** No print on paper, no cutting machine and no CAD program was used; no screen reader was run; the browser checks use Chromium only. Firefox and Safari, and touch input on a real phone or tablet, are untested.

## 6. Changes asked for during the review

The review ran while the app was in use, and these requests were built in the same pass. Each has tests.

- **Edge numbers outside the model**, a switch under "More options", off by default: numbers sit on the flap or beside the cut, where they do not show once the model is glued.
- **3D pane:** part names also during the unfolding animation; a switch for the bounding box with its dimensions, on by default; a switch that colours each part.
- **Part labels** sit in the middle of the largest flat area, away from every line, and on the underside of the model if the part has one.
- **Paper:** A6 to A0, B5, B4 and Letter, upright or on its side, and a custom size.
- **"Save paper"** fits parts into each other's gaps on as few pages as possible, with a slider for the gap between parts and a reset. It is off by default.
- **Splitting** moves the new piece clear of every other part, flaps included, by at least the gap.
- **Header:** every button opens a dialog over a dimmed page. "Size and paper" shows the model again and can be cancelled; "Unfold again" says what it does and asks first.
- A scalpel icon for the Edges tool, the two tool bars at the same height, the footer of the side panel without the model's dimensions, and "Prototype" in place of "Concept".
