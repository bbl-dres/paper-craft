# Code review: security and input handling

Specialist report of 28 November 2026, one of five behind the [code review](2026-11-28-code-review.md). That document records what was done about each finding; the numbers here are the ones it uses (S1 to S10).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the fixes. The reviewer's test scripts were throw-away and are not kept; the checks that guard the fixes are in [tests/review.test.mjs](../../tests/review.test.mjs).

No path to script execution was found, so nothing is rated high. Method: nine Node scripts that run the real parsers, the store, the views (on stand-in DOM and WebGL objects) and the exports against hostile input.

## Findings

**S1.** `[medium] js/export.js:204` – part `x`/`y` from a project file only have to be finite, so the page count is unbounded. Scenario: a valid project with `"y":1e308` on one part gives `pageCount = Infinity`; `view3d.js:190`, `view2d.js:54` and `export.js:20` loop over it. Impact: opening the file freezes, then kills the tab (1e308: out of memory after 14 s; 1e9: 9 s and 3.5 GB). Verified by: ran `fromProject`, the exports, and view2d/view3d on stand-in DOM and WebGL objects. Suggested fix: bound placements in `fromProject` and cap `pageCount` in `derive`.

**S2.** `[medium] js/mesh.js:62` – `groupNames.indexOf(name)` per `o`/`g` line makes OBJ reading quadratic, and no limit applies. Scenario: unique `g n1`, `g n2`, … lines plus one triangle. Impact: 0.8 MB freezes the tab 15 s, 1.8 MB 47 s, 3.7 MB over 2 minutes; the file is then accepted. Verified by: ran `parseModel`. Suggested fix: a `Map` from name to index, and a cap on groups.

**S3.** `[medium] js/mesh.js:28` – the 5 000-triangle limit is checked after the whole file is parsed, welded and indexed; `app.js:60` reads a file of any size, on the main thread. Scenario: a 48 MB binary STL takes 11 s and 2.1 GB before the message; 143 MB runs out of memory; 38 MB of `f 1 2 3` lines takes 5 s and 1.5 GB. Impact: freeze or crash instead of the message. Verified by: ran `parseModel` (Node, 4 GB heap). Suggested fix: check `file.size` first, reject binary STL from its header count, stop OBJ/ASCII parsing at triangle 5 001, cap vertices, parse in a worker.

**S4.** `[medium] js/app.js:87` – drops are handled only on `#screen-import`, there is no `beforeunload` guard, and the GitHub link (`index.html:248`) opens in the same tab. Scenario: in the editor the user drops a project file to open it, or clicks the round button. Impact: the browser navigates away; the unsaved pattern is lost without a prompt. Verified by: reading. Suggested fix: window-level `dragover`/`drop` with `preventDefault`, a `beforeunload` guard while a pattern exists, `target="_blank" rel="noopener noreferrer"`.

**S5.** `[low] index.html:11` – Google Fonts is loaded and there is no Content-Security-Policy. Scenario: any visit. Impact: IP address and referrer go to a third party; third-party CSS runs without integrity. Verified by: reading. Suggested fix: self-host Inter and add the policy below.

**S6.** `[low] js/export.js:191` – `PAPERS[data.paper]` matches inherited keys. Scenario: `"paper":"constructor"` (or `"__proto__"`, `"toString"`). Impact: the file is accepted with an undefined page size: blank pattern, and every export throws `TypeError`. No prototype pollution. Verified by: ran. Suggested fix: `Object.hasOwn(PAPERS, data.paper)`.

**S7.** `[low] js/mesh.js:61` and `export.js:188` – group names, which become part names, have no length or character limit. Scenario A: a 291 KB OBJ with one 200 000-character `g` name and 2 000 loose triangles throws "Invalid string length" in the 2D pane; its SVG is 400 MB. Scenario B: a name containing U+0001 is written raw into the SVG, which XML forbids, so viewers reject the file. Verified by: ran (the XML rule is from the spec). Suggested fix: one clean-up function (strip control and bidi characters, cut to 80) for OBJ names, project group names and `fileName`.

**S8.** `[low] js/mesh.js:50` (also `mesh.js:89`, `export.js:189`) – non-finite and extreme numbers pass. Scenario: an OBJ with every x `1e999`; ASCII STL `vertex 0 e 0`; a project with scale `1e300`, part `x` `1e25`, or an empty mesh. Impact: `NaN`/`Infinity` in SVG, PDF and DXF; `1e+25` in the PDF, which PDF does not allow; an empty project opens with size −Infinity. Verified by: ran. Suggested fix: reject non-finite coordinates and zero faces, bound the finished size.

**S9.** `[low] js/unfold.js:321` – the outline is rebuilt, and the turned fit retested, at every glued edge. Scenario: a 270 KB OBJ within the limit (flat cone of 4 998 triangles) unfolds in 8.1 s against 0.5 s for a sphere of that size. Impact: main-thread freeze on every unfold. Verified by: ran `autoUnfold`. Suggested fix: worker with cancel; merge outlines incrementally.

**S10.** `[low] docs/wireframes` – if Pages serves the repository root, the design-study pages go live on the app's origin. Impact: their runtime can load React and Babel from jsDelivr there. Verified by: reading. Suggested fix: publish only `index.html`, `css`, `js`.

## Tested and found safe

Every `innerHTML` sink (`app.js:123`, `view2d.js:21/51/60/61/129`): 11 hostile names from OBJ and project files went through the real store and view2d, and all markup stayed on an allow-list. `view3d.js` and `app.js` use `textContent`. SVG text and title escaping, PDF strings (parentheses, backslash, newline, `endstream`), DXF (numbers only) and `fileName` (extension always appended) held. `__proto__` keys in JSON pollute nothing; wrong types, bad indices and mismatched arrays are rejected or repaired; the regexes are linear. No network or storage call exists, so file data never leaves the page; `window.paperCraft` adds nothing a same-origin script could not import.

Not checked: any real browser (drop navigation, crash behaviour, the policy below).

## Content-Security-Policy

Right after `<meta charset>` in `<head>`:

`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">`

Styles set through the CSSOM, WebGL and the blob download need no extra source. `frame-ancestors` needs a response header, which GitHub Pages cannot send. With self-hosted fonts: `style-src 'self'; font-src 'self'`.
