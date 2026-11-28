# Paper Craft – implementation plan for a working prototype

Status: implemented and reviewed. The plan was reviewed twice before the work (against the design notes, then against the research findings) and updated where the build led to a better answer. A [code review](reviews/2026-11-28-code-review.md), a [design review](reviews/2026-11-28-design-review.md) and a [text review](reviews/2026-11-28-text-review.md) followed the build; this document describes the code as it is after all three. See the review log for what changed and why.
How to run: `python -m http.server` in the repository root, then open `http://localhost:8000/`. Add `#sample` to the address to start in the editor with the sample model.
Date: 2026-11-28
Source design: [wireframes/261127_design study](wireframes/261127_design%20study/) – frames 1, 2, 2b, 2c, 2d, 3 and the notes in `canvas.json`.
Research: [research/mesh-unfolding-and-layout.md](research/mesh-unfolding-and-layout.md)

## 1. Goal

Turn the design study from pictures into a prototype that works end to end:

1. load a 3D model in the browser,
2. set its finished size and the paper,
3. unfold it into a pattern automatically,
4. edit the pattern (select, move, rotate, join, split),
5. download the result.

Everything runs in the browser. There is no server, no account and nothing is stored.

## 2. Technical ground rules

| Rule | Consequence |
|---|---|
| No build step | Plain files. `index.html` loads two CSS files and one `<script type="module">`. |
| Vanilla JavaScript | No framework, no npm packages. Native ES modules. |
| No runtime dependencies | The 3D pane is a small WebGL2 renderer of our own. The 2D pane is SVG. |
| Every screen | From a phone to a large desktop, with mouse, pen, keyboard or touch. See 5.3 and 5.4. |
| Current browsers | The style sheet uses `:has()`, container queries and `dvh`: Chrome and Edge 108, Safari 16, Firefox 121, or newer. |
| Static hosting | Works on GitHub Pages or any static server. ES modules do not load from `file://`, so a local server is needed, for example `python -m http.server`. |
| One source of truth for looks | Colours, sizes and radii are CSS custom properties in `css/tokens.css`. JavaScript reads colours from there. |
| One font | Inter from Google Fonts, as in the design. The app adds it after it has started, so a slow font server cannot hold up the page; until it arrives, and offline, the system font is used. |
| Nothing from outside | A Content-Security-Policy in `index.html` allows the site's own scripts and styles only and no connections. The font is the single outside source. |
| Files are untrusted | Models and project files are checked before use: size, counts, numbers, names. See 9. |

Two decisions on reuse are recorded here.

