// Shared pieces for the tests: small models, and checks that every valid pattern must pass.
// Run all tests with:  node --test tests/

import assert from 'node:assert/strict';
import { parseModel, sampleModel } from '../js/mesh.js';
import * as U from '../js/unfold.js';

export const bytes = (text) => new TextEncoder().encode(text).buffer;
export const VIEW = { flaps: true, edgeIds: true, partNames: true, pageNumbers: true, foldAngles: true, hideFlat: true, threshold: 175 };

// ---- models ----------------------------------------------------------------------------------

/** A box of 20 × 20 × 20 units made of six quads. */
export const CUBE = `o Cube
v 0 0 0\nv 20 0 0\nv 20 20 0\nv 0 20 0\nv 0 0 20\nv 20 0 20\nv 20 20 20\nv 0 20 20
f 1 2 3 4\nf 5 8 7 6\nf 1 5 6 2\nf 2 6 7 3\nf 3 7 8 4\nf 4 8 5 1\n`;

/** The same box without its lid: four rim edges have one face only. */
export const OPEN_BOX = CUBE.replace('f 5 8 7 6\n', '');

/** An L-shaped prism: one of its folds is a valley fold. */
export const L_PRISM = `v 0 0 0\nv 20 0 0\nv 20 0 10\nv 10 0 10\nv 10 0 20\nv 0 0 20\nv 0 10 0\nv 20 10 0\nv 20 10 10\nv 10 10 10\nv 10 10 20\nv 0 10 20
f 1 2 3 4\nf 1 4 5 6\nf 7 10 9 8\nf 7 12 11 10\nf 1 7 8 2\nf 2 8 9 3\nf 3 9 10 4\nf 4 10 11 5\nf 5 11 12 6\nf 6 12 7 1\n`;

/** A sphere of radius 50 with nLat × nLon faces. */
export function sphere(nLat, nLon) {
  const id = (i, j) => 2 + (i - 1) * nLon + (j % nLon);
  let s = 'o Ball\nv 0 50 0\n';
  for (let i = 1; i < nLat; i++) {
    for (let j = 0; j < nLon; j++) {
      const th = (i / nLat) * Math.PI, ph = (j / nLon) * 2 * Math.PI;
      s += `v ${50 * Math.sin(th) * Math.cos(ph)} ${50 * Math.cos(th)} ${50 * Math.sin(th) * Math.sin(ph)}\n`;
    }
  }
  s += 'v 0 -50 0\n';
  const south = 2 + (nLat - 1) * nLon;
  for (let j = 0; j < nLon; j++) s += `f 1 ${id(1, j + 1)} ${id(1, j)}\n`;
  for (let i = 1; i < nLat - 1; i++) for (let j = 0; j < nLon; j++) s += `f ${id(i, j)} ${id(i, j + 1)} ${id(i + 1, j + 1)} ${id(i + 1, j)}\n`;
  for (let j = 0; j < nLon; j++) s += `f ${south} ${id(nLat - 1, j)} ${id(nLat - 1, j + 1)}\n`;
  return s;
}

const TETRA = { points: [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]], faces: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]] };

/** A tetrahedron as a binary STL file. */
export function tetraBinarySTL() {
  const buf = new ArrayBuffer(84 + 50 * 4), dv = new DataView(buf);
  dv.setUint32(80, 4, true);
  TETRA.faces.forEach((t, i) => t.forEach((v, k) => TETRA.points[v].forEach((c, j) => dv.setFloat32(84 + i * 50 + 12 + k * 12 + j * 4, c, true))));
  return buf;
}

