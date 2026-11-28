// Geometry: reading files, unfolding, flaps, arranging, join and split, the unfolding preview.
// Run with:  node --test tests/

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModel, meshFromData, sampleModel, MAX_TRIANGLES } from '../js/mesh.js';
import * as U from '../js/unfold.js';
import { bytes, obj, sample, unfold, sphere, CUBE, OPEN_BOX, L_PRISM, tetraBinarySTL, tetraTextSTL, VIEW, assertValidLayout, assertArranged, distanceBetween } from './helpers.mjs';

// ---- reading files ----------------------------------------------------------------------------

test('OBJ: quads become triangles, the name comes from the file name', () => {
  const { mesh, name } = parseModel('My cube.obj', bytes(CUBE));
  assert.equal(name, 'My cube');
  assert.equal(mesh.faceCount, 12);
  assert.equal(mesh.vertexCount, 8);
  assert.equal(mesh.edgeCount, 18);
  assert.ok(mesh.edgeInner.every((v) => v === 1), 'a closed box has two faces at every edge');
  assert.deepEqual(mesh.size, [20, 20, 20]);
});

test('STL: binary and text files read alike, vertices are welded, Z up becomes Y up', () => {
  const a = parseModel('t.stl', tetraBinarySTL()).mesh, b = parseModel('T.STL', bytes(tetraTextSTL())).mesh;
  for (const mesh of [a, b]) {
    assert.equal(mesh.faceCount, 4);
    assert.equal(mesh.vertexCount, 4);
    assert.equal(mesh.edgeCount, 6);
    assert.ok(Math.abs(mesh.size[1] - 10) < 1e-9);
  }
});

test('faces are turned to face outwards, whatever the file says', () => {
  const geo = U.prepare(sample(), [1, 1, 1]);
  assert.ok(geo.normal[1] < -0.99, 'the floor of the sample faces down');
  const inside = obj(CUBE.replace('f 1 2 3 4', 'f 4 3 2 1')); // one face written the wrong way round
  const g = U.prepare(inside, [1, 1, 1]);
  for (let e = 0; e < inside.edgeCount; e++) if (g.edgeAngle[e] > 0.01) assert.equal(g.edgeConvex[e], 1, 'every fold of a box is a mountain fold');
});

test('an open box has rim edges', () => {
  const mesh = obj(OPEN_BOX);
  assert.equal([...mesh.edgeInner].filter((v) => !v).length, 4);
});

test('files that cannot be used are refused with a message', () => {
  assert.throws(() => parseModel('x.3ds', new ArrayBuffer(4)), /not supported/);
  assert.throws(() => parseModel('x.obj', bytes('nothing here')), /no faces/);
  assert.throws(() => parseModel('big.obj', bytes(sphere(60, 60))), new RegExp(MAX_TRIANGLES.toLocaleString('en-GB')));
});

test('a mesh rebuilt from its own data is identical (project files rely on this)', () => {
  const m = sample();
  const again = meshFromData({ positions: Array.from(m.positions), faces: Array.from(m.faces), faceGroup: Array.from(m.faceGroup), groupNames: m.groupNames });
  assert.deepEqual(again.faces, m.faces);
  assert.deepEqual(again.faceEdges, m.faceEdges);
  assert.deepEqual(again.edgeA, m.edgeA);
  assert.deepEqual(again.edgeB, m.edgeB);
});

// ---- unfolding: every model must give a valid, arranged pattern ----------------------------------

const MODELS = [
  ['sample, A4', () => unfold(sample())],
  ['sample at twice the size, A3', () => unfold(sample(), 'a3p', 200)],
  ['sample stretched (aspect ratio off), Letter', () => unfold(sample(), 'letter', [1.1, 2.2, 0.8])],
  ['cube 40 mm', () => unfold(obj(CUBE), 'a4p', 40)],
  ['cube 80 mm', () => unfold(obj(CUBE), 'a4p', 80)],
  ['open box', () => unfold(obj(OPEN_BOX), 'a4p', 80)],
  ['L-shaped prism', () => unfold(obj(L_PRISM), 'a4p', 80)],
  ['tetrahedron from STL', () => unfold(parseModel('t.stl', tetraBinarySTL()).mesh, 'a4p', 60)],
  ['sphere, 166 faces', () => unfold(obj(sphere(8, 12)), 'a4p', 150)],
  ['sphere, 1 838 faces', () => unfold(obj(sphere(24, 40)), 'a4p', 150)],
];

for (const [name, build] of MODELS) {
  test(`unfold: ${name}`, () => {
    const doc = build();
    assertValidLayout(doc);
    assertArranged(doc);
    const letters = doc.pattern.parts.map((p) => p.letter);
    assert.equal(new Set(letters).size, letters.length, 'every part has its own letter');
  });
}

