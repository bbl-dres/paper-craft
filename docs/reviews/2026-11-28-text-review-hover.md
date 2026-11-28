# Text review: hover text and accessible names

Specialist report of 28 November 2026, one of five behind the [text review](2026-11-28-text-review.md). That document records what was done about each finding; the numbers here are the ones it uses (H1 to H12).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. While the review ran, the owner decided that explanations in the side panel go into hover text, not into visible hint lines; the reviewer was told and took it into account.

## Summary

- One control has no accessible name: the "Gap between parts" slider (H1).
- Nine icon-only buttons have no hover name, five controls expose the same words as name and as description, no hover text carries a key, no term is explained.
- All briefed keys work (run; minus read). Plus, minus and 0 act only while a part has the focus, so hover text cannot promise them yet (H5).
- Checked by reading and in headless Chromium through `tests/browser/driver.mjs`. No screen reader was run. No file was changed.

**Rule: hover text says only what the control does not show, written once, in one attribute.**

1. Icon only: the name, as `Name` or `Name (key)`. On `.tool` it is `aria-label` (plus `data-key`), shown by the CSS tooltip, since a tool has no other label and needs it on keyboard focus too. Elsewhere it is `title` alone, which is then also the accessible name.
2. A label that is a term: `title` on its `<label>`, one sentence, no full stop, never the label again.
3. Never: `aria-label` with `title`; `title` on a `.tool`; hover text on plain-verb buttons, labelled fields, canvases or parts. What a touch user needs is visible, or in the dialog the control opens.

## Inventory

Lines: index.html unless a file is named. Rows marked * get the CSS tooltip; nothing else does.

| Control (line) | Visible text | `aria-label` | `title` |
|---|---|---|---|
| Project name, header (26) | the name | Project name | Edit project name |
| Pattern, 3D model radios (29–31) | same | group: Show | |
| New model, Size and paper, Unfold again, Export (35–46) | same; icon alone below 1024 px | | same as text |
| Text buttons: Browse files, Open a sample model, Unfold model, Play unfolding, Reset (208), dialog buttons; link "download the project file" (237) | same | | |
| Fields: project name (77), size form (359–377), threshold (314) | label, some a hint | | |
| Switches: 3D ×3 (131–133), Visibility ×6 (187–198), Save paper (210), Outside the model (296), Keep aspect ratio (363) | label, two a hint | | |
| Gap slider (213) | Gap between parts, 5 mm, hint | none, and no name | |
| Unfolding slider (119) | Folded, Flat, 0% | Unfolding progress, from folded to flat | |
| Export options ×5 (334–338) | title, note, file type | | |
| Canvases ×3 (82, 109, 271) | | 139 to 162 characters: content, then keys | |
| Divider (137) | grip | Width of the 3D model pane, in percent. Drag, or use… | |
| 3D labels (view3d.js:382, 389) | W 100 mm; part names | | |
| Pattern (147); its parts, `role="button"` (view2d.js:107) | letter, name | Pattern: 2 parts on 1 page (app.js:487); Part A, Hall, page 1 | |
| Transform widget (view2d.js:179) | X, Y | | |
| Edges label, touch button (view2d.js:160) | Click to join these two edges…; Join these edges, Split here | | |
| Tools* (150–164) | icons; zoom shows 100% | Select; Join or split edges; Measure (not in this prototype); Note (not in this prototype); Undo; Redo; Arrange; 100%, zoom to fit (app.js:30); Zoom in; Zoom out | |
| Legend (169–171) | Cut; Mountain fold; Valley fold | | |
| Play or Pause (114), Close preview (122), Hide side panel (183), Close ×6 (233–328) | icon | Pause, Play (app.js:522); Close preview; Hide side panel; Close | |
| Show side panel (143), settings ×2 (190, 199) | icon | Show side panel; Edge ID settings; Settings for nearly flat fold lines | same as `aria-label` |
| Footer, `role="status"` (218) | parts, pages, paper, warnings | | |
| GitHub link (349) | icon | Source code on GitHub (opens in a new tab) | Source code on GitHub |

## Findings

