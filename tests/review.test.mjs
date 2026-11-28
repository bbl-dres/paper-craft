// One test for every defect that the code review found and fixed, so that none of them comes back.
// The numbers in the test names are those of docs/reviews/2026-11-28-code-review.md.
// Run with:  node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModel, meshFromData, cleanName, MAX_TRIANGLES, MAX_FILE_BYTES } from '../js/mesh.js';
import * as U from '../js/unfold.js';
import { nest, clearOf, placeIn } from '../js/nest.js';
import { toSVG, toPDF, toDXF, toProject, fromProject, fileName, partsBeyondPage } from '../js/export.js';
import { bytes, obj, sample, unfold, sphere, CUBE, OPEN_BOX, VIEW, assertValidLayout, distanceBetween, boxesOverlap } from './helpers.mjs';

const text = (lines) => lines.join('\n') + '\n';
const surface = (mesh) => { const g = U.prepare(mesh, [1, 1, 1]); return g.area.reduce((a, b) => a + b, 0); };
const doc = (d, name = 'Test') => ({ name, geo: d.geo, pattern: d.pattern, layout: d.layout, view: VIEW });

// ---- reading files ------------------------------------------------------------------------------

test('G1 a polygon with an inward corner keeps its shape', () => {
  // an L of area 3, written starting at each of its six corners in turn
  const L = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  for (let start = 0; start < 6; start++) {
    const order = L.map((_, i) => ((i + start) % 6) + 1).join(' ');
    const mesh = obj(text([...L.map(([x, z]) => `v ${x} 0 ${z}`), `f ${order}`]));
    assert.equal(mesh.faceCount, 4, 'four triangles');
    assert.ok(Math.abs(surface(mesh) - 3) < 1e-9, `area 3, starting at corner ${start + 1}`);
  }
});

test('G1 a corner on a straight side leaves no open seam', () => {
  // a square whose first corner lies in the middle of a side, next to a square that shares that side in two pieces
  const mesh = obj(text(['v 1 0 0', 'v 2 0 0', 'v 2 0 2', 'v 0 0 2', 'v 0 0 0', 'v 0 0 -2', 'v 1 0 -2', 'v 2 0 -2', 'f 1 2 3 4 5', 'f 5 6 7 1', 'f 1 7 8 2']));
  assert.ok(Math.abs(surface(mesh) - 8) < 1e-9);
  const inner = (a, b) => [...Array(mesh.edgeCount).keys()].some((e) => mesh.edgeInner[e] && mesh.edgeA[e] === Math.min(a, b) && mesh.edgeB[e] === Math.max(a, b));
  const at = (x, z) => [...Array(mesh.vertexCount).keys()].find((v) => mesh.positions[v * 3] === x && mesh.positions[v * 3 + 2] === z);
  assert.ok(inner(at(0, 0), at(1, 0)) && inner(at(1, 0), at(2, 0)), 'both halves of the shared side are folds, not rims');
});

test('G3 which side is the outside does not depend on where the model sits in the file', () => {
  const folds = (mesh) => { const g = U.prepare(mesh, [1, 1, 1]); return [...Array(mesh.edgeCount).keys()].filter((e) => mesh.edgeInner[e] && g.edgeAngle[e] > 0.1).map((e) => g.edgeConvex[e]); };
  for (const lift of [-1000, 0, 5, 1e6]) {
    const moved = (src) => obj(src.replace(/^v (\S+) (\S+) (\S+)$/gm, (_, x, y, z) => `v ${x} ${Number(y) + lift} ${z}`));
    assert.ok(folds(moved(OPEN_BOX)).every((c) => c === 1), `an open box has mountain folds only, lifted by ${lift}`);
    assert.ok(folds(moved(CUBE)).every((c) => c === 1), `so has a closed box, lifted by ${lift}`);
  }
});

test('G3 a sheet keeps the side that the file gives it', () => {
  const up = obj(text(['v 0 0 0', 'v 1 0 0', 'v 1 0 1', 'v 0 0 1', 'f 1 4 3 2'])), down = obj(text(['v 0 5 0', 'v 1 5 0', 'v 1 5 1', 'v 0 5 1', 'f 1 2 3 4']));
  assert.ok(U.prepare(up, [1, 1, 1]).normal[1] > 0.99);
  assert.ok(U.prepare(down, [1, 1, 1]).normal[1] < -0.99);
});

