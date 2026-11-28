// All pattern geometry: unfolding a mesh, flattening parts, glue flaps, arranging parts on pages,
// joining and splitting, and the positions for the unfolding preview.
// Nothing here touches the page, so the module also runs in Node.
//
// Words used below
//   geo      the mesh at its finished size in millimetres, with fold angles      → prepare()
//   pattern  what the user edits: which edges are cut, and where each part lies   → autoUnfold()
//   layout   everything computed from geo + pattern: flat coordinates, flaps, pages → derive()
//   part     faces that hang together through edges that are not cut
//   local    2D coordinates of a part before it is placed (mm, y points down, as in SVG)
//   sheet    2D coordinates after placing; all pages lie on one sheet, in a grid

import { v3, m4, quat } from './math.js';
import { nest, clearOf, placeIn } from './nest.js';

// Paper. A paper is named by a short key that also goes into the project file:
//   a size and "p" or "l" for portrait or landscape ("a4p", "a3l", "letterp"), or
//   "custom:300x200" for any width and height in mm.
export const PAPER_SIZES = { // portrait: width, height in mm
  a6: ['A6', 105, 148], a5: ['A5', 148, 210], a4: ['A4', 210, 297], a3: ['A3', 297, 420], a2: ['A2', 420, 594], a1: ['A1', 594, 841], a0: ['A0', 841, 1189],
  b5: ['B5', 176, 250], b4: ['B4', 250, 353], letter: ['Letter', 215.9, 279.4],
};
export const CUSTOM_PAPER = { min: 50, max: 2000 }; // mm, for each side of a custom paper

/** The key of a paper. `size` is a key of PAPER_SIZES, or 'custom' with width and height in mm. */
export function paperKey(size, landscape, w, h) {
  return size === 'custom' ? `custom:${+(+w).toFixed(1)}x${+(+h).toFixed(1)}` : size + (landscape ? 'l' : 'p');
}

/**
 * The paper for a key: { key, size, landscape, label, w, h }, or null if the key names no paper.
 * "letter" alone is read as Letter portrait (older project files say so).
 */
