# Code review: export file formats

Specialist report of 28 November 2026, one of five behind the [code review](2026-11-28-code-review.md). That document records what was done about each finding; the numbers here are the ones it uses (E1 to E13).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the fixes. The reviewer's test scripts were throw-away and are not kept; the checks that guard the fixes are in [tests/review.test.mjs](../../tests/review.test.mjs).

Method: Node scripts that write the exports of several patterns, and Python scripts that open them with PyMuPDF, pypdf, pdfplumber, xpdf, lxml and ezdxf.

## Findings

**E1.** [high] export.js:19-23, 116 – Each part is written whole to the page of its box centre; nothing checks that it lies inside the page, and the PDF drops what is outside the MediaBox. Scenario: cube with 250 mm edges on A4, straight from `autoUnfold`: 51 of 90 segments reach outside the page. A part dragged 30 mm over the page edge loses 15 of 53 segments; parked beside the pages it vanishes. Effect: incomplete print, no message. Verified by: ran. Suggested fix: check parts against the page at export and warn or block; tile oversized parts.

**E2.** [medium] export.js:8, 58, 138 – SVG and DXF put pages in one row at pitch w + 10; the editor uses a two-column grid at w + 20; off-page geometry is kept. Scenario: six-page sample, part A parked right of page 2: it lands on page 3, with 13 line crossings in the DXF, 0 before. Effect: the cutter cuts through other parts. Verified by: ran. Suggested fix: the check from 1.

**E3.** [medium] export.js:84 – No `/ViewerPreferences << /PrintScaling /None >>`. Scenario: a viewer whose print default is "Fit" or "Shrink oversized pages". Effect: the page is shrunk to the printable area, so the print is a few percent too small. The page number, 3.8 mm above the paper edge (measured), falls in the unprintable margin. Verified by: format rule (ISO 32000-1, table 150); no printer tested. Suggested fix: add the key; move the number inside the 10 mm margin.

**E4.** [medium] unfold.js:823 and :66, via export.js:25 – The flap fold line on a cut between coplanar faces counts as a valley fold (`edgeConvex` is 0 for flat edges). Scenario: cube 250 mm on A4, whose faces are cut along their diagonals: 6 lines of 353.6 mm on layer VALLEY, although the cube has no concave edge. Effect: the cutter scores, and the builder folds, a joint that stays flat. Verified by: ran. Suggested fix: write the flap base of a flat cut as a guide line, not a fold.

**E5.** [medium] export.js:90-93 – PDF text keeps Latin-1 only; the rest becomes "?", including characters WinAnsiEncoding has (– ’ “ ” €). Scenario: group names "Dach – Süd", "Tower’s", "Крыша" give "Dach ? Süd", "Tower?s", "?????"; the SVG is right. Verified by: ran. Suggested fix: map the CP1252 extras to bytes 0x80–0x9F; embed a font for other scripts.

**E6.** [medium] export.js:58-63 – In the SVG, cut, mountain and valley all have stroke #000 and differ only by `stroke-dasharray`; the page outline and the filled flap shapes (closed along the fold) are ordinary paths. Effect: cutter software that sorts by colour and ignores dashes cuts folds, page frames and flap bases. Verified by: format rule; no cutter software tested. Suggested fix: the DXF colours; outline and fills in a separate guide group.

**E7.** [medium] export.js:26, 142 – Where two faces of one part touch along cut edges, the same cut line is written twice. Scenario: L-shaped prism 80 × 80 × 40 mm, auto-unfolded: 2 pairs of identical 40 mm CUT lines; sphere with 4 900 triangles: 10 pairs. Effect: double pass on a cutter. Verified by: ran. Suggested fix: remove duplicate and overlapping segments in `pages()`.

**E8.** [low] export.js:135 – `$INSUNITS` (introduced with the 2000 format) without `$ACADVER`, and no TABLES section. ezdxf reads the file as R12 in mm, lists only layers "0" and "Defpoints", and itself does not export `$INSUNITS` for R12. Effect: a reader may ignore the unit (factor 25.4); layers carry no colour; LF-only line ends. Verified by: ran ezdxf; AutoCAD and laser software not tested. Suggested fix: add `$ACADVER AC1009`, a LAYER table, CRLF.

**E9.** [low] unfold.js:600, via export.js:142 – Flaps on edges under 10 mm are triangles with a top of 0.001 × edge length. Scenario: sphere with 4 900 triangles: 1 295 of 8 942 DXF lines are shorter than 0.05 mm. Effect: dwell marks, needless moves. Verified by: ran. Suggested fix: drop segments under 0.05 mm.

**E10.** [low] export.js:89, 109-110 – PDF labels are centred with five guessed width classes. Measured error: 6.9 mm left for "Illinois illicit lily", 3.0 mm right for "WWWW MMMM" (3.6 mm type). Verified by: ran. Suggested fix: a Helvetica width table.

**E11.** [low] export.js:157, 181, 191, 209 – `version` is written but never read. Scenario: a file marked version 99 with another cut layout loads without a message, with 2 parts and 41 cuts instead of 6 and 45. `paper: "constructor"` passes the `PAPERS[...]` test, and `view.names3d` is saved but not restored. Verified by: ran. Suggested fix: refuse newer versions; use `Object.hasOwn`.

**E12.** [low] export.js:53, 216 – `esc` keeps control characters that XML forbids: a part name containing U+0001 makes the SVG unreadable (lxml rejects it). `fileName` returns "CON.pdf", "name..pdf", and half an emoji after `slice(0, 80)`. Verified by: ran. Suggested fix: strip those characters; trim dots; cut by code point.

**E13.** [low] export.js:117-124 – No binary-marker comment although streams hold bytes above 127; no line end before `endstream`; no /Info or /ID; Helvetica not embedded. Effect: readers accept the file; PDF/A or PDF/X preflight does not. Verified by: format rule. Suggested fix: add the comment, a title and an ID.

## Measured and correct

the PDF opens without repair in PyMuPDF, pypdf (strict), pdfplumber and xpdf; xref offsets and stream lengths are byte-exact, also with umlauts; page sizes are exact for all four papers; a 50 mm cube edge measures 50.000 mm in all three formats; lines are 0.25 mm wide, dashes 2/1 and 3/1/0.5/1 mm; text is upright; ( ) \ < > & ° · ä ö ü ß are right. The three formats hold the same segments in every case, the DXF is not mirrored, and all 128 switch combinations agree. The project round trip is exact (ids are renumbered); 4 900 triangles give a 0.49 MB PDF and a 255 KB project file. Not verified: AutoCAD, LightBurn, RDWorks, Inkscape, Illustrator, Affinity, print dialogs, real printers.