test('G7 the seam of a one-sided surface stays cut', () => {
  const n = 12, points = [], faces = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, t = a / 2;
    for (const w of [-0.5, 0.5]) points.push(`v ${(2 + w * Math.cos(t)) * Math.cos(a)} ${w * Math.sin(t)} ${(2 + w * Math.cos(t)) * Math.sin(a)}`);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2 + 1, b = a + 1, last = i === n - 1;
    const c = last ? 2 : a + 2, d = last ? 1 : a + 3; // the strip closes with a half twist
    faces.push(`f ${a} ${b} ${d}`, `f ${a} ${d} ${c}`);
  }
  const d = unfold(obj(text([...points, ...faces])), 'a4p', 120);
  assertValidLayout(d);
  const seams = [...Array(d.mesh.edgeCount).keys()].filter((e) => !d.mesh.edgeInner[e]);
  assert.ok(seams.length > 2 * n, 'besides the rim, one seam cannot fold');
  for (const e of seams) assert.equal(U.edgeAction(d.geo, d.pattern, d.layout, e, VIEW), null);
});

test('G9 points that no face uses do not spoil the welding', () => {
  const lone = obj(CUBE + 'v 100000 0 0\n');
  assert.equal(lone.faceCount, 12);
  assert.deepEqual(lone.size, [20, 20, 20]);
  // the same box as loose triangles whose corners differ by less than the tolerance
  const eps = 20 * Math.sqrt(3) * 1e-7;
  const soup = obj(CUBE.replace(/^v (\S+) (\S+) (\S+)$/gm, (_, x, y, z) => `v ${x} ${y} ${z}\nv ${Number(x) + eps} ${Number(y) - eps} ${Number(z) + eps}`)
    .replace(/^f (.*)$/gm, (_, list) => 'f ' + list.split(' ').map((i, k) => Number(i) * 2 - (k % 2)).join(' ')));
  assert.equal(soup.vertexCount, 8, 'near points are welded, also across cell borders');
  assert.ok(soup.edgeInner.every((v) => v === 1));
});

test('G10 a face that is written twice counts once', () => {
  const twice = unfold(obj(CUBE + 'f 1 2 3 4\n'), 'a4p', 40);
  assert.equal(twice.mesh.faceCount, 12);
  assert.equal(twice.pattern.parts.length, 1);
});

test('S2 S3 S8 files are refused early: too large, too many faces, numbers that are none', () => {
  assert.throws(() => parseModel('big.stl', new ArrayBuffer(MAX_FILE_BYTES + 1)), /larger than/);
  const header = new ArrayBuffer(84 + 50 * (MAX_TRIANGLES + 1));
  new DataView(header).setUint32(80, MAX_TRIANGLES + 1, true);
  assert.throws(() => parseModel('many.stl', header), /5,001/);
  const fan = 'v 0 0 0\nv 1 0 0\nv 0 1 0\n' + 'f 1 2 3\n'.repeat(MAX_TRIANGLES + 1);
  const t = performance.now();
  assert.throws(() => parseModel('many.obj', bytes(fan)), /up to 5,000/);
  assert.throws(() => parseModel('ngon.obj', bytes('v 0 0 0\nv 1 0 0\nv 0 1 0\nf ' + '1 2 3 '.repeat(4000))), /up to 5,000/);
  assert.ok(performance.now() - t < 1000, 'without doing the work first');
  for (const bad of ['v 1e999 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3', 'v 1 2 x\n', 'v 1 2\n']) assert.throws(() => parseModel('x.obj', bytes(bad)), /not a number/);
  assert.throws(() => parseModel('x.stl', bytes('solid\nvertex 0 e 0\nvertex 1 0 0\nvertex 0 1 0\n')), /not a number/);
  const groups = Array.from({ length: 20000 }, (_, i) => `g n${i}`).join('\n') + '\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const t2 = performance.now();
  assert.ok(parseModel('g.obj', bytes(groups)).mesh.groupNames.length <= 1000);
  assert.ok(performance.now() - t2 < 1000, 'many group names do not slow the reading down');
});

test('S7 names from files are cleaned', () => {
  assert.equal(cleanName('  Dach \u0001‮–  Süd\n '), 'Dach – Süd');
  assert.equal(cleanName('x'.repeat(500)).length, 80);
  assert.equal(Array.from(cleanName('\u{1F600}'.repeat(200))).length, 80, 'cut between characters, not through one');
  const { mesh, name } = parseModel('a\u0007b.obj', bytes('g ' + 'y'.repeat(300) + '\u0001\n' + CUBE));
  assert.equal(name, 'a b');
  assert.ok(mesh.groupNames.every((g) => g.length <= 80 && !/[\u0000-\u001F]/.test(g)));
  assert.equal(fileName('CON', 'pdf'), 'CON pattern.pdf');
  assert.equal(fileName('a/b:c*?"<>|.', 'svg'), 'a b c.svg');
  assert.equal(fileName('', 'dxf'), 'pattern.dxf');
});

