# Text review: microcopy, by a UX writer

Specialist report of 28 November 2026, one of five behind the [text review](2026-11-28-text-review.md). That document records what was done about each finding; the numbers here are the ones it uses (W1 to W22).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes.

## Summary

The copy is plain and consistent: short sentences, British English and sentence case hold everywhere, and most labels say what they do.
The weak point is consequences. One dialog discards hand work for good without saying so, and several messages name a problem but not the next step.
A few things carry two names (IDs and numbers, aspect ratio and proportions, three wordings for "New model").
22 findings: 1 high, 15 medium, 6 low.

## Findings

**W1, high, index.html:276** (behaviour: js/state.js:170)
- Current: "A new size or paper arranges the parts again. New proportions unfold the model anew."
- Problem: "Apply" discards hand placements (with new proportions also joins and splits) and clears undo; the hint says neither.
- Proposed: "A new size or paper moves all parts to new places. New proportions also reset your joins and splits. This cannot be undone."

**W2, medium, index.html:232, 237, 240**
- Current: "Start with a new model?" / "This pattern is not stored anywhere. To keep it, download the project file first." / "Start fresh"
- Problem: The button does not echo the title, the loss is only implied, and the first sentence is untrue just after a project download.
- Proposed: "Start a new model?" / "This closes the pattern on screen. The browser keeps nothing: to keep your work, download the project file first." / "Start new model"

**W3, low, index.html:253**
- Current: "This makes a new pattern from the model. Parts you moved, joined or split go back to what the automatic unfold gives. You can undo it."
- Problem: The result is the automatic pattern again, not a new one; "it" has no referent.
- Proposed: "This resets the pattern to the automatic unfold. Parts you moved, turned, joined or split lose those changes. You can undo this."

**W4, medium, js/app.js:335**
- Current: "2 parts reach beyond the page. What lies outside a page is not printed."
- Problem: Names the fault, not the remedy.
- Proposed: "2 parts reach beyond the page. What lies outside a page is not printed: move the parts or use Arrange first."

**W5, medium, js/app.js:492**
- Current: "3 edges have no room for a flap."
- Problem: No consequence, no remedy; the user cannot tell whether the pattern is broken.
- Proposed: "3 edges have no room for a flap. Glue them edge to edge."

**W6, medium, js/view2d.js:161**
- Current: "These two edges are on the same part"
- Problem: Gives the reason without the outcome; it reads as information while the tool is refusing.
- Proposed: "Cannot join: both edges are on the same part"

**W7, medium, index.html:62, 63, 65, 66**
- Current: "Drop a 3D model here" / "OBJ, STL or a Paper Craft project file" / "Browse files" / "Open a sample model"
- Problem: On a phone nothing can be dropped, yet dropping is the headline; there is only one sample.
- Proposed: "Open a 3D model" / "Drop an OBJ, STL or Paper Craft project file here, or choose one" / "Choose a file" / "Try the sample model"

**W8, medium, index.html:189, 290, 190**
- Current: "Edge IDs" (switch and dialog title) / "Edge ID settings"
- Problem: The dialog explains them as "the same number" (:295): two names for one thing, and "ID" is database language.
- Proposed: "Edge numbers" / "Edge number settings"

**W9, medium, index.html:296**
- Current: "Outside the model" + "On the flaps and on the paper beside the cuts, so that no number shows on the finished model"
- Problem: The label does not say what goes outside, and the hint is long for a 320 px sheet.
- Proposed: "Keep numbers off the model" + "Prints them on the flaps and beside the cuts instead"

**W10, medium, index.html:363**
- Current: "Keep aspect ratio"
- Problem: The hint at :276 calls the same thing "proportions"; a solid has no single aspect ratio.
- Proposed: "Keep proportions"

**W11, medium, index.html:334**
- Current: "Pages at true scale"
- Problem: Describes the file, not the one thing the user must do at the printer.
- Proposed: "Print at 100%, not fitted to the page"

