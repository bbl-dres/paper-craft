# Text review: consistency of terms and form, by a technical editor

Specialist report of 28 November 2026, one of five behind the [text review](2026-11-28-text-review.md). That document records what was done about each finding; the numbers here are the ones it uses (C1 to C21).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. Only text that a user can see, hear from a screen reader or find in an exported file was in scope.

## Summary

The vocabulary is in good order: "part", "page", "pattern", "flap", "turn" and "gap" each stand alone; "sheet", "piece", "layout" and "rotate" never reach the user.
21 findings: 3 high, 10 medium, 8 low. The high ones are pairs of names for one thing: "aspect ratio" and "proportions", "ID" and "number", "3D preview" and "3D model".
Form is consistent apart from two hints without a full stop, one range in mixed units and "percent".
Exported files agree with the interface, except in the name of a project that has none (C19) and in the guide lines (C20).

Paths are relative to the repository. In the glossary, bare numbers are lines of index.html and the other files are in js/.

## Glossary

| Concept | Words in use | Recommended |
|---|---|---|
| Part | part (131, 194, 212, 253; app.js:20, 486; view2d.js:107) | part |
| Page, paper | page, one printed sheet (195, 334; app.js:20, 486; view2d.js:79); paper, the format (38, 264, 276, 374) | both, as two concepts |
| Pattern | pattern (30, 54, 147, 149, 237, 253); 2D pattern (142) | pattern |
| Turn, flap, gap, select, side panel | turn (82, 109, 210, 271); flap (187, 296; app.js:492); gap (212); select (109, 150; app.js:477); side panel (143, 177, 183) | each as it is |
| Edge, cut, fold | edge (109, 151, 295; view2d.js:161); cut (169, 296); fold (170, 171, 196, 311, 313); fold line (198, 199, 306) | edge, of the model; cut and fold, its two states; fold line, what is drawn |
| Edge number | ID (189, 190, 290); number (295, 296) | number |
| Face | faces (311); surfaces (mesh.js:44, 46); triangles (mesh.js:17; export.js:268) | faces; triangles for the limit only |
| Arrange | arrange (158, 207, 276); packs (210) | arrange |
| Unfold | unfold (41, 55, 91, 248, 256; app.js:141); again (41, 248, 256); anew (276); unfolding, the animation (106, 113, 127) | unfold, again |
| Model, file, project | model, the shape (31, 35, 54, 91, 232); file, what is opened (65, 368, 371); project, the model with its size, paper and pattern (26, 63, 76, 237, 338) | all three, as three concepts |
| Open | choose (55); browse (65); open (66, 338); loaded (82) | open |
| Size | size (38, 55, 89, 264, 276; app.js:172); how big (86); dimensions (132); proportions (276); aspect ratio (363) | size; proportions |
| Scale | scale, millimetres per file unit (366); true scale (334) | scale, for that factor only |
| Preview | unfolding preview (106, 113); preview (122); 3D preview, the pane (view3d.js:79) | preview, for the unfolding animation only |
| Join, split | join, split edges (151; view2d.js:160, 161); joined or split parts (253) | join, split, of parts |
| Export | export (44, 327); download (237, 334 to 343) | Export for the dialog, Download for its button |

## Findings

**C1, high.** index.html:363 "Keep aspect ratio"; index.html:276 "New proportions unfold the model anew." The hint warns about proportions, but the switch that changes them has another name; "anew" stands beside "Unfold again". Proposed: "Keep proportions"; "New proportions unfold the model again."

**C2, high.** index.html:189 and :290 "Edge IDs"; :190 "Edge ID settings". The explanation says "number" (:295, :296), as does "Page numbers"; the other settings button reads "Settings for nearly flat fold lines" (:199). Proposed: "Edge numbers"; "Settings for edge numbers".

**C3, high.** js/view3d.js:79 "The 3D preview needs WebGL 2, which this browser does not provide. The pattern still works." The pane is "3D model" everywhere else and "preview" is the animation; a leftover of M15. Proposed: "The 3D model is not shown: this browser does not provide WebGL 2. The pattern still works."

**C4, medium.** index.html:142 "2D pattern". The view switch (:30), the drawing (:147) and the tool bar (:149) say "Pattern". Proposed: "Pattern".

**C5, medium.** index.html:151 "Join or split edges". Parts are joined or split (:253); no edge is split. Proposed: "Join or split parts".

**C6, medium.** index.html:55 "Choose a model, set the finished size, unfold."; :65 "Browse files". Three verbs for one act (with "Open", :66), and a plural although one file is read. Proposed: "Open a model, set the finished size, unfold."; "Open a file".