// ---- unfolding and arranging ------------------------------------------------------------------------

test('G2 S9 shapes that used to take up to a minute unfold in seconds', () => {
  const lathe = (profile, seg) => {
    const pts = [], polys = [];
    const rings = profile.map(([r, y]) => { if (r === 0) return { tip: pts.push(`v 0 ${y} 0`) }; const o = pts.length + 1; for (let i = 0; i < seg; i++) pts.push(`v ${r * Math.cos((i / seg) * 2 * Math.PI)} ${y} ${r * Math.sin((i / seg) * 2 * Math.PI)}`); return { o }; });
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < seg; i++) {
      const a = rings[k], b = rings[k + 1], j = (i + 1) % seg;
      polys.push(a.tip ? `f ${a.tip} ${b.o + j} ${b.o + i}` : b.tip ? `f ${a.o + i} ${a.o + j} ${b.tip}` : `f ${a.o + i} ${a.o + j} ${b.o + j} ${b.o + i}`);
    }
    return obj(text([...pts, ...polys]));
  };
  for (const [name, mesh] of [['flat cone', lathe([[0, 0.05], [1, 0], [0, 0]], 2500)], ['capped cylinder', lathe([[0, 2], [1, 2], [1, 0], [0, 0]], 1250)]]) {
    const t = performance.now();
    const d = unfold(mesh, 'a4p', 200);
    assert.ok(performance.now() - t < 15000, `${name}: ${Math.round(performance.now() - t)} ms`);
    assert.ok(d.layout.facePart.every((p) => p >= 0));
  }
});

test('G4 new proportions are unfolded anew; G5 a saved pattern opens unchanged', async () => {
  const { state, loadModel, unfoldNow, setSize } = await import('../js/state.js');
  loadModel(obj(sphere(6, 12)), 'Ball');
  unfoldNow();
  setSize({ scale: [state.size.scale[0] * 2, state.size.scale[1], state.size.scale[2]], aspect: false });
  assertValidLayout({ mesh: state.mesh, geo: state.geo, pattern: state.pattern, layout: state.layout });

  // a shallow dome: rings of faces that close almost, but not exactly, flat
  const n = 60, rings = 12, pts = ['v 0 0.02 0'], faces = [];
  for (let k = 1; k <= rings; k++) for (let i = 0; i < n; i++) { const r = k / rings; pts.push(`v ${r * Math.cos((i / n) * 2 * Math.PI)} ${0.02 * (1 - r * r)} ${r * Math.sin((i / n) * 2 * Math.PI)}`); }
  for (let i = 0; i < n; i++) faces.push(`f 1 ${2 + ((i + 1) % n)} ${2 + i}`);
  for (let k = 1; k < rings; k++) for (let i = 0; i < n; i++) { const a = 2 + (k - 1) * n + i, b = 2 + (k - 1) * n + ((i + 1) % n); faces.push(`f ${a} ${b} ${b + n} ${a + n}`); }
  const d = unfold(obj(text([...pts, ...faces])), 'a4p', 180);
  const again = fromProject(toProject({ name: 'Dome', mesh: d.mesh, size: { scale: d.geo.scale, aspect: true }, paper: 'a4p', pattern: d.pattern, view: VIEW, arrange: U.ARRANGE_DEFAULTS }));
  assert.equal(again.pattern.cuts.size, d.pattern.cuts.size, 'the same cuts after saving and opening');
  assert.equal(again.pattern.parts.length, d.pattern.parts.length);
});

test('G6 parts larger than a page get pages of their own; a part turned by hand is turned back if it only fits so', () => {
  const big = unfold(sample(), 'a4p', 600); // single faces are larger than an A4 page
  const placed = big.layout.parts;
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
    // a part that fits no page has pages to itself; two that fit may sit in each other's hollows, a gap apart
    if (boxesOverlap(placed[i], placed[j])) assert.ok(placed[i].inside && placed[j].inside && distanceBetween(placed[i], placed[j]) >= 5 - 1e-6, 'no part covers another, however large the parts');
  }
  assert.ok(partsBeyondPage(big.layout) > 0, 'and the layout says how many do not fit');
  assert.ok(big.layout.pageCount <= U.MAX_PAGES);

  const d = unfold(obj(text(['v 0 0 0', 'v 150 0 0', 'v 150 0 250', 'v 0 0 250', 'f 1 2 3 4'])), 'a4p', 250);
  assert.ok(d.layout.parts[0].inside, 'a sheet of 150 × 250 mm fits A4');
  const turned = U.clonePattern(d.pattern);
  turned.parts[0].rot += Math.PI / 2;
  const tidy = U.arrange(d.geo, turned, 'a4p');
  assert.ok(U.derive(d.geo, tidy, 'a4p').parts[0].inside, 'turned on its side by hand, "Arrange" turns it back');
});

