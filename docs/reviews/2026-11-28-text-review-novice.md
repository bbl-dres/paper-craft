# Text review: wording, by a first-time user

Specialist report of 28 November 2026, one of five behind the [text review](2026-11-28-text-review.md). That document records what was done about each finding; the numbers here are the ones it uses (N1 to N24).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's persona: someone who has never built a paper model, whose first language is German, and who uses the app on a laptop and on a phone. While the review ran, the owner decided that explanations in the side panel go into hover text, not into visible hint lines; the reviewer was told and took it into account.

## Summary

I got from the first screen to a PDF on laptop and phone, and most texts are short and plain. Three things cost me work: the print leaves out edge numbers without a word (N1), "Size and paper" discards my edits without a warning (N2), and nothing says which way a mountain or valley fold goes (N3). Error messages name the fault but seldom the remedy (N4, N5, N14, N19).
Side-panel explanations are hover texts, as the product owner decided (N9 to N11, N23, the Arrange switch); because a phone shows none, three labels there now explain themselves.

## The Arrange switch

- Label: `Fit parts closely` (17 characters)
- Hover text: `Fits parts into each other's free space and may turn them. The gap is kept.`
- If a visible hint returns: `May turn parts; keeps the gap`
- Why: it names what I see happen on the page; "Save paper" names only the aim and does not prepare me for parts that move and turn.

## Findings

"Now" is the current text, "New" the proposal.

**N1, high, index.html:182 and :340.** Now: "Visibility"; the Export dialog says nothing on this. Problem: the file contains only what the switches show, and edge numbers start switched off, so my print did not say which edges to glue. New: panel title "Show and print"; in Export, visible while they are off: "Edge numbers are off: the file will not show which edges to glue together." This is the one added line that pays off most.

**N2, high, index.html:276.** Now: "A new size or paper arranges the parts again. New proportions unfold the model anew." Problem: it hides that my edits are lost and undo is cleared (state.js:170); "anew" is rare. New: "Apply arranges all parts again. New proportions also unfold the model again: joins and splits are lost. This cannot be undone."

**N3, high, index.html:170, :171 and export.js:109.** Now: "Mountain fold", "Valley fold"; the PDF has no key. Problem: never explained, on screen or on paper; needed on the phone, so hover alone is not enough. New, visible: "Mountain fold ∧", "Valley fold ∨". Hover: "Fold away from you: the line sits on top, like a roof." and "Fold towards you: the line sits at the bottom, like a V." PDF, margin of page 1: "Solid: cut. Even dashes: mountain fold, away from you. Long and short: valley fold, towards you."

**N4, high, mesh.js:17.** Now: "This prototype handles models up to 5,000 triangles. This file has 12,345." Problem: most downloaded STL files are larger, and I do not know what triangles are or how to get fewer. New: "This model is too detailed: 12,345 triangles, the limit is 5,000. Simplify it in a 3D program first (look for "decimate")."

**N5, high, app.js:20 and :335.** Now: "2 parts reach beyond the page." and "What lies outside a page is not printed." Problem: says what is wrong, not what to do. New, footer: "2 parts reach beyond the page. Move them, arrange again or choose larger paper." Export: "2 parts reach beyond the page and will be cut off. First move them, arrange again or choose larger paper."

**N6, medium, index.html:55.** Now: "Choose a model, set the finished size, unfold." Problem: "unfold" is the key word of the app and is explained nowhere. New: "Load a model, set its size, and get flat parts to print, cut, fold and glue."

**N7, medium, index.html:363.** Now: "Keep aspect ratio". Problem: jargon; line 276 already says "proportions". New: "Keep proportions".

**N8, medium, index.html:366, :368, :371 and app.js:192.** Now: "Scale", "1 unit in the file =", "The file measures … units (height × width × depth)." Problem: must I fill this in too, what is a unit, and why does the field show "–" when the switch is off? New label: "Or set the scale". New hint: "A 3D file has no mm or cm. This one measures … units (height × width × depth). Needs "Keep proportions"."

**N9, medium, index.html:187.** Now: "Flaps". Problem: an unknown word to me, and nothing says what flaps are for. New label: "Glue flaps". Hover: "Strips along the edges that you glue to the next part."

