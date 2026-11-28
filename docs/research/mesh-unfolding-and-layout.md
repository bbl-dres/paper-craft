# Mesh unfolding and page layout: reusable code and prior art

Research date: 2026-11-28. Scope: public code and published algorithms for (1) unfolding a low-poly triangle mesh into flat papercraft parts and (2) arranging those parts on pages, judged against the project constraints (MIT licence, vanilla JavaScript as native ES modules, no build step).

How to read the verification marks used throughout:

- **[V]** verified in this session by opening the repository's LICENSE file, manifest, source file, README or the GitHub/npm metadata API for that repository.
- **[I]** inferred, taken from a secondary source, or recalled from general knowledge; not confirmed against the primary source.

Source files were read through a page-fetching tool that summarises content, so line counts are estimates and descriptions of code internals are as reported from the raw file, not line-by-line audits.

## 1. Summary and recommendation

**Unfolding: write it ourselves, as planned.** No mature, permissively licensed, drop-in JavaScript unfolder exists. Every established implementation (Blender's Export Paper Model, rodrigorc/papercraft, osresearch/papercraft, PolyZamboni) is GPL: ideas only. The planned baseline, greedy island merging in edge-priority order with overlap and page-fit tests, is the design the Blender add-on uses and suits low-poly models. Two small MIT sources are worth porting from:

- `hermes98761234/papercraft-unfolder` (TypeScript, dependency-free library files of 3 to 7 KB): mesh clean-up, convex overlap test, hull and minimum-area rotation, flap placement, OBJ/STL parsing, shelf packing. Its unfolder is weaker than our baseline, so take the helpers only. It is a single-commit, zero-star, AI-assisted repository: unproven, so test whatever is ported.
- `felixfeliz/paperfoldmodels` (Python, about 370 lines): a compact reference for Straub and Prautzsch's "spanning tree, then cut overlaps apart by greedy set cover".

**Packing: vendor `maxrects-packer`, or write a shelf packer.** `soimy/maxrects-packer` (MIT) ships a self-contained, dependency-free ES module supporting multiple fixed-size bins, 90 degree rotation, padding and a border, which maps directly on to pages, margins and part spacing. A self-written shelf packer of about 40 lines is a sound first version; the larger gain is rotating each part to its minimum-area bounding box before packing. True-shape nesting (SVGnest, MIT) is large and tied to the DOM and Web Workers; not for a first release.

**Licensing cautions.**

- GPL sources: do not copy, vendor or closely transliterate. Implement from the descriptions in section 5, not with the GPL source open alongside.
- Research code from Takahashi et al., Zawallich (LZaw/Unfolding) and Jack000/Deepnest has no standard licence: treat as all rights reserved.
- MIT and ISC require the copyright notice to travel with the code: keep headers in vendored or ported files and add a third-party notices file.
- SVGnest bundles Clipper under the Boost Software License 1.0, permissive but not on the agreed list.

## 2. Mesh unfolding

### 2.1 Candidates

| # | Name and URL | Licence (where seen) | Language, size | Last activity | What it does | Verdict |
|---|---|---|---|---|---|---|
| 1 | Export Paper Model, Blender add-on. https://github.com/addam/Export-Paper-Model-from-Blender | GPL-3.0-or-later [V: `blender_manifest.toml`]. No LICENSE file; GitHub reports no licence; `__init__.py` header says only "Free software. Please share and reuse." | Python. `unfolder.py` about 800 lines, `nesting.py` about 85 lines | 2026, maintained (v1.4.2) | Greedy island merging in edge-priority order, overlap and page-fit checks, flaps, page nesting, SVG/PDF export | Ideas only (copyleft, do not copy code) |
| 2 | osresearch/papercraft. https://github.com/osresearch/papercraft | GPL-2.0 [V: `LICENSE.txt`, API] | C, repository 195 KB | 2018, unmaintained | STL to SVG. Breadth-first growth from a start face with a collision check and a slight preference for coplanar neighbours. No flaps, no packing | Ideas only (copyleft, do not copy code) |
| 3 | rodrigorc/papercraft. https://github.com/rodrigorc/papercraft | GPL-3.0-or-later [V: README, API] | Rust, large desktop application | 2026, maintained | Interactive editor: click edges to join or split, toggle flap side, highlight overlaps, "repack pieces"; imports OBJ, PDO, STL | Ideas only (copyleft); good interaction reference |
| 4 | felixfeliz/paperfoldmodels. https://github.com/felixfeliz/paperfoldmodels | MIT [V: `LICENSE` "Copyright (c) 2019 Felix Scholz", API] | Python, one file of about 370 lines; needs OpenMesh, NetworkX, NumPy | 2022, dormant | Straub and Prautzsch steps 1 and 2: minimum spanning tree of the dual graph, unfold, find overlapping triangle pairs, greedy set cover to choose extra cuts, one SVG per part | Port (permissive), as a reference for set-cover overlap removal |
| 5 | hermes98761234/papercraft-unfolder. https://github.com/hermes98761234/papercraft-unfolder | MIT [V: `LICENSE` "Copyright (c) 2026 hermes98761234", API, README] | TypeScript. `mesh.ts` 6.4 KB, `unfold.ts` 5.9 KB, `geometry.ts` 3.1 KB, `layout.ts` 7.3 KB, `parsers.ts` 2.7 KB, `svg.ts` 4.1 KB, `decimate.ts` 6.0 KB | 2026-10, single commit, 0 stars | Complete browser pipeline: parse, clean, decimate, spanning-tree unfold with first-fit splitting, flaps, rotation, shelf packing, SVG | Port (permissive), helpers only; unproven |
| 6 | Jochem77/papercraft-pattern-maker. https://github.com/Jochem77/papercraft-pattern-maker | GPL-3.0 [V: API, README] | JavaScript, builds to a single HTML file | 2026-11, new and active | Browser tool; large non-overlapping parts, merges tiny leftovers, adaptive flaps, true-shape packing with 24 rotations | Ideas only (copyleft, do not copy code) |
| 7 | PolyZamboni, Blender add-on. https://github.com/AntonFlorey/PolyZamboni | GPL-3.0 [V: API, README] | Python | 2026, maintained | Manual cut and glue editing with live unfoldability feedback; auto-unfold that grows loops of faces around an axis; greedy flap placement | Ideas only (copyleft, do not copy code) |
| 8 | LZaw/Unfolding (Zawallich, tabu search). https://github.com/LZaw/Unfolding | No LICENSE file [V: API reports none]. README says the code may be used "as you like" and that submodules are licensed separately | C++17 with Eigen and libigl, repository about 100 KB | 2024 | Steepest-edge initial unfolding, then tabu search that re-parents overlapping faces until a single overlap-free net is found | Ideas only (non-standard, ambiguous permission) |
| 9 | Takahashi et al., "Optimized topological surgery". https://u-aizu.ac.jp/~shigeo/research/unfolding/index-e.html | None stated on the download page [V] | C++ with OpenGL, OpenCV, CGAL, BGL, GSL; 206 KB archive | 2011 | Splits the mesh into small patches and stitches them, with a genetic algorithm steering towards a single patch | Skip (no licence, heavy dependencies) |
| 10 | s1pierro/FiberFold. https://github.com/s1pierro/FiberFold | GPL-3.0 [V: API] | JavaScript with three.js | 2018, abandoned | Browser papercraft tool | Skip |
| 11 | mwalczyk/unfold. https://github.com/mwalczyk/unfold | CC BY 4.0 per README [V]; no LICENSE file | Rust with Bevy | 2020 | Convex polyhedra only: breadth-first spanning tree, no overlap handling | Skip (unsuitable licence for code, trivial algorithm) |
| 12 | jlopezbi/rhinoUnfolder. https://github.com/jlopezbi/rhinoUnfolder | GPL-3.0 [V: API] | Python for Rhino | 2017 | Unfolding plug-in for Rhino | Skip |
| 13 | Paperfold, Inkscape extension (MightyScape). https://github.com/eridur-de/mightyscape-1.2 | GPL v3 [I: search result only, repository not opened] | Python | Not checked | Inkscape wrapper around paperfoldmodels | Skip |
| 14 | glenzli/papercraft. https://github.com/glenzli/papercraft | MIT per README, no LICENSE file [V: repository page] | TypeScript, React | Not shown | Nets for a built-in catalogue of vehicle models, not arbitrary meshes | Skip |
| 15 | Korpitsch et al., simulated annealing unfolding (paper). https://www.cg.tuwien.ac.at/research/publications/2020/Korpitsch-2020-wscg/ | No code link on the publication page [V] | Paper | 2020 | Simulated annealing over spanning trees, with flaps on only some edges | Ideas only |

CGAL is GPL/LGPL [V: cgal.org licence page]. libigl describes itself as MPL-2.0 while GitHub's detector reports GPL-3.0 for the repository [V: API]; neither is on the allowed list, and neither contains a papercraft unfolder. No relevant package was found in two npm registry searches.

### 2.2 The promising ones

**Export Paper Model (Blender), GPL, ideas only.** This is the most mature open implementation and the closest match to our planned baseline. At a high level: every face begins as its own island; each interior edge is given a priority built from its fold angle (convex and concave weighted separately) and its length relative to the average; edges are visited in priority order and the two islands either side are joined if the result is acceptable. A join is rejected when the merged outline crosses itself or when the merged island no longer fits the page. The smaller island is the one that is transformed. Self-intersection is tested on island boundary segments with a sweep line, falling back to a brute-force check. Each island is rotated to a good orientation by trying the directions of its convex-hull edges. Flaps are four-point shapes whose width is capped relative to the edge length and whose end angles are adjusted to the neighbouring geometry. Page layout in the development version works on bounding boxes: a box-packing routine decides whether a set of islands fits one page, and a branch-and-bound search with a time limit assigns islands to pages. None of this code may be copied or transliterated; the ideas are free to use.

**hermes98761234/papercraft-unfolder, MIT, port helpers.** A recent, small, complete browser pipeline. The library files have no external imports [V for `mesh.ts`, `unfold.ts`, `geometry.ts`, `layout.ts`, `parsers.ts`; `svg.ts` and `decimate.ts` not opened]; only the user interface uses React and three.js. Converting TypeScript of this size to plain JavaScript is a matter of deleting type annotations. Unfolding: Kruskal spanning tree over interior edges sorted by ascending dihedral angle (flattest edges stay folded), faces placed breadth-first along the tree from their three side lengths, each new triangle tested against its piece with a bounding-box pre-check and a separating-axis test; on overlap or page overflow the tree edge becomes a cut and the triangle starts a new piece. There is no re-merging, so it will produce more pieces than greedy island merging. Reported weaknesses: no handling of a single face larger than the page, division by zero on degenerate edges, non-manifold edges silently treated as boundary. Worth porting: `geometry.ts` (convex overlap with tolerance, monotone-chain hull, minimum-area angle), `mesh.ts` (weld STL vertices, remove degenerate and duplicate faces, consistent orientation with outward flip by signed volume), `parsers.ts` (OBJ with fan triangulation and negative indices, binary and ASCII STL), and the flap and label logic in `layout.ts`. Caution: one commit, no users, AI-assisted authorship according to the commit trailer. The MIT grant is explicit, but quality is unproven.

**felixfeliz/paperfoldmodels, MIT, port as reference.** A teaching implementation of Straub and Prautzsch. Edge weight is `1 - (L - Lmin) / (Lmax - Lmin)`, so long edges stay folded and short edges are cut (minimum perimeter). After unfolding the whole tree, every pair of triangles is tested (nine segment pairs plus point-in-triangle), and for each overlapping pair the tree path between the two faces is recorded. Cuts are chosen greedily: repeatedly take the edge that lies on the most still-uncovered paths. It draws numbered edges but no flap polygons, has no page-fit step and no packing. Porting means replacing OpenMesh half-edge queries and NetworkX (spanning tree, tree paths, components) with a few dozen lines of our own.

**rodrigorc/papercraft and PolyZamboni, GPL, ideas only.** Both are interaction references rather than algorithm sources: click an edge to join or split, shift-click to move a flap to the other side, colour islands by state (unfoldable, overlapping), highlight parts that overlap or leave the page, protect user-glued edges from the automatic pass.

**Zawallich's tabu unfolder, ideas only.** State of the art for single-piece nets (a later benchmark reports 85 % success on coarse meshes against 40 % for the genetic method of Takahashi et al.). Single-piece nets are not our goal, because parts must fit a page, so this is out of scope, but its overlap-detection routine is worth borrowing as an idea (section 5.3).

## 3. 2D layout and packing

### 3.1 Candidates

| # | Name and URL | Licence (where seen) | Language, size | Last activity | Multiple pages | Rotation | Irregular shapes | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | soimy/maxrects-packer. https://github.com/soimy/maxrects-packer | MIT [V: API, `package.json`] | TypeScript; `dist/maxrects-packer.mjs` is a self-contained, unminified ES module of roughly 30 KB with no imports [V: file opened via unpkg] | 2026, maintained (v3.0.0) | Yes | Yes, 90 degrees (`allowRotation`) | No | Vendor as is |
| 2 | mapbox/potpack. https://github.com/mapbox/potpack | ISC [V: `LICENSE`, API] | JavaScript ES module, about 116 lines | 2026, maintained | No, one growing near-square box | No | No | Skip (cannot target a fixed page) |
| 3 | jakesgordon/bin-packing. https://github.com/jakesgordon/bin-packing | MIT [V: API] | JavaScript globals, about 50 lines of logic | 2018, dormant | Not built in; blocks that do not fit are left unplaced, so re-run on the remainder | No | No | Port (permissive), an alternative to a shelf packer |
| 4 | bryanburgers/bin-pack. https://github.com/bryanburgers/bin-pack | MIT [V: `LICENSE.md` carries two MIT notices, Bryan Burgers 2014 and Jake Gordon 2011 to 2013; `package.json`] | CommonJS, tiny | 2021, dormant | No, one growing box | No | No | Skip |
| 5 | mapbox/shelf-pack. https://github.com/mapbox/shelf-pack | ISC [V: API, README] | JavaScript | Archived 2026-06 | No | No | No | Skip as a dependency; "shelf best height fit" is a useful idea |
| 6 | rectangle-packer (npm). https://github.com/SilenceLeo/rectangle-packer | MIT [V: npm registry metadata] | TypeScript with an ESM build, no runtime dependencies | Not checked | Not checked | Not checked | No | Not evaluated further |
| 7 | juj/RectangleBinPack. https://github.com/juj/RectangleBinPack | Public domain [V: README and file header] | C++ | Not shown | No, single bin | Yes in MaxRects (`allowFlip`) | No | Port (permissive), the reference for MaxRects, Skyline, Guillotine and Shelf if we write our own |
| 8 | stb_rect_pack.h. https://github.com/nothings/stb | MIT or public domain, reader's choice [V: file footer] | C, about 600 lines | Maintained | No | No | No | Ideas, or port the Skyline packer |
| 9 | Jack000/SVGnest. https://github.com/Jack000/SVGnest | MIT [V: `LICENSE.txt` "Copyright (c) 2015 Jack Qiao", API]. Bundles Clipper under Boost Software License 1.0 [V: `util/clipper.js` header]; other bundled utilities not checked | JavaScript global scripts: `svgnest.js` 26 KB, `geometryutil.js` 51 KB, `placementworker.js` 8 KB, `clipper.js` 97 KB | 2024, dormant | Yes, repeated sheets of one bin shape | Yes, N evenly spaced angles (default 4) | Yes, no-fit polygons plus a genetic algorithm | Port (permissive) only if true-shape nesting becomes a requirement |
| 10 | Jack000/Deepnest. https://github.com/Jack000/Deepnest | No LICENSE file and no licence field in `package.json` [V] | Electron application with native C++ | 2020 | Yes | Yes | Yes | Skip (no licence stated) |
| 11 | deepnest-next/deepnest. https://github.com/deepnest-next/deepnest | MIT per README; GitHub detector reports "Other"; third-party licences listed separately [V: README, API] | Electron application with native C++ | 2026, maintained | Yes | Yes | Yes | Skip (not a library, not portable) |
| 12 | jpcy/xatlas. https://github.com/jpcy/xatlas | MIT [V: API and header, with Thekla and NVIDIA notices] | C++, large | 2024 | Yes, several atlases of fixed resolution | Yes, to the convex-hull axis and further rotations | Yes, grid-based placement | Ideas only on size grounds |
| 13 | JeroenGar/sparrow. https://github.com/JeroenGar/sparrow | MIT [V: API] | Rust, large | 2026, very active | No, strip packing | Yes | Yes, state of the art | Skip (far too large to port) |
| 14 | tamasmeszaros/libnest2d. https://github.com/tamasmeszaros/libnest2d | LGPL-3.0 [V: API] | C++ | 2024 | Yes | Yes | Yes | Skip (copyleft) |
| 15 | TeamHypersomnia/rectpack2D. https://github.com/TeamHypersomnia/rectpack2D | MIT [V: API] | C++ header-only | 2026 | Not checked | Not checked | No | Not evaluated further |

### 3.2 The promising ones

**maxrects-packer, MIT, vendor as is.** The only candidate that is at once permissive, dependency-free, available as a single native ES module and built around multiple fixed-size bins. Constructor `MaxRectsPacker(width, height, padding, options)`. For paper pages set `smart: false` and `pot: false` (both default to true and are meant for texture atlases), `allowRotation: true`, `border` to zero if the page margin is already subtracted from width and height, and `padding` to the gap between parts. A rectangle larger than the bin is placed alone in an `OversizedElementBin` and flagged, which gives a clean hook for an "this part does not fit the page" warning. The packing heuristic is selectable (`MAX_AREA`, `MAX_EDGE`, `FILL_WIDTH`). The file to vendor is `dist/maxrects-packer.mjs` from the npm package; keep the MIT notice beside it.

**A self-written shelf packer.** About 40 lines: sort parts by height descending, fill rows left to right, start a new row when the width is exhausted and a new page when the height is exhausted. The hermes repository contains an MIT example of exactly this, including oversize handling. It wastes more paper than MaxRects when part sizes vary widely, but it is predictable and produces tidy rows, which some users prefer for cutting.

**SVGnest, MIT, later if ever.** Packs true outlines using no-fit polygons and a genetic algorithm over insertion order and rotation. `geometryutil.js` is self-contained and MIT, but the full pipeline also needs Clipper (Boost licence), Parallel.js workers, and entry and exit points that expect SVG DOM nodes. Adopting it means a substantial refactor into ES modules and roughly 180 KB of code. For papercraft, where parts carry flaps and need cutting room, the saving over rotated bounding boxes is modest.

**RectangleBinPack, public domain.** If we prefer to own the packer, this is the reference to port from: MaxRects with five placement rules (best short side fit, best long side fit, best area fit, bottom-left, contact point) and optional 90 degree flipping. A single-bin MaxRects port is about 150 lines of JavaScript; multiple pages are a loop that opens a new bin for whatever did not fit.

## 4. Supporting pieces

| Need | Candidate | Licence | Note |
|---|---|---|---|
| 2D triangle and polygon overlap | `geometry.ts` in hermes98761234/papercraft-unfolder | MIT [V] | Separating-axis test for convex polygons with a penetration tolerance, so shapes that merely touch do not count. About 20 lines; works for triangles and trapezoid flaps alike |
| Robust orientation test | mourner/robust-predicates. https://github.com/mourner/robust-predicates | Unlicense [V: API] | Only if floating-point edge cases appear; probably unnecessary with a tolerance-based test |
| Convex hull, minimum-area rotation | same `geometry.ts` | MIT [V] | Monotone chain hull, then try each hull edge as the flush edge |
| Flap generation | `layout.ts` in the same repository | MIT [V] | Trapezoid per cut edge, collision-checked, with a half-height fallback |
| OBJ and STL parsing | `parsers.ts` and `mesh.ts` in the same repository | MIT [V] | No three.js dependency. three.js loaders (MIT [V: API]) are the alternative if three.js is already loaded for the 3D view |
| PDF export | Lulzx/tinypdf. https://github.com/Lulzx/tinypdf | MIT [V: API, README] | Under 400 lines, no dependencies, but only text, rectangles, straight lines and JPEG. Good as a reference for a hand-written writer; our needs (lines, dash patterns, short labels, several pages) fit in about 150 lines |
| PDF export, full-featured | parallax/jsPDF. https://github.com/parallax/jsPDF | MIT [V: API] | Large. Whether a single standalone browser file can be vendored without a bundler was not checked [I] |
| PDF export, alternative | Hopding/pdf-lib. https://github.com/Hopding/pdf-lib | MIT [V: API] | No push since 2024; standalone ES module build not checked [I] |
| DXF export | dxfjs/writer (https://github.com/dxfjs/writer) and ognjen-petrovic/js-dxf (https://github.com/ognjen-petrovic/js-dxf) | MIT, both [V: API] | A minimal ASCII DXF with LINE entities on named layers (cut, mountain, valley) is short enough to write by hand |

## 5. Algorithm notes worth borrowing as ideas

### 5.1 Edge priority

- **Minimum perimeter** (Schlickenrieder, as used by Straub and Prautzsch; implemented in paperfoldmodels): cut priority `m(e) = 1 - (l - lmin) / (lmax - lmin)`, so short edges are cut first and long edges stay folded. The outline of the result, and therefore the cutting and gluing work, is minimised.
- **Flat spanning tree** (same sources): prefer cuts along edges roughly parallel to a fixed unit direction `c`, weight `f(e) = |c . (p - q)| / |p - q|`. Produces strips. Straub and Prautzsch blend the two as `h = (1 - b) m + b f`.
- **User weights** (Straub and Prautzsch): final weight `w = (1 - a) h + a u`, where `u` is zero for an edge the user wants kept and very large for an edge the user wants cut. A clean way to fold manual seams into the automatic pass.
- **Angle-based priority** (Blender add-on, idea only): score each edge from its fold angle as a fraction of pi, with separate weights for convex and concave folds, plus a small term for relative length. The shipped defaults weight concave folds about twice as heavily as convex ones (1 against 0.5) and give long edges a slight bonus towards staying joined (-0.05 times length over average length). The effect: flat regions join first, valley folds are cut more readily than mountain folds, and long edges tend not to become seams. Treat the numbers as starting points and tune our own.
- **Coplanar first** (osresearch/papercraft, hermes): edges with a fold angle below about 0.001 rad are always joined before anything else and drawn without a fold line.
- **Steepest edge cut** (Schlickenrieder, described in Zawallich): pick a direction and at every vertex cut one incident edge, the one most aligned with that direction [I: exact rule not verified against the thesis]. Linear time; designed for convex shapes; overlaps are likely on non-convex ones. Randomising the direction gives cheap, varied restarts.

Suggested combination for our greedy merger: sort edges by `wAngle * angle / pi` (larger weight for concave) minus `wLength * length / averageLength`, with coplanar edges forced to the front and user-marked edges forced to either end.

### 5.2 Merging strategy

- Greedy island merging (Blender, our baseline) evaluates overlap and page fit at every merge, so it never needs a repair step. "Tree first, then cut" (Straub and Prautzsch, paperfoldmodels) builds one overlapping net and then cuts it apart; the cutting step is a minimum set cover over the tree paths between overlapping face pairs, solved greedily by repeatedly choosing the edge with the lowest cost per newly covered path. Straub and Prautzsch add a preference for cuts that split a part into nearly equal halves.
- In greedy merging a rejected merge can never succeed later, because islands only grow [I: our own reasoning]. A second pass over the same order is therefore pointless. The useful improvement is several runs with different weights or a little random jitter, keeping the result with the fewest parts.
- Oversized parts (Straub and Prautzsch): take the minimum-area bounding box, choose the axis that does not fit, and cut the tree edge that crosses the box's centre line on the path between the two extreme faces. Relevant to us only when a part is pre-joined by the user.
- Tiny leftover parts: merge them into a neighbour as a clean-up pass (papercraft-pattern-maker README, idea only).
- Growth order affects shape: breadth-first growth gives compact parts that pack well, depth-first gives long strings (osresearch write-up).

### 5.3 Overlap detection

- Per pair: bounding-box rejection, then a separating-axis test with a small penetration tolerance (hermes uses 1e-4, in millimetres after scaling) so that triangles sharing an edge or vertex are not reported.
- Across a set: sort shapes by the lower bound of their bounding box on one axis and compare each shape only with successors whose lower bound does not exceed its upper bound (Zawallich's sweep, average O(n log n)). When only a small sub-part moved, test just those shapes against the rest.
- When merging two islands, only pairs with one triangle from each side need testing; transform the smaller island (Blender, idea only).
- Testing island outlines instead of all triangles is cheaper still (Blender, idea only), at the cost of special handling where more than two boundary segments meet at a vertex.
- Flaps must enter the same test: flap against face and flap against flap, within a part (Straub and Prautzsch; hermes).

### 5.4 Flap shaping

- Shape: a trapezoid described by a width and two base angles; when the width is too large for the angles it degenerates to a triangle (Straub and Prautzsch).
- Sizing rules seen in practice: width capped at half the edge length with end angles starting from 60 degrees and adjusted to the neighbouring edges (Blender, idea only); end inset `min(0.6 * height, 0.3 * edgeLength)` with a retry at half height when the full flap collides (hermes, MIT).
- Side choice: each cut edge has two candidate flaps, exactly one of which is used. Collisions (flap with face, flap with flap, in the plane and on the assembled model) become two-variable constraints, which makes the assignment a 2-SAT problem solvable in linear time. A soft preference for consecutive cut edges to carry their flaps on the same part reduces handling (Straub and Prautzsch). A simple greedy pass, choosing the side that collides with nothing, is the cheap version (hermes, PolyZamboni).
- Post-pass: grow flaps step by step until they reach the maximum size or touch something (Straub and Prautzsch).
- Options worth offering: alternating "zipper" flaps along long seams, and narrowing or pointing a flap only where space is tight (papercraft-pattern-maker README, PolyZamboni, ideas only).
- Edge numbers: print them only where the matching edge is not obvious from the neighbours (Blender, idea only).
- Reserve room for flaps during unfolding by shrinking the usable page by twice the flap width in the page-fit test (hermes).

### 5.5 Page fitting and rotation

- Fit test: compute the convex hull of the part, then the minimum-area enclosing rectangle by trying each hull edge as the flush side (rotating calipers; Straub and Prautzsch, Blender, hermes, xatlas). A part fits if that rectangle fits the printable area in either orientation.
- Orientation for packing: use the minimum-area angle with the long side along the page width; fall back to the axis-aligned orientations if that one does not fit (hermes).
- Subtract margins, and a title strip if one is printed, from the page before testing (Blender, idea only).

### 5.6 Packing

- Bounding boxes only, with an approximate bin packer, is the published norm (Straub and Prautzsch) and is what Blender does.
- Shelf packing sorted by height is the simplest scheme; "best height fit" (choose the existing shelf that wastes least height, mapbox/shelf-pack) is a one-line improvement.
- MaxRects with 90 degree flipping is the best cheap rectangle packer (RectangleBinPack, maxrects-packer).
- Page count can be reduced further by searching over part-to-page assignments under a time limit, with a one-part-per-page fallback (Blender, idea only). Unnecessary for a first version.
- True-shape placement options, in increasing cost: test a fixed set of rotations per part against a coarse occupancy grid (xatlas; papercraft-pattern-maker uses 24 rotations, idea only), or no-fit polygons with a genetic search (SVGnest).

## 6. Sources

All accessed 2026-11-28.

### 6.1 What could not be verified

- Schlickenrieder's 1997 thesis is not online; its heuristics are reported through Straub and Prautzsch and Zawallich.
- Haenselmann and Effelsberg (2012) is behind a paywall; only a one-sentence characterisation from Zawallich was seen.
- The Takahashi et al. and Korpitsch et al. papers were too large to fetch; only abstracts, project pages and later papers' summaries were read.
- The Blender manual page for the add-on returned HTTP 403; the add-on's behaviour was taken from its source.
- Paperfold's licence comes from a search result, not from the repository.
- Whether jsPDF and pdf-lib offer a single standalone file loadable without a bundler.
- Features of rectangle-packer and rectpack2D; licences of SVGnest's bundled utilities other than Clipper.
- All line counts are estimates.

### 6.2 URLs consulted

Unfolding, code:

- https://github.com/addam/Export-Paper-Model-from-Blender
- https://api.github.com/repos/addam/Export-Paper-Model-from-Blender
- https://raw.githubusercontent.com/addam/Export-Paper-Model-from-Blender/master/blender_manifest.toml
- https://raw.githubusercontent.com/addam/Export-Paper-Model-from-Blender/master/__init__.py
- https://raw.githubusercontent.com/addam/Export-Paper-Model-from-Blender/master/unfolder.py
- https://raw.githubusercontent.com/addam/Export-Paper-Model-from-Blender/master/nesting.py
- https://github.com/osresearch/papercraft
- https://api.github.com/repos/osresearch/papercraft
- https://raw.githubusercontent.com/osresearch/papercraft/master/LICENSE.txt
- https://trmm.net/Unfolding_STL
- https://github.com/rodrigorc/papercraft
- https://api.github.com/repos/rodrigorc/papercraft
- https://api.github.com/repos/felixfeliz/paperfoldmodels
- https://raw.githubusercontent.com/felixfeliz/paperfoldmodels/master/LICENSE
- https://raw.githubusercontent.com/felixfeliz/paperfoldmodels/master/unfoldmesh.py
- https://github.com/hermes98761234/papercraft-unfolder
- https://api.github.com/repos/hermes98761234/papercraft-unfolder
- https://api.github.com/repos/hermes98761234/papercraft-unfolder/git/trees/main?recursive=1
- https://api.github.com/repos/hermes98761234/papercraft-unfolder/commits?per_page=5
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/LICENSE
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/package.json
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/unfold.ts
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/layout.ts
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/geometry.ts
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/mesh.ts
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/parsers.ts
- https://raw.githubusercontent.com/hermes98761234/papercraft-unfolder/main/src/lib/pipeline.ts
- https://github.com/Jochem77/papercraft-pattern-maker
- https://api.github.com/repos/Jochem77/papercraft-pattern-maker
- https://github.com/AntonFlorey/PolyZamboni
- https://api.github.com/repos/AntonFlorey/PolyZamboni
- https://github.com/LZaw/Unfolding
- https://api.github.com/repos/LZaw/Unfolding
- https://api.github.com/repos/s1pierro/FiberFold
- https://api.github.com/repos/mwalczyk/unfold
- https://raw.githubusercontent.com/mwalczyk/unfold/master/README.md
- https://api.github.com/repos/jlopezbi/rhinoUnfolder
- https://github.com/glenzli/papercraft
- https://github.com/topics/papercraft (sorted by update, and filtered to JavaScript and to TypeScript)
- https://registry.npmjs.org/-/v1/search (two queries: unfold mesh papercraft; polyhedron net unfolding)
- https://api.github.com/repos/libigl/libigl
- https://www.cgal.org/license.html

Unfolding, papers and project pages:

- https://geom.ivd.kit.edu/downloads/proj-paper-models_cut_out_sheets.pdf (Straub and Prautzsch, full report)
- https://publikationen.bibliothek.kit.edu/1000012368/5537382 (Straub, slides)
- https://ifi.uzh.ch/dam/jcr:7e167943-0f81-4727-bbbe-c2f46a2b864f/Polyhedra.pdf (Zawallich, "Unfolding polyhedra via tabu search")
- https://www.ifi.uzh.ch/en/vmml/publications/Polyhedra.html
- https://arxiv.org/html/2405.07922v1 (Zawallich, unfolding via mesh approximation)
- https://ar5iv.labs.arxiv.org/html/2408.06944 ("Mesh simplification for unfolding", related work and benchmark figures)
- https://u-aizu.ac.jp/~shigeo/research/unfolding/index-e.html (Takahashi et al., project page)
- https://www.cg.tuwien.ac.at/research/publications/2020/Korpitsch-2020-wscg/ (Korpitsch et al., publication page)
- https://plus.maths.org/content/imaging-maths-unfolding-polyhedra (Polthier, overview)
- https://arxiv.org/html/2605.30373 (mentions Schlickenrieder's strategies)

Packing:

- https://api.github.com/repos/mapbox/potpack
- https://raw.githubusercontent.com/mapbox/potpack/main/index.js
- https://raw.githubusercontent.com/mapbox/potpack/main/LICENSE
- https://github.com/soimy/maxrects-packer
- https://api.github.com/repos/soimy/maxrects-packer
- https://raw.githubusercontent.com/soimy/maxrects-packer/master/package.json
- https://unpkg.com/maxrects-packer/dist/maxrects-packer.mjs
- https://github.com/bryanburgers/bin-pack
- https://api.github.com/repos/bryanburgers/bin-pack
- https://raw.githubusercontent.com/bryanburgers/bin-pack/master/LICENSE.md
- https://raw.githubusercontent.com/bryanburgers/bin-pack/master/package.json
- https://api.github.com/repos/jakesgordon/bin-packing
- https://raw.githubusercontent.com/jakesgordon/bin-packing/master/js/packer.js
- https://github.com/mapbox/shelf-pack
- https://api.github.com/repos/mapbox/shelf-pack
- https://registry.npmjs.org/rectangle-packer/latest
- https://github.com/juj/RectangleBinPack
- https://raw.githubusercontent.com/juj/RectangleBinPack/master/MaxRectsBinPack.h
- https://raw.githubusercontent.com/nothings/stb/master/stb_rect_pack.h
- https://github.com/Jack000/SVGnest
- https://api.github.com/repos/Jack000/SVGnest
- https://api.github.com/repos/Jack000/SVGnest/git/trees/master?recursive=1
- https://raw.githubusercontent.com/Jack000/SVGnest/master/LICENSE.txt
- https://raw.githubusercontent.com/Jack000/SVGnest/master/svgnest.js
- https://raw.githubusercontent.com/Jack000/SVGnest/master/util/geometryutil.js
- https://raw.githubusercontent.com/Jack000/SVGnest/master/util/clipper.js
- https://github.com/Jack000/Deepnest
- https://api.github.com/repos/Jack000/Deepnest
- https://api.github.com/repos/Jack000/Deepnest/git/trees/master
- https://raw.githubusercontent.com/Jack000/Deepnest/master/package.json
- https://github.com/deepnest-next/deepnest
- https://api.github.com/repos/deepnest-next/deepnest
- https://api.github.com/repos/jpcy/xatlas
- https://raw.githubusercontent.com/jpcy/xatlas/master/source/xatlas/xatlas.h
- https://api.github.com/repos/JeroenGar/sparrow
- https://api.github.com/repos/tamasmeszaros/libnest2d
- https://api.github.com/repos/TeamHypersomnia/rectpack2D

Supporting pieces:

- https://github.com/Lulzx/tinypdf
- https://api.github.com/repos/Lulzx/tinypdf
- https://api.github.com/repos/parallax/jsPDF
- https://api.github.com/repos/Hopding/pdf-lib
- https://api.github.com/repos/dxfjs/writer
- https://api.github.com/repos/ognjen-petrovic/js-dxf
- https://api.github.com/repos/mrdoob/three.js
- https://api.github.com/repos/mourner/robust-predicates

Attempted but not readable (HTTP 403, redirect to login, or file too large): the Blender manual page for the Paper Model add-on, the Eurographics Digital Library page and author preprint for Takahashi et al., the two TU Wien PDFs for Korpitsch et al., and the Springer page for the journal version of Zawallich.