test('G11 a flap does not reach past the corner of the face it is glued behind', () => {
  // a cone: every face is a narrow triangle; a flap glued behind it must be narrow at the tip
  const n = 16, pts = ['v 0 40 0'], faces = [];
  for (let i = 0; i < n; i++) pts.push(`v ${30 * Math.cos((i / n) * 2 * Math.PI)} 0 ${30 * Math.sin((i / n) * 2 * Math.PI)}`);
  for (let i = 0; i < n; i++) faces.push(`f 1 ${2 + ((i + 1) % n)} ${2 + i}`);
  faces.push('f ' + Array.from({ length: n }, (_, i) => i + 2).join(' '));
  const d = unfold(obj(text([...pts, ...faces])), 'a4p', 100);
  assertValidLayout(d);
  const tip = 2 * Math.asin(0.5 * 2 * 30 * Math.sin(Math.PI / n) / Math.hypot(30, 40)); // angle of a face at the tip of the cone
  for (const lp of d.layout.parts) {
    for (const fl of lp.flaps) {
      const p = fl.pts, base = Math.hypot(p[6] - p[0], p[7] - p[1]);
      if (Math.abs(base - Math.hypot(30, 40) * (100 / 60)) > 1) continue; // only the flaps on the slanted edges
      const lean = (a, b, c) => Math.acos(((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - a[0], c[1] - a[1])));
      const least = Math.min(lean([p[0], p[1]], [p[6], p[7]], [p[2], p[3]]), lean([p[6], p[7]], [p[0], p[1]], [p[4], p[5]]));
      assert.ok(least <= tip + 1e-6, 'one end of the flap is as narrow as the tip of the face');
    }
  }
});

// ---- export ------------------------------------------------------------------------------------------

test('E1 E2 a part that reaches beyond its page is reported, and still written where it lies', () => {
  const d = unfold(sample(), 'a4p', 100, { tight: false }); // in rows: one part on each of two pages
  const moved = U.clonePattern(d.pattern);
  moved.parts[0].x += 60; // over the right edge of page 1, into page 2
  const layout = U.derive(d.geo, moved, 'a4p');
  assert.equal(partsBeyondPage(layout), 1);
  const pdf = Buffer.from(toPDF({ name: 'T', geo: d.geo, pattern: moved, layout, view: VIEW })).toString('latin1');
  const pagesOf = (file) => file.split('>>\nstream\n').slice(1).map((s) => s.split('\nendstream')[0]);
  const streams = pagesOf(pdf);
  assert.equal(streams.length, layout.pageCount);
  const lines = (s) => (s.match(/ l\n/g) || []).length;
  const whole = pagesOf(Buffer.from(toPDF(doc(d))).toString('latin1'));
  assert.ok(lines(streams[1]) > lines(whole[1]), 'page 2 also shows the part that reaches into it');
});

test('E3 E13 the PDF asks for printing at true size and says what it is', () => {
  const d = unfold(sample());
  const pdf = Buffer.from(toPDF(doc(d, 'Dach – Süd'))).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4\n%âãÏÓ\n'));
  assert.match(pdf, /\/ViewerPreferences << \/PrintScaling \/None >>/);
  assert.match(pdf, /\/Title <FEFF004400610063006800202013002000530 ?0FC0064>/i, 'the title, in UTF-16');
  // every object where the table says it is; every stream as long as it says
  const xref = Number(pdf.slice(pdf.lastIndexOf('startxref') + 10));
  const rows = pdf.slice(xref).split('\n');
  for (let i = 1; i < Number(rows[1].split(' ')[1]); i++) assert.ok(pdf.startsWith(`${i} 0 obj`, Number(rows[2 + i].slice(0, 10))));
  for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) assert.equal(pdf.substr(m.index + m[0].length + Number(m[1]), 10), '\nendstream');
  assert.match(pdf, /\/MediaBox \[0 0 595\.2756 841\.8898\]/);
});