**H1** [high] index.html:211–215. Current: `<label class="slider">…<output class="num" id="arrange-gap-text" for="arrange-gap">…<input type="range" id="arrange-gap" …>`. The label's first labelable element is the `<output>`, so the slider has no accessible name (Chromium: name "", `labels.length` 0). Proposed: `<label class="slider" for="arrange-gap">` (checked: it is then named).

**H2** [medium] index.html:210. Current: `<span class="hint switch__hint">Packs the parts closely and may turn them</span>`, inside the label. A `title` on a `<label>` does not reach its control (checked), so this hint, today part of the checkbox's name, is lost to screen readers once it becomes hover text. Proposed: every `title` goes on the `<label>`, plus one line after app.js:572: `for (const label of document.querySelectorAll('label[title]')) if (label.control) label.control.title = label.title;` (checked: it becomes the control's description). Needs H1.

**H3** [medium] index.html:187–214. Current: no `title`; the hint of H2; `<span class="hint">Room to cut by hand. A machine needs none.</span>`. Six terms and "Reset" are not explained. Proposed, on each `<label>`, for Reset on the button (the two settings buttons: H4):

- Flaps: `title="Tabs on the cut edges, to glue the parts together"`
- Edge IDs: `title="Numbers on the cut edges: two edges with the same number are glued together"`
- Part names: `title="The letter and name of each part, printed on it"`
- Page numbers: `title="A number in the bottom right corner of each page"`
- Fold angles: `title="The angle between the two faces at each fold: 180° is flat, 90° a box corner"`
- Hide nearly flat fold lines: `title="Leaves out fold lines where two faces lie almost in one plane"`
- Save paper: `title="Packs the parts closely and may turn them"`
- Gap between parts: `title="Room to cut by hand; a machine needs none"`
- Reset: `title="Back to a 5 mm gap with Save paper on; arranges the parts again"`

Touch: every effect shows at once (Save paper, the gap and Reset as one undo step), and the two settings dialogs explain Edge IDs and flat folds. Only Fold angles loses something that matters: the numbers do not show whether 120° is the fold or what remains. Carry it in the legend under the pattern, while the switch is on, without script: `<span class="legend__angle">120° = angle between the two faces</span>`, `.legend .legend__angle { display: none; }`, `body:has([data-view="foldAngles"]:checked) .legend .legend__angle { display: inline-flex; }`.

**H4** [medium] No hover name: index.html:114 `aria-label="Pause"`, :122 `aria-label="Close preview"`, :183 `aria-label="Hide side panel"`, :233, :249, :265, :291, :307, :328 `aria-label="Close"`. Name and description identical (Chromium exposes both): :143 `aria-label="Show side panel" title="Show side panel"`, :190 `aria-label="Edge ID settings" title="Edge ID settings"`, :199 `aria-label="Settings for nearly flat fold lines" title="Settings for nearly flat fold lines"`. Nearly identical: :349 `aria-label="Source code on GitHub (opens in a new tab)" title="Source code on GitHub"`, :26 `aria-label="Project name" title="Edit project name"`. Proposed, `title` in place of `aria-label`: `title="Pause"` (app.js:522 then sets `title`), `title="Close preview"`, `title="Hide side panel"`, `title="Close"`, `title="Show side panel"`, `title="Settings for edge IDs"`, `title="Settings for nearly flat fold lines"`, `title="Source code on GitHub, opens in a new tab"`. At :26 keep `aria-label="Project name"`, delete the `title`.

**H5** [medium] index.html:150, :155, :156, :159, :163, :164. Current: `aria-label="Select"`, `aria-label="Undo"`, `aria-label="Redo"`, `aria-label="100%, zoom to fit"`, `aria-label="Zoom in"`, `aria-label="Zoom out"`. No tooltip names its key; and view2d.js:409 hears plus, minus and 0 only while a part has the focus (run: with the focus on `body` or a tool, "+" does nothing), unlike R (app.js:555). Proposed: after styles.css:130 add `.tool[data-key]::after { content: attr(aria-label) " (" attr(data-key) ")"; }`; then `aria-label="Select" data-key="Esc"`, `aria-label="Undo" data-key="Ctrl+Z" aria-keyshortcuts="Control+Z"`, `aria-label="Redo" data-key="Ctrl+Y" aria-keyshortcuts="Control+Y Control+Shift+Z"`. Only once the handler at app.js:532 passes `+`, `=`, `-` and `0` to `patternView` while the focus is on `body` or `#title-unfold`: `data-key="0"` at :159, `data-key="+"` at :163, `data-key="-"` at :164.