export function paperFor(key) {
  const custom = /^custom:(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(String(key));
  if (custom) {
    const w = Number(custom[1]), h = Number(custom[2]);
    if (!(w >= CUSTOM_PAPER.min && w <= CUSTOM_PAPER.max && h >= CUSTOM_PAPER.min && h <= CUSTOM_PAPER.max)) return null;
    return { key: paperKey('custom', false, w, h), size: 'custom', landscape: w > h, label: `Custom ${+w.toFixed(1)} × ${+h.toFixed(1)} mm`, w, h };
  }
  const named = /^([a-z0-9]+?)(p|l)?$/.exec(String(key));
  if (!named || !Object.hasOwn(PAPER_SIZES, named[1])) return null;
  const [name, w, h] = PAPER_SIZES[named[1]], landscape = named[2] === 'l';
  return { key: named[1] + (landscape ? 'l' : 'p'), size: named[1], landscape, label: `${name} ${landscape ? 'landscape' : 'portrait'}`, w: landscape ? h : w, h: landscape ? w : h };
}

export const PAGE_MARGIN = 10; // mm kept free at the page border
export const PAGE_GAP = 20;    // mm between pages on the sheet
export const PAGE_COLS = 2;    // pages per row on the sheet
export const FLAP = 5;         // mm, height of a glue flap
/** How parts are arranged unless told otherwise: gap between two parts in mm (enough to cut by hand), and whether they are packed closely. */
export const ARRANGE_DEFAULTS = { gap: 5, tight: true };
export const GAP_LIMITS = { min: 0, max: 20 };
/** The longest side of the finished model must lie between these, in mm; a model that loads is given DEFAULT_SIDE. */
export const SIZE_LIMITS = { min: 1, max: 3000 }, DEFAULT_SIDE = 100;
export const THRESHOLD_LIMITS = { min: 0, max: 180 }; // degrees, for "Hide nearly flat fold lines"
/** What is shown unless told otherwise. The switches among these go into the project file. */
export const VIEW_DEFAULTS = { partNames: true, colors: false, flaps: true, edgeIds: false, edgeIdsOutside: false, pageNumbers: false, foldAngles: false, hideFlat: true, threshold: 175, box3d: true };
/** Do these three scale factors give a model of this mesh whose longest side lies within SIZE_LIMITS? */
export function sizeAllowed(mesh, scale) {
  if (!Array.isArray(scale) || scale.length !== 3 || !scale.every((v) => Number.isFinite(v) && v > 0)) return false;
  const longest = Math.max(...mesh.size.map((s, k) => s * scale[k]));
  return longest >= SIZE_LIMITS.min && longest <= SIZE_LIMITS.max;
}
/** The scale at which the longest side of the mesh is DEFAULT_SIDE. */
export const defaultScale = (mesh) => new Array(3).fill(DEFAULT_SIDE / (Math.max(...mesh.size) || 1));
/** A number as people read it: at most `digits` decimals, no trailing zeros. */
export const fmt = (v, digits = 1) => String(Math.round(v * 10 ** digits) / 10 ** digits);
/** "F · Hall", or "F" for a part without a name. */
export const partLabel = (part) => (part.name ? `${part.letter} · ${part.name}` : part.letter);
const TOL = 1e-4;              // mm; two points closer than this are the same point
const RING_TOL = 0.5;          // mm; a fold that closes a ring of faces may be this far out, because rounding adds up along the ring
export const FLAT = 0.01;      // radians (about half a degree); faces that meet at less than this form one flat area
export const MAX_PAGES = 400;  // pages are never counted beyond this, whatever a file says
const BUDGET_MS = 1500;        // after this long, the automatic unfold stops trying further preferences
const GRID_FROM = 48;          // a piece with this many faces gets a grid for the overlap test
const GRID_SPAN = 64;          // a face that covers more grid cells than this is kept outside the grid
const QUARTER = Math.PI / 2;

// ---------------------------------------------------------------------------------------------
// Geometry at the finished size
// ---------------------------------------------------------------------------------------------

/**
 * Scale the mesh to millimetres and measure it.
 * @param {object} mesh  from mesh.js
 * @param {number[]} scale  mm per file unit for x, y and z
 */
export function prepare(mesh, scale) {
  const { vertexCount: V, faceCount: F, edgeCount: E, faces, faceEdges } = mesh;
  const P = new Float64Array(V * 3);
  for (let i = 0; i < V * 3; i++) P[i] = (mesh.positions[i] - mesh.min[i % 3]) * scale[i % 3];
  const pos = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

  const normal = new Float64Array(F * 3), area = new Float64Array(F);
  for (let f = 0; f < F; f++) {
    const a = pos(faces[f * 3]);
    const n = v3.cross(v3.sub(pos(faces[f * 3 + 1]), a), v3.sub(pos(faces[f * 3 + 2]), a));
    const l = v3.len(n);
    area[f] = l / 2;
    normal.set(l ? v3.scale(n, 1 / l) : [0, 1, 0], f * 3);
  }

  const edgeLen = new Float64Array(E);
  const edgeAngle = new Float64Array(E); // how far the paper is folded at this edge, in radians; 0 = flat
  const edgeConvex = new Uint8Array(E);  // 1 = mountain fold (the edge points outwards), 0 = valley fold
  for (let e = 0; e < E; e++) {
    edgeLen[e] = v3.len(v3.sub(pos(mesh.edgeB[e]), pos(mesh.edgeA[e])));
    if (!mesh.edgeInner[e]) continue;
    const f0 = mesh.edgeF0[e], f1 = mesh.edgeF1[e];
    const n0 = [normal[f0 * 3], normal[f0 * 3 + 1], normal[f0 * 3 + 2]];
    const n1 = [normal[f1 * 3], normal[f1 * 3 + 1], normal[f1 * 3 + 2]];
    const x = v3.cross(n0, n1);
    edgeAngle[e] = Math.atan2(v3.len(x), v3.dot(n0, n1));
    const k = slotOf(faceEdges, f0, e); // direction of the edge as face f0 runs along it
    const d = v3.sub(pos(faces[f0 * 3 + (k + 1) % 3]), pos(faces[f0 * 3 + k]));
    edgeConvex[e] = v3.dot(x, d) > 0 ? 1 : 0;
  }
  return { mesh, scale: scale.slice(), P, normal, area, edgeLen, edgeAngle, edgeConvex, size: mesh.size.map((s, k) => s * scale[k]) };
}

const slotOf = (faceEdges, f, e) => (faceEdges[f * 3] === e ? 0 : faceEdges[f * 3 + 1] === e ? 1 : 2);
const otherFace = (mesh, e, f) => (mesh.edgeF0[e] === f ? mesh.edgeF1[e] : mesh.edgeF0[e]);

/** Fold angle as people measure it: 180° = flat, 90° = a box corner. */
export const dihedralDeg = (geo, e) => 180 - (geo.edgeAngle[e] * 180) / Math.PI;

// ---------------------------------------------------------------------------------------------
// Flattening: laying triangles side by side in 2D
// ---------------------------------------------------------------------------------------------

/** Lay face f down on its own: first corner at the origin, first edge along +x. */
function placeRoot(geo, flat, f) {
  const F = geo.mesh.faces, P = geo.P;
  const a = F[f * 3] * 3, b = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3;
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
  const wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
  const L = Math.hypot(ux, uy, uz) || 1;
  const t = (ux * wx + uy * wy + uz * wz) / L;
  const h = Math.sqrt(Math.max(0, wx * wx + wy * wy + wz * wz - t * t));
  flat.set([0, 0, L, 0, t, -h], f * 6); // y points down, so "−h" is above the first edge
}

/**
 * Lay face g next to face p, which is already placed, hinged at their shared edge e.
 * Writes the three corners of g to out[off … off + 5].
 */
function placeAcross(geo, flat, p, g, e, out, off) {
  const F = geo.mesh.faces, P = geo.P;
  const kp = slotOf(geo.mesh.faceEdges, p, e), k1 = (kp + 1) % 3, k2 = (kp + 2) % 3;
  const va = F[p * 3 + kp], vb = F[p * 3 + k1];
  const ax = flat[p * 6 + kp * 2], ay = flat[p * 6 + kp * 2 + 1];
  const bx = flat[p * 6 + k1 * 2], by = flat[p * 6 + k1 * 2 + 1];
  const cx = flat[p * 6 + k2 * 2], cy = flat[p * 6 + k2 * 2 + 1];
  let ux = bx - ax, uy = by - ay;
  const l2 = Math.hypot(ux, uy) || 1;
  ux /= l2; uy /= l2;
  let nx = -uy, ny = ux; // across the edge, away from the third corner of p
  if ((cx - ax) * nx + (cy - ay) * ny > 0) { nx = -nx; ny = -ny; }

  let w = F[g * 3];
  if (w === va || w === vb) w = F[g * 3 + 1];
  if (w === va || w === vb) w = F[g * 3 + 2];
  const pa = va * 3, pb = vb * 3, pw = w * 3;
  const ex = P[pb] - P[pa], ey = P[pb + 1] - P[pa + 1], ez = P[pb + 2] - P[pa + 2];
  const fx = P[pw] - P[pa], fy = P[pw + 1] - P[pa + 1], fz = P[pw + 2] - P[pa + 2];
  const L = Math.hypot(ex, ey, ez) || 1;
  const t = (ex * fx + ey * fy + ez * fz) / L;
  const h = Math.sqrt(Math.max(0, fx * fx + fy * fy + fz * fz - t * t));
  const wx = ax + ux * t + nx * h, wy = ay + uy * t + ny * h;
  for (let k = 0; k < 3; k++) {
    const v = F[g * 3 + k];
    out[off + k * 2] = v === va ? ax : v === vb ? bx : wx;
    out[off + k * 2 + 1] = v === va ? ay : v === vb ? by : wy;
  }
}

/** Do faces f and g, both placed, show their shared edge e at the same spot (to within `tol` mm)? */
function coincident(mesh, flat, f, g, e, tol = TOL) {
  for (const v of [mesh.edgeA[e], mesh.edgeB[e]]) {
    let i = 0, j = 0;
    while (mesh.faces[f * 3 + i] !== v) i++;
    while (mesh.faces[g * 3 + j] !== v) j++;
    if (Math.abs(flat[f * 6 + i * 2] - flat[g * 6 + j * 2]) > tol || Math.abs(flat[f * 6 + i * 2 + 1] - flat[g * 6 + j * 2 + 1]) > tol) return false;
  }
  return true;
}

/** Collect and place every face that can be reached from `root` without crossing a cut. */
function grow(geo, cuts, flat, facePart, parent, parentEdge, root, index) {
  const { faceEdges, edgeInner } = geo.mesh;
  const faces = [root];
  placeRoot(geo, flat, root);
  facePart[root] = index;
  for (let q = 0; q < faces.length; q++) {
    const f = faces[q];
    for (let k = 0; k < 3; k++) {
      const e = faceEdges[f * 3 + k];
      if (!edgeInner[e] || cuts.has(e)) continue;
      const g = otherFace(geo.mesh, e, f);
      if (facePart[g] >= 0) continue;
      placeAcross(geo, flat, f, g, e, flat, g * 6);
      facePart[g] = index;
      parent[g] = f;
      parentEdge[g] = e;
      faces.push(g);
    }
  }
  return faces;
}

/** Do two triangles share more than a border? A and B hold x, y per corner from the given offsets. */
function trianglesOverlap(A, ao, B, bo) {
  for (let pass = 0; pass < 2; pass++) {
    const T = pass ? B : A, to = pass ? bo : ao;
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      let nx = T[to + j * 2 + 1] - T[to + i * 2 + 1], ny = T[to + i * 2] - T[to + j * 2];
      const l = Math.hypot(nx, ny);
      if (l < 1e-12) continue;
      nx /= l; ny /= l;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let k = 0; k < 3; k++) {
        const pa = A[ao + k * 2] * nx + A[ao + k * 2 + 1] * ny;
        const pb = B[bo + k * 2] * nx + B[bo + k * 2 + 1] * ny;
        if (pa < a0) a0 = pa; if (pa > a1) a1 = pa;
        if (pb < b0) b0 = pb; if (pb > b1) b1 = pb;
      }
      if (a1 <= b0 + TOL || b1 <= a0 + TOL) return false; // a line separates them
    }
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// The pattern
// ---------------------------------------------------------------------------------------------

export function clonePattern(p) {
  return { cuts: new Set(p.cuts), parts: p.parts.map((part) => ({ ...part })), nextId: p.nextId, nextLetter: p.nextLetter };
}

/** 0 → A, 25 → Z, 26 → AA … */
export function letterFor(n) {
  let s = '';
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

function newPart(geo, pattern, root, x = 0, y = 0, rot = 0, name) {
  return {
    id: pattern.nextId++, letter: letterFor(pattern.nextLetter++),
    name: name !== undefined ? name : geo.mesh.groupNames[geo.mesh.faceGroup[root]] || '',
    root, x, y, rot,
  };
}

/**
 * Unfold automatically. `arranging`: how to lay the parts out afterwards, see arrange().
 *
 * Start with every triangle on its own. Go through the edges in order of preference and glue the two
 * pieces at that edge together if the result has no overlapping faces and still fits the page.
 * Edges that were not glued are the cuts. A merge that was refused never becomes possible later,
 * so the pass is run with a few different preferences and the result with the fewest parts is kept.
 * (The method is the well-known "greedy island merging"; see docs/research.)
 */
export function autoUnfold(geo, paperKey, arranging = {}) {
  const mesh = geo.mesh, started = now();
  let best = null;
  for (const taste of TASTES) {
    const run = mergePass(geo, paperKey, taste);
    if (!best || run.parts < best.parts || (run.parts === best.parts && run.cutLength < best.cutLength)) best = run;
    if (now() - started > BUDGET_MS) break; // a large model: what we have must do
  }

  const pattern = { cuts: new Set(), parts: [], nextId: 1, nextLetter: 0 };
  for (let e = 0; e < mesh.edgeCount; e++) if (mesh.edgeInner[e] && !best.joined[e]) pattern.cuts.add(e);
  // a part is named after the group of the file that covers most of it
  const nameOf = (faces) => {
    const areaOf = new Map();
    for (const f of faces) areaOf.set(mesh.faceGroup[f], (areaOf.get(mesh.faceGroup[f]) || 0) + geo.area[f]);
    const top = [...areaOf].sort((p, q) => q[1] - p[1])[0][0];
    return mesh.groupNames[top] || '';
  };
  for (let f = 0; f < mesh.faceCount; f++) if (best.members[f]) pattern.parts.push(newPart(geo, pattern, f, 0, 0, 0, nameOf(best.members[f])));

  // arrange, then letter the parts in reading order
  const arranged = arrange(geo, pattern, paperKey, { ...arranging, orient: true });
  const layout = derive(geo, arranged, paperKey);
  const row = (lp) => Math.round(lp.box[1] / 20);
  const sorted = layout.parts.slice().sort((p, q) => p.page - q.page || row(p) - row(q) || p.box[0] - q.box[0]);
  arranged.parts = sorted.map((lp, i) => ({ ...lp.part, letter: letterFor(i) }));
  arranged.nextLetter = sorted.length;
  return arranged;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// Preferences for the order in which edges are glued. Lower weight = glued earlier.
//   flat edges always come first, so flat areas stay whole
//   gentle folds come before sharp ones; valley folds count `valley` times as sharp, so they are cut more readily
//   edges between two groups of the file come late (`group`), so parts follow the model's own structure
//   long edges come before short ones (`length`), which keeps the outline, and with it the cutting and gluing, short
const TASTES = [
  { valley: 2, group: 0.5, length: 0.2 },
  { valley: 2, group: 0.5, length: 0.6 },
  { valley: 1, group: 0.5, length: 0.2 },
  { valley: 1, group: 0.5, length: 0.6 },
];

function mergePass(geo, paperKey, taste) {
  const mesh = geo.mesh, F = mesh.faceCount, E = mesh.edgeCount;
  const paper = paperFor(paperKey);
  // room on the page, less the border and space for flaps on both sides
  const roomW = paper.w - 2 * PAGE_MARGIN - 2 * FLAP, roomH = paper.h - 2 * PAGE_MARGIN - 2 * FLAP;

  const flat = new Float64Array(F * 6);
  const piece = new Int32Array(F);   // which piece a face belongs to; a piece is named after its first face
  const members = new Array(F);
  const boxes = new Array(F);        // [minX, minY, maxX, maxY] of a piece, in the frame of its first face
  const outlines = new Array(F);     // x, y pairs that contain the convex outline of a piece; reduced to the outline now and then
  const reduced = new Int32Array(F); // length of outlines[p] when it was last reduced
  let total = 0;
  for (let f = 0; f < F; f++) {
    placeRoot(geo, flat, f);
    piece[f] = f;
    members[f] = [f];
    boxes[f] = boxOf(flat, f * 6, 6);
    outlines[f] = Array.from(flat.subarray(f * 6, f * 6 + 6));
    reduced[f] = 6;
  }
  for (let e = 0; e < E; e++) total += geo.edgeLen[e];

  // Finding the faces of a piece near a given spot. Small pieces are searched through; a large piece
  // keeps a grid of cells, each with the faces that touch it. Faces too big for the grid are kept apart.
  const cell = Math.max((2 * total) / Math.max(E, 1), 0.5);
  const grids = new Array(F).fill(null), wide = new Array(F).fill(null);
  const seen = new Int32Array(F);
  let query = 0;
  const cellKey = (x, y) => (x + 32768) * 65536 + (y + 32768);
  const addFace = (p, f) => {
    const o = f * 6;
    const x0 = Math.floor(Math.min(flat[o], flat[o + 2], flat[o + 4]) / cell), x1 = Math.floor(Math.max(flat[o], flat[o + 2], flat[o + 4]) / cell);
    const y0 = Math.floor(Math.min(flat[o + 1], flat[o + 3], flat[o + 5]) / cell), y1 = Math.floor(Math.max(flat[o + 1], flat[o + 3], flat[o + 5]) / cell);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > GRID_SPAN) { wide[p].push(f); return; }
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const list = grids[p].get(cellKey(x, y));
        if (list) list.push(f); else grids[p].set(cellKey(x, y), [f]);
      }
    }
  };
  // the triangle being tested (kept here rather than passed around: this is the innermost loop)
  let moved = null, mo = 0, tx0 = 0, tx1 = 0, ty0 = 0, ty1 = 0;
  const hits = (f) => {
    const q = f * 6;
    if (Math.max(flat[q], flat[q + 2], flat[q + 4]) <= tx0 || Math.min(flat[q], flat[q + 2], flat[q + 4]) >= tx1) return false;
    if (Math.max(flat[q + 1], flat[q + 3], flat[q + 5]) <= ty0 || Math.min(flat[q + 1], flat[q + 3], flat[q + 5]) >= ty1) return false;
    return trianglesOverlap(moved, mo, flat, q);
  };
  /** Does triangle i of `moved` overlap a face of piece a? */
  const clashes = (a, i) => {
    mo = i * 6;
    tx0 = Math.min(moved[mo], moved[mo + 2], moved[mo + 4]); tx1 = Math.max(moved[mo], moved[mo + 2], moved[mo + 4]);
    ty0 = Math.min(moved[mo + 1], moved[mo + 3], moved[mo + 5]); ty1 = Math.max(moved[mo + 1], moved[mo + 3], moved[mo + 5]);
    const x0 = Math.floor(tx0 / cell), x1 = Math.floor(tx1 / cell), y0 = Math.floor(ty0 / cell), y1 = Math.floor(ty1 / cell);
    if (!grids[a] || (x1 - x0 + 1) * (y1 - y0 + 1) > GRID_SPAN) {
      const ma = members[a];
      for (let j = 0; j < ma.length; j++) if (hits(ma[j])) return true;
      return false;
    }
    const wa = wide[a];
    for (let j = 0; j < wa.length; j++) if (hits(wa[j])) return true;
    query++;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const list = grids[a].get(cellKey(x, y));
        if (!list) continue;
        for (const f of list) {
          if (seen[f] === query) continue;
          seen[f] = query;
          if (hits(f)) return true;
        }
      }
    }
    return false;
  };

  const longest = Math.max(...geo.edgeLen, 1e-9);
  const order = [];
  for (let e = 0; e < E; e++) if (mesh.edgeInner[e]) order.push(e);
  const weight = new Float64Array(E);
  for (const e of order) {
    const sameGroup = mesh.faceGroup[mesh.edgeF0[e]] === mesh.faceGroup[mesh.edgeF1[e]];
    weight[e] = geo.edgeAngle[e] < FLAT ? -2
      : (geo.edgeAngle[e] / Math.PI) * (geo.edgeConvex[e] ? 1 : taste.valley) + (sameGroup ? 0 : taste.group) - taste.length * (geo.edgeLen[e] / longest);
  }
  order.sort((a, b) => weight[a] - weight[b] || a - b);

  const joined = new Uint8Array(E);
  const target = new Float64Array(6);
  for (const e of order) {
    let f = mesh.edgeF0[e], g = mesh.edgeF1[e];
    let a = piece[f], b = piece[g];
    if (a === b) { // already in one piece: the edge closes a ring; fine if both sides agree
      if (coincident(mesh, flat, f, g, e)) joined[e] = 1;
      continue;
    }
    if (members[a].length < members[b].length) { [a, b] = [b, a]; [f, g] = [g, f]; } // move the smaller piece

    // where face g must lie in the frame of piece a, and the turn and shift that bring piece b there
    placeAcross(geo, flat, f, g, e, target, 0);
    const o = g * 6;
    const turn = Math.atan2(target[3] - target[1], target[2] - target[0]) - Math.atan2(flat[o + 3] - flat[o + 1], flat[o + 2] - flat[o]);
    const c = Math.cos(turn), s = Math.sin(turn);
    const tx = target[0] - (c * flat[o] - s * flat[o + 1]), ty = target[1] - (s * flat[o] + c * flat[o + 1]);
    if (Math.abs(c * flat[o + 4] - s * flat[o + 5] + tx - target[4]) > TOL || Math.abs(s * flat[o + 4] + c * flat[o + 5] + ty - target[5]) > TOL) continue; // mirrored: cannot be glued

    const mb = members[b];
    moved = new Float64Array(mb.length * 6);
    for (let i = 0; i < mb.length; i++) {
      for (let k = 0; k < 3; k++) {
        const x = flat[mb[i] * 6 + k * 2], y = flat[mb[i] * 6 + k * 2 + 1];
        moved[i * 6 + k * 2] = c * x - s * y + tx;
        moved[i * 6 + k * 2 + 1] = s * x + c * y + ty;
      }
    }
    const movedBox = boxOf(moved, 0, moved.length);
    const ba = boxes[a];
    const both = [Math.min(ba[0], movedBox[0]), Math.min(ba[1], movedBox[1]), Math.max(ba[2], movedBox[2]), Math.max(ba[3], movedBox[3])];

    // does it still fit the page? As it lies, or else turned so that an edge of its outline is level
    const ob = outlines[b];
    let hulled = null;
    if (!fitsRoom(both[2] - both[0], both[3] - both[1], roomW, roomH)) {
      const pts = outlines[a].slice();
      for (let i = 0; i < ob.length; i += 2) pts.push(c * ob[i] - s * ob[i + 1] + tx, s * ob[i] + c * ob[i + 1] + ty);
      hulled = thin(hull(pts));
      if (!bestTurn([hulled], hulled, roomW, roomH).fits) continue;
    }

    if (movedBox[0] < ba[2] && movedBox[2] > ba[0] && movedBox[1] < ba[3] && movedBox[3] > ba[1]) {
      if (!grids[a] && members[a].length >= GRID_FROM) {
        grids[a] = new Map();
        wide[a] = [];
        for (const face of members[a]) addFace(a, face);
      }
      let clash = false;
      for (let i = 0; i < mb.length && !clash; i++) clash = clashes(a, i);
      if (clash) continue;
    }

    for (let i = 0; i < mb.length; i++) {
      flat.set(moved.subarray(i * 6, i * 6 + 6), mb[i] * 6);
      piece[mb[i]] = a;
      members[a].push(mb[i]);
      if (grids[a]) addFace(a, mb[i]);
    }
    // the outline is kept as a loose set of points and tidied only when it has doubled
    if (hulled) {
      outlines[a] = hulled;
      reduced[a] = hulled.length;
    } else {
      const oa = outlines[a];
      for (let i = 0; i < ob.length; i += 2) oa.push(c * ob[i] - s * ob[i + 1] + tx, s * ob[i] + c * ob[i + 1] + ty);
      if (oa.length > 2 * reduced[a] + 32) { outlines[a] = thin(hull(oa)); reduced[a] = outlines[a].length; }
    }
    members[b] = null; grids[b] = null; wide[b] = null; outlines[b] = null;
    boxes[a] = both;
    joined[e] = 1;
  }

  let parts = 0, cutLength = 0;
  for (let f = 0; f < F; f++) if (members[f]) parts++;
  for (const e of order) if (!joined[e]) cutLength += geo.edgeLen[e];
  return { joined, members, parts, cutLength };
}

