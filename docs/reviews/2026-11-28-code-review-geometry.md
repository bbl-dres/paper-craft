# Code review: geometry core

Specialist report of 28 November 2026, one of five behind the [code review](2026-11-28-code-review.md). That document records what was done about each finding; the numbers here are the ones it uses (G1 to G11).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the fixes. The reviewer's test scripts were throw-away and are not kept; the checks that guard the fixes are in [tests/review.test.mjs](../../tests/review.test.mjs).

Method: fifteen Node scripts (`t1-suite.mjs` to `t15-roundtrip.mjs`) that load the real modules. All timings are Node v24, not a browser.

## Findings

**G1.** `[severity high] js/mesh.js:119` – Polygons are fan-triangulated from corner 0, so concave polygons give a wrong surface, silently. Scenario: an L-shaped OBJ face (area 3) becomes area 4 with back-facing triangles for 4 of 6 start corners. An L-shaped prism with n-gon caps gets area 15–16 instead of 12, has no open edges and passes every invariant. Verified by: ran t2. Suggested fix: ear clipping in the polygon's plane; at least detect and warn.

**G2.** `[severity medium] js/unfold.js:322, 324–336` – `mergePass` does quadratic work per refused edge (pairwise clash loop; `bestTurn(outline, outline)` is O(hull²)), roughly cubic on turned shapes. Scenario: top hat (cylinder plus brim), 5 000 triangles: 16 s. Column, 400 segments, 4 800 triangles: 10 s. Capped 1 250-gon cylinder: 7 s. A 4 900-triangle sphere: 0.6 s. It runs on the main thread (`app.js:100`). Verified by: ran t4, t6, t12 with a CPU profile (85 % in the clash loop for the hat, 53 % in `bestTurn` for the cylinder). Suggested fix: grid or BVH per piece; rotating calipers for the fit; a worker.

**G3.** `[severity medium] js/mesh.js:186–188` – "Outwards" is the signed volume about the file's origin. Scenario A: an open box is outward with its bottom at y ≤ 1 and inside out at y ≥ 5 (0 of 8 mountain folds). A terrain patch wound upwards is flipped to face down at y ≤ 0. Printed side and mountain/valley swap with position. Scenario B: a closed sphere of radius 1 about 1e6 units from the origin is turned inside out in 11 of 40 trials. Verified by: ran t2, t3, t13. Suggested fix: volume about the piece's centroid; for pieces with boundary edges keep the file's majority winding.

**G4.** `[severity medium] js/state.js:148, js/unfold.js:615` – Resizing in the editor keeps the cuts and only calls `arrange`; overlap is never re-checked. Scenario: sphere (12×6) unfolded at 100 mm, then width ×2: 12 face pairs overlap inside parts (197 mm² total, worst 52 mm²). Only "larger than the page" is warned; §9 names hand-made joins only. Verified by: ran t10. Suggested fix: a `validate(geo, pattern, paper)` reusing `trianglesOverlap` and the fit test; cut offending edges or offer to unfold again.

**G5.** `[severity medium] js/unfold.js:293 vs 432` – A ring-closing edge is accepted at 1e-4 mm in the merge's layout. `derive` and `repair` lay the part out along another tree, where such edges are up to 0.06 mm apart, and `repair` (run on every project load) cuts them. Scenario: shallow dome, 5 000 triangles, sag 0.3 % of width, 250 mm: 938 cuts before saving, 1 694 after reopening. Verified by: ran t9, t15. Suggested fix: test joined edges in `derive`'s layout before `autoUnfold` returns; give `repair` a looser tolerance.

**G6.** `[severity medium] js/unfold.js:662–679, 546` – `arrange` has no path for a part that does not fit: it spills into neighbouring pages that are also used, and `derive` takes the page from the box centre. Scenario: sample at height 320 mm on A4: 10 of 20 parts outside the printable area, 4 part boxes overlap, 18 pages counted. One 10 m triangle counts 32 pages. With `orient = false` (Arrange button, resize) a 150 × 250 mm part turned by hand lands 60 mm over the border although it fits turned back. Verified by: ran t1, t7. Suggested fix: reserve whole page spans; try +90°; take the page from the placement.

**G7.** `[severity low] js/unfold.js:727–750` – `edgeAction`, `joinEdge` and `repair` allow a join where both faces run along the edge in the same direction. Scenario: Möbius strip, split once, join the seam: 23 faces laid mirrored, preview at t = 0 is 130 mm off the model. `mergePass` refuses this (line 304). Verified by: ran t5. Suggested fix: same test there.

**G8.** `[severity low] js/unfold.js:651` – `[...facesOnly, ...outline]` is walked as one outline, so each one's closing edge is never tried. Scenario: tetrahedron fuzz on A4: 3 of 1 797 oversize placements fit with that edge level. Verified by: ran t8. Suggested fix: call `bestTurn` per outline.

**G9.** `[severity low] js/mesh.js:102–116` – Weld tolerance and minimum area use the box of all points, used or not; welding is by grid cell. Scenario: sphere r = 1 plus one unused vertex at x = 1e5 loses 64 faces; at 1e6 "No usable surfaces". Points 0.2 tol apart across a cell border stay apart (26 open edges on a cube soup). Verified by: ran t2, t13. Suggested fix: box of referenced points; search neighbouring cells.

**G10.** `[severity low] js/mesh.js:119–126` – Duplicate faces and T-junctions are not cleaned up. Scenario: one cube face written twice: 5 edges can never be joined or get a flap, 5 parts instead of 1. A cap polygon starting at a collinear corner leaves 3 open edges. Verified by: ran t2, t13. Suggested fix: drop identical faces; ear clipping solves the second.

**G11.** `[severity low] js/unfold.js:587–602` – Flap shape looks only at its own side. Scenario: 16-sided cone at 100 mm: one flap reaches 58 mm² across a fold of the face it is glued behind. Verified by: ran t11 (my own model of the glued position). Suggested fix: also limit lean and height by the mating face's corner angles.

## Sound, and not checked

At realistic sizes these held on about 20 meshes (two cubes sharing an edge or a vertex, plane, single triangle, cylinder, cone, torus, sphere, open box, sliver, terrain, scale [1, 5, 0.2]): every face in exactly one part, no overlapping faces inside a part, flat lengths equal 3D lengths, no flap over a face or flap of its part, parts inside pages whenever they fit (80 paper and size combinations), split-then-join, preview at t = 0 and t = 1 and rigid in between, `pageAt`/`pageOrigin`. 7 200 random edits, 1 200 `repair` runs on damaged patterns and 5 766 unfolds of random non-manifold meshes gave no exception or broken invariant. Not checked: browser timing, views, exports. Noted only: a binary STL with a NaN coordinate is accepted, and models below about 1 mm defeat the absolute 1e-4 mm tolerance.