**H6** [medium] view2d.js:179. Current: `<g class="widget" transform="…">`, no text. R, Shift+R, the arrow keys and Shift for free turning are written nowhere, for anyone. Proposed, as the group's first child: `<title>Drag an arrow to move, the ring to turn (Shift: freely). Keys: arrows 1 mm, with Shift 10 mm; R and Shift+R 45°</title>` (the overlay is redrawn on every pointer move: confirm by hand that the tooltip appears). For screen readers, at index.html:147 `aria-describedby="keys-2d"` with `<p class="vh" id="keys-2d">Arrow keys move the selected part, R turns it, Escape goes one step back.</p>`.

**H7** [medium] index.html:131–133. Current: `<span>Part names</span>`, `<span>Dimensions</span>`, `<span>Colours</span>`, no `title`. Not explained, and two checkboxes are both named "Part names" (:131, :194). Proposed: `title="A label on every part of the model; the selected part always has one"`, `title="The box around the model, with its width, height and depth"`, `title="A colour of its own for each part"`. Touch: the effect shows at once; hover is enough.

**H8** [low] index.html:169–171. Current: `<span><svg …>…</svg>Cut</span>` and its two neighbours, no `title`. Mountain and valley are not explained. Proposed: `title="Solid line: cut here"`, `title="Dashed line: fold away from you, the crease is a ridge"`, `title="Dash-dot line: fold towards you, the crease is a groove"`. Touch: these are the standard terms; hover is enough.

**H9** [low] index.html:363. Current: `<span>Keep aspect ratio</span>`, no `title`. Proposed, on the label: `title="Height, width and depth change together, so the model keeps its shape"`. Touch: the other fields follow while typing; hover is enough.

**H10** [low] index.html:152, :153, :158. Current: `aria-label="Measure (not in this prototype)"`, `aria-label="Note (not in this prototype)"`, `aria-label="Arrange"`. Brackets are for keys, and "Arrange" does not say that every part moves. Proposed: `aria-label="Measure, not in this prototype"`, `aria-label="Note, not in this prototype"`, `aria-label="Arrange all parts"`. Phones never show the two unbuilt tools (styles.css:372, :530).

**H11** [low] styles.css:117–119. Current: `left: 50%; … transform: translateX(-50%);`. The tooltips of the outer tools leave the pane: at 390 px "43%, zoom to fit" is cut by 21 px (measured). Proposed: `.toolbar .tool:first-child::after { left: 0; transform: none; }`, `.toolbar .tool:last-child::after { left: auto; right: 0; transform: none; }`.

**H12** [low] index.html:109, likewise :82, :271, :137. Current: `aria-label="The model with its cut edges in blue. Drag or use the arrow keys to turn it. Pinch, scroll or use plus and minus to zoom. Click or tap a part to select it."`. The name is the instructions, said in full at every focus. Proposed: `aria-label="3D model" aria-describedby="keys-3d"` with `<p class="vh" id="keys-3d">Cut edges are blue. Arrow keys turn the model, plus and minus zoom. Click or tap a part to select it.</p>`.

## Good, keep as it is

- Header buttons: `title` equal to the label, as decided; Chromium drops the duplicate description (checked). On touch each icon is safe to try: it opens a dialog with a heading.
- The `.tool` tooltip from `aria-label`, on keyboard focus too. The zoom button's name starts with what it shows; tests/browser/run.mjs:217 holds with every proposal.
- Export options, Scale, "Outside the model" and the threshold field explain themselves in visible text.
- No `title` on canvases, parts or the divider: it would appear at every rest of the pointer.