test('E4 the base of a flap on a cut through a flat area is a guide line, not a fold', () => {
  const d = unfold(obj(CUBE), 'a4p', 250); // faces larger than the page are cut along their diagonals
  let guides = 0, folds = 0;
  for (const lp of d.layout.parts) { const dr = U.drawing(d.geo, d.pattern, d.layout, lp, VIEW); guides += dr.guide.length; folds += dr.valley.length; }
  assert.ok(guides > 0);
  assert.equal(folds, 0, 'a cube has no valley folds');
  assert.match(toDXF(doc(d)), /\r\n8\r\nGUIDE\r\n/);
});

test('E5 E10 E12 text in the exports: characters, widths, escaping', () => {
  const d = unfold(sample());
  d.pattern.parts[0].name = 'Dach – Süd € (a) \\ <b> & "c"';
  d.layout = U.derive(d.geo, d.pattern, 'a4p');
  const pdf = Buffer.from(toPDF(doc(d))).toString('latin1');
  assert.ok(pdf.includes('(Dach \u0096 Süd \u0080 \\(a\\) \\\\ <b> & "c")'), 'dash and euro sign in the font\'s own code, brackets escaped');
  const svg = toSVG(doc(d));
  assert.ok(svg.includes('Dach – Süd € (a) \\ &lt;b&gt; &amp; &quot;c&quot;'));
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(toSVG(doc(d, 'a\u0001b'))), 'no character that XML forbids');
});

test('E6 E7 E9 E8 lines in SVG and DXF: told apart by colour, written once, none too short, layers declared', () => {
  const d = unfold(obj(sphere(8, 12)), 'a4p', 150);
  const svg = toSVG(doc(d));
  assert.match(svg, /id="page-1-cut" stroke="#000000"/);
  assert.match(svg, /id="page-1-mountain" stroke="#D40000"/);
  assert.match(svg, /id="page-1-guides"/);
  assert.match(svg, /^<\?xml[^>]*>\n<svg [^>]*width="\d+(\.\d+)?mm"/);
  const dxf = toDXF(doc(d)).split('\r\n');
  assert.equal(dxf[dxf.length - 2], 'EOF');
  assert.ok(dxf.includes('AC1009') && dxf.includes('LAYER') && dxf.includes('CUT') && dxf.includes('MOUNTAIN'));
  const seen = new Set();
  for (let i = 0; i < dxf.length; i++) {
    if (dxf[i] !== 'LINE') continue;
    const [x1, y1, x2, y2] = [dxf[i + 4], dxf[i + 6], dxf[i + 8], dxf[i + 10]].map(Number);
    assert.ok(Math.hypot(x2 - x1, y2 - y1) >= 0.05, 'no line shorter than 0.05 mm');
    const key = [[x1, y1], [x2, y2]].map((p) => p.join(',')).sort().join('|') + dxf[i + 2];
    assert.ok(!seen.has(key), 'no line twice');
    seen.add(key);
  }
});

test('E11 S1 S6 S8 a project file is checked before it is used', () => {
  const d = unfold(sample());
  const good = JSON.parse(toProject({ name: 'P', mesh: d.mesh, size: { scale: d.geo.scale, aspect: true }, paper: 'a3l', pattern: d.pattern, view: { ...VIEW, colors: true }, arrange: { gap: 9, tight: true } }));
  const open = (change) => { const copy = JSON.parse(JSON.stringify(good)); change(copy); return fromProject(JSON.stringify(copy)); };
  const same = open(() => {});
  assert.equal(same.paper, 'a3l');
  assert.deepEqual(same.arrange, { gap: 9, tight: true });
  assert.equal(same.view.colors, true);
  assert.deepEqual([...same.pattern.cuts].sort(), [...d.pattern.cuts].sort());
  assert.throws(() => open((p) => { p.version = 99; }), /newer version/);
  assert.equal(open((p) => { p.paper = 'constructor'; }).paper, 'a4p');
  assert.equal(open((p) => { p.paper = 'custom:300x200'; }).paper, 'custom:300x200');
  assert.equal(open((p) => { p.paper = 'custom:3x99999'; }).paper, 'a4p');
  const far = open((p) => { p.pattern.parts[0].y = 1e308; p.pattern.parts[1].x = -1e300; });
  assert.ok(U.derive(far.geo, far.pattern, far.paper).pageCount <= U.MAX_PAGES, 'a part placed absurdly far away does not make millions of pages');
  const huge = open((p) => { p.size.scale = [1e300, 1e300, 1e300]; });
  assert.ok(Math.max(...huge.geo.size) <= 3000 + 1e-6);
  assert.throws(() => open((p) => { p.mesh.faces = []; }), /damaged/);
  assert.throws(() => open((p) => { p.mesh.faces[0] = 1e9; }), /damaged/);
  assert.throws(() => fromProject('{"format":"papercraft-project"'), /could not be read/);
  assert.equal(open((p) => { p.__proto__ = { polluted: true }; p.name = '<script>\u0001'; }).name, '<script>');
  assert.equal({}.polluted, undefined);
});