const fitsRoom = (w, h, roomW, roomH) => (w <= roomW && h <= roomH) || (w <= roomH && h <= roomW);

/** Convex outline of points given as x, y pairs. Returns x, y pairs. */
function hull(pts) {
  const p = [];
  for (let i = 0; i < pts.length; i += 2) p.push([pts[i], pts[i + 1]]);
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p.flat();
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const h = [];
  for (const q of p) { while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
  const lower = h.length + 1;
  for (let i = p.length - 2; i >= 0; i--) { while (h.length >= lower && turn(h[h.length - 2], h[h.length - 1], p[i]) <= 0) h.pop(); h.push(p[i]); }
  h.pop();
  return h.flat();
}

/**
 * Leave out the points of an outline that stick out by less than 0.02 mm. A round piece would
 * otherwise carry thousands of outline points, and every fit test would walk all of them.
 */
function thin(outline) {
  const n = outline.length / 2;
  if (n <= 8) return outline;
  const out = [outline[0], outline[1]];
  for (let i = 1; i < n; i++) {
    const ax = out[out.length - 2], ay = out[out.length - 1];
    const px = outline[i * 2], py = outline[i * 2 + 1];
    const bx = outline[((i + 1) % n) * 2], by = outline[((i + 1) % n) * 2 + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0 || Math.abs((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / len >= 0.02) out.push(px, py);
  }
  return out;
}

/**
 * Best way to turn a part: try the directions in which an edge of one of the `outlines` lies level,
 * measure the box around `pts` (x, y pairs), and keep the smallest box, preferring boxes that fit the room.
 * @returns {{ rot, w, h, fits }}  turning the points by `rot` gives a box of w × h
 */
function bestTurn(outlines, pts, roomW, roomH, alsoAsIs = true) {
  let best = null;
  const tryTurn = (rot) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const x = c * pts[i] - s * pts[i + 1], y = s * pts[i] + c * pts[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const w = x1 - x0, h = y1 - y0, fits = fitsRoom(w, h, roomW, roomH);
    if (!best || (fits && !best.fits) || (fits === best.fits && w * h < best.w * best.h - 1e-6)) best = { rot, w, h, fits };
  };
  if (alsoAsIs) tryTurn(0);
  for (const o of outlines) {
    const n = o.length / 2;
    const level = (i) => { const j = (i + 1) % n; tryTurn(-Math.atan2(o[j * 2 + 1] - o[i * 2 + 1], o[j * 2] - o[i * 2])); };
    // a round outline has many short edges; every few of them is enough, as long as the longest is among them
    const step = Math.max(1, Math.ceil(n / 64));
    let longest = 0, longestLength = -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, length = Math.hypot(o[j * 2] - o[i * 2], o[j * 2 + 1] - o[i * 2 + 1]);
      if (length > longestLength) { longestLength = length; longest = i; }
      if (i % step === 0) level(i);
    }
    if (n && longest % step !== 0) level(longest);
  }
  return best;
}

function boxOf(arr, off, n) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = off; i < off + n; i += 2) {
    if (arr[i] < b[0]) b[0] = arr[i];
    if (arr[i] > b[2]) b[2] = arr[i];
    if (arr[i + 1] < b[1]) b[1] = arr[i + 1];
    if (arr[i + 1] > b[3]) b[3] = arr[i + 1];
  }
  return b;
}

