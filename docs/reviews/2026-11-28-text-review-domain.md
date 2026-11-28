# Text review: vocabulary and accuracy, by a paper modeller

Specialist report of 28 November 2026, one of five behind the [text review](2026-11-28-text-review.md). That document records what was done about each finding; the numbers here are the ones it uses (D1 to D23).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's persona: an experienced paper modeller who knows Pepakura Designer and Blender's "Export Paper Model", and cuts by hand, with a knife cutter and with a laser cutter.

Paths are relative to the repository.

## Summary

- The vocabulary is largely the hobby's own: parts, flaps, mountain and valley folds, and a flat-fold threshold of 175 with 180° as flat all match Pepakura.
- The weak spots are statements that are incomplete or wrong where it costs paper: what each export holds, that the Visibility switches change the exported file, that a size change cannot be undone, and which angle "Fold angles" means.
- Status and tool messages name the problem but seldom the remedy.
- Every statement about this app was read in the code; the app was not run. Remarks on other programs' wording are from memory.

## Findings

Each entry: current text, problem, → proposed text.

- **D1 · high · index.html:276.** "A new size or paper arranges the parts again. New proportions unfold the model anew." The undo history is cleared (js/state.js:170), while "Unfold again" promises undo. → "A new size or paper arranges the parts again; new proportions unfold the model anew. This cannot be undone."
- **D2 · high · index.html:334.** "Pages at true scale" The PDF only asks for unscaled printing (js/export.js:155); many print dialogs still default to "fit". → "One page per sheet. Print at 100%, not "fit to page""
- **D3 · high · index.html:336.** "CNC machine" / "For a laser cutter or a knife cutter" To this audience CNC means a router; and nothing says the file holds lines only (no numbers or names), in mm, with all pages in one file. → "Cutting machine" / "Laser or knife cutter. One file in mm: lines on layers, no text"
- **D4 · high · index.html:187.** "Flaps" Under "Visibility" the switches read as display only, yet every export follows them (js/export.js:5); the flap size appears nowhere. → "Flaps" with the hint "Up to 5 mm. Off: the export has none either"
- **D5 · medium · index.html:337.** "To edit in a drawing tool" Owners of cutters that read SVG cannot tell this is their format, or that it keeps the labels the DXF drops. → "For drawing tools and cutters that read SVG. In mm, with labels"
- **D6 · medium · js/app.js:335.** "What lies outside a page is not printed." Shown for every format, but only the PDF clips; SVG and DXF hold the whole sheet. → "The PDF cuts off what lies outside a page."
- **D7 · medium · index.html:196.** "Fold angles" The number is the angle between the faces (js/unfold.js:126); read as "fold by 170°" it means the opposite. → "Fold angles" with the hint "Between the two faces: 180° is flat"
- **D8 · medium · index.html:313, 316.** "Hide folds of this angle or more" / "In degrees: 180 is flat, 90 is the corner of a box." The label does not name the angle (Blender counts from flat, Pepakura as here), and nothing says that a hidden fold cannot be split (js/unfold.js:1062). → "Hide a fold when its faces meet at this angle or more" / "In degrees: 180 is flat, 90 is the corner of a box. 175 hides folds within 5° of flat. A hidden fold cannot be split."
- **D9 · medium · index.html:189, 190, 290.** "Edge IDs" / "Edge ID settings" Pepakura's term; the dialog itself says "number", which everyone understands. → "Edge numbers" / "Edge number settings"
- **D10 · medium · index.html:295–296.** "Two edges that are glued together carry the same number." / "Outside the model" / "On the flaps and on the paper beside the cuts, so that no number shows on the finished model" Edges under 6 mm get no number (js/unfold.js:1178); "outside the model" sounds like the 3D pane; a number beside a cut is lost on cutting out. → append "Edges shorter than 6 mm carry none." / "Keep numbers off the faces" / "On the flap, or on the waste paper beside the cut. Read those before you cut the part out."
- **D11 · medium · js/app.js:492.** "7 edges have no room for a flap." Names the problem, not the remedy. → "7 edges have no room for a flap. Glue them edge to edge, with a strip behind."
- **D12 · medium · js/app.js:20.** "3 parts reach beyond the page." No remedy, and oversized parts are not tiled. → "3 parts reach beyond the page. Move or split them, or choose larger paper."
- **D13 · medium · js/view2d.js:161.** "These two edges are on the same part" / "Click to join these two edges" The first gives no reason; the second does not say which part moves. → "Cannot join: the part would not lie flat" / "Click to join: the other part moves here"
- **D14 · medium · index.html:214.** "Room to cut by hand. A machine needs none." At 0 mm outlines may touch (js/nest.js:8), where a knife tears and a laser burns twice; what the gap is measured between is unsaid. → "Between outlines, flaps included. By hand 5 mm; a machine 1 to 2 mm."
- **D15 · medium · index.html:371.** "The file measures … units (height × width × depth)." Modellers think of scale as 1:N; nothing bridges to it. → append "Example: a file in metres at 1:50 needs 20 mm."
- **D16 · medium · index.html:169–171.** "Cut", "Mountain fold", "Valley fold" The dotted guide line (flap base where a flat area was cut; layer GUIDE in the DXF) is drawn but not explained. → add a fourth entry "Guide (no fold)"
- **D17 · medium · js/export.js:178.** `String(i + 1)`, printed as "2" A printed page has no key to the dashes and no page total; whoever builds from paper cannot tell mountain from valley. → "2 / 5 · solid: cut · dashes: mountain fold · dash-dot: valley fold"
- **D18 · medium · index.html:253.** "This makes a new pattern from the model. Parts you moved, joined or split go back to what the automatic unfold gives. You can undo it." "A new pattern" suggests another attempt; it is the same automatic result. → "This discards everything you moved, joined or split and returns to the automatic pattern. You can undo it."
- **D19 · low · index.html:363.** "Keep aspect ratio" A 2D term; line 276 already says "proportions". → "Keep proportions"
- **D20 · low · index.html:150–158.** "Select" / "Join or split edges" / "Undo" / "Redo" / "Arrange" The hover text hides the shortcuts; it is parts that are joined or split; Arrange also moves hand-placed parts. → "Select, move, turn (arrow keys, R)" / "Join or split parts" / "Undo (Ctrl+Z)" / "Redo (Ctrl+Y)" / "Arrange all parts again"
- **D21 · low · js/app.js:182, js/unfold.js:21.** "A4", "B5", "B4" No dimensions in the list; B5 here is ISO (176 × 250), not JIS (182 × 257). → "A4 · 210 × 297 mm", "B5 (ISO) · 176 × 250 mm", "B4 (ISO) · 250 × 353 mm"
- **D22 · low · index.html:374.** "Paper" The 10 mm margin kept free (js/unfold.js:47) is stated nowhere. → "Paper" with the hint "Parts keep 10 mm clear of the paper's edge."
- **D23 · low · index.html:133.** "Colours" Reads as the model's colours or textures; it tints each part. → "Colour per part"

## The Arrange switch (index.html:210)

Current: "Save paper" / "Packs the parts closely and may turn them".

- Label: "Pack parts closely" (18 characters)
- Hint: "Nests them by outline; may turn them 90°" (40 characters)

Why: the label says in plain words what the user sees, while "nest" is trade vocabulary that laser and cutting-machine users know and most hand modellers and Pepakura users do not, so it belongs in the hint, where it helps those who look for it and costs the others nothing.

## Good, keep as it is

- "Parts" (not islands or pieces) and "Flaps": Pepakura's words; "tabs" is Blender's and equally understood, so a change is not worth it.
- "Mountain fold" and "Valley fold", with dashes for mountain and dash-dot for valley.
- "Hide nearly flat fold lines" with 175 at the start: Pepakura's setting and default.
- "How big should the finished model be?", "1 unit in the file = … mm", and height × width × depth in the same order everywhere.
- "Unfold again", "Arrange" and "Size and paper" as button names.
- "Click to split along this fold", "Split here", "Join these edges".
- "This pattern is not stored anywhere. To keep it, download the project file first."
- "Project file" / "To open and continue later".