// ---- the store ---------------------------------------------------------------------------------------

test('U3 U4 the store: nothing changes when nothing is changed; a run of nudges is one undo step', async () => {
  const S = await import('../js/state.js');
  const { state } = S;
  S.loadModel(sample(), 'Hall');
  S.unfoldNow();
  const part = state.pattern.parts[0];
  S.movePart(part.id, part.x + 5, part.y, part.rot);
  assert.equal(state.canUndo, true);
  const before = state.pattern;
  assert.equal(S.setSize({ aspect: true }), true);
  assert.equal(S.setSize({ scale: state.size.scale.slice(), paper: state.paper }), true);
  assert.ok(state.pattern === before && state.canUndo, 'the same size and paper again change nothing');
  assert.equal(S.movePart(part.id, part.x + 5, part.y, part.rot), false, 'a move to where the part is counts for nothing');
  assert.equal(S.setSize({ scale: [1e9, 1e9, 1e9] }), false, 'a size beyond the limit is refused');
  assert.equal(S.setSize({ paper: 'nonsense' }), false);

  S.undo();
  assert.equal(state.canUndo, false);
  for (let i = 1; i <= 30; i++) S.movePart(part.id, part.x + i, part.y, part.rot, 'nudge');
  S.undo();
  assert.ok(Math.abs(state.pattern.parts[0].x - part.x) < 1e-9 && !state.canUndo, 'thirty nudges are undone at once');
  assert.equal(state.unsaved, true);
  S.markSaved();
  assert.equal(state.unsaved, false);
});

test('one listener that fails does not keep the others from hearing', async () => {
  const S = await import('../js/state.js');
  let heard = 0;
  const error = console.error;
  console.error = () => {};
  try {
    S.on('tool', () => { throw new Error('broken listener'); });
    S.on('tool', () => { heard++; });
    S.setTool('edges');
    S.setTool('select');
  } finally { console.error = error; }
  assert.equal(heard, 2);
});

// ---- what was added during the review ------------------------------------------------------------------

test('paper: ISO sizes either way round, Letter, and custom sizes', () => {
  assert.deepEqual([U.paperFor('a4p').w, U.paperFor('a4p').h], [210, 297]);
  assert.deepEqual([U.paperFor('a0l').w, U.paperFor('a0l').h], [1189, 841]);
  assert.equal(U.paperFor('a5l').label, 'A5 landscape');
  assert.equal(U.paperFor('letter').key, 'letterp');
  assert.equal(U.paperFor('custom:300x200').label, 'Custom 300 × 200 mm');
  assert.equal(U.paperKey('custom', false, 300.04, 200), 'custom:300x200');
  for (const bad of ['a7p', 'custom:10x10', 'custom:1e3x200', 'toString', '', 'a4x']) assert.equal(U.paperFor(bad), null, bad);
  for (const key of ['a6p', 'a5l', 'a3p', 'b4l', 'custom:500x500']) {
    const d = unfold(sample(), key, 60);
    assertValidLayout(d);
    assert.ok(d.layout.parts.every((lp) => lp.inside), `${key}: every part on its page`);
  }
});

test('packed closely, parts fit into each other, at least the gap apart; this is how the app starts', () => {
  assert.equal(U.ARRANGE_DEFAULTS.tight, true);
  assert.equal(unfold(sample()).layout.pageCount, 1, 'as the app starts, the sample takes one A4 page');
  const rows = unfold(sample(), 'a4p', 100, { tight: false });
  assert.equal(rows.layout.pageCount, 2, 'in rows of boxes it takes two');
  for (const gap of [0, 5, 7]) {
    const tight = U.arrange(rows.geo, rows.pattern, 'a4p', { gap, tight: true });
    const layout = U.derive(rows.geo, tight, 'a4p');
    assert.equal(layout.pageCount, 1, `gap ${gap}: one page`);
    assert.ok(layout.parts.every((lp) => lp.inside));
    assert.ok(distanceBetween(layout.parts[0], layout.parts[1]) >= gap - 1e-6, `gap ${gap} is kept`);
  }
  const wide = U.derive(rows.geo, U.arrange(rows.geo, rows.pattern, 'a4p', { gap: 12, tight: true }), 'a4p');
  assert.equal(wide.pageCount, 2, 'with a gap of 12 mm they no longer fit one page');
  assert.ok(wide.parts.every((lp) => lp.inside));
});