/** The same tetrahedron as a text STL file. */
export function tetraTextSTL() {
  return 'solid t\n' + TETRA.faces.map((t) => 'facet normal 0 0 0\nouter loop\n' + t.map((v) => 'vertex ' + TETRA.points[v].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid';
}

export const obj = (text, name = 'model.obj') => parseModel(name, bytes(text)).mesh;

/**
 * Unfold a mesh the way the app does. `size` is the longest side in mm, or three scale factors.
 * `arranging`: how to lay out the parts, e.g. { tight: false } for rows; left out, the app's defaults.
 */
export function unfold(mesh, paper = 'a4p', size = 100, arranging = undefined) {
  const s = Array.isArray(size) ? size : new Array(3).fill(size / Math.max(...mesh.size));
  const geo = U.prepare(mesh, s);
  const pattern = U.autoUnfold(geo, paper, arranging);
  return { mesh, geo, pattern, paper, layout: U.derive(geo, pattern, paper) };
}

export const sample = () => sampleModel().mesh;

// ---- checks ----------------------------------------------------------------------------------

/** The three corners of face f in the flat layout. */
export const corners = (layout, f) => [0, 1, 2].map((k) => [layout.flat[f * 6 + k * 2], layout.flat[f * 6 + k * 2 + 1]]);

/** Area that two triangles share. Independent of the overlap test in unfold.js, on purpose. */
export function sharedArea(A, B) {
  const area2 = (p) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0);
  const clip = area2(B) < 0 ? B.slice().reverse() : B;
  let poly = A.slice();
  for (let i = 0; i < 3 && poly.length; i++) {
    const c0 = clip[i], c1 = clip[(i + 1) % 3];
    const inside = (p) => (c1[0] - c0[0]) * (p[1] - c0[1]) - (c1[1] - c0[1]) * (p[0] - c0[0]) >= 0;
    const cut = (p, q) => {
      const d1 = [c1[0] - c0[0], c1[1] - c0[1]], d2 = [q[0] - p[0], q[1] - p[1]];
      const den = d2[0] * d1[1] - d2[1] * d1[0];
      if (Math.abs(den) < 1e-18) return p; // parallel: the two lines do not cross
      const t = ((c0[0] - p[0]) * d1[1] - (c0[1] - p[1]) * d1[0]) / den;
      return [p[0] + d2[0] * t, p[1] + d2[1] * t];
    };
    const next = [];
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j], q = poly[(j + 1) % poly.length];
      if (inside(p)) { next.push(p); if (!inside(q)) next.push(cut(p, q)); } else if (inside(q)) next.push(cut(p, q));
    }
    poly = next;
  }
  return Math.abs(area2(poly)) / 2;
}

const flapTriangles = (p) => [[[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]], [[p[0], p[1]], [p[4], p[5]], [p[6], p[7]]]];

/** Everything that must hold for any pattern, however it came about. */
export function assertValidLayout({ mesh, geo, pattern, layout }) {
  assert.ok(layout.facePart.every((p) => p >= 0), 'every face belongs to a part');
  assert.equal(layout.parts.reduce((n, lp) => n + lp.faces.length, 0), mesh.faceCount, 'no face is in two parts');

  for (let f = 0; f < mesh.faceCount; f++) {
    const t = corners(layout, f);
    for (let k = 0; k < 3; k++) {
      const flat = Math.hypot(t[(k + 1) % 3][0] - t[k][0], t[(k + 1) % 3][1] - t[k][1]);
      assert.ok(Math.abs(flat - geo.edgeLen[mesh.faceEdges[f * 3 + k]]) < 1e-6, `edge of face ${f} keeps its length when flattened`);
    }
  }

  for (let e = 0; e < mesh.edgeCount; e++) { // a fold line lies at one place for both of its faces
    if (!mesh.edgeInner[e] || pattern.cuts.has(e)) continue;
    const f = mesh.edgeF0[e], g = mesh.edgeF1[e];
    assert.equal(layout.facePart[f], layout.facePart[g], `fold ${e} joins two faces of one part`);
    for (const v of [mesh.edgeA[e], mesh.edgeB[e]]) {
      const i = [0, 1, 2].find((k) => mesh.faces[f * 3 + k] === v), j = [0, 1, 2].find((k) => mesh.faces[g * 3 + k] === v);
      const a = corners(layout, f)[i], b = corners(layout, g)[j];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `fold ${e} lies at one place`);
    }
  }

  for (const lp of layout.parts) {
    for (let i = 0; i < lp.faces.length; i++) {
      for (let j = i + 1; j < lp.faces.length; j++) {
        assert.ok(sharedArea(corners(layout, lp.faces[i]), corners(layout, lp.faces[j])) < 1e-6, `faces ${lp.faces[i]} and ${lp.faces[j]} do not overlap`);
      }
    }
    lp.flaps.forEach((fl, i) => {
      for (const t of flapTriangles(fl.pts)) {
        for (const g of lp.faces) if (g !== fl.f) assert.ok(sharedArea(t, corners(layout, g)) < 1e-5, `flap on edge ${fl.e} does not run into face ${g}`);
        for (let j = i + 1; j < lp.flaps.length; j++) for (const u of flapTriangles(lp.flaps[j].pts)) assert.ok(sharedArea(t, u) < 1e-5, `flaps on edges ${fl.e} and ${lp.flaps[j].e} do not overlap`);
      }
    });
  }
  const flapEdges = layout.parts.flatMap((lp) => lp.flaps.map((fl) => fl.e));
  assert.equal(new Set(flapEdges).size, flapEdges.length, 'no edge has two flaps');
  assert.ok(flapEdges.every((e) => pattern.cuts.has(e)), 'flaps sit on cut edges only');
}

