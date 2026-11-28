# Text review

Review of every text a user of the Paper Craft prototype reads, hears or prints, 28 November 2026. It followed the [code review](2026-11-28-code-review.md) and the [design review](2026-11-28-design-review.md).

**Scope.** Labels, hints, dialog texts, messages, hover text and accessible names in `index.html` and the scripts, and the text written into exported files. The aim: compact, easy to understand, and descriptive.

**Result.** 102 findings: 14 high, 59 medium, 29 low. 91 are fixed, 8 are fixed in part, 3 are not done. The three that matter most:

- **Consequences were not said.** "Size and paper" throws away hand work and clears undo without a word; the export follows the switches of the side panel, so a print came out without the numbers that say which edges to glue; a printed page did not say which dashes are mountain folds. All three are now said where the user decides.
- **Two names for one thing.** "Edge IDs" and "numbers", "aspect ratio" and "proportions", "edges" that are joined when it is parts. Each thing now has one name.
- **Hover text.** Nine icon buttons had no name on hover, no hover text named a key, and no term was explained. Every control now has one tooltip of the same kind, which also shows on keyboard focus and is read by screen readers.

Changes the owner asked for while the review ran are in [section 2](#2-changes-asked-for-while-the-review-ran). What is yours to decide is in [section 7](#7-open-points).

## 1. Method

Five reviewers read the same code, each from one seat. Their reports are stored as they were delivered:

| Report | Seat | Findings |
|---|---|---|
| [Microcopy](2026-11-28-text-review-writing.md) | UX writer | W1 to W22 |
| [Vocabulary and accuracy](2026-11-28-text-review-domain.md) | Paper modeller who knows Pepakura Designer, Blender's paper-model export and cutting machines | D1 to D23 |
| [Wording](2026-11-28-text-review-novice.md) | First-time user, not a native speaker of English, on laptop and phone | N1 to N24 |
| [Hover text and accessible names](2026-11-28-text-review-hover.md) | Interaction designer, with a full inventory of the controls | H1 to H12 |
| [Consistency](2026-11-28-text-review-consistency.md) | Technical editor, with a glossary | C1 to C21 |

The reviewers had read access only. I triaged the findings, decided where they disagreed, made the changes and tested them. Several findings are the same point seen from two or three seats; they are counted where they were reported and cross-referenced below.

## 2. Changes asked for while the review ran

| Asked for | What was built |
|---|---|
| Rename "Save paper" and switch it on from the start | The switch is "Pack parts closely" (the name two reviewers proposed independently) and is on. The sample now opens on one A4 page instead of two. |
| No hint lines in the side panel; hover text instead | The side panel holds switches only. What a switch does is its hover text. |
| "Gap between parts" as a setting in a dialog, like the others | A settings button beside "Pack parts closely" opens the dialog "Arrange" with the gap and "Reset to 5 mm". |
| "Part names" for both panes, switched in the side panel | One switch. It is on at the start, so the model now shows the names too. |
| The colours for both panes, switched in the side panel | "Part colours" tints the faces of the pattern with the colours the model shows. The colours are for the screen only: they are not exported. |
| A "Textures" switch in the side panel, shown also when the model has none | Listed and switched off, with the hover text "Not in this prototype.": the prototype reads no textures. |
| "Dimensions" stays under the 3D pane | It is the only switch left there. |

**A side effect that needed a fix.** With parts packed closely a page is full. A piece cut off with the Edges tool then found no room on its page and landed beyond it: 17 times in 76 on the sample. Such a piece now looks for a free place anywhere on its page, then on the other pages, then on a new one. On the sample all 76 pieces now land on a page; on a sphere of 166 faces all 165, where 43 used to miss even in rows.

## 3. Findings and what was done

"Fixed" means the text or behaviour was changed as proposed or to the same effect. Where another reviewer raised the same point, its number stands in brackets.

### 3.1 Vocabulary and accuracy (D)

| # | Sev. | Finding | Done |
|---|---|---|---|
| D1 | high | "Size and paper" clears undo and says nothing (W1, N2). | Fixed. "Apply arranges all parts again. New proportions also unfold the model again: joins and splits are lost. This cannot be undone." |
| D2 | high | "Pages at true scale" does not say what to do at the printer (W11, N15, C8). | Fixed. "Print at 100%, not fitted to the page". |
| D3 | high | "CNC machine" means a router to this audience; the note does not say the file holds lines only (W12, N16). | Fixed. "Cutting machine", "Lines only, for a laser cutter or cutting plotter". |
| D4 | high | The Visibility switches change the export, and nothing says so. | Fixed. Said in the hover text of the switches and of the section title; the Export dialog warns when edge numbers are off (N1). |
| D5 | medium | "To edit in a drawing tool" hides that cutters read SVG. | Fixed. "For drawing tools, and cutters that read SVG". |
| D6 | medium | "What lies outside a page is not printed" showed for every format, but only the PDF cuts the sheet into pages. | Fixed. The sentence follows the chosen format; the project file gets no warning. |
| D7 | medium | "Fold angles" does not say which angle (N11). | Fixed. Hover text, and a line in the legend while the angles show (H3). |
| D8 | medium | The threshold label does not name the angle; a hidden fold cannot be split. | Fixed. "Hide fold lines at this angle or more"; the hint gives the range and says that a hidden fold cannot be split. |
| D9 | medium | "Edge IDs" (W8, N10, C2). | Fixed. "Edge numbers". |
| D10 | medium | Short edges get no number; "outside the model" sounds like the 3D pane; a number beside a cut is lost when cutting. | In part. "Edges shorter than 6 mm carry none."; "Keep numbers off the model", "on the waste paper beside the cuts". The advice to read them before cutting is not added. |
| D11 | medium | "N edges have no room for a flap" gives no remedy (W5, N14). | Fixed. "… Glue them edge to edge." |
| D12 | medium | "N parts reach beyond the page" gives no remedy (N5). | Fixed. "… Arrange again, split what is too large, or choose larger paper." |
| D13 | medium | The Edges tool refuses without saying so, and does not say which part moves (W6). | In part. "Cannot join: both edges are on the same part". Which part moves is not said. |
| D14 | medium | "A machine needs none": at 0 mm outlines touch; what the gap is measured between is unsaid. | Fixed. "Measured between the outlines, flaps included. About 5 mm to cut by hand, 1 to 2 mm for a cutting machine." |
| D15 | medium | Modellers think of scale as 1:N. | Not done. An example ("a file in metres at 1:50 needs 20 mm") would be a third line under one field. See section 7. |
| D16 | medium | The dotted guide line is not in the legend (C20). | Fixed. "Guide line" appears in the legend while the pattern has one. |
| D17 | medium | A printed page has no key to its lines and no page total (N3, W22). | Fixed. Every PDF page carries the key in its bottom margin; page numbers read "Page 2 of 5". |
| D18 | medium | "Unfold again" reads as a new attempt (W3, N17). | Fixed. "This returns to the automatic pattern. What you moved, turned, joined or split is lost. You can undo this." |
| D19 | low | "Keep aspect ratio" (W10, N7, C1). | Fixed. "Keep proportions". |
| D20 | low | Tool names hide the keys and what the tool acts on (W19, N13, H5, H10). | Fixed. See 5.2. |
| D21 | low | The paper list has no measures. | Fixed. "A4 · 210 × 297 mm". "(ISO)" is not added: the measures settle it. |
| D22 | low | The 10 mm margin is stated nowhere. | Fixed. Hover text of "Paper". |
| D23 | low | "Colours" of what (W20)? | Fixed. "Part colours". |

### 3.2 Microcopy (W)

| # | Sev. | Finding | Done |
|---|---|---|---|
| W1 | high | See D1. | Fixed. |
| W2 | medium | "Start with a new model?" / "Start fresh": the button does not answer the title (N21, C7). | Fixed. "Start a new model?", "This closes the pattern. Nothing is stored in the browser: to keep your work, download the project file first.", button "New model". |
| W3 | low | See D18. | Fixed. |
| W4 | medium | The export warning names the fault, not the remedy. | In part. The remedy stands in the side panel, where the fault can be mended (D12); the dialog says what the PDF will lack. |
| W5 | medium | See D11. | Fixed. |
| W6 | medium | See D13. | Fixed. |
| W7 | medium | "Drop a 3D model here" is the headline, and a phone cannot drop (C6). | Fixed. "Open a 3D model", "Drop an OBJ, STL or Paper Craft project file here, or open one.", "Open a file", "Open the sample model". |
| W8 | medium | See D9. | Fixed. |
| W9 | medium | "Outside the model" does not say what goes outside (N18). | Fixed. "Keep numbers off the model". |
| W10 | medium | See D19. | Fixed. |
| W11 | medium | See D2. | Fixed. |
| W12 | medium | See D3. | Fixed. |
| W13 | medium | The triangle limit comes before the problem and names no next step (N4). | Fixed. "This model has 12,345 triangles; this prototype handles up to 5,000. Simplify it in a 3D program (look for "decimate") and try again." |
| W14 | medium | Two wordings for "file too large". | Fixed. One message, in one place. |
| W15 | low | Three file errors are dead ends (C9). | Fixed. Each says what to do; "surfaces" is "faces". |
| W16 | low | "Enter a size that makes the longest side between 1 mm and 3 m." (N20, C11) | Fixed. "The longest side must be between 1 and 3000 mm." |
| W17 | medium | The threshold field turns red outside 0 to 180 without saying the range. | Fixed. The hint gives it. |
| W18 | medium | Nothing says that a change under "Arrange" moves every part; "Reset" is unclear. | Fixed, by the owner's regrouping: the dialog says "A change arranges all parts again.", and the button reads "Reset to 5 mm". |
| W19 | low | See D20. | Fixed. |
| W20 | low | See D23. | Fixed. |
| W21 | medium | The message without WebGL leads with jargon and speaks of a "preview" (C3, N24). | Fixed. "The 3D model cannot be shown: this browser does not provide WebGL 2. Everything else still works." |
| W22 | low | A bare page number reads as an edge number. | Fixed. "Page 1 of 3", on screen and in PDF and SVG. |

### 3.3 Wording for a first-time user (N)

| # | Sev. | Finding | Done |
|---|---|---|---|
| N1 | high | The file contains only what the switches show; edge numbers start off, so the print did not say which edges to glue. | In part. The Export dialog now says: "Edge numbers are switched off: the pattern will not show which edges to glue together." The section keeps its name "Visibility" (section 4.4). |
| N2 | high | See D1. | Fixed. |
| N3 | high | Nothing says which way a mountain or a valley fold goes, on screen or on paper. | Fixed. A small peak and a small V in the legend, visible on a phone too; hover text; the key on every PDF page (D17). |
| N4 | high | See W13. | Fixed. |
| N5 | high | See D12. | Fixed. |
| N6 | medium | "Unfold", the key word, is explained nowhere. | Fixed. "Open a model, set its size, and get flat parts to print, cut, fold and glue." |
| N7 | medium | See D19. | Fixed. |
| N8 | medium | "Scale", "1 unit in the file": what is a unit? | In part. "A 3D file has no mm or cm: this one measures … units". The label stays "Scale"; two reviewers asked to keep the block as it is. |
| N9 | medium | "Flaps" is an unknown word. | Fixed. "Glue flaps", with hover text. |
| N10 | medium | See D9. | Fixed. |
| N11 | medium | See D7. | Fixed. |
| N12 | medium | Parts are joined and split, not edges (C5, C18). | Fixed. Tool "Join or split parts"; "Click to join the parts here", "Click to split the part here"; for touch "Join parts here", "Split part here". |
| N13 | medium | "Arrange" does not say that every part moves. | Fixed. "Arrange all parts again". |
| N14 | medium | See D11. | Fixed. |
| N15 | medium | See D2. | Fixed. |
| N16 | medium | See D3. | Fixed. |
| N17 | medium | See D18. | Fixed. |
| N18 | medium | See W9. | Fixed. |
| N19 | medium | "This model could not be unfolded." has no way forward. | Fixed. "… Try another file." |
| N20 | low | See W16. | Fixed. |
| N21 | low | See W2. | Fixed. |
| N22 | low | "Lie almost in one plane" is geometry talk. | Fixed. "A fold that stays almost flat needs no line." |
| N23 | low | Hover texts for five controls of the side panel. | Fixed. See 5.1. |
| N24 | low | See W21. | Fixed. |

### 3.4 Hover text and accessible names (H)

| # | Sev. | Finding | Done |
|---|---|---|---|
| H1 | high | The gap slider had no accessible name: its label held an `<output>` first. | Fixed. The label names the slider; a check holds it. |
| H2 | medium | A `title` on a label does not reach its control, so screen readers lose what moves into hover text. | Fixed. The hover text is given to the control as its description. Chromium exposes it (checked). |
| H3 | medium | Six terms of the side panel are not explained. | Fixed. See 5.1. For touch, the legend says what the fold angles mean while they show. |
| H4 | medium | Nine icon buttons had no hover name; five had the same words twice. | Fixed. Every icon button shows its name; no `title` is left. |
| H5 | medium | No hover text names its key; plus, minus and 0 worked only while a part had the focus. | Fixed. "Undo (Ctrl+Z)", "Redo (Ctrl+Y)", "55%, zoom to fit (0)", "Close (Esc)"; the three zoom keys now also work with the focus on nothing or on the tool bar. |
| H6 | medium | The keys for a selected part are written nowhere. | In part. The Select tool says them on hover; the pattern has them as its description for screen readers. No hover text on the transform widget itself: it would come up at every rest of the pointer while working. |
| H7 | medium | The 3D switches are not explained, and two were named "Part names". | Fixed. One "Part names" is left; "Dimensions" has hover text. |
| H8 | low | The legend does not explain its lines. | Fixed. Hover text on each entry (N3). |
| H9 | low | "Keep aspect ratio" is not explained. | Fixed. "Height, width and depth change together, so that the model keeps its shape." |
| H10 | low | "Measure (not in this prototype)": brackets are for keys. | Fixed. "Measure, not in this prototype". |
| H11 | low | Tooltips of the outer tools were cut off at 390 px. | Fixed. The tooltip is placed inside the window. |
| H12 | low | A canvas was named by its instructions, read in full at every focus. | Fixed. A short name ("3D model, with its cut edges in blue") and the keys as its description. |

### 3.5 Consistency (C)

| # | Sev. | Finding | Done |
|---|---|---|---|
| C1 | high | "Aspect ratio" and "proportions"; "anew" beside "again". | Fixed. |
| C2 | high | "ID" and "number". | Fixed. Also "Settings for edge numbers", after "Settings for nearly flat fold lines". |
| C3 | high | "3D preview" for the pane that is "3D model" everywhere else. | Fixed (W21). |
| C4 | medium | "2D pattern" beside "Pattern". | Fixed. The pane is "Pattern". |
| C5 | medium | See N12. | Fixed. |
| C6 | medium | "Choose", "Browse" and "Open" for one act. | Fixed. "Open" throughout (W7). |
| C7 | medium | See W2. | Fixed. |
| C8 | medium | "True scale" beside the "Scale" field. | Fixed (D2). |
| C9 | medium | "Surfaces", a third word for faces. | Fixed. |
| C10 | medium | The spoken name of a part had a middle dot. | Fixed. "Part A, Hall, selected, on page 1." |
| C11 | medium | A range in mixed units. | Fixed (W16). |
| C12 | medium | Two hints without a full stop. | Fixed. Rule in 4.1. |
| C13 | medium | "Dimensions" and "How big" beside "size". | Not done. "Dimensions" names the measured box, not the size, and is the owner's word; the question was praised by three reviewers. |
| C14 | low | "Beyond the page", "outside a page". | Fixed. "Beyond its page", "beyond a page". |
| C15 | low | "Percent". | Fixed. "Per cent"; "42% unfolded". |
| C16 | low | "Loaded" once; width before height. | Fixed. |
| C17 | low | "Hide folds" beside "fold lines". | Fixed. |
| C18 | low | The touch button and the mouse hint said different things. | Fixed (N12). |
| C19 | low | A project without a name got three names. | In part. "Pattern" in the SVG title and for a project file without a name. A model file without a name is still "Model": that is what it is. |
| C20 | low | "Guides" and "GUIDE"; no legend entry. | In part. The legend entry is there (D16). The group name in the SVG stays: it holds the page outline and the flap shading too. |
| C21 | low | A normal space before "mm" can break a line. | Not done. The gain is small, and non-breaking spaces are invisible in the source. |

## 4. Decisions

### 4.1 One name for each thing, one form for each kind of text

| Thing | Name |
|---|---|
| A connected piece of the pattern | part |
| What is glued behind the neighbour | glue flap (switch), flap (elsewhere) |
| The number on an edge | edge number |
| What "Keep …" keeps | proportions |
| The two panes | 3D model, Pattern |
| What the Edges tool does | join or split parts |
| Bringing a file in | open |
| The triangles of a model | faces; triangles for the limit only |
| Laying the parts out | arrange; "pack closely" for the tight way |

Labels, buttons and option notes carry no full stop. Hints, messages and hover text are sentences and end with one; the name of an icon button is a name and does not. A message says what is wrong, then what to do. A confirming button repeats the command that opened its dialog. A number and its unit are written "5 mm", "100%", "175", "A4 · 210 × 297 mm".

### 4.2 One tooltip

Before, tool buttons had a tooltip made by the style sheet from their `aria-label`, and seven other controls a native `title`. The hover reviewer proposed to keep both, by a rule. I replaced both with one tooltip, for three reasons:

- The owner made hover text the carrier of explanations in the side panel. A `title` on a label reaches neither a keyboard user nor a screen reader (H2).
- A tooltip made by the style sheet is cut off at the edge of the pane (H11) and cannot hold a sentence.
- Two kinds look and behave differently: one at once and dark, the other after a second and in the system's style.

The rule now:

| Control | Hover text | Where it is written |
|---|---|---|
| A button that shows only an icon | its name | `aria-label` |
| The same, with a key | name and key in brackets | `aria-label`, `aria-keyshortcuts` |
| A switch, a setting, a legend entry, a header button | one sentence that says what the label does not | `data-tip` |
| A button with a plain verb, a labelled field | none | |
| A canvas, a part of the pattern, the transform widget | none: it would come up at every rest of the pointer | |

The text shows after the mouse has rested for 0.4 seconds, and at once on keyboard focus. Esc hides it and does nothing else. It is placed under its control, or above where there is no room, and never over the edge of the window. Screen readers get the same words as the control's description. A finger gets no hover text.

This costs about forty lines in `js/app.js` and removes the tooltip rules from the style sheet and every `title` from the page.

### 4.3 What a phone gets instead

Nothing can be hovered on a phone, so nothing that is needed may stand in hover text alone. Checked for each explanation:

| Explanation | On a phone |
|---|---|
| Mountain and valley fold | The peak and the V in the legend; the key on the printed page. |
| Fold angles | A line in the legend while they show. |
| Edge numbers | The dialog behind their settings button; the note in the Export dialog. |
| Pack parts closely, the gap | The effect shows at once and can be undone; the dialog explains the gap. |
| Glue flaps, part names, part colours, page numbers, hide flat folds | The label, and the effect, which shows at once. |
| The header buttons | Each opens a dialog whose title names it. |
| The tools | Not covered: icons only. Open since the design review (P9). |

### 4.4 Where I chose differently from the reviewers

| Proposed | Done instead | Why |
|---|---|---|
| "Arrange by part outline" (C), "Fit parts closely" (N) | "Pack parts closely" (W, D) | It says what the user sees, and "off" then reads as "in rows", not as wasting paper. |
| Rename "Visibility" to "Show and print" (N1) | Name kept; the Export dialog warns | "Part colours" in the same list is not printed, so the new name would be wrong for one switch. The warning sits where the user decides. |
| "Keep numbers off the faces" (D) | "Keep numbers off the model" (W, N) | The owner's word, and a first-time user does not know "faces". |
| A hint line under "Arrange" (W18), under "Flaps" and "Fold angles" (D4, D7) | Hover text | The owner's decision. |
| `title` attributes (H) | One tooltip | Section 4.2. |
| "Size" for "Dimensions" (C13) | Kept | Section 3.5. |
| A legend key on page 1 of the PDF (N3) | On every page, in the margin | Pages get separated on the table. |

### 4.5 Part colours are for the screen

Every other switch under "Visibility" changes the export. "Part colours" does not: the colours help to tell parts apart while working, and printed they would cost ink and colour the model. The hover text says "On screen only: not exported." If you want them in the PDF and SVG, it is a small change.

## 5. The words now

### 5.1 Hover text of the side panel and the legend

| Control | Hover text |
|---|---|
| Visibility (section title) | What the pattern shows. The export shows the same, except the part colours. |
| Part names | The letter of each part and its name, in the pattern, on the model and in the export. |
| Part colours | A colour of its own for each part, in the pattern and on the model. On screen only: not exported. |
| Textures | Not in this prototype. |
| Glue flaps | Strips along cut edges for gluing to the neighbouring part, up to 5 mm wide. Off: none in the export either. |
| Edge numbers | The same number on the two edges that are glued together. |
| Page numbers | Page 1 of 3, and so on, in the corner of each page. |
| Fold angles | The angle between the two faces at each fold: 180° is flat, 90° is a box corner. |
| Hide nearly flat fold lines | Leaves out the lines of folds that stay almost flat. |
| Pack parts closely | Fits the parts into each other's free space, so that they take fewer pages. May turn them by 90°; keeps the gap. Off: in rows. |
| The three settings buttons | Settings for edge numbers; Settings for nearly flat fold lines; Settings for arranging |
| Dimensions (under the model) | The box around the model, with its height, width and depth. |
| Cut | Cut along this line. |
| Mountain fold | Fold away from you, so that the crease points up like a roof. |
| Valley fold | Fold towards you, so that the crease points down like a V. |
| Guide line | Where a flap begins on a flat area. Do not fold here. |

### 5.2 Hover text of the tool bar and the header

| Control | Hover text |
|---|---|
| Select | Select a part. Drag it to move it, drag its ring to turn it; the arrow keys and R do the same. |
| Edges tool | Join or split parts: click a cut edge to join, a fold line to split. |
| Measure, Note | Measure, not in this prototype; Note, not in this prototype |
| Undo, Redo | Undo (Ctrl+Z); Redo (Ctrl+Y). On a Mac: Cmd. |
| Arrange | Arrange all parts again |
| Zoom | 55%, zoom to fit (0); Zoom in (+); Zoom out (-) |
| New model | Close this pattern and start with another model. |
| Size and paper | Change the size of the model, its scale or the paper. |
| Unfold again | Unfold the model again, back to the automatic pattern. |
| Export | Download the pattern as PDF, DXF or SVG, or the project file. |
| Project name | Project name. Click to change it. |
| Divider | Drag, or use the left and right arrow keys, to make one pane wider and the other narrower. Home resets. |
| Keep proportions | Height, width and depth change together, so that the model keeps its shape. |
| Paper | Parts keep 10 mm clear of the edge of the paper. |
| X of a dialog; of the side panel; of the preview | Close (Esc); Hide side panel; Close preview |

### 5.3 Labels that changed

| Before | Now |
|---|---|
| Save paper | Pack parts closely |
| Edge IDs | Edge numbers |
| Flaps | Glue flaps |
| Colours | Part colours |
| Keep aspect ratio | Keep proportions |
| 2D pattern | Pattern |
| Join or split edges | Join or split parts |
| Arrange | Arrange all parts again |
| Drop a 3D model here; Browse files; Open a sample model | Open a 3D model; Open a file; Open the sample model |
| Start with a new model?; Start fresh | Start a new model?; New model |
| Outside the model | Keep numbers off the model |
| CNC machine | Cutting machine |
| Pages at true scale | Print at 100%, not fitted to the page |
| 1 (page number) | Page 1 of 3 |

## 6. Verification

**Tests.** `node --test` runs 57 tests, two of them new: the key and the page numbers of a printed page on three paper sizes, and the wording of the file messages. Of the eight tests that the new default broke, seven now say which layout they mean or measure real outlines instead of boxes; the eighth showed the fault described in section 2. `node tests/browser/run.mjs` runs 206 checks, 26 more than before: the app as it starts, the switches that both panes share, the colours of the pattern compared with those of the model, the gap dialog, the notes of the Export dialog, the hover text by mouse and by keyboard, Esc, the zoom keys, and that a finger gets no hover text. All pass, and the browser console stays clean.

**Layout.** The measuring script of the design review ran again with the new dialog: 11 screen sizes in 13 states each, 143 states, none with sideways scrolling, a control outside the window, two controls overlapping or a dialog larger than the screen. The 25 touch checks of that review pass as well.

**Looked at.** Screenshots of the editor, the side panel with a tooltip, part colours in both panes, all seven dialogs, the Import screen, the phone with its sheet, and page 1 of the sample PDF rendered to a picture.

**Not verified.** Everything ran in Chromium. No screen reader was run: that the description reaches one is read from the browser's accessibility tree. No native speaker other than the reviewers read the texts, and no first-time user tried them. No page was printed on paper.

## 7. Open points

**For you to decide**

1. **"Edge numbers".** All four reviewers who read the label asked for it, so I changed it. The design study and Pepakura say "Edge IDs". It is one word in four places if you want it back.
2. **Edge numbers at the start.** They are off, as the design study has them, and without them a print does not say what to glue where. The Export dialog now warns. Switching them on from the start would remove the cause; it also makes the first pattern busier.
3. **The key on printed pages.** New on every PDF page, in the bottom margin, 2.8 mm high. It is the one text that reaches whoever builds the model. Say if you want it switchable or gone.
4. **Part colours in the export.** Not exported (section 4.5).
5. **Scale as 1:N** (D15). Modellers think in ratios. A second field "1 :" beside the scale would serve them better than an example in a hint; it is a small feature, not a text.

**Deferred, with the reason**

| Point | Why it waits |
|---|---|
| Names of the tools on a touch screen (P9 of the design review) | Still icons only. Hover text does not reach a finger; a long press could, and needs a decision on the gesture. |
| Tooltips that can be hovered (A12 of the code review) | Esc now hides the tooltip, and it shows on keyboard focus. It still goes when the pointer leaves the control. |
| Which part moves in a join (D13) | Would lengthen the label beside the pointer. |
| Non-breaking spaces (C21), the group name in the SVG (C20) | Small gain. |
| German | The interface is English only. One reviewer read it as a German speaker; a translation was not asked for. |