**No third-party code is copied into the prototype.** The research ([research/mesh-unfolding-and-layout.md](research/mesh-unfolding-and-layout.md)) found no mature, permissively licensed JavaScript unfolder. Every established one (Blender's Export Paper Model, rodrigorc/papercraft, osresearch/papercraft, PolyZamboni) is GPL, which does not fit this MIT repository; their ideas are used, their code is not. The one MIT browser unfolder that turned up is a single-commit repository with no users, and its helpers duplicate what `mesh.js` and `unfold.js` need anyway. For page layout, `soimy/maxrects-packer` (MIT, one self-contained ES module of about 30 KB) is a real option. The prototype has its own two ways of arranging instead, both behind one function: rows of boxes, and fitting by true shape in `nest.js` ("Pack parts closely"). The library packs boxes only, so it would replace the first and not the second. Vendoring it would add a third-party notice to the repository, which is a decision for the project owner.

**Own WebGL renderer instead of three.js.** three.js (MIT) would work without a build through an import map, but it adds about 700 KB and a CDN or vendored file for what is, without textures, flat triangles and lines. Only `view3d.js` knows about WebGL, so switching to three.js later (for textures) touches one file.

## 3. Scope

### 3.1 In the prototype

| Area | What works |
|---|---|
| 1 Import | Drop zone, file picker, sample model. OBJ and STL. Project name, in the row and in the header. Height, width, depth, keep proportions, scale. Paper: A6 to A0, B5, B4 and Letter, upright or on its side, or a custom size. Live 3D preview with bounding box and dimensions. "New model" returns to the empty state without a confirm. |
| 2 Unfold – layout | 3D pane, divider (drag 30 to 70 %, arrow keys 2 %, Home), 2D pane, side panel (hide and show), bottom tool bar, line legend. The editor fills the window; only the side panel scrolls. On smaller screens the arrangement changes, down to one pane at a time on a phone (5.3). |
| 2 Unfold – 3D | Orbit and zoom, by pointer or keys. Cut edges in blue. A click selects a part. One switch under the pane: the bounding box with its dimensions (on at the start). Part names and part colours follow the switches of the side panel. |
| 2 Unfold – 2D | Pages with parts, cut and fold lines, flaps. Pan and zoom, by pointer or keys. Select, move, rotate (45° steps, Shift = free). Dropping on another page moves the part there. Select tool hovering a cut edge shows the edge it will be glued to (information only). The part's label sits in the middle of its largest flat area, on the underside of the model if the part has one. |
| Linked selection | 2D and 3D share one selection. The part gets an orange outline, a name label and the transform widget in 2D, an orange tint and a label in 3D. |
| Edges tool | Hover highlight with arrow and a short label. A click on an open edge joins the two parts, a click on a fold line splits the part. Stays active until another tool is chosen. A piece that is cut off moves to a free place: on its page, else on the next page that has room. |
| Undo, Redo, Arrange, Zoom | All four work. Arrange packs the parts closely or lays them in rows; the choice is a switch in the side panel, on at the start. |
| Side panel | Switches only, each with its hover text. Visibility: Part names and Part colours (both panes), Textures (listed, switched off: not built), Glue flaps, Edge numbers, Page numbers, Fold angles, Hide nearly flat fold lines. Arrange: Pack parts closely. Three switches have more to set and carry a button that opens a dialog: where the edge numbers go (on the faces, or off the model), the angle from which a fold counts as flat, and the gap between parts (0 to 20 mm, 5 at the start, with a reset). A change under Arrange arranges the pattern again at once, as one step that can be undone. Footer: number of parts and pages, paper, and a note with a remedy when edges have no room for a flap or a part reaches beyond its page. |
| Header | Project name and four buttons. Each opens a dialog over a dimmed page: New model (asks first), Size and paper (the card of the Import screen with the model, on a draft: Apply or Cancel), Unfold again (says what it does and asks first), Export. |
| 3 Export | Dialog with one download button whose label follows the choice: Print at home (PDF), Cutting machine (DXF), Vector drawing (SVG), Project file. It says what the chosen file will lack: parts beyond a page, and the edge numbers while they are switched off. Every PDF page carries a key to its lines in the bottom margin. |
| 2b Unfolding preview | Real animation from folded to flat, with the playback bar and part names. Optional last step; nothing else depends on it. |
| Errors | Unreadable or oversized file: message in the drop zone; a model that is open stays open. An entry that cannot be used is marked, with a message. No WebGL2: message in the 3D pane; the 2D pane still works. Leaving the page with unsaved changes asks first. |

### 3.2 Not in the prototype

| Left out | Why |
|---|---|
| Textures, colours, materials | Open question in the design (how textures arrive). The "Textures" switch is listed in the side panel and switched off. |
| 3DS and PDO files | 3DS is rare; PDO is a closed format. |
| Measure and Note tools | The interaction is not designed. The buttons are shown disabled. |
| Assembly guide export | Content is not defined. The option is shown disabled. |
| Model tree (frame 2e) | Design option, not decided. |
| The other "More options" switches of the design | Only the settings the unfold needs are built, each behind the switch it belongs to (see 3.3). |
| Multi-selection, flap editing | Not in the design. |

### 3.3 Prototype decisions for open questions

The design leaves these open. The prototype needs an answer to work; each is easy to change later.

| Open question | Prototype answer |
|---|---|
| Size pre-filled on load | Longest side = 100 mm. |
| Scale field with "Keep proportions" off | Disabled, shows "–". The three sizes are independent. |
| Which axis is height | OBJ: Y is up. STL: Z is up. |
| Sample model | A small hall with a domed tower, generated in code. |
| Project file format | Own JSON format, `name.papercraft.json`. It holds the mesh, the size, the paper and the pattern. |
| Pages added or removed | Pages follow the parts: dropping a part beyond the last page adds one, empty pages at the end disappear. Pages sit in a grid two wide. |
| After a size or paper change | With the same proportions the cuts are kept and the parts are arranged again. New proportions change the flat shapes, so the model is unfolded anew. Either way the undo history is cleared. A change to the value that is already set does nothing. |
| Size limits | The longest side of the finished model lies between 1 mm and 3 m. A custom paper is 50 to 2,000 mm each way. |
| Arrange and hand-placed parts | Arrange moves every part. In rows a part keeps its rotation, except that a part which fits its page only on its side is turned. Packed closely, parts may be turned by quarter turns. |
| Parts larger than a page | They get a block of pages to themselves and are reported in the side panel and in the export dialog. They are not tiled. |
| Where the part label goes | The middle of the largest flat area: the point farthest from every line. Areas that face down on the model are preferred, so the label is hidden once the model stands. |
| Edge numbers | On the face, next to the edge. With "Keep numbers off the model": on the flap, or on the waste paper beside the cut where there is no flap. Edges shorter than 6 mm carry none. |
| Zoom button | A click fits the pattern to the pane: all pages, or one page in a narrow pane. The wheel zooms, as do two fingers, and plus and minus buttons on a touch screen. The view keeps fitting when the window changes size, until the user zooms or pans. |
| After a join, which part moves | The part under the pointer stays; the other one comes to it. |
| After a split, which side gets the flap | The first side with room for it, as everywhere else (see 6.4). The cut-off piece moves away from the cut to the nearest place where it is at least the gap from every other part, flaps included: on its own page if there is room, else on the first other page that has room, else on a new page. |
| Edges tool colours | Orange highlight, dark arrow (the proposal in the notes). |
| 3D highlight colour | Orange, same as 2D. |
| Esc | One step back: closes the side panel where it lies over the panes, else returns to Select, else clears the selection. Dialogs close themselves. |
| Where the selected part shows | On the part itself, in both panes: outline, label and transform widget in 2D, tint and label in 3D. The side panel does not repeat it; the "Selected part" section of the design is left out. Screen readers are told in a status line. |
| Settings that belong to a switch | A button beside the switch opens a dialog; there is no "More options" section. What is set there applies at once, as the switch does. The dialog closes with Done, Esc, Enter in its field, or a click beside it. |
| Menus | Dialogs are the only kind: the four of the header and the three of the side panel. Nothing opens as a dropdown or a popover. |
| How the parts lie at the start | Packed closely: fitted into each other's free space by their real outlines. The sample takes one A4 page this way, two in rows. |
| What both panes share | Part names and part colours: one switch each, in the side panel. The colours are for the screen and are not exported. |
| Words | One name for each thing and one form for each kind of text: see the [text review](reviews/2026-11-28-text-review.md#4-decisions). |
| Moving without dragging | Arrow keys nudge 1 mm (Shift 10 mm). R and Shift+R rotate by 45°. A run of nudges is one undo step. With nothing selected the arrow keys move the view; plus, minus and 0 zoom. |
| DXF and SVG: one file or per page | One file, with the pages where the editor shows them. Layers CUT, MOUNTAIN, VALLEY and GUIDE in the DXF, units mm; the same four as groups in the SVG, cut black, mountain red, valley blue. |
| PDF | One page per sheet at its exact size, asking the viewer to print without scaling. A part that lies across two pages appears on both. |
| File names | Taken from the project name. |
| Unfolding preview | Runs 8 seconds, stops at the end, shows all parts. Space is not bound. |
| Repository address | `https://github.com/bbl-dres/paper-craft` (the remote of this repository). |

## 4. File structure

```
index.html            all markup: header, Import screen, Unfold screen, dialogs
css/
  tokens.css          design tokens (custom properties only)
  styles.css          base, components, layout, pattern drawing styles
js/
  app.js              entry point: screens, header, dialogs, side panel, keyboard
  state.js            the one store: data, change notifications, undo and redo
  math.js             small vector, matrix and quaternion helpers
  mesh.js             read OBJ and STL, build the mesh, sample model
  unfold.js           unfold, flatten, flaps, arrange, join, split, fold animation
  nest.js             fit shapes on pages by their real outlines
  view3d.js           3D pane (WebGL2)
  view2d.js           2D pane (SVG): drawing, pan and zoom, tools
  export.js           SVG, PDF, DXF, project file
tests/
  geometry.test.mjs   the geometry, in Node
  review.test.mjs     one test per finding of the code review, in Node
  helpers.mjs         test models and checks
  browser/            the editor in a headless browser
assets/               the two pictures of the README
docs/
  implementation-plan.md
  research/           findings on reusable code
  reviews/            code review, design review and text review, each with its five specialist reports
  wireframes/         the design study
```

Nine JavaScript files. `math.js`, `mesh.js`, `unfold.js`, `nest.js`, `export.js` and `state.js` never touch the page, so they run in Node for tests and can be replaced on their own. `math.js` is small but three modules need it, so it stays a file of its own. `nest.js` knows nothing about meshes or patterns: shapes in, places out.

## 5. CSS

### 5.1 Tokens (`css/tokens.css`)

`css/tokens.css` is the list of tokens; it is short and commented, and it is not repeated here. In outline:

| Group | Tokens | Notes |
|---|---|---|
| Colour | text `--c-ink`, `--c-ink-2`, `--c-ink-3`, `--c-on-dark`; lines `--c-border`, `--c-line`; surfaces `--c-surface`, `--c-bg`, `--c-pane`; action `--c-action`, `--c-action-strong`, `--c-tint`; selection `--c-select`; status `--c-ok`, `--c-error`, `--c-scrim`; pattern and model `--c-paper`, `--c-flap`, `--c-model`, `--c-model-line`, `--c-page-shadow` | Values from the design study. Two were darkened by the design review for contrast: `--c-border` (3:1 or more on every surface) and `--c-model-line` (3:1 or more on every face of the model). |
| Type | `--font`; `--fs-12` to `--fs-28`; `--fw-regular` to `--fw-bold` | One typeface, five sizes, four weights. |
| Space | `--sp-1` to `--sp-6` | Steps of 4 px. Larger gaps are written as multiples. |
| Size | `--control-h` 44 px; `--check` 18 px; `--bar-pad` 6 px; `--bar-h` and `--strip-h`, which are sums of the others; `--panel-w`; `--content-w`; `--icon-stroke` | Everything that is pressed is at least `--control-h`. |
| Radius, shadow, layer | `--r-s`, `--r-m`, `--r-l`; `--sh-bar`, `--sh-panel`, `--sh-modal`, `--sh-float`; `--z-raised`, `--z-float`, `--z-tip` | |
| Pattern lines | `--dash-mountain`, `--dash-valley` | Dash lengths in screen pixels. |

Rules for using them, which the style sheet follows:

- Colours, type sizes, weights, spacing steps, radii, shadows, layers and control sizes always come from tokens. The style sheet contains no colour value.
- A measure that is a sum of tokens is written as that sum, for example `calc(var(--control-h) + 2 * var(--sp-4))`.
- A measure that belongs to one place only (the width of a dialog, a flex basis, a least height) is written where it is used.
- Borders and strokes are 1 px; 2 px marks a state. These stay numbers.
- Breakpoints cannot be tokens, because custom properties do not work in `@media`. They are listed in a comment at the end of `tokens.css`.
- `view3d.js` reads the colours of the model from the tokens. Measures of what the scripts draw (the transform widget, how far a tap may wander) are named constants at the top of `view2d.js` and `view3d.js`.

### 5.2 Styles (`css/styles.css`)

One file, in this order:

1. **Base** – `body`, links, focus ring, `.vh` (visually hidden), `.num` (tabular figures), `[hidden]`, the three heading sizes.
2. **Components** – surfaces; `.btn` (with `.btn--primary`, `.btn--dark`, `.btn--icon`, `.btn--ghost`) and `.tool`, which share one base rule; the states pressed, switched off and busy, defined once for all of them; `.icon`, `.field`, `.label`, `.switch`, `.setting` (a switch with a button for more), slider, `.tag`, `.tip` (the hover text), `.modal`, `.option` (export choice), `.viewswitch`.
3. **Layout** – `.header`, `.import`, `.dropzone`, size card and form, `.editor`, `.pane`, `.stage`, `.divider`, `.toolbar`, `.zoombar`, `.playbar`, `.panel`, the round button.
4. **Pattern** – SVG classes for pages, faces, flaps, cut, mountain, valley and guide lines, labels, selection, transform widget, edge highlight. The legend under the pane uses the same line classes.
5. **Smaller screens** – the four arrangements below.
6. **Pointer and touch** – hover styles only where a pointer can hover; zoom buttons and larger targets where a screen is touched.
7. **High contrast** – edges for floating surfaces and chosen states in forced-colours mode.

The name of a tool is written once, as the button's `aria-label`; the style sheet shows it as the tooltip.

### 5.3 Screen sizes

The editor has four arrangements. It never scrolls as a page, because gestures on the panes would fight with scrolling.

| Arrangement | When | What it looks like |
|---|---|---|
| Wide | 1120 px and wider | 3D pane, divider, 2D pane, side panel, side by side. |
| Medium | below 1120 px | 3D pane, divider, 2D pane. The side panel lies over the panes: it starts closed, and closes on its X, on Esc, or on a press beside it. |
| Upright | below 800 px, or an upright screen below 1120 px | The 3D pane above the 2D pane, in a share of 38 to 62. The switches of the 3D pane and "Play unfolding" share one row. |
| Compact | below 700 px, or a screen under 500 px high and under 1024 px wide (a phone on its side) | One pane at a time, chosen with a switch in the header: Pattern or 3D model. The tool bar sits at the bottom edge with the working tools only. The side panel and all dialogs come up from the bottom edge. |

Further rules that follow the width:

- Below 1024 px the buttons of the header show their icons; the labels stay for screen readers.
- The tool bar leaves out the two tools that do nothing yet when its own pane is narrower than 460 px, so that it stays one row. This follows the pane, not the window, through a container query.
- A pane narrower than 520 px shows one page when the pattern is fitted, not all pages.
- The pattern is fitted again whenever the window changes size, until the user has zoomed or panned.
- The Import screen and the dialogs size their 3D preview and the drop zone by the height of the screen, so that the buttons below stay in view.

The page uses the whole screen of a phone (`viewport-fit=cover`) and keeps clear of notches with `env(safe-area-inset-*)`; heights use `dvh`, which follows the bars of a phone's browser.

### 5.4 Pointer and touch

A mouse or a pen acts where it points. A finger is less exact and cannot hover. For touch:

| Gesture | Effect |
|---|---|
| Tap a part | Selects it. Selection happens when the finger is lifted, so that a pan or a pinch that starts on a part does not grab it. |
| Drag the selected part | Moves it. Dragging anything else moves the view. |
| Two fingers | Zoom about the point between them and move the view, in the 2D pane; zoom in the 3D pane. Plus and minus buttons at the side of the 2D pane do the same for those who cannot pinch. |
| Drag the ring or the handle of the selected part | Turns it freely; within 7° of a 45° step it catches. The band that takes the press is twice as wide as for a mouse. |
| Edges tool, tap near a line | Marks the line and shows a button, "Split here" or "Join these edges". The button does it; a tap elsewhere takes the offer back. A line is found within 20 px of the tap (7 px for a mouse). |
| One finger on the model | Turns it. A tap selects a part. |

A press may wander 3 px with a mouse, 6 px with a pen and 10 px with a finger and still count as a click or tap. These numbers, the wheel speed and the zoom step are one constant, `GESTURE` in `view3d.js`, used by both panes.

### 5.5 Accessibility

- Every control is at least 44 px high and has a visible focus ring, including the three 3D canvases and the parts of the pattern.
- Hover text: one tooltip for every control, filled and placed by `app.js`. A button that shows only an icon is named by its `aria-label`, with its key from `aria-keyshortcuts` ("Undo (Ctrl+Z)"); a switch, a legend entry or a header button says what it does in `data-tip`. The text shows when the mouse has rested for 0.4 s and at once on keyboard focus, Esc hides it, and the control carries the same words as its `aria-description`. A finger gets none, so nothing that is needed stands in hover text alone.
- A canvas is named by what it shows and described by its keys; the pattern is described by the keys for a selected part.
- Every dialog is a native `<dialog>`: focus stays inside, Esc closes.
- The divider is a separator with a value that works with the arrow keys.
- Parts in the pattern can be reached with Tab and selected with Enter.
- Text contrast is at least 4.5:1 for every token pair in use; edges of controls and the lines of the model reach 3:1.
- Blue means "this does something", orange means "the selected part". The highlight of the Edges tool is therefore blue, and what only informs is dark.
- No state is told by colour alone: the chosen tool has a ring, a chosen option its radio button, a field in error a thicker border and a message.

## 6. JavaScript modules

### 6.1 Overview

| Module | Responsibility | Main exports | Imports |
|---|---|---|---|
| `app.js` | Start-up. Switches between Import and Unfold. Binds header, dialogs, the size form, side panel, divider, tool bar, keyboard. | – | all |
| `state.js` | Holds the data. Changes go through its functions, which notify listeners by topic. Undo and redo, with runs of small moves merged into one step. Knows whether there are unsaved changes. | `state`, `on`, `loadModel`, `loadProject`, `closeModel`, `setSize`, `sizeAllowed`, `unfoldNow`, `movePart`, `turnPart`, `join`, `split`, `arrangeAll`, `setArrange`, `select`, `setTool`, `setView`, `setPreview`, `undo`, `redo`, `markSaved` | `unfold.js` |
| `math.js` | Vector, matrix and quaternion functions. | `v3`, `m4`, `quat` | – |
| `mesh.js` | Reads a file into a mesh: enforces the limits, welds vertices, cuts polygons into triangles, makes face orientation consistent, builds the edge list. | `parseModel`, `meshFromData`, `sampleModel`, `cleanName` | `math.js` |
| `unfold.js` | All pattern geometry; the paper sizes; and the limits, defaults and small text helpers that several modules need, each defined once. | `prepare`, `autoUnfold`, `derive`, `arrange`, `joinEdge`, `splitEdge`, `pickEdge`, `drawing`, `partLabels`, `sheetSize`, `foldedPositions`, `repair`, `paperFor`, `paperKey`, `PAPER_SIZES`, `SIZE_LIMITS`, `VIEW_DEFAULTS`, `fmt`, `partLabel` | `math.js`, `nest.js` |
| `nest.js` | Fits shapes on pages by their real outlines, on a raster of 1 mm cells; finds the nearest free place for one shape, or any free place in a room. | `nest`, `clearOf`, `placeIn` | – |
| `view3d.js` | Draws the model or the unfolding preview. Orbit, zoom (wheel, keys, two fingers), picking, labels, dimensions, colours per part. One instance per canvas (Import, Unfold, the size dialog). Rebuilds itself after a lost graphics context. | `createView3D`, `GESTURE`, `partColour` | `math.js`, `unfold.js` |
| `view2d.js` | Draws pages and parts as SVG. Pan, zoom, select, move, rotate, Edges tool, by mouse, pen, touch and keyboard. | `createView2D` | `unfold.js`, `state.js`, `view3d.js` (the shared `GESTURE` constant and `partColour`) |
| `export.js` | Builds SVG, PDF, DXF and the project file; reads and checks a project file. | `toSVG`, `toPDF`, `toDXF`, `toProject`, `fromProject`, `partsBeyondPage`, `fileName` | `unfold.js`, `mesh.js` |

There are no circular imports: `app.js` is the only module that imports everything.

### 6.2 Data model

```
mesh       never changes after import
  positions   welded vertices, in the file's units
  faces       triangles (three vertex indices each)
  edges       { a, b, faces[] } – the faces that meet at the edge
  groups      optional group name per face (used for default part names)

size       { scale: [x, y, z] in mm per unit, aspect: true }
paper      a key: size and orientation ('a4p', 'a3l', 'letterp'), or 'custom:320x250' in mm
arrange    { gap: mm between parts, tight: fit by true shape ("Pack parts closely", on at the start) }

pattern    the document the user edits; undo and redo store exactly this
  cuts        set of edge numbers that are cut
  parts       [{ id, letter, name, root, x, y, rot }]

geometry   derived from mesh + size: positions in mm, edge lengths, fold angles, mountain or valley
layout     derived from geometry + pattern: for each part its faces, their 2D coordinates,
           flaps, bounding box and page

ui         selection, active tool, visibility switches, preview position, panel and divider state
```

A part is a set of faces connected by edges that are not cut. Its flat shape is computed from one starting face (`root`); `x`, `y`, `rot` place it on the sheet. The flat shape is always computed and never stored, so join and split only change the set of cuts, and undo only has to remember cuts and placements.

Edges with one face (the rim of a hole) or with more than two faces are always cut and get no flap. So is an edge along which both faces run the same way, as on the seam of a one-sided surface.

The project file holds the mesh, the size, the paper, the pattern, the arrange settings and the view switches. Everything in it is checked on opening, and a pattern that does not fit its mesh is repaired.

### 6.3 Data flow

```
file ──parse──▶ mesh ──prepare(scale)──▶ geometry ──autoUnfold──▶ pattern ──derive──▶ layout
                                                                    ▲                   │
                                         user edits (move, rotate, join, split) ────────┤
                                                                                        ▼
                                                                    view3d, view2d, export
```

Views listen to the store and redraw. They change data only through functions of `state.js`. While a part is dragged, the view moves its SVG group directly and writes the result to the store once, when the pointer is released; that is one undo step.

### 6.4 Unfolding

The method is greedy island merging. The research confirmed it as the approach of the most mature open tool and as a good fit for low-poly models; the points marked (R) were added from the research.

1. Start with every face as its own part.
2. Every edge gets a weight; edges are visited from low to high.
   - Flat edges come first, so flat areas stay whole.
   - Gentle folds come before sharp ones. Valley folds count double, so they are cut more readily than mountain folds (R).
   - Edges between two groups of the file come late, so parts follow the model's own structure.
   - Long edges come before short ones, which keeps the outline short (R: "minimum perimeter").
3. At each edge the two parts are joined if the joined flat shape has no overlapping faces and still fits the printable area. The fit is tested as the part lies and turned so that edges of its convex outline are level (R). Room for flaps is taken off the page first (R). Large pieces keep their faces in a grid, so the overlap test looks only at faces nearby, and outlines are built only when a fit has to be tested.
4. A join that was refused never becomes possible later, so a second pass in the same order is pointless. Instead the pass runs four times with different weights, and the result with the fewest parts is kept (R). The passes share a time budget of 1.5 s; the first always finishes.
5. Edges that were not joined are the cuts. Each cut edge gets one glue flap: a trapezoid 5 mm high whose ends lean in by 45°, or by less where the free angle at that corner, or the corner of the face it is glued behind, leaves less room. The flap is tried on one side of the edge, then on the other, then at half height on either side; it is placed on the first try where it touches no face and no other flap of its part (R). If there is no room at all, the edge gets no flap, and the side panel says how many edges that concerns.
6. Arrange: every part is laid square to the direction most of its edges run in, because most models are made of right angles; if that does not fit the page, it is turned to the smallest box that does (R). Then one of two ways:
   - **Rows of boxes** (the default). Parts stand upright, are sorted by height and fill rows from left to right, each going into the row that wastes least height (R); a new page starts when a page is full.
   - **By true shape** ("Pack parts closely", the way the app starts). A page is a grid of 1 mm cells. Every part is drawn into such a grid in four quarter turns; the largest part first, each takes the topmost, then leftmost free place on the first page that has one. A placed part takes its own cells and all cells within one gap of them, so two parts are never closer than the gap.

   A part larger than the page gets a block of pages to itself in both ways.

Measured in Node: the sample unfolds in about 25 ms; a sphere of 1,800 triangles in about 0.3 s; shapes of 5,000 triangles in 0.4 to 2.7 s, the slowest being a nearly flat cone.

Ideas from the research that are **not** built yet, in order of value: keeping glued neighbours far enough apart during the unfold that every edge has room for a flap; a warning for parts that overlap after a manual join.

### 6.5 Unfolding preview

Each part is a tree of faces hinged at its fold lines. At position *t* every hinge is opened by the share *t* of its fold angle, and the part as a whole travels from its place on the model to its place on the page, which lies flat under the model like a sheet on a table. At 0 % this reproduces the model exactly; at 100 % it is the flat pattern. Both ends are checked numerically.

## 7. Order of work

The riskiest part is the geometry, and it can be tested without a browser, so it comes first.

| Step | Result | Check |
|---|---|---|
| M1 Geometry core | `math.js`, `mesh.js`, `unfold.js`: load, unfold, flatten, flaps, arrange, join, split | In Node, on the sample and on generated meshes: no overlapping faces inside a part; every part fits the page; 2D edge lengths equal 3D lengths; join then split gives back the same cuts |
| M2 Shell | `index.html`, `tokens.css`, `styles.css`, `app.js`, `state.js`: both screens, header menus, export modal, side panel, divider | Screens match the frames at 1440 px; no console errors |
| M3 Views | `view3d.js`, `view2d.js`: model and pattern are drawn; Import flow works from file to pattern | Sample model and a test OBJ and STL load, unfold and show in both panes |
| M4 Editing | Linked selection, move, rotate, pages, Edges tool, undo and redo, arrange, zoom, visibility switches | Scripted pointer input: a dragged part moves and undo restores it; a join merges two parts; a split makes two |
| M5 Export | `export.js`: SVG, PDF, DXF, project file; a project file loads again | Files have the right size in mm; the project file round-trips to the same pattern |
| M6 Preview (optional) | Unfolding animation and playback bar | At 0 % the positions equal the model, at 100 % the flat pattern |

## 8. How it is checked

- The modules without page access run in Node. `node --test` runs the tests in `tests/`: the geometry, and one test for every finding of the code review. They need Node 22 or newer and no packages.
- `node tests/browser/run.mjs` starts a small static server and a headless Edge or Chrome, and drives the real app with pointer and key input. `--shots <folder>` also saves a screenshot of each state.
- `index.html#sample` opens the editor with the sample model directly. It is a shortcut for demos and checks.
- `window.paperCraft` gives the browser console the store's state and the export builder.

What is checked:

| Check | Result |
|---|---|
| Geometry in Node, 28 tests on 11 meshes (sample at three sizes, cube at two sizes, open box, L-shaped prism, tetrahedron from STL, spheres up to 4,900 triangles) | No overlapping faces inside a part; no flap touches a face or another flap; every part inside the printable area; 2D edge lengths equal 3D lengths; split then join restores the pattern; the preview equals the model at 0 % and the flat pattern at 100 % and keeps every face rigid in between |
| Review findings in Node, 29 tests | Polygons with inward corners, orientation, welding, file limits, names, unfolding time, resizing, oversized parts, flaps, every export format, project files, the store, paper sizes, packing closely, edge numbers outside, label position, splitting |
| Editor in a headless browser, 206 checks | Select in 2D and in 3D, move, move while zooming, move to another page, rotate, keyboard, 3D switches and a lost graphics context, Edges tool, arrange and its settings, zoom, all switches and the two settings dialogs of the side panel, divider, side panel, every dialog, export, unfolding preview, new model, OBJ, STL and project files, error messages, larger models. Eight window sizes from 1280 × 720 down to 320 × 568. On a phone, by touch: pinch, pan, tap, drag, the Edges tool, the side panel, the 3D pane, a dialog |
| Exported files, opened with outside programs | PyMuPDF reads every PDF without repair at the exact page size, and a 50 mm edge measures 50.000 mm; lxml parses every SVG; ezdxf reads every DXF as R12 in mm with its four layers and no error; the project file loads to the same pattern |
| Browser console | No errors or warnings in any run |

Not checked: browsers other than Chromium, touch input on a real phone or tablet (the tests emulate one), a screen reader, printing on paper, opening the DXF in a CAM program.

## 9. Known limits

- Up to 5,000 triangles, 25 MB per file, 1,000 groups; names are cut to 80 characters. Files beyond that are refused with a message, before any work is done on them.
- Unfolding runs on the main thread. The slowest shape found takes under 3 s; the page does not respond during that time.
- Where neighbouring faces leave no room, an edge gets no flap and has to be glued edge to edge. On models with many small faces (a finely divided sphere) this is a large share of the edges. Splitting the part with the Edges tool makes room.
- A part larger than a page is reported, not tiled over several pages.
- A part joined by hand can overlap itself or other parts; there is no warning.
- Join and split need a pointer or a finger; there is no keyboard way yet.
- On a touch screen the tools show icons without names, and a part is moved and turned by dragging only: there are no buttons to nudge or to turn it.
- Lines in the 3D pane are one pixel wide (a WebGL limit).
- The PDF has lines and labels only, no filled areas. Its text covers Western European characters; other scripts come out as question marks. SVG and DXF are not affected.
- The font comes from Google Fonts, so a visit contacts Google.

The full list of open points, with reasons, is in the [code review](reviews/2026-11-28-code-review.md#4-open-points).

## 10. Review log

Changes made to draft 1 after reading it against the design notes and checking the module boundaries.

| # | Change | Reason |
|---|---|---|
| 1 | Order of work: geometry core first, shell second | The unfold is the riskiest part and can be tested without a browser. Draft 1 started with the shell. |
| 2 | Added error states to the scope | The design has none, but a working import needs a message for broken or oversized files and for missing WebGL2. |
| 3 | Added an accessibility section | The UI rules of the design (44 px, focus ring, tooltips on focus) were not in the plan and would have been lost. |
| 4 | Class names: readable names, stated as such | Draft 1 claimed to keep the design's names but listed different ones. |
| 5 | Tokens: exact shadow values; added on-dark text, error, pattern and model colours, header height, layers | Draft 1 had placeholders and missed values the code needs. New tokens are marked. After the build, tokens that nothing uses were removed again. |
| 6 | Data model: added `ui`; stated the rule for open and non-manifold edges | Both were missing and both shape `state.js` and `unfold.js`. |
| 7 | Scope: added linked selection, Select-tool edge hover, panel footer, legend, "New model" on Import | Decided behaviour in the notes that draft 1 did not list. |
| 8 | Unfolding preview marked optional; method described | It is "proposed" in the design. Nothing else may depend on it. |
| 9 | Recorded the choice "own renderer, not three.js" and where the seam is | A real alternative; the reader should know it was weighed and how to switch. |
| 10 | Module table: main exports and imports; one 3D view per canvas; drag writes once | Makes the boundaries checkable and rules out circular imports. |
| 11 | Added `#sample` shortcut and the note on `tests/` | Makes the checks repeatable. |
| 12 | Added open-question answers for the up axis and the page grid | Both are needed for the import and for moving parts between pages. |

Changes made after the research findings arrived.

| # | Change | Reason |
|---|---|---|
| 13 | Unfolding section rewritten: valley folds weighted double, fit tested on the turned outline, four passes with the fewest parts kept | Ideas from prior art that cost a few lines each. On the sample they reduce the pattern from three parts to two. |
| 14 | Arrange: parts are turned to their smallest box; rows are chosen by least wasted height | The research names rotation as the larger gain in packing, ahead of a better packer. |
| 15 | Recorded that no third-party code is copied, and why; named `maxrects-packer` as the one candidate to vendor later | All mature unfolders are GPL. Adding a dependency and its notice is the owner's call. |
| 16 | Known limits: flaps and box-based packing stated more precisely; next steps listed in 6.4 | The research shows what a fuller implementation does; the gap should be visible. |
| 17 | Edge numbers are stable when a mesh is rebuilt from its own data | Found while testing: the project file would otherwise have pointed at the wrong edges. |

Changes made during the build, after looking at the running prototype.

| # | Change | Reason |
|---|---|---|
| 18 | Flaps are tested against faces and other flaps and placed on the side with room; without room there is no flap | The reviewed plan listed this as "not built yet". On the sample's dome the untested flaps ran into neighbouring faces, which cannot be cut out. |
| 19 | Parts are laid square to their own edges before the smallest box is tried | The smallest box put a cross-shaped part at 45°. Correct, but hard to read and unlike the design. |
| 20 | Size pre-filled on load: 100 mm instead of 120 mm | At 120 mm the sample's hall did not fit A4 as one cross, and the roof was attached at an angle. The rule is arbitrary either way; 100 mm is round and gives the better first impression. |
| 21 | Side panel footer reports edges without a flap and parts larger than the page | Both are states the user has to act on, and neither can be seen at fit zoom. |
| 22 | Tool bar floats over the bottom of the 2D pane instead of sitting in a row of its own | Leaves the full height of the pane to the pattern. Position and look are as in the frames. |

Changes made by the code review. The findings behind them are in [reviews/2026-11-28-code-review.md](reviews/2026-11-28-code-review.md).

| # | Change | Reason |
|---|---|---|
| 23 | Polygons are cut into triangles by ear clipping; "outside" is decided per piece, about its own centre | A fan from the first corner gave faces with inward corners the wrong surface. The side that counted as outside depended on where the model sat in the file. |
| 24 | Unfolding: a grid per piece, outlines built on demand, a time budget | Some shapes of 5,000 triangles took over a minute. |
| 25 | New proportions unfold the model anew; one tolerance for folds that close a ring | Old cuts on a stretched model let faces overlap; a saved pattern reopened with more cuts than it had. |
| 26 | Files are checked before any work: size, counts, numbers, names; project files are validated field by field | A crafted or merely large file froze or crashed the tab. |
| 27 | Content-Security-Policy; the font is added after start; a question before leaving with unsaved changes; drops handled on the whole window | Defence in depth, a blank page when the font server was slow, and two ways to lose a pattern without a question. |
| 28 | Undo merges runs of small moves; a change that changes nothing is ignored | Holding an arrow key pushed real edits out of the history. |
| 29 | Pointer handling in the 2D pane rewritten: grab point in millimetres, one pointer per gesture, the edge looked up at the click | Parts jumped when zooming during a drag; a tap with touch or pen did nothing in the Edges tool. |
| 30 | Focus is managed: it moves to the heading on a screen change, into and out of dialogs, and stays on a part across redraws. Keys for zoom, pan and turning the model. Status regions | The keyboard and screen-reader findings of the review. |
| 31 | Exports rewritten: SVG and DXF follow the editor's sheet, lines are written once and told apart by colour and layer, the PDF asks for true size and uses the font's real widths, guide lines are a kind of their own | The findings on the three file formats. |
| 32 | Tests are part of the repository | The check scripts of the build had been throw-away. |

Changes asked for while the code review ran.

| # | Change | Reason |
|---|---|---|
| 33 | Header buttons open dialogs instead of menus. "Size and paper" works on a draft with a preview of the model and has Cancel; "Unfold again" asks first | One consistent pattern, and no way to lose work by a stray click or keystroke. |
| 34 | Paper: all common ISO sizes, either way round, and a custom size. Papers are keys that are parsed, not a fixed list | Asked for; the parsing also closes a hole in reading project files. |
| 35 | Ninth module `nest.js`: arranging by true shape ("Save paper"), with a gap setting; a split moves the new piece to a free place on its page | Fewer pages, and no tidying by hand after a split. Listed under "not built yet" in the first plan. |
| 36 | Part labels at the point farthest from every line, preferably on the underside | Labels had sat on edges. |
| 37 | Switches: edge numbers outside the model; in 3D part names during the preview, the bounding box, a colour per part | Asked for. |
| 38 | The footer of the side panel no longer repeats the model's size; the tag in the header reads "Prototype" | Asked for. |

Changes made by the design review. The findings behind them are in [reviews/2026-11-28-design-review.md](reviews/2026-11-28-design-review.md).

| # | Change | Reason |
|---|---|---|
| 39 | Style sheet rewritten on the tokens: sizes that were sums are written as sums, four size tokens added, rules that never applied removed, components that were variants of one thing share a rule | About forty spacing and size values were off the scale or repeated; an error inside a dialog showed in grey. |
| 40 | Two colour tokens darkened; lines on the coloured model drawn dark; the outline of the selected part in 3D is drawn at all; focus rings on the 3D canvases | Measured contrast below 3:1; an outline that failed the depth test; rings cut off by their container. |
| 41 | Four arrangements of the editor by screen size, down to one pane at a time on a phone; sheets from the bottom edge; the editor never scrolls as a page | On a phone the pattern was below the first screen and the header took five rows; stacked panes trapped scrolling. |
| 42 | Touch: pinch in both panes, tap selects on lift, only the selected part is dragged, the Edges tool offers a button before it acts, wider targets, zoom buttons | Zoom was impossible by touch, a tap with the Edges tool hit the intended edge 23 times in 60, and a pan that began on a part moved the part. |
| 43 | Limits, defaults and text helpers defined once in `unfold.js`; duplicated geometry merged; the leftover code for several menus reduced to the one popover; one constant for how the pointer behaves in both panes | The same facts were written in two or three files and had begun to drift. |
| 44 | The pattern is fitted again when the window changes size, until the user zooms or pans | Turning a tablet left the pages cut off. |

Changes asked for after the design review.

| # | Change | Reason |
|---|---|---|
| 45 | The "More options" section is gone from the side panel. A switch that has more to set carries a button that opens a dialog: Edge IDs (on the faces or outside the model), Hide nearly flat fold lines (the angle) | Asked for. A setting sits with the switch it belongs to, and the panel is one flat list. |
| 46 | The arrange settings moved from a menu at the tool bar into the side panel. The menu, its placing, its sheet on a phone and its step in the Esc chain are removed | Asked for. Dialogs are now the only kind of menu, and the tool bar is one button shorter: all of it fits a 1280 px laptop. |
| 47 | The "Selected part" section is gone from the side panel, and with it the two buttons that turned a part by 45° | Asked for: both panes show the selection already. The price is that a finger turns a part by dragging only (R still turns by 45° from the keyboard). |

Changes made by the text review. The findings behind them are in [reviews/2026-11-28-text-review.md](reviews/2026-11-28-text-review.md).

| # | Change | Reason |
|---|---|---|
| 48 | One name for each thing: edge numbers, glue flaps, proportions, "join or split parts", "open" a file, Pattern and 3D model for the panes | Two or three words stood for one thing, and "ID" and "aspect ratio" were jargon. |
| 49 | Texts that say the consequence: "Size and paper" cannot be undone; the Export dialog says what the file will lack; messages name the remedy | Hand work was lost without a word, and a print came out without the numbers that say which edges to glue. |
| 50 | One tooltip for every control: names and keys of icon buttons, one sentence for switches, legend entries and header buttons; shown on hover and on keyboard focus, given to screen readers as the description | Nine icon buttons had no hover name, no hover text named a key, no term was explained, and two kinds of tooltip looked and behaved differently. |
| 51 | The legend shows which way a fold goes, names the guide line while the pattern has one, and says what the fold angles mean while they show; every PDF page carries a key to its lines; page numbers read "Page 2 of 5" | Nothing said which dashes are mountain folds, on screen or on paper. |
| 52 | Plus, minus and 0 zoom the pattern also while the focus is on nothing in particular or on the tool bar | The hover text of the zoom button could not promise the key before. |

Changes asked for while the text review ran.

| # | Change | Reason |
|---|---|---|
| 53 | "Save paper" is "Pack parts closely" and is on at the start; the gap between parts moved into a dialog behind the switch; the hint lines of the side panel became hover text | Asked for. |
| 54 | A piece that is cut off looks for room on its page, then on the other pages, then on a new one | With pages packed closely the piece landed beyond its page in 17 of 76 cases on the sample. |
| 55 | "Part names" and "Part colours" are one switch each for both panes, in the side panel; the pattern shows the colours of the model; "Textures" is listed and switched off; only "Dimensions" is left under the 3D pane | Asked for. |
| 56 | The review documents carry their date in the file name | Asked for. |