test('nest and clearOf: shapes in, places out', () => {
  const square = (s) => Float64Array.from([0, 0, s, 0, s, s, 0, 0, s, s, 0, s]);
  const places = nest([square(100), square(100), square(100), square(100), square(100)], 210, 210, 10);
  assert.deepEqual(places.map((p) => p.page), [0, 0, 0, 0, 1], 'four squares of 100 mm with a 10 mm gap fill a page of 210 mm; the fifth starts the next');
  assert.equal(nest([square(300)], 210, 210, 0)[0], null, 'a shape larger than the page fits nowhere');
  const L = Float64Array.from([0, 0, 100, 0, 100, 20, 0, 0, 100, 20, 0, 20, 0, 20, 20, 20, 20, 100, 0, 20, 20, 100, 0, 100]); // an L of 100 × 100, arms 20 wide
  const pair = nest([L, L], 130, 130, 5);
  assert.deepEqual(pair.map((p) => p.page), [0, 0], 'two L shapes share a page that their boxes could not');
  const move = clearOf(square(50), [Float64Array.from([40, 0, 90, 0, 90, 50, 40, 0, 90, 50, 40, 50])], 5, [-1, 0]);
  // the raster rounds towards "taken", so the move may be a cell longer than the exact 15 mm, never shorter
  assert.ok(move[1] === 0 && move[0] <= -15 && move[0] >= -17, `a square that overlaps another by 10 mm moves about 15 mm to be 5 mm clear (${move})`);
  assert.deepEqual(clearOf(square(50), [], 5, [1, 0]), [0, 0]);
  // a room: the shape must stay inside it, and a room without a free place gives null
  const block = Float64Array.from([0, 52, 100, 52, 100, 100, 0, 52, 100, 100, 0, 100]); // 2 mm under the square, as wide as the room
  assert.equal(clearOf(square(50), [block], 5, [0, 1], 200, [0, 0, 100, 54]), null, 'a room too low for the shape has no place');
  assert.deepEqual(placeIn(Float64Array.from(square(50), (v) => v + 500), [], 5, [0, 0, 100, 100]), [-500, -500], 'placeIn brings a shape from anywhere into the top-left corner of an empty room');
  const blockTop = Float64Array.from([0, 0, 100, 0, 100, 40, 0, 0, 100, 40, 0, 40]);
  const below = placeIn(square(50), [blockTop], 5, [0, 0, 100, 100]);
  assert.ok(below && below[0] === 0 && below[1] >= 45 && below[1] <= 47, `under a block of 40 mm it goes down by the block and the gap (${below})`);
  assert.equal(placeIn(square(50), [blockTop], 5, [0, 0, 100, 90]), null, 'and null where the room left is too low');
  assert.equal(placeIn(square(120), [], 5, [0, 0, 100, 100]), null, 'a shape larger than the room fits nowhere');
});

test('edge numbers outside the model sit on flaps or beside the cut', () => {
  const d = unfold(sample());
  const where = { face: 0, flap: 0, outside: 0 };
  for (const lp of d.layout.parts) {
    for (const t of U.drawing(d.geo, d.pattern, d.layout, lp, { ...VIEW, edgeIdsOutside: true }).texts) {
      if (t.kind !== 'id') continue;
      where[t.where]++;
      if (t.where === 'face') continue;
      for (const f of lp.faces) {
        const o = f * 6, fl = d.layout.flat, side = (i, j) => (fl[o + j * 2] - fl[o + i * 2]) * (t.y - fl[o + i * 2 + 1]) - (fl[o + j * 2 + 1] - fl[o + i * 2 + 1]) * (t.x - fl[o + i * 2]);
        const a = side(0, 1), b = side(1, 2), c = side(2, 0);
        assert.ok(!((a > 1e-9 && b > 1e-9 && c > 1e-9) || (a < -1e-9 && b < -1e-9 && c < -1e-9)), 'not on a face');
      }
    }
  }
  assert.ok(where.flap > 0 && where.outside > 0);
  const inside = d.layout.parts.flatMap((lp) => U.drawing(d.geo, d.pattern, d.layout, lp, VIEW).texts.filter((t) => t.kind === 'id'));
  assert.ok(inside.every((t) => t.where === 'face'));
});