**W12, medium, index.html:336** (content: js/export.js:209–226)
- Current: "CNC machine" / "For a laser cutter or a knife cutter"
- Problem: The DXF holds lines only, no edge numbers or part names, and the note does not say so; "CNC machine" is a device where "Print at home" is a task.
- Proposed: "Cut by machine" / "Lines only, for a laser or knife cutter"

**W13, medium, js/mesh.js:17**
- Current: "This prototype handles models up to 5,000 triangles. This file has 12,345."
- Problem: The limit comes before the problem, and there is no next step.
- Proposed: "This model has 12,345 triangles; this prototype handles up to 5,000. Simplify it in a 3D program and try again." (count unknown: "more than 5,000 triangles")

**W14, medium, js/app.js:78, js/mesh.js:42**
- Current: "This file is larger than 25 MB." / "This file is larger than 25 MB. A model of up to 5,000 triangles is far smaller."
- Problem: Two wordings for one error; neither says what to do.
- Proposed, both: "This file is larger than 25 MB. Simplify the model to 5,000 triangles or fewer and try again."

**W15, low, js/mesh.js:18, 44, 46**
- Current: "This file contains a coordinate that is not a number." / "No surfaces were found in this file." / "No usable surfaces were found in this file."
- Problem: Each is a dead end, and "usable" explains nothing.
- Proposed: "This file is damaged: a coordinate is not a number. Export it again from your 3D program." / "This file contains no surfaces. Export the model as a mesh and try again." / "Every surface in this file is empty or malformed. Export the model again."

**W16, low, js/app.js:172**
- Current: "Enter a size that makes the longest side between 1 mm and 3 m."
- Problem: Hard to parse, and "size" is wrong when the entry was a scale.
- Proposed: "The longest side must be between 1 mm and 3 m."

**W17, medium, index.html:316** (behaviour: js/app.js:461–466)
- Current: "In degrees: 180 is flat, 90 is the corner of a box."
- Problem: An entry outside 0 to 180 turns red and is replaced on leaving, without a word; the range appears nowhere.
- Proposed: "In degrees, from 0 to 180: 180 is flat, 90 is the corner of a box."

**W18, medium, index.html:207, 208**
- Current: "Arrange" / "Reset"
- Problem: Nothing says that a change here moves every part at once, hand-placed ones included; "Reset" reads as "reset the arrangement" but restores the two settings.
- Proposed: "Arrange" with a hint below it, "A change here arranges all parts again." / "Use defaults"

**W19, low, index.html:150, 151, 158** (tooltips)
- Current: "Select" / "Join or split edges" / "Arrange"
- Problem: The first tool also moves and turns; it is parts that are joined or split; "Arrange" hides that every part moves.
- Proposed: "Select, move, turn" / "Join or split parts" / "Arrange all parts"

**W20, low, index.html:133**
- Current: "Colours"
- Problem: Colours of what? Its neighbour is "Part names".
- Proposed: "Part colours"

**W21, medium, js/view3d.js:79**
- Current: "The 3D preview needs WebGL 2, which this browser does not provide. The pattern still works."
- Problem: Leads with jargon, keeps "preview", a word this pane no longer uses, and on the Import screen there is no pattern yet.
- Proposed: "This browser cannot show the model in 3D (no WebGL 2). Everything else still works."

**W22, low, js/view2d.js:80, js/export.js:102, 178**
- Current: the page number, "1"
- Problem: A bare digit reads as an edge number and does not show whether a sheet is missing.
- Proposed: "Page 1 of 3"

## The "Save paper" switch

- Label: **Pack parts closely** (18 characters)
- Hint: **Fewer pages. Keeps the gap; may turn parts.** (43 characters)

Why: the label says what the switch does, so that "off" reads as "in rows, not packed", and the hint keeps the benefit and answers what the label leaves open: whether the gap survives, and why a part has turned.

## Good, keep as it is

- "How big should the finished model be?" with "Size and paper can be changed later."
- "1 unit in the file =" with "The file measures … units (height × width × depth)."
- "Unfold the model again?" answered by "Unfold again"; "Download PDF" following the chosen format.
- "Click to join these two edges", "Click to split along this fold"; for touch "Join these edges", "Split here".
- "This file type is not supported. Use OBJ or STL, or a Paper Craft project file."