test('a cube of 40 mm is one part with 7 cuts; at 80 mm it no longer fits A4 in one piece', () => {
  const small = unfold(obj(CUBE), 'a4p', 40), big = unfold(obj(CUBE), 'a4p', 80);
  assert.equal(small.pattern.parts.length, 1);
  assert.equal(small.pattern.cuts.size, 7);
  assert.equal(big.pattern.parts.length, 2);
});

test('the L-shaped prism has exactly one valley fold', () => {
  const { mesh, geo } = unfold(obj(L_PRISM), 'a4p', 80);
  const valleys = [...Array(mesh.edgeCount).keys()].filter((e) => mesh.edgeInner[e] && geo.edgeAngle[e] > 0.01 && !geo.edgeConvex[e]);
  assert.equal(valleys.length, 1);
});

test('parts of the sample are named after the groups of the file', () => {
  const { pattern } = unfold(sample());
  assert.deepEqual(pattern.parts.map((p) => p.name).sort(), ['Hall', 'Tower']);
});

test('unfolding stays fast: 4 900 triangles in well under five seconds', () => {
  const mesh = obj(sphere(36, 70));
  const t = performance.now();
  const doc = unfold(mesh, 'a4p', 150);
  assert.ok(performance.now() - t < 5000);
  assert.ok(doc.layout.facePart.every((p) => p >= 0));
});

// ---- editing ------------------------------------------------------------------------------------

test('split, then join, gives back the same pattern; the cut-off piece moves clear of everything else', () => {
  for (const build of [() => unfold(sample()), () => unfold(obj(L_PRISM), 'a4p', 80), () => unfold(obj(sphere(8, 12)), 'a4p', 150)]) {
    const { mesh, geo, pattern, layout, paper } = build();
    const at = (lay, f) => U.toSheet(lay.parts[lay.facePart[f]].part, lay.flat[f * 6], lay.flat[f * 6 + 1]);
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    let tried = 0;
    for (let e = 0; e < mesh.edgeCount && tried < 20; e++) {
      if (U.edgeAction(geo, pattern, layout, e, VIEW) !== 'split') continue;
      tried++;
      const split = U.splitEdge(geo, pattern, layout, e), sl = U.derive(geo, split, paper);
      assertValidLayout({ mesh, geo, pattern: split, layout: sl });
      const f = mesh.edgeF0[e], g = mesh.edgeF1[e];
      if (split.parts.length === pattern.parts.length + 1) {
        const moved = [dist(at(layout, f), at(sl, f)), dist(at(layout, g), at(sl, g))].sort((a, b) => a - b);
        assert.ok(moved[0] < 1e-6, 'one side of the cut stays');
        assert.ok(moved[1] > 0, 'the other moves away');
        const piece = sl.parts[sl.parts.length - 1]; // the new part
        for (const other of sl.parts) if (other !== piece && sl.parts.length <= 8) assert.ok(distanceBetween(piece, other) >= 5 - 1e-6, 'and ends up at least the gap away from every other part, flaps included');
      }
      const keep = sl.parts[sl.facePart[f]].id;
      const back = U.joinEdge(geo, split, sl, e, keep), bl = U.derive(geo, back, paper);
      assert.deepEqual([...back.cuts].sort(), [...pattern.cuts].sort(), 'the cuts are as before');
      assert.equal(back.parts.length, pattern.parts.length);
      assert.ok(dist(at(sl, f), at(bl, f)) < 1e-6, 'the part that was kept does not move');
    }
    assert.ok(tried > 0);
  }
});

test('joining the two halves of an 80 mm cube gives one part', () => {
  const { mesh, geo, pattern, layout, paper } = unfold(obj(CUBE), 'a4p', 80);
  const e = [...Array(mesh.edgeCount).keys()].find((x) => U.edgeAction(geo, pattern, layout, x, VIEW) === 'join');
  assert.notEqual(e, undefined);
  const keep = layout.parts[layout.facePart[mesh.edgeF0[e]]].id;
  const joined = U.joinEdge(geo, pattern, layout, e, keep);
  assert.equal(joined.parts.length, 1);
  assert.equal(joined.parts[0].id, keep);
  assertValidLayout({ mesh, geo, pattern: joined, layout: U.derive(geo, joined, paper) });
});

test('edges that cannot be changed are refused', () => {
  const { mesh, geo, pattern, layout } = unfold(obj(OPEN_BOX), 'a4p', 60);
  const rim = [...Array(mesh.edgeCount).keys()].find((e) => !mesh.edgeInner[e]);
  assert.equal(U.edgeAction(geo, pattern, layout, rim, VIEW), null);
  assert.equal(U.joinEdge(geo, pattern, layout, rim, 1), null);
  assert.equal(U.splitEdge(geo, pattern, layout, rim), null);
  const cut = [...pattern.cuts][0];
  assert.equal(U.splitEdge(geo, pattern, layout, cut), null, 'a cut edge cannot be split again');
});