**C7, medium.** index.html:240 "Start fresh". The button does not repeat the command that opened the dialog ("New model", :35), as "Unfold again" does (:41, :256). Proposed: "New model".

**C8, medium.** index.html:334 "Pages at true scale". "Scale" names a field of the size form (:366). Proposed: "Pages at true size".

**C9, medium.** js/mesh.js:44 "No surfaces were found in this file."; :46 "No usable surfaces were found in this file." A third word for faces, and the only file errors that do not begin with "This". Proposed: "This file has no faces."; "This file has no usable faces."

**C10, medium.** js/app.js:477, announced as "Part F · Hall selected, on page 2." The same part is labelled "Part F, Hall, page 2" (js/view2d.js:107); the middle dot is for the eye. Proposed: "Part F, Hall, selected, on page 2."

**C11, medium.** js/app.js:172, shown as "Enter a size that makes the longest side between 1 mm and 3 m." The other range reads "between 50 and 2000 mm" (:246), and the fields take millimetres. Proposed: "Enter a size that makes the longest side between 1 and 3000 mm." Keep "5,000 triangles" with its separator and typed values without: a field reads a comma as the decimal point (:16).

**C12, medium.** index.html:296 "On the flaps and on the paper beside the cuts, so that no number shows on the finished model", and the hint at :210. The other five hints end with a full stop (:89, :214, :276, :316, :371). Proposed: add the full stop. Rule: sentences, hints and messages end with one; labels, buttons, option notes and tags do not.

**C13, medium.** index.html:132 "Dimensions"; :86 "How big should the finished model be?" Two more names for what the button, the hint and the dialog call size (:38, :89, :264). Proposed: "Size"; "Size and paper".

**C14, low.** js/app.js:20 "1 part reaches beyond the page."; :335 "What lies outside a page is not printed." Two prepositions, and one page for several parts. Proposed: "1 part reaches beyond its page."; "3 parts reach beyond their pages."; "What lies beyond a page is not printed."

**C15, low.** index.html:137 "in percent"; js/app.js:524 "42 percent unfolded". American form. Proposed: "in per cent"; "42% unfolded" (as index.html:159).

**C16, low.** index.html:82 "The loaded model inside its bounding box, with width, height and depth marked." "Loaded" occurs once; the form's order is height, width, depth (:359 to :361). Proposed: "The model inside its bounding box, with height, width and depth marked."

**C17, low.** index.html:313 "Hide folds of this angle or more". The switch and the title hide fold lines (:198, :306). Proposed: "Hide fold lines at this angle or more".

**C18, low.** js/view2d.js:160 "Join these edges", "Split here". The hint for the same act reads otherwise (:161). Proposed: "Join these two edges", "Split along this fold".

**C19, low.** js/export.js:158 "Pattern" (PDF title), :309 "pattern" (file name), :303 "Project", :91 nothing (SVG title); js/mesh.js:40 "Model". A project without a name gets three names. Proposed: "Pattern" also at js/export.js:91 and :303 and at js/mesh.js:40.

**C20, low.** js/export.js:96 "page-1-guides"; :207 "GUIDE". Plural against singular, and the legend (index.html:169 to :171) has no name for this fourth line. Proposed: "page-1-guide"; a legend entry "Guide line".

**C21, low.** js/app.js:78, :172, :246; js/unfold.js:39. A normal space joins number and unit, so "2000" and "mm" can part at a line end. Proposed: a non-breaking space (U+00A0) before mm and MB.

## The Arrange switch

Label: "Arrange by part outline" (23 characters). Hint: "Parts sit closer and may turn; the gap stays." (45 characters).

Why: it keeps the interface's own words (arrange, part, turn, gap) and names the method that the switch changes, outlines instead of boxes, so that "off" no longer reads as wasting paper, "Save" stays free for keeping work, and "Packs" goes.

## Good, keep as it is

- Sentence case throughout; "3D", "2D", OBJ, STL, PDF, DXF, SVG and JSON in capitals; "Paper Craft" in two words wherever it is shown.
- No quotation marks, ellipses or ampersands; one dash, the spaced en dash (index.html:101, js/app.js:161); "×" with spaces; "%" closed up, units spaced.
- Counted messages go through one helper, with the verb agreeing (js/app.js:17).
- File errors: third person, "could not" for a failed attempt, present tense for a property, never "cannot"; the three form messages begin "Enter".
- "Cancel" discards, "Done" closes what already applies, the confirming button names the act; all six X buttons are "Close". "Export" opens, "Download" does.
- British spelling ("Colours", "millimetres") and en-GB numbers.
- Exports: page numbers, part letters and names, edge numbers and angles come from the helpers the screen uses.