/** A placed part as triangles on the sheet: its faces, and its flaps as two triangles each. */
export function shapeOf(lp) {
  const p = lp.pts, n = lp.faces.length * 6, at = (j) => U.toSheet(lp.part, p[j], p[j + 1]), out = [];
  for (let j = 0; j < n; j += 6) out.push([at(j), at(j + 2), at(j + 4)]);
  for (let j = n; j < p.length; j += 8) { out.push([at(j), at(j + 2), at(j + 4)]); out.push([at(j), at(j + 4), at(j + 6)]); }
  return out;
}

/** Least distance between two placed parts, flaps included; 0 if they overlap. Brute force, for small parts. */
export function distanceBetween(a, b) {
  const toLine = (p, q, r) => { const vx = r[0] - q[0], vy = r[1] - q[1], t = Math.max(0, Math.min(1, ((p[0] - q[0]) * vx + (p[1] - q[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(p[0] - q[0] - vx * t, p[1] - q[1] - vy * t); };
  let least = Infinity;
  for (const x of shapeOf(a)) {
    for (const y of shapeOf(b)) {
      if (sharedArea(x, y) > 1e-6) return 0;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const p = x[i], q = x[(i + 1) % 3], r = y[j], s = y[(j + 1) % 3];
        least = Math.min(least, toLine(p, r, s), toLine(q, r, s), toLine(r, p, q), toLine(s, p, q));
      }
    }
  }
  return least;
}

/** Do the boxes of two placed parts overlap? */
export const boxesOverlap = (a, b, eps = 1e-6) => a.box[0] < b.box[2] - eps && b.box[0] < a.box[2] - eps && a.box[1] < b.box[3] - eps && b.box[1] < a.box[3] - eps;

/**
 * After an automatic unfold or "Arrange": parts lie inside the printable area and at least `gap` mm apart.
 * Packed closely, one part may sit in the hollow of another: where two boxes overlap, the real outlines are measured.
 */
export function assertArranged({ layout }, gap = U.ARRANGE_DEFAULTS.gap) {
  const paper = layout.paper, m = U.PAGE_MARGIN, eps = 1e-6;
  for (const lp of layout.parts) {
    const o = U.pageOrigin(lp.page, paper);
    assert.ok(lp.box[0] >= o[0] + m - eps && lp.box[1] >= o[1] + m - eps && lp.box[2] <= o[0] + paper.w - m + eps && lp.box[3] <= o[1] + paper.h - m + eps, `part ${lp.part.letter} lies inside the printable area`);
  }
  for (let i = 0; i < layout.parts.length; i++) {
    for (let j = i + 1; j < layout.parts.length; j++) {
      const a = layout.parts[i], b = layout.parts[j];
      if (boxesOverlap(a, b)) assert.ok(distanceBetween(a, b) >= gap - eps, `parts ${a.part.letter} and ${b.part.letter} are at least the gap apart`);
    }
  }
}