test('"Arrange" puts moved parts back on pages; in rows it keeps their rotation', () => {
  const doc = unfold(sample());
  const messy = U.clonePattern(doc.pattern);
  messy.parts.forEach((p, i) => { p.x += 300 + 40 * i; p.y -= 500; });
  assertArranged({ layout: U.derive(doc.geo, U.arrange(doc.geo, messy, doc.paper), doc.paper) }); // packed closely, as the app starts
  const rows = U.arrange(doc.geo, messy, doc.paper, { tight: false });
  assert.deepEqual(rows.parts.map((p) => p.rot), messy.parts.map((p) => p.rot));
  assertArranged({ layout: U.derive(doc.geo, rows, doc.paper) });
});

test('repair makes a damaged pattern valid and leaves a valid one alone', () => {
  const { mesh, geo, pattern, paper } = unfold(sample());
  const same = U.repair(geo, pattern);
  assert.equal(same.cuts.size, pattern.cuts.size);
  assert.equal(same.parts.length, pattern.parts.length);
  const damaged = { cuts: new Set([...pattern.cuts].slice(3)), parts: pattern.parts.slice(1).map((p) => ({ ...p })), nextId: 50, nextLetter: 30 };
  const fixed = U.repair(geo, damaged);
  assertValidLayout({ mesh, geo, pattern: fixed, layout: U.derive(geo, fixed, paper) });
});

test('drawing: one flap at most per cut edge, numbers are finite, switches are honoured', () => {
  const { geo, pattern, layout } = unfold(sample());
  let flaps = 0, labels = 0;
  for (const lp of layout.parts) {
    const d = U.drawing(geo, pattern, layout, lp, VIEW);
    flaps += d.flaps.length;
    labels += d.texts.length;
    for (const list of [d.faces, d.cut, d.mountain, d.valley, ...d.flaps]) assert.ok(list.every(Number.isFinite));
    const bare = U.drawing(geo, pattern, layout, lp, { ...VIEW, flaps: false, edgeIds: false, foldAngles: false });
    assert.equal(bare.flaps.length, 0);
    assert.equal(bare.texts.length, 0);
  }
  assert.ok(flaps > 0 && flaps <= pattern.cuts.size);
  assert.equal(flaps, layout.flapCount);
  assert.ok(labels > 0);
});

// ---- unfolding preview --------------------------------------------------------------------------

test('preview: equals the model at 0 %, the flat pattern at 100 %, and keeps every face rigid in between', () => {
  for (const build of [() => unfold(sample()), () => unfold(obj(L_PRISM), 'a4p', 80), () => unfold(obj(sphere(8, 12)), 'a4p', 150)]) {
    const { mesh, geo, pattern, layout } = build();
    const table = U.tableFor(geo, layout);
    const model = U.modelPositions(geo), start = U.foldedPositions(geo, pattern, layout, 0, table), end = U.foldedPositions(geo, pattern, layout, 1, table);
    for (let i = 0; i < model.length; i++) assert.ok(Math.abs(model[i] - start[i]) < 1e-3, 'folded');
    for (let f = 0; f < mesh.faceCount; f++) {
      const part = layout.parts[layout.facePart[f]].part;
      for (let k = 0; k < 3; k++) {
        const w = U.onTable(table, ...U.toSheet(part, layout.flat[f * 6 + k * 2], layout.flat[f * 6 + k * 2 + 1]));
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(w[c] - end[f * 9 + k * 3 + c]) < 1e-3, 'flat');
      }
    }
    for (const t of [0.25, 0.5, 0.75]) {
      const p = U.foldedPositions(geo, pattern, layout, t, table);
      for (let f = 0; f < mesh.faceCount; f++) {
        for (let k = 0; k < 3; k++) {
          const a = f * 9 + k * 3, b = f * 9 + ((k + 1) % 3) * 3;
          const len = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
          assert.ok(Math.abs(len - geo.edgeLen[mesh.faceEdges[f * 3 + k]]) < 1e-3, 'faces keep their shape');
        }
        const parent = layout.parent[f];
        if (parent < 0) continue;
        const e = layout.parentEdge[f];
        for (const v of [mesh.edgeA[e], mesh.edgeB[e]]) { // hinged faces stay joined at their fold
          const i = [0, 1, 2].find((k) => mesh.faces[f * 3 + k] === v), j = [0, 1, 2].find((k) => mesh.faces[parent * 3 + k] === v);
          assert.ok(Math.hypot(p[f * 9 + i * 3] - p[parent * 9 + j * 3], p[f * 9 + i * 3 + 1] - p[parent * 9 + j * 3 + 1], p[f * 9 + i * 3 + 2] - p[parent * 9 + j * 3 + 2]) < 1e-3, 'hinges stay closed');
        }
      }
    }
  }
});

test('sample model: closed surface with four groups', () => {
  const { mesh, name } = sampleModel();
  assert.equal(name, 'Hall with tower');
  assert.ok(mesh.edgeInner.every((v) => v === 1));
  assert.deepEqual(mesh.groupNames, ['Hall', 'Roof', 'Tower', 'Dome']);
});