/**
 * Make a pattern valid: every face belongs to exactly one part, and no fold is asked to be in two
 * places at once. Used when a project file is opened.
 */
export function repair(geo, pattern) {
  const mesh = geo.mesh, F = mesh.faceCount;
  const next = clonePattern(pattern);
  next.cuts = new Set([...next.cuts].filter((e) => Number.isInteger(e) && e >= 0 && e < mesh.edgeCount && mesh.edgeInner[e]));
  const flat = new Float64Array(F * 6);
  const facePart = new Int32Array(F).fill(-1), parent = new Int32Array(F).fill(-1), parentEdge = new Int32Array(F).fill(-1);
  next.parts = next.parts.filter((part) => {
    if (!Number.isInteger(part.root) || part.root < 0 || part.root >= F || facePart[part.root] >= 0) return false;
    grow(geo, next.cuts, flat, facePart, parent, parentEdge, part.root, 0);
    return true;
  });
  for (let f = 0; f < F; f++) {
    if (facePart[f] >= 0) continue;
    next.parts.push(newPart(geo, next, f));
    grow(geo, next.cuts, flat, facePart, parent, parentEdge, f, 0);
  }
  // A fold that closes a ring of faces may be a hair out, because this layout runs along other edges
  // than the one the unfold used and rounding adds up differently. Only a real gap is cut.
  for (let e = 0; e < mesh.edgeCount; e++) {
    if (mesh.edgeInner[e] && !next.cuts.has(e) && !coincident(mesh, flat, mesh.edgeF0[e], mesh.edgeF1[e], e, RING_TOL)) next.cuts.add(e);
  }
  return next;
}

// ---------------------------------------------------------------------------------------------
// Layout: everything the views and the export need
// ---------------------------------------------------------------------------------------------

/** Top-left corner of page i on the sheet. */
export function pageOrigin(i, paper) {
  return [(i % PAGE_COLS) * (paper.w + PAGE_GAP), Math.floor(i / PAGE_COLS) * (paper.h + PAGE_GAP)];
}

/** Size [w, h] of the sheet that holds all pages. */
export function sheetSize(layout) {
  const { w, h } = layout.paper, cols = Math.min(layout.pageCount, PAGE_COLS), rows = Math.ceil(layout.pageCount / PAGE_COLS);
  return [cols * w + (cols - 1) * PAGE_GAP, rows * h + (rows - 1) * PAGE_GAP];
}

/** Page that the sheet point (x, y) belongs to. Points between pages count for the nearest one. */
export function pageAt(x, y, paper) {
  const col = Math.max(0, Math.min(PAGE_COLS - 1, Math.floor((x + PAGE_GAP / 2) / (paper.w + PAGE_GAP)) || 0));
  const row = Math.max(0, Math.min(MAX_PAGES / PAGE_COLS - 1, Math.floor((y + PAGE_GAP / 2) / (paper.h + PAGE_GAP)) || 0));
  return row * PAGE_COLS + col;
}

/** Height of the page number, in mm. */
export const PAGE_NUMBER_SIZE = 3.5;
/** Where the page number is printed, from the top-left corner of the page: in the corner of the printable area. */
export const pageNumberAt = (paper) => [paper.w - PAGE_MARGIN, paper.h - PAGE_MARGIN - 2];

/** Does the box [minX, minY, maxX, maxY] on the sheet reach into page i? */
export function touchesPage(box, i, paper) {
  const [x, y] = pageOrigin(i, paper);
  return box[2] > x + TOL && box[0] < x + paper.w - TOL && box[3] > y + TOL && box[1] < y + paper.h - TOL;
}

/** Local point → sheet point for a placed part. */
export function toSheet(part, x, y) {
  const c = Math.cos(part.rot), s = Math.sin(part.rot);
  return [part.x + c * x - s * y, part.y + s * x + c * y];
}

/** Sheet point → local point. */
export function toLocal(part, x, y) {
  const c = Math.cos(part.rot), s = Math.sin(part.rot);
  const dx = x - part.x, dy = y - part.y;
  return [c * dx + s * dy, -s * dx + c * dy];
}

/** Bounding box [minX, minY, maxX, maxY] on the sheet of local points placed at x, y, rot. */
export function placedBox(pts, x, y, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 2) {
    const px = x + c * pts[i] - s * pts[i + 1], py = y + s * pts[i] + c * pts[i + 1];
    if (px < b[0]) b[0] = px;
    if (px > b[2]) b[2] = px;
    if (py < b[1]) b[1] = py;
    if (py > b[3]) b[3] = py;
  }
  return b;
}

/**
 * Compute the layout of a pattern.
 * @returns {{
 *   flat: Float64Array,        local x, y of the three corners of every face
 *   facePart: Int32Array,      index into `parts` for every face
 *   parent: Int32Array, parentEdge: Int32Array,   the tree each part was flattened along
 *   parts: Array<{ index, id, part, faces, flaps, pts, box, page, inside, labelAt, labelSize }>,
 *          box: [minX, minY, maxX, maxY] on the sheet; inside: the part lies wholly on its page
 *   byId: Map, edgeNumber: Map, flapCount: number, pageCount: number, paper: object
 * }}
 */