test('the part label sits in the middle of a large flat area, on the underside if there is one', () => {
  const d = unfold(sample());
  const hall = d.layout.parts.find((lp) => lp.part.name === 'Hall');
  const [x, y] = hall.labelAt;
  const under = hall.faces.filter((f) => d.geo.normal[f * 3 + 1] < -0.99);
  assert.equal(under.length, 2, 'the floor of the hall: two triangles');
  const onFloor = under.some((f) => { const o = f * 6, fl = d.layout.flat, side = (i, j) => (fl[o + j * 2] - fl[o + i * 2]) * (y - fl[o + i * 2 + 1]) - (fl[o + j * 2 + 1] - fl[o + i * 2 + 1]) * (x - fl[o + i * 2]); const a = side(0, 1), b = side(1, 2), c = side(2, 0); return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0); });
  assert.ok(onFloor, 'the label is on the floor');
  // the floor is 66.8 × 44.5 mm: its middle is 22.3 mm from the nearest line
  const xs = under.flatMap((f) => [0, 2, 4].map((k) => d.layout.flat[f * 6 + k])), ys = under.flatMap((f) => [1, 3, 5].map((k) => d.layout.flat[f * 6 + k]));
  const rot = (px, py) => [px, py]; // local coordinates: the floor is a rectangle, though not necessarily upright
  const cx = xs.reduce((a, b) => a + b) / xs.length, cy = ys.reduce((a, b) => a + b) / ys.length;
  assert.ok(Math.hypot(rot(x, y)[0] - cx, rot(x, y)[1] - cy) < 12, 'near the middle of the floor');
  assert.equal(hall.labelSize, 10, 'with room for the largest label');
});

test('a piece that is cut off stays on its page, clear of every other part', () => {
  const d = unfold(sample());
  let splits = 0;
  for (let e = 0; e < d.mesh.edgeCount; e++) {
    if (!d.mesh.edgeInner[e] || d.pattern.cuts.has(e)) continue;
    const next = U.splitEdge(d.geo, d.pattern, d.layout, e, 5);
    if (!next || next.parts.length === d.pattern.parts.length) continue; // a slit: still one part
    splits++;
    const layout = U.derive(d.geo, next, 'a4p'), piece = layout.parts[layout.parts.length - 1];
    assert.ok(piece.inside, `edge ${e}: the new part lies on its page`);
    const least = Math.min(...layout.parts.filter((q) => q !== piece).map((q) => distanceBetween(piece, q)));
    assert.ok(least >= 5 - 1e-6, `edge ${e}: and at least the gap away from the others (${least.toFixed(2)} mm)`);
  }
  assert.ok(splits > 50, 'every fold of the sample was tried');
});

// ---- text review -----------------------------------------------------------------------------------

test('a printed page names its lines and counts its pages', () => {
  const files = (paper, size) => { const d = doc(unfold(sample(), paper, size)); return { pdf: Buffer.from(toPDF(d)).toString('latin1'), svg: toSVG(d), pages: d.layout.pageCount }; };
  const a4 = files('a4p', 100);
  assert.ok(a4.pdf.includes('(Cut) Tj') && a4.pdf.includes('(Mountain fold: away from you) Tj') && a4.pdf.includes('(Valley fold: towards you) Tj'), 'on A4 the key says which way each fold goes');
  assert.equal(a4.pdf.split('(Cut) Tj').length - 1, a4.pages, 'on every page');
  assert.ok(a4.pdf.includes(`(Page 1 of ${a4.pages}) Tj`) && a4.svg.includes(`>Page 1 of ${a4.pages}<`), 'a page number says how many pages there are, in the PDF and in the SVG');
  const a6 = files('a6p', 40);
  assert.ok(a6.pdf.includes('(Mountain fold) Tj') && !a6.pdf.includes('away from you'), 'on narrow paper the key has the names alone');
  const slip = files('custom:60x90', 20);
  assert.ok(!slip.pdf.includes('(Cut) Tj'), 'and where even those do not fit, there is none');
  assert.ok(!a4.svg.includes('Mountain fold'), 'the SVG, made for editing, carries no key');
});

test('messages for files say what is wrong and what to do', () => {
  const message = (run) => { try { run(); } catch (err) { return err.message; } return ''; };
  assert.match(message(() => parseModel('x.obj', bytes('nothing here'))), /^This file has no faces\. Export/);
  assert.match(message(() => parseModel('big.stl', new ArrayBuffer(MAX_FILE_BYTES + 1))), /^This file is larger than 25 MB\. Simplify/);
  const fan = Array.from({ length: MAX_TRIANGLES + 3 }, (_, i) => `v ${Math.cos(i)} ${Math.sin(i)} ${i % 7}`).join('\n') + '\nf ' + Array.from({ length: MAX_TRIANGLES + 3 }, (_, i) => i + 1).join(' ');
  assert.match(message(() => parseModel('many.obj', bytes(fan))), /^This model has .* triangles; this prototype handles up to 5,000\. Simplify/);
});