**N10, medium, index.html:189, :190, :290.** Now: "Edge IDs", "Edge ID settings". Problem: "ID" is technical; they are numbers, and their purpose hides behind the settings button. New: "Edge numbers", "Edge number settings". Hover: "Edges with the same number are glued together."

**N11, medium, index.html:196.** Now: "Fold angles". Problem: how far I fold, or what remains? New hover: "The angle between two faces after folding: 180° is flat, 90° is a box corner."

**N12, medium, index.html:151 and view2d.js:160, :161.** Now: "Join or split edges", "Click to join these two edges", "Click to split along this fold", "These two edges are on the same part", "Join these edges", "Split here". Problem: parts are joined and split, not edges; the fourth text does not say that nothing can be done. New: "Join or split parts", "Click to join the two parts here", "Click to split the part along this fold", "Cannot join: both edges are on one part", "Join parts here", "Split part here".

**N13, medium, index.html:158.** Now: "Arrange". Problem: the name does not say that every part moves, also those I placed by hand. New: "Arrange all parts again".

**N14, medium, app.js:492.** Now: "3 edges have no room for a flap." Problem: is that a fault, and what do I do? New: "3 edges have no room for a flap. Glue them edge to edge."

**N15, medium, index.html:334.** Now: "Pages at true scale". Problem: it leaves out the one thing I must do in the print dialog. New: "Print at 100% (actual size)".

**N16, medium, index.html:336.** Now: "CNC machine", "For a laser cutter or a knife cutter". Problem: "CNC" is jargon and "knife cutter" is not the usual name. New: "Cutting machine", "For a laser cutter or a cutting plotter".

**N17, medium, index.html:253.** Now: "Parts you moved, joined or split go back to what the automatic unfold gives." Problem: I read it twice. New: "Your changes to the parts (moved, joined, split) are lost."

**N18, medium, index.html:296.** Now: "Outside the model", "On the flaps and on the paper beside the cuts, so that no number shows on the finished model". Problem: the label makes sense only after the long hint. New: "Keep numbers off the model", "Prints them on the flaps and beside the cuts instead."

**N19, medium, app.js:141.** Now: "This model could not be unfolded." Problem: no way forward. New: "This model could not be unfolded. Choose "New model" and try another file."

**N20, low, app.js:172.** Now: "Enter a size that makes the longest side between 1 mm and 3 m." Problem: I read it twice. New: "The longest side must be between 1 mm and 3 m."

**N21, low, index.html:240.** Now: "Start fresh". Problem: an idiom, and it hides that the pattern is thrown away. New: "Discard pattern".

**N22, low, index.html:311.** Now: "Where two faces lie almost in one plane, the fold between them does not need a line." Problem: "lie in one plane" is geometry talk. New: "A fold that stays almost flat needs no line."

**N23, low, index.html:194, :195, :198, :208, :214.** Now: "Part names", "Page numbers", "Hide nearly flat fold lines", "Reset", "Room to cut by hand. A machine needs none." Problem: the labels stay; these are their hover texts ("needs none" is hard for a non-native reader). New, in the same order: "The letter of each part, and its name if the file has one." "A number in the corner of each page." "Leaves out fold lines where the paper stays almost flat." "Back to the standard: fit closely, 5 mm gap." "Space for cutting between parts. A cutting machine needs 0 mm."

**N24, low, view3d.js:79.** Now: "The 3D preview needs WebGL 2, which this browser does not provide. The pattern still works." Problem: jargon first, no remedy. New: "This browser cannot show the model in 3D. The pattern still works. For 3D, use a current browser."

## Good, keep as it is

- "How big should the finished model be?" and "Size and paper can be changed later.": plain and reassuring.
- "This pattern is not stored anywhere. To keep it, download the project file first.": plain, and the remedy is a link.
- "Two edges that are glued together carry the same number." and "In degrees: 180 is flat, 90 is the corner of a box."
- "This file type is not supported. Use OBJ or STL, or a Paper Craft project file.": fault and remedy together, the model for N4, N5 and N19.
- Export: options named by purpose ("Print at home") and a button that follows the choice ("Download PDF").
- The icon-only header buttons on the phone each open a dialog whose title names them, so pressing is safe.