export function derive(geo, pattern, paperKey) {
  const mesh = geo.mesh, F = mesh.faceCount, cuts = pattern.cuts, paper = paperFor(paperKey);
  const flat = new Float64Array(F * 6);
  const facePart = new Int32Array(F).fill(-1), parent = new Int32Array(F).fill(-1), parentEdge = new Int32Array(F).fill(-1);
  const parts = pattern.parts.map((part, index) => ({
    index, id: part.id, part,
    faces: facePart[part.root] < 0 ? grow(geo, cuts, flat, facePart, parent, parentEdge, part.root, index) : [],
  }));

  // cut edges are numbered so that the two sides that belong together can be found
  const edgeNumber = new Map();
  for (let e = 0; e < mesh.edgeCount; e++) if (mesh.edgeInner[e] && cuts.has(e)) edgeNumber.set(e, edgeNumber.size + 1);

  // Glue flaps. Every cut edge gets one flap, on the first side where it runs into nothing:
  // full height on either side, then half height on either side. If there is no room at all, no flap.
  for (const lp of parts) lp.flaps = [];
  const tri = new Float64Array(12);
  const clashes = (lp, own, p) => {
    const box = boxOf(p, 0, 8);
    tri.set([p[0], p[1], p[2], p[3], p[4], p[5], p[0], p[1], p[4], p[5], p[6], p[7]]); // the flap as two triangles
    for (const g of lp.faces) {
      const q = g * 6;
      if (g === own) continue;
      if (Math.max(flat[q], flat[q + 2], flat[q + 4]) <= box[0] || Math.min(flat[q], flat[q + 2], flat[q + 4]) >= box[2]) continue;
      if (Math.max(flat[q + 1], flat[q + 3], flat[q + 5]) <= box[1] || Math.min(flat[q + 1], flat[q + 3], flat[q + 5]) >= box[3]) continue;
      if (trianglesOverlap(tri, 0, flat, q) || trianglesOverlap(tri, 6, flat, q)) return true;
    }
    for (const fl of lp.flaps) {
      if (fl.box[2] <= box[0] || fl.box[0] >= box[2] || fl.box[3] <= box[1] || fl.box[1] >= box[3]) continue;
      for (const a of [0, 6]) for (const b of [0, 6]) if (trianglesOverlap(tri, a, fl.tri, b)) return true;
    }
    return false;
  };
  for (const e of edgeNumber.keys()) {
    const f0 = mesh.edgeF0[e], f1 = mesh.edgeF1[e];
    if (facePart[f0] === facePart[f1] && coincident(mesh, flat, f0, f1, e, RING_TOL)) continue; // a slit inside a part
    for (const [f, height] of [[f0, 1], [f1, 1], [f0, 0.5], [f1, 0.5]]) {
      const lp = parts[facePart[f]], k = slotOf(mesh.faceEdges, f, e);
      const pts = makeFlap(geo, cuts, flat, f, k, height);
      if (!pts || clashes(lp, f, pts)) continue;
      lp.flaps.push({ f, k, e, pts, box: boxOf(pts, 0, 8), tri: Float64Array.from(tri) });
      break;
    }
  }

  let pageCount = 1;
  for (const lp of parts) {
    const pts = [];
    for (const f of lp.faces) for (let i = 0; i < 6; i++) pts.push(flat[f * 6 + i]);
    for (const fl of lp.flaps) pts.push(...fl.pts);
    lp.pts = Float64Array.from(pts);
    const box = lp.box = placedBox(lp.pts, lp.part.x, lp.part.y, lp.part.rot);
    lp.page = pageAt((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, paper); // a part belongs to the page its middle is on
    const o = pageOrigin(lp.page, paper);
    lp.inside = box[0] >= o[0] - TOL && box[1] >= o[1] - TOL && box[2] <= o[0] + paper.w + TOL && box[3] <= o[1] + paper.h + TOL;
    // there are pages as far down as any part reaches
    const lastRow = Math.max(0, Math.min(MAX_PAGES / PAGE_COLS - 1, Math.floor((box[3] - TOL) / (paper.h + PAGE_GAP)) || 0));
    const reach = lastRow * PAGE_COLS + (box[2] > paper.w + PAGE_GAP + TOL ? PAGE_COLS : 1);
    if (Math.max(lp.page + 1, reach) > pageCount) pageCount = Math.max(lp.page + 1, reach);
    if (lp.faces.length) Object.assign(lp, labelSpot(geo, cuts, flat, lp.faces));
  }
  const flapCount = parts.reduce((sum, lp) => sum + lp.flaps.length, 0);
  return { flat, facePart, parent, parentEdge, parts, byId: new Map(parts.map((lp) => [lp.id, lp])), edgeNumber, flapCount, pageCount, paper, paperKey };
}

/**
 * Where the letter and name of a part go: { labelAt: [x, y], labelSize }.
 * On a large flat area, preferably one that faces down on the model, where a label shows least once
 * the model is built; and there at the point that is furthest from every line, so that the label
 * never sits on a cut or a fold. (The point is found by trying a grid of points and refining around the best.)
 */
function labelSpot(geo, cuts, flat, faces) {
  const mesh = geo.mesh;
  const level = (e) => mesh.edgeInner[e] && !cuts.has(e) && geo.edgeAngle[e] < FLAT; // no line is drawn at such an edge
  // flat areas: faces that meet at such edges count as one
  const areaOf = new Map(), areas = [];
  for (const start of faces) {
    if (areaOf.has(start)) continue;
    const area = { faces: [start], size: 0, down: 0 };
    areaOf.set(start, area);
    for (let q = 0; q < area.faces.length; q++) {
      const f = area.faces[q];
      area.size += geo.area[f];
      area.down -= geo.normal[f * 3 + 1] * geo.area[f];
      for (let k = 0; k < 3; k++) {
        const e = mesh.faceEdges[f * 3 + k];
        if (!level(e)) continue;
        const g = otherFace(mesh, e, f);
        if (!areaOf.has(g)) { areaOf.set(g, area); area.faces.push(g); }
      }
    }
    area.facesDown = area.down > 0.7 * area.size;
    areas.push(area);
  }
  const rank = (a) => a.size * (a.facesDown ? 3 : 1);
  areas.sort((a, b) => rank(b) - rank(a));

  let best = null;
  for (const area of areas.slice(0, 4)) { // the few most promising areas are enough
    const lines = [], box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const f of area.faces) {
      for (let k = 0; k < 3; k++) {
        const a = f * 6 + k * 2, b = f * 6 + ((k + 1) % 3) * 2;
        if (flat[a] < box[0]) box[0] = flat[a];
        if (flat[a] > box[2]) box[2] = flat[a];
        if (flat[a + 1] < box[1]) box[1] = flat[a + 1];
        if (flat[a + 1] > box[3]) box[3] = flat[a + 1];
        if (!level(mesh.faceEdges[f * 3 + k])) lines.push(flat[a], flat[a + 1], flat[b], flat[b + 1]);
      }
    }
    const inside = (x, y) => area.faces.some((f) => inFace(flat, f, x, y));
    const clear = (x, y) => { // distance to the nearest line
      let least = Infinity;
      for (let i = 0; i < lines.length; i += 4) {
        const dx = lines[i + 2] - lines[i], dy = lines[i + 3] - lines[i + 1];
        const t = Math.max(0, Math.min(1, ((x - lines[i]) * dx + (y - lines[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - lines[i] - dx * t, y - lines[i + 1] - dy * t);
        if (d < least) least = d;
      }
      return least;
    };
    let spot = null;
    const consider = (x, y) => {
      if (!inside(x, y)) return;
      const room = clear(x, y);
      if (!spot || room > spot.room) spot = { x, y, room };
    };
    const every = Math.ceil(area.faces.length / 60);
    for (let i = 0; i < area.faces.length; i += every) {
      const o = area.faces[i] * 6;
      consider((flat[o] + flat[o + 2] + flat[o + 4]) / 3, (flat[o + 1] + flat[o + 3] + flat[o + 5]) / 3);
    }
    const w = box[2] - box[0], h = box[3] - box[1];
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) consider(box[0] + (w * i) / 10, box[1] + (h * j) / 10);
    for (const step of [0.04, 0.012, 0.004]) { // look closer around the best point so far
      const { x, y } = spot;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) consider(x + w * step * i, y + h * step * j);
    }
    const score = spot.room * (area.facesDown ? 1.5 : 1);
    if (!best || score > best.score) best = { ...spot, score };
  }
  return { labelAt: [best.x, best.y], labelSize: Math.max(3, Math.min(10, best.room * 1.1)) };
}

/** Letter and name of a part as texts in local coordinates, centred together on its label spot: [{ x, y, text, size, kind }]. */
export function partLabels(lp) {
  if (!lp.labelAt) return [];
  const [x, y] = lp.labelAt, s = lp.labelSize, name = lp.part.name, up = name ? -0.3 * s : 0;
  const out = [{ x, y: y + up, text: lp.part.letter, size: s, kind: 'letter' }];
  if (name) out.push({ x, y: y + up + s * 0.85, text: name, size: Math.max(1.8, s * 0.36), kind: 'name' });
  return out;
}

/**
 * Angle that the paper takes up at vertex v: the corner of face f there, plus the corners of the faces
 * reached from f around v through edges that `crosses` allows. `slot` is the edge of f at v to start through.
 */
function fanAngle(geo, f, slot, v, crosses) {
  const { faces, faceEdges } = geo.mesh, P = geo.P;
  let g = f, used = 0;
  for (let guard = 0; guard < 64; guard++) {
    let iv = 0;
    while (faces[g * 3 + iv] !== v) iv++;
    const a = faces[g * 3 + (iv + 1) % 3] * 3, b = faces[g * 3 + (iv + 2) % 3] * 3, o = v * 3;
    const p = [P[a] - P[o], P[a + 1] - P[o + 1], P[a + 2] - P[o + 2]], q = [P[b] - P[o], P[b + 1] - P[o + 1], P[b + 2] - P[o + 2]];
    used += Math.atan2(v3.len(v3.cross(p, q)), v3.dot(p, q));
    const e = faceEdges[g * 3 + slot];
    if (!crosses(e)) break;
    const h = otherFace(geo.mesh, e, g);
    if (h === f) break;
    let jv = 0;
    while (faces[h * 3 + jv] !== v) jv++;
    slot = faceEdges[h * 3 + jv] === e ? (jv + 2) % 3 : jv; // the edge of h at this corner that is not e
    g = h;
  }
  return used;
}

/**
 * Glue flap on the edge in slot k of face f: four points, starting and ending on the edge.
 * `height` is a share of the full flap height. Null if the corners leave no room.
 */
function makeFlap(geo, cuts, flat, f, k, height = 1) {
  const mesh = geo.mesh, k1 = (k + 1) % 3, k2 = (k + 2) % 3, o = f * 6;
  const ax = flat[o + k * 2], ay = flat[o + k * 2 + 1], bx = flat[o + k1 * 2], by = flat[o + k1 * 2 + 1];
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 1e-9) return null;
  const ux = (bx - ax) / len, uy = (by - ay) / len;
  let nx = -uy, ny = ux; // away from the face
  if ((flat[o + k2 * 2] - ax) * nx + (flat[o + k2 * 2 + 1] - ay) * ny > 0) { nx = -nx; ny = -ny; }

  // Each end leans in by 45° at most. Two things can ask for more:
  //   on this part, the free angle at the corner is shared with the neighbouring edge, so half of it is the limit;
  //   on the model, the flap is glued behind the face on the other side of the cut, and must not stick out
  //   past the corner of that face (or of the flat area it belongs to), where it would cross a fold.
  const e = mesh.faceEdges[f * 3 + k], mate = otherFace(mesh, e, f);
  const uncut = (x) => mesh.edgeInner[x] && !cuts.has(x), level = (x) => mesh.edgeInner[x] && geo.edgeAngle[x] < FLAT;
  const lean = (atEnd) => {
    const v = mesh.faces[f * 3 + (atEnd ? k1 : k)];
    const free = Math.PI * 2 - fanAngle(geo, f, atEnd ? k1 : k2, v, uncut);
    let iv = 0;
    while (mesh.faces[mate * 3 + iv] !== v) iv++;
    const behind = fanAngle(geo, mate, mesh.faceEdges[mate * 3 + iv] === e ? (iv + 2) % 3 : iv, v, level);
    return Math.min(Math.PI / 4, free / 2, behind);
  };
  const la = lean(false), lb = lean(true);
  if (la < 0.12 || lb < 0.12) return null;
  const ca = 1 / Math.tan(la), cb = 1 / Math.tan(lb);
  const h = Math.min(FLAP * height, (len * 0.999) / (ca + cb));
  if (h < 0.6) return null;
  return [ax, ay, ax + ux * h * ca + nx * h, ay + uy * h * ca + ny * h, bx - ux * h * cb + nx * h, by - uy * h * cb + ny * h, bx, by];
}

// ---------------------------------------------------------------------------------------------
// Arranging parts on pages
// ---------------------------------------------------------------------------------------------

/**
 * Put all parts on pages.
 * By real outlines (`tight`, "Pack parts closely", the default): parts are fitted into each other's hollows; see nest.js.
 * By rows of boxes: tallest first, each part in the row that wastes least height.
 * Either way two parts are at least `gap` mm apart, so that they can be cut out by hand.
 *
 * Rotation: after an automatic unfold (`orient`) every part is first laid square to its own edges, and
 * may then be turned by quarter turns. Otherwise a part keeps its rotation, except that packing closely
 * may turn it by quarter turns, and that a part which only fits the page on its side is turned.
 * @param {{ orient?: boolean, gap?: number, tight?: boolean }} options
 * @returns a new pattern
 */
export function arrange(geo, pattern, paperKey, { orient = false, gap = ARRANGE_DEFAULTS.gap, tight = ARRANGE_DEFAULTS.tight } = {}) {
  const paper = paperFor(paperKey);
  const W = paper.w - 2 * PAGE_MARGIN, H = paper.h - 2 * PAGE_MARGIN;
  const layout = derive(geo, pattern, paperKey);
  const next = clonePattern(pattern);
  const count = next.parts.length;
  const boxAt = (i, rot) => placedBox(layout.parts[i].pts, 0, 0, rot);
  const fitsPage = (b) => b[2] - b[0] <= W + TOL && b[3] - b[1] <= H + TOL;
  if (orient) next.parts.forEach((part, i) => { part.rot = squareTurn(geo, pattern, layout, layout.parts[i], W, H); });

  // where each part goes: { page, x, y } from the top-left corner of the printable area; null if it fits no page
  let slots = new Array(count).fill(null);
  if (tight) {
    const shapes = layout.parts.map((lp, i) => shapeOnSheet(lp, { x: 0, y: 0, rot: next.parts[i].rot }));
    nest(shapes, W, H, gap).forEach((spot, i) => {
      if (!spot) return;
      next.parts[i].rot += spot.quarter * QUARTER;
      slots[i] = spot;
    });
  } else {
    // Which way round? Where the choice is ours, try all parts upright and all parts lying, and keep what takes less paper.
    let best = null;
    for (const lie of orient ? ['upright', 'lying'] : ['as it is']) {
      const rots = next.parts.map((part, i) => {
        const box = boxAt(i, part.rot), turned = boxAt(i, part.rot + QUARTER);
        const tall = box[3] - box[1] >= box[2] - box[0];
        const turn = lie === 'as it is' ? !fitsPage(box) : (lie === 'upright') !== tall;
        // never turn a part into an orientation in which it no longer fits; do turn one that fits only then
        return (turn && fitsPage(turned)) || (!fitsPage(box) && fitsPage(turned)) ? part.rot + QUARTER : part.rot;
      });
      const rows = rowsOf(rots.map((rot, i) => boxAt(i, rot)), W, H, gap, fitsPage);
      if (!best || rows.pages < best.pages || (rows.pages === best.pages && rows.height < best.height)) best = { ...rows, rots };
    }
    next.parts.forEach((part, i) => { part.rot = best.rots[i]; });
    slots = best.slots;
  }

  const put = (i, page, x, y) => {
    const o = pageOrigin(page, paper), box = boxAt(i, next.parts[i].rot);
    next.parts[i].x = o[0] + PAGE_MARGIN + x - box[0];
    next.parts[i].y = o[1] + PAGE_MARGIN + y - box[1];
  };
  let pages = 0;
  slots.forEach((slot, i) => { if (slot) { put(i, slot.page, slot.x, slot.y); pages = Math.max(pages, slot.page + 1); } });
  // A part that fits no page comes last and gets rows of pages to itself, so that it covers nothing else.
  // It cannot be printed whole; the footer of the side panel and the export dialog say so.
  let page = Math.ceil(pages / PAGE_COLS) * PAGE_COLS;
  slots.forEach((slot, i) => {
    if (slot) return;
    const box = boxAt(i, next.parts[i].rot);
    put(i, page, 0, 0);
    page += Math.max(1, Math.ceil((PAGE_MARGIN + box[3] - box[1]) / (paper.h + PAGE_GAP))) * PAGE_COLS;
  });
  return next;
}

/**
 * Rows ("shelves") of boxes: tallest first; each box goes into the row with room that wastes least
 * height, else into a new row, else on a new page.
 * @returns {{ slots, pages, height }}  slots[i] is null for a box that fits no page; height: paper used, in mm of rows
 */
function rowsOf(boxes, W, H, gap, fitsPage) {
  const rows = [], filled = [], slots = new Array(boxes.length).fill(null);
  const size = boxes.map((b) => [b[2] - b[0], b[3] - b[1]]);
  const order = boxes.map((_, i) => i).sort((a, b) => size[b][1] - size[a][1] || size[b][0] - size[a][0]);
  for (const i of order) {
    if (!fitsPage(boxes[i])) continue;
    const [w, h] = size[i];
    let row = null;
    for (const r of rows) if (r.h >= h && r.x + w <= W + TOL && (!row || r.h < row.h)) row = r;
    if (!row) {
      let page = filled.findIndex((y) => y + h <= H + TOL);
      if (page < 0) page = filled.push(0) - 1;
      row = { page, y: filled[page], h, x: 0 };
      rows.push(row);
      filled[page] += h + gap;
    }
    slots[i] = { page: row.page, x: row.x, y: row.y };
    row.x += w + gap;
  }
  return { slots, pages: filled.length, height: filled.reduce((sum, y) => sum + y, 0) };
}

/**
 * The rotation that lays a part square to its own edges: most models are made of right angles, and
 * a part looks right, and packs well, when its edges run along the page. If that does not fit the
 * page, the turn with the smallest box that does.
 */
function squareTurn(geo, pattern, layout, lp, W, H) {
  const pts = lp.pts, outline = hull(pts);
  const edges = []; // direction (folded into a quarter turn) and length of every real edge of the part
  for (const f of lp.faces) {
    for (let k = 0; k < 3; k++) {
      const e = geo.mesh.faceEdges[f * 3 + k];
      if (geo.mesh.edgeInner[e] && !pattern.cuts.has(e) && geo.edgeAngle[e] < FLAT) continue; // not a real edge: a diagonal inside a flat area
      const a = f * 6 + k * 2, b = f * 6 + ((k + 1) % 3) * 2;
      const dx = layout.flat[b] - layout.flat[a], dy = layout.flat[b + 1] - layout.flat[a + 1];
      edges.push([((Math.atan2(dy, dx) % QUARTER) + QUARTER) % QUARTER, Math.hypot(dx, dy)]);
    }
  }
  // the direction that the greatest length of edges agrees with, to within a degree
  let main = 0, mainLength = -1;
  for (const [angle] of edges.slice().sort((p, q) => q[1] - p[1]).slice(0, 48)) {
    let length = 0;
    for (const [other, len] of edges) {
      const d = Math.abs(other - angle);
      if (Math.min(d, QUARTER - d) < 0.0175) length += len;
    }
    if (length > mainLength) { mainLength = length; main = angle; }
  }
  let turn = bestTurn([[Math.cos(main), Math.sin(main), 0, 0]], outline, W, H, false);
  if (!turn.fits) {
    const facesOnly = hull(pts.subarray(0, lp.faces.length * 6)); // the unfold checked the fit on the faces alone
    turn = bestTurn([facesOnly, outline], outline, W, H);
  }
  return turn.rot;
}

// ---------------------------------------------------------------------------------------------
// Edges: finding, joining, splitting
// ---------------------------------------------------------------------------------------------

/** Does the local point (x, y) lie on face f? */
function inFace(flat, f, x, y) {
  const o = f * 6;
  const side = (i, j) => (flat[o + j * 2] - flat[o + i * 2]) * (y - flat[o + i * 2 + 1]) - (flat[o + j * 2 + 1] - flat[o + i * 2 + 1]) * (x - flat[o + i * 2]);
  const a = side(0, 1), b = side(1, 2), c = side(2, 0);
  return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
}

/** Is this fold line too flat to be drawn? view = { hideFlat, threshold } */
export function foldHidden(geo, e, view) {
  return geo.edgeAngle[e] < FLAT || (view.hideFlat && dihedralDeg(geo, e) >= view.threshold);
}

/** The edge of face f as it lies on the sheet: [x1, y1, x2, y2]. */
export function edgeOnSheet(geo, layout, f, e) {
  const k = slotOf(geo.mesh.faceEdges, f, e), k1 = (k + 1) % 3, o = f * 6;
  const part = layout.parts[layout.facePart[f]].part;
  return [...toSheet(part, layout.flat[o + k * 2], layout.flat[o + k * 2 + 1]), ...toSheet(part, layout.flat[o + k1 * 2], layout.flat[o + k1 * 2 + 1])];
}

/**
 * Edge nearest to a sheet point.
 * @param {(e: number) => boolean} wanted  which edges count
 * @returns {{ e, f, part } | null}  the edge, the face it was found on, and the layout part
 */
export function pickEdge(geo, layout, x, y, radius, wanted) {
  const { faceEdges } = geo.mesh, flat = layout.flat;
  let best = null, bestD = radius;
  for (const lp of layout.parts) {
    const b = lp.box;
    if (x < b[0] - radius || x > b[2] + radius || y < b[1] - radius || y > b[3] + radius) continue;
    const [lx, ly] = toLocal(lp.part, x, y);
    for (const f of lp.faces) {
      for (let k = 0; k < 3; k++) {
        const e = faceEdges[f * 3 + k];
        if (!wanted(e)) continue;
        const k1 = (k + 1) % 3, o = f * 6;
        const ax = flat[o + k * 2], ay = flat[o + k * 2 + 1], dx = flat[o + k1 * 2] - ax, dy = flat[o + k1 * 2 + 1] - ay;
        const t = Math.max(0, Math.min(1, ((lx - ax) * dx + (ly - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(lx - ax - dx * t, ly - ay - dy * t);
        if (d < bestD) { bestD = d; best = { e, f, part: lp }; }
      }
    }
  }
  return best;
}

/** What a click with the Edges tool would do to edge e: 'join', 'split' or null. */
export function edgeAction(geo, pattern, layout, e, view) {
  const mesh = geo.mesh;
  if (!mesh.edgeInner[e]) return null;
  const f = mesh.edgeF0[e], g = mesh.edgeF1[e];
  if (!pattern.cuts.has(e)) return foldHidden(geo, e, view) ? null : 'split';
  if (layout.facePart[f] !== layout.facePart[g]) return 'join';
  return coincident(mesh, layout.flat, f, g, e, RING_TOL) ? 'join' : null; // the two sides of one part cannot meet
}

/**
 * Glue two parts together at a cut edge. The part `keepId` stays where it is; the other comes to it.
 * @returns a new pattern, or null if the edge cannot be joined
 */
export function joinEdge(geo, pattern, layout, e, keepId) {
  if (edgeAction(geo, pattern, layout, e, { hideFlat: false }) !== 'join') return null;
  const a = layout.parts[layout.facePart[geo.mesh.edgeF0[e]]], b = layout.parts[layout.facePart[geo.mesh.edgeF1[e]]];
  const next = clonePattern(pattern);
  next.cuts.delete(e);
  if (a !== b) {
    const drop = b.id === keepId ? a.id : b.id;
    next.parts = next.parts.filter((part) => part.id !== drop);
  }
  return next;
}

/** A part as triangles, placed as `at` says ({ x, y, rot }; by default where it lies on the sheet): its faces, and its flaps as two triangles each. */
function shapeOnSheet(lp, at = lp.part) {
  const p = lp.pts, corners = lp.faces.length * 6, out = [];
  const add = (j) => out.push(...toSheet(at, p[j], p[j + 1]));
  for (let j = 0; j < corners; j += 2) add(j);
  for (let j = corners; j < p.length; j += 8) for (const k of [0, 2, 4, 0, 4, 6]) add(j + k);
  return Float64Array.from(out);
}

/**
 * Cut a part in two along a fold line. The piece that is cut off becomes a new part and moves just
 * far enough to be at least `gap` mm clear of every other part, flaps included: away from the cut if
 * there is room that way, else to the nearest free place on its page, else to the next page that has
 * room. Nothing else moves.
 * @returns a new pattern, or null if the edge cannot be split
 */
export function splitEdge(geo, pattern, layout, e, gap = ARRANGE_DEFAULTS.gap) {
  const mesh = geo.mesh;
  if (!mesh.edgeInner[e] || pattern.cuts.has(e)) return null;
  const next = clonePattern(pattern);
  next.cuts.add(e);
  const old = layout.parts[layout.facePart[mesh.edgeF0[e]]];

  // which faces still hang on the part's first face?
  const F = mesh.faceCount;
  const facePart = new Int32Array(F).fill(-1);
  const flat = new Float64Array(F * 6);
  grow(geo, next.cuts, flat, facePart, new Int32Array(F), new Int32Array(F), old.part.root, 0);
  const loose = facePart[mesh.edgeF0[e]] < 0 ? mesh.edgeF0[e] : facePart[mesh.edgeF1[e]] < 0 ? mesh.edgeF1[e] : -1;
  if (loose < 0) return next; // still one part: the cut is a slit

  // the new part starts at the face next to the cut and keeps that face where it was
  const o = loose * 6, lf = layout.flat;
  const p0 = toSheet(old.part, lf[o], lf[o + 1]), p1 = toSheet(old.part, lf[o + 2], lf[o + 3]), p2 = toSheet(old.part, lf[o + 4], lf[o + 5]);
  const part = newPart(geo, next, loose, p0[0], p0[1], Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), old.part.name);
  next.parts.push(part);
  // away from the cut, towards its own side, until it is clear of everything (the cut gives both pieces new flaps, so look at the new layout)
  const [x1, y1, x2, y2] = edgeOnSheet(geo, layout, loose, e);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3;
  if ((cx - x1) * nx + (cy - y1) * ny < 0) { nx = -nx; ny = -ny; }
  const cut = derive(geo, next, layout.paperKey);
  const piece = cut.byId.get(part.id), shape = shapeOnSheet(piece), paper = cut.paper;
  // the other parts that lie within `by` mm of a box: only those matter
  const near = (box, by) => cut.parts.filter((lp) => lp !== piece && lp.box[0] < box[2] + by && lp.box[2] > box[0] - by && lp.box[1] < box[3] + by && lp.box[3] > box[1] - by).map((lp) => shapeOnSheet(lp));
  const roomOf = (page) => { const [ox, oy] = pageOrigin(page, paper); return [ox + PAGE_MARGIN, oy + PAGE_MARGIN, ox + paper.w - PAGE_MARGIN, oy + paper.h - PAGE_MARGIN]; };
  const beside = near(piece.box, 240);
  // Where it goes, if the part was on a page: next to the cut on that page; else anywhere on that page; else on the
  // first other page with room. A new page at the end has room for certain, unless the piece is larger than a page.
  let move = null;
  if (old.inside) {
    move = clearOf(shape, beside, gap, [nx, ny], 200, roomOf(old.page));
    const pages = [old.page];
    for (let p = 0; p <= cut.pageCount && p < MAX_PAGES; p++) if (p !== old.page) pages.push(p);
    for (let i = 0; i < pages.length && !move; i++) move = placeIn(shape, near(roomOf(pages[i]), gap + 2), gap, roomOf(pages[i]));
  }
  // a part that lay beyond its page, or a piece that fits no page: wherever it is clear
  const [dx, dy] = move || clearOf(shape, beside, gap, [nx, ny]);
  part.x += dx;
  part.y += dy;
  return next;
}

// ---------------------------------------------------------------------------------------------
// Drawing: the lines and labels of one part, in local coordinates
// ---------------------------------------------------------------------------------------------

/**
 * @param {object} lp  a part of the layout
 * @param {object} view  { flaps, edgeIds, edgeIdsOutside, foldAngles, hideFlat, threshold }
 *   edgeIdsOutside: write edge numbers where they do not show on the finished model: on the flap, or outside the outline
 * @returns {{ faces: number[], flaps: number[][], cut: number[], mountain: number[], valley: number[], guide: number[],
 *             texts: Array<{ x, y, text, size, kind }> }}
 *   faces: x, y per corner, three corners per face. cut, mountain, valley, guide: x1, y1, x2, y2 per line.
 *   guide: lines that are neither cut nor folded (the base of a flap on a cut through a flat area).
 */
export function drawing(geo, pattern, layout, lp, view) {
  const mesh = geo.mesh, flat = layout.flat, cuts = pattern.cuts;
  const out = { faces: [], flaps: [], cut: [], mountain: [], valley: [], guide: [], texts: [] };
  const flapAt = new Map(lp.flaps.map((fl) => [fl.f * 3 + fl.k, fl]));
  for (const f of lp.faces) {
    const o = f * 6;
    for (let i = 0; i < 6; i++) out.faces.push(flat[o + i]);
    for (let k = 0; k < 3; k++) {
      const e = mesh.faceEdges[f * 3 + k], k1 = (k + 1) % 3, k2 = (k + 2) % 3;
      const ax = flat[o + k * 2], ay = flat[o + k * 2 + 1], bx = flat[o + k1 * 2], by = flat[o + k1 * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      let ix = -(by - ay) / len, iy = (bx - ax) / len; // into the face
      if ((flat[o + k2 * 2] - ax) * ix + (flat[o + k2 * 2 + 1] - ay) * iy < 0) { ix = -ix; iy = -iy; }
      const roomy = len >= 6 && (2 * geo.area[f]) / len >= 5; // enough space for a small label
      // where a flat area was cut, the flap stays flat: its base is a guide line, not a fold
      const fold = geo.edgeAngle[e] < FLAT ? out.guide : geo.edgeConvex[e] ? out.mountain : out.valley;

      if (!mesh.edgeInner[e]) { out.cut.push(ax, ay, bx, by); continue; }
      if (cuts.has(e)) {
        const fl = view.flaps ? flapAt.get(f * 3 + k) : null;
        if (fl) {
          const p = fl.pts;
          out.flaps.push(p);
          out.cut.push(p[0], p[1], p[2], p[3], p[2], p[3], p[4], p[5], p[4], p[5], p[6], p[7]);
          fold.push(ax, ay, bx, by); // the flap folds where the edge is
        } else {
          out.cut.push(ax, ay, bx, by);
        }
        if (view.edgeIds && len >= 6) {
          // Where the number goes: on the face beside the edge, or, if asked for, where it does not show on
          // the finished model: on the flap, or beside the cut on the paper that falls away. If another face
          // of the part lies there, the number stays on the face, so that the edge can still be matched.
          const id = { text: String(layout.edgeNumber.get(e)), size: 2.2, kind: 'id' };
          const beside = [mx - ix * 2.2, my - iy * 2.2];
          if (view.edgeIdsOutside && fl) {
            const p = fl.pts;
            out.texts.push({ x: (p[0] + p[2] + p[4] + p[6]) / 4, y: (p[1] + p[3] + p[5] + p[7]) / 4, where: 'flap', ...id });
          } else if (view.edgeIdsOutside && !lp.faces.some((g) => inFace(flat, g, beside[0], beside[1]))) {
            out.texts.push({ x: beside[0], y: beside[1], where: 'outside', ...id });
          } else if (roomy) {
            out.texts.push({ x: mx + ix * 2.2, y: my + iy * 2.2, where: 'face', ...id });
          }
        }
        continue;
      }
      if (mesh.edgeF0[e] !== f || foldHidden(geo, e, view)) continue; // draw a fold once, from its first face
      fold.push(ax, ay, bx, by);
      if (view.foldAngles && roomy) out.texts.push({ x: mx + ix * 2, y: my + iy * 2, text: Math.round(dihedralDeg(geo, e)) + '°', size: 1.9, kind: 'angle' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Positions in 3D: the model, and the unfolding preview
// ---------------------------------------------------------------------------------------------

/** The folded model as separate triangles: x, y, z per corner, three corners per face. */
export function modelPositions(geo) {
  const F = geo.mesh.faceCount, out = new Float32Array(F * 9);
  for (let i = 0; i < F * 3; i++) {
    const v = geo.mesh.faces[i] * 3;
    out[i * 3] = geo.P[v]; out[i * 3 + 1] = geo.P[v + 1]; out[i * 3 + 2] = geo.P[v + 2];
  }
  return out;
}

/**
 * Where the sheet lies in the 3D scene during the preview: flat on the ground, centred under the model.
 * @returns {{ cx, cy, ox, oy, oz, w, h }}  sheet centre, the 3D point it maps to, and the sheet's size
 */
export function tableFor(geo, layout) {
  const [w, h] = sheetSize(layout);
  return { cx: w / 2, cy: h / 2, ox: geo.size[0] / 2, oy: 0, oz: geo.size[2] / 2, w, h };
}

/** Sheet point → 3D point on the table. */
export const onTable = (table, x, y) => [x - table.cx + table.ox, table.oy, y - table.cy + table.oz];

/**
 * Positions for the unfolding preview.
 * Each part is a tree of faces hinged at its fold lines. At position t every hinge is opened by the
 * share t of its fold angle, and the whole part travels from its place on the model to its place on the page.
 * @param {number} t  0 = folded model, 1 = flat pattern on the table
 * @returns {Float32Array} x, y, z per corner, three corners per face
 */
export function foldedPositions(geo, pattern, layout, t, table) {
  const mesh = geo.mesh, F = mesh.faceCount, flat = layout.flat, P = geo.P;
  const out = new Float32Array(F * 9);
  const hinge = new Array(F); // for each face: the matrix that folds it up, in the flat frame of its part
  const pos = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  // flat frame of a part: x = local x, y = −local y, z = towards the viewer of the printed side

  for (const lp of layout.parts) {
    if (!lp.faces.length) continue;
    const root = lp.faces[0];

    // pose on the model: the first face of the part sits where it sits in 3D
    const p0 = pos(mesh.faces[root * 3]);
    const ex = v3.norm(v3.sub(pos(mesh.faces[root * 3 + 1]), p0));
    const ez = [geo.normal[root * 3], geo.normal[root * 3 + 1], geo.normal[root * 3 + 2]];
    const g0 = m4.fromBasis(ex, v3.cross(ez, ex), ez, p0);

    // pose on the table
    const c = Math.cos(lp.part.rot), s = Math.sin(lp.part.rot);
    const g1 = m4.fromBasis([c, 0, s], [s, 0, -c], [0, 1, 0], onTable(table, lp.part.x, lp.part.y));

    // in between: turn smoothly, and move the middle of the part along a straight line
    const b = placedBox(lp.pts, 0, 0, 0);
    const mid = [(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2, 0];
    const turn = quat.toMat(quat.slerp(quat.fromMat(g0), quat.fromMat(g1), t));
    const at = v3.lerp(m4.point(g0, mid), m4.point(g1, mid), t);
    const rm = m4.point(turn, mid);
    turn[12] = at[0] - rm[0]; turn[13] = at[1] - rm[1]; turn[14] = at[2] - rm[2];

    for (const f of lp.faces) { // parents come before their children in this list
      const p = layout.parent[f];
      if (f === root || p < 0) {
        hinge[f] = m4.identity();
      } else {
        const e = layout.parentEdge[f];
        const k = slotOf(mesh.faceEdges, p, e), k1 = (k + 1) % 3;
        const a = [flat[p * 6 + k * 2], -flat[p * 6 + k * 2 + 1], 0];
        const d = v3.norm([flat[p * 6 + k1 * 2] - a[0], -flat[p * 6 + k1 * 2 + 1] - a[1], 0]);
        const angle = (geo.edgeConvex[e] ? 1 : -1) * geo.edgeAngle[e] * (1 - t);
        hinge[f] = m4.mul(hinge[p], m4.rotationAbout(a, d, angle));
      }
      const m = m4.mul(turn, hinge[f]);
      for (let k = 0; k < 3; k++) {
        const q = m4.point(m, [flat[f * 6 + k * 2], -flat[f * 6 + k * 2 + 1], 0]);
        out.set(q, f * 9 + k * 3);
      }
    }
  }
  return out;
}
