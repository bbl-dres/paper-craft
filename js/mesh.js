// Reads a 3D file into a mesh the unfolder can work with.
// A mesh is a list of welded vertices, triangles, and the edges between them.
// Nothing here touches the page, so the module also runs in Node.
//
// Files come from anywhere, so nothing in them is trusted: sizes are limited before work starts,
// numbers must be finite, and names are cleaned before they are shown or written to a file.

import { v3 } from './math.js';

/** Largest model the prototype accepts. */
export const MAX_TRIANGLES = 5000;
/** Largest file the prototype reads. A model within the triangle limit is far smaller than this. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_POINTS = 250000;
const MAX_GROUPS = 1000;

// Messages for files that cannot be used: what is wrong, then what to do. Project files use the first two as well.
const LIMIT = MAX_TRIANGLES.toLocaleString('en-GB');
export const tooMany = (count) => new Error(`This model has ${count ? count.toLocaleString('en-GB') : `more than ${LIMIT}`} triangles; this prototype handles up to ${LIMIT}. Simplify it in a 3D program (look for "decimate") and try again.`);
export const tooLarge = () => new Error(`This file is larger than ${Math.round(MAX_FILE_BYTES / 1048576)} MB. Simplify the model to ${LIMIT} triangles or fewer and try again.`);
const notANumber = () => new Error('This file is damaged: a coordinate is not a number. Export it again from your 3D program.');

/**
 * Make a name from a file safe to show and to write: no control characters, no characters that
 * change the reading direction, single spaces, at most `max` characters.
 */
export function cleanName(text, max = 80) {
  const plain = String(text ?? '').replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\uFFFE\uFFFF]/g, ' ');
  const whole = Array.from(plain).filter((ch) => !(ch.length === 1 && ch >= '\uD800' && ch <= '\uDFFF')); // no half characters
  return Array.from(whole.join('').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();
}

/**
 * Read a model file.
 * @param {string} fileName  used for the file type and the project name
 * @param {ArrayBuffer} buffer  file content
 * @returns {{ mesh: object, name: string }}
 * @throws {Error} with a message that can be shown to the user
 */
export function parseModel(fileName, buffer) {
  const dot = fileName.lastIndexOf('.');
  const ext = dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
  const name = cleanName(dot < 0 ? fileName : fileName.slice(0, dot)) || 'Model';
  if (ext !== 'obj' && ext !== 'stl') throw new Error('This file type is not supported. Use OBJ or STL, or a Paper Craft project file.');
  if (buffer.byteLength > MAX_FILE_BYTES) throw tooLarge();
  const soup = ext === 'obj' ? parseOBJ(new TextDecoder().decode(buffer)) : parseSTL(buffer);
  if (!soup.polys.length) throw new Error('This file has no faces. Export the model as a mesh and try again.');
  const mesh = buildMesh(soup);
  if (!mesh.faceCount) throw new Error('This file has no usable faces. Export the model again.');
  if (mesh.faceCount > MAX_TRIANGLES) throw tooMany(mesh.faceCount);
  return { mesh, name };
}

// ---------------------------------------------------------------------------------------------
// File formats. Each returns a "soup": points, polygons (lists of point indices) and group names.
// Each stops as soon as the file turns out to be too large, before any heavy work.
// ---------------------------------------------------------------------------------------------

/** Wavefront OBJ. Y is up. Reads v, f, o and g; ignores textures, normals and materials. */
function parseOBJ(text) {
  const points = [], polys = [], polyGroup = [], groupNames = [], groupOf = new Map();
  let group = -1, triangles = 0;
  for (let start = 0; start < text.length;) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end).trim();
    start = end + 1;
    if (!line || line[0] === '#') continue;
    const sp = line.search(/\s/);
    const key = sp < 0 ? line : line.slice(0, sp);
    const rest = sp < 0 ? '' : line.slice(sp + 1).trim();
    if (key === 'v') {
      const p = rest.split(/\s+/, 3).map(Number);
      if (p.length < 3 || !p.every(Number.isFinite)) throw notANumber();
      if (points.push(p) > MAX_POINTS) throw tooMany();
    } else if (key === 'f') {
      const idx = rest.split(/\s+/).map((tok) => {
        const i = parseInt(tok, 10); // "12/3/4" → 12
        return i < 0 ? points.length + i : i - 1;
      });
      if (idx.length >= 3 && idx.every((i) => i >= 0 && i < points.length)) {
        triangles += idx.length - 2;
        if (triangles > MAX_TRIANGLES) throw tooMany();
        polys.push(idx);
        polyGroup.push(group);
      }
    } else if (key === 'o' || key === 'g') {
      const name = cleanName(rest) || 'Group';
      if (groupOf.has(name)) group = groupOf.get(name);
      else if (groupNames.length < MAX_GROUPS) { group = groupNames.push(name) - 1; groupOf.set(name, group); }
      else group = -1; // more groups than anyone names by hand: the rest go without a name
    }
  }
  return { points, polys, polyGroup, groupNames };
}

/** STL, binary or text. Z is up in most STL files, so it is turned to Y up. */
function parseSTL(buffer) {
  const points = [], polys = [];
  const add = (x, y, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw notANumber();
    return points.push([x, z, -y]) - 1;
  };
  const view = new DataView(buffer);
  const n = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  if (buffer.byteLength >= 84 && buffer.byteLength === 84 + n * 50) {
    if (n > MAX_TRIANGLES) throw tooMany(n); // the header says how many; no need to read them
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12; // skip the normal
      const tri = [];
      for (let k = 0; k < 3; k++) {
        tri.push(add(view.getFloat32(o + k * 12, true), view.getFloat32(o + k * 12 + 4, true), view.getFloat32(o + k * 12 + 8, true)));
      }
      polys.push(tri);
    }
  } else {
    const text = new TextDecoder().decode(buffer);
    const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
    let m, tri = [];
    while ((m = re.exec(text))) {
      tri.push(add(Number(m[1]), Number(m[2]), Number(m[3])));
      if (tri.length === 3) {
        if (polys.push(tri) > MAX_TRIANGLES) throw tooMany();
        tri = [];
      }
    }
  }
  return { points, polys, polyGroup: polys.map(() => -1), groupNames: [] };
}

// ---------------------------------------------------------------------------------------------
// Building the mesh
// ---------------------------------------------------------------------------------------------

/** Weld points that sit at the same place, cut polygons into triangles, drop empty and repeated triangles. */
function buildMesh({ points, polys, polyGroup, groupNames }) {
  // the size of the surface: only points that a polygon uses count
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const poly of polys) {
    for (const i of poly) {
      const p = points[i];
      for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
    }
  }
  const diag = v3.len(v3.sub(max, min)) || 1;
  const tol = diag * 1e-6;

  // Weld: points closer than `tol` become one vertex. Cells are two tolerances wide, so a point's
  // neighbours within the tolerance are in the cell it is in or in the next one on the nearer side.
  const welded = [], remap = new Int32Array(points.length).fill(-1), cells = new Map();
  const weld = (i) => {
    if (remap[i] >= 0) return remap[i];
    const p = points[i], c = [p[0] / (2 * tol), p[1] / (2 * tol), p[2] / (2 * tol)];
    const base = [Math.floor(c[0] - 0.5), Math.floor(c[1] - 0.5), Math.floor(c[2] - 0.5)];
    for (let n = 0; n < 8; n++) {
      const list = cells.get((base[0] + (n & 1)) + ',' + (base[1] + ((n >> 1) & 1)) + ',' + (base[2] + (n >> 2)));
      if (!list) continue;
      for (const j of list) {
        const q = welded[j];
        if (Math.abs(q[0] - p[0]) <= tol && Math.abs(q[1] - p[1]) <= tol && Math.abs(q[2] - p[2]) <= tol) return (remap[i] = j);
      }
    }
    const j = welded.push(p) - 1, key = Math.floor(c[0]) + ',' + Math.floor(c[1]) + ',' + Math.floor(c[2]);
    if (cells.has(key)) cells.get(key).push(j); else cells.set(key, [j]);
    return (remap[i] = j);
  };

  const faces = [], faceGroup = [], known = new Set();
  const minArea = diag * diag * 1e-12;
  polys.forEach((poly, pi) => {
    let idx = poly.map(weld);
    idx = idx.filter((v, i) => v !== idx[(i + 1) % idx.length]); // the same point twice in a row
    for (const [a, b, c] of triangulate(idx, welded)) {
      if (a === b || b === c || a === c) continue;
      if (v3.len(v3.cross(v3.sub(welded[b], welded[a]), v3.sub(welded[c], welded[a]))) / 2 <= minArea) continue;
      const key = [a, b, c].sort((x, y) => x - y).join(',');
      if (known.has(key)) continue; // the same triangle twice: paper has one layer
      known.add(key);
      faces.push([a, b, c]);
      faceGroup.push(polyGroup[pi]);
    }
  });

  // drop points no triangle uses, so the bounding box is that of the surface
  const used = new Int32Array(welded.length).fill(-1);
  const positions = [];
  for (const f of faces) for (let k = 0; k < 3; k++) {
    if (used[f[k]] < 0) used[f[k]] = positions.push(welded[f[k]]) - 1;
    f[k] = used[f[k]];
  }
  return meshFromData({ positions: positions.flat(), faces: faces.flat(), faceGroup, groupNames });
}

/**
 * Cut a polygon into triangles by clipping ears, so that polygons with inward corners (an L-shaped
 * floor) come out right. Works in the polygon's own plane.
 * @param {number[]} idx  the polygon as indices into `P`
 * @param {number[][]} P  points
 * @returns {number[][]} triangles, each three indices into `P`
 */
function triangulate(idx, P) {
  const n = idx.length;
  if (n < 3) return [];
  if (n === 3) return [idx];
  // the plane: its normal by Newell's method, which also works for polygons that are not quite flat
  const normal = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = P[idx[i]], q = P[idx[(i + 1) % n]];
    normal[0] += (p[1] - q[1]) * (p[2] + q[2]);
    normal[1] += (p[2] - q[2]) * (p[0] + q[0]);
    normal[2] += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const fan = () => Array.from({ length: n - 2 }, (_, k) => [idx[0], idx[k + 1], idx[k + 2]]);
  if (v3.len(normal) === 0) return fan();
  const w = v3.norm(normal);
  const least = Math.abs(w[0]) <= Math.abs(w[1]) && Math.abs(w[0]) <= Math.abs(w[2]) ? [1, 0, 0] : Math.abs(w[1]) <= Math.abs(w[2]) ? [0, 1, 0] : [0, 0, 1];
  const u = v3.norm(v3.cross(w, least)), v = v3.cross(w, u); // seen along the normal, the polygon runs anticlockwise in (u, v)
  const x = idx.map((i) => v3.dot(P[i], u)), y = idx.map((i) => v3.dot(P[i], v));
  let size = 0;
  for (let i = 1; i < n; i++) size = Math.max(size, Math.abs(x[i] - x[0]), Math.abs(y[i] - y[0]));
  const eps = size * size * 1e-12;
  const turn = (a, b, c) => (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);

  const out = [], left = Array.from({ length: n }, (_, i) => i);
  while (left.length > 3) {
    const m = left.length;
    let clipped = false;
    for (let i = 0; i < m && !clipped; i++) {
      const a = left[(i + m - 1) % m], b = left[i], c = left[(i + 1) % m];
      if (turn(a, b, c) <= eps) continue; // an inward or straight corner is not an ear
      let empty = true;
      for (let j = 0; j < m && empty; j++) {
        const p = left[j];
        if (p === a || p === b || p === c || idx[p] === idx[a] || idx[p] === idx[b] || idx[p] === idx[c]) continue;
        if (turn(a, b, p) >= -eps && turn(b, c, p) >= -eps && turn(c, a, p) >= -eps) empty = false; // another corner lies in it
      }
      if (!empty) continue;
      out.push([idx[a], idx[b], idx[c]]);
      left.splice(i, 1);
      clipped = true;
    }
    if (!clipped) { // no ear: the polygon crosses itself or has no area; leave out a straight corner, or give up
      const straight = left.findIndex((b, i) => Math.abs(turn(left[(i + m - 1) % m], b, left[(i + 1) % m])) <= eps);
      if (straight < 0) break;
      left.splice(straight, 1);
    }
  }
  if (left.length === 3) out.push([idx[left[0]], idx[left[1]], idx[left[2]]]);
  else for (let k = 1; k + 1 < left.length; k++) out.push([idx[left[0]], idx[left[k]], idx[left[k + 1]]]);
  return out;
}

/**
 * Build the mesh structure from welded data. Also used when a project file is opened.
 * @param {{ positions: number[], faces: number[], faceGroup?: number[], groupNames?: string[] }} data
 *   positions: x, y, z per vertex; faces: three vertex indices per triangle
 * @returns {{
 *   positions: Float64Array, faces: Int32Array, faceEdges: Int32Array, faceCount: number, vertexCount: number,
 *   edgeA: Int32Array, edgeB: Int32Array, edgeF0: Int32Array, edgeF1: Int32Array, edgeInner: Uint8Array, edgeCount: number,
 *   faceGroup: Int32Array, groupNames: string[], min: number[], max: number[], size: number[]
 * }}
 *   faceEdges: the edge in each of a face's three slots (slot k runs from corner k to corner k + 1).
 *   edgeInner: 1 where exactly two faces meet and the paper can fold; such an edge is cut or folded.
 *   Every other edge (a rim, a place where three sheets meet, the seam of a one-sided surface) is always cut.
 */
export function meshFromData({ positions, faces, faceGroup = [], groupNames = [] }) {
  const P = Float64Array.from(positions);
  const F = Int32Array.from(faces);
  const faceCount = F.length / 3, vertexCount = P.length / 3;
  const pos = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

  // which faces meet at each pair of vertices
  const key = (a, b) => (a < b ? a * vertexCount + b : b * vertexCount + a);
  const facesAt = new Map();
  for (let f = 0; f < faceCount; f++) {
    for (let k = 0; k < 3; k++) {
      const kk = key(F[f * 3 + k], F[f * 3 + (k + 1) % 3]);
      const list = facesAt.get(kk);
      if (list) list.push(f); else facesAt.set(kk, [f]);
    }
  }

  // Make neighbouring faces turn the same way, then decide which side of each piece is the outside.
  // The unfolder needs this to tell mountain folds from valley folds, and to print on the right side.
  const runsForward = (f, a, b) => { // does face f go from a to b?
    for (let k = 0; k < 3; k++) if (F[f * 3 + k] === a && F[f * 3 + (k + 1) % 3] === b) return true;
    return false;
  };
  const flip = (f) => { const t = F[f * 3 + 1]; F[f * 3 + 1] = F[f * 3 + 2]; F[f * 3 + 2] = t; };
  const visited = new Uint8Array(faceCount);
  for (let start = 0; start < faceCount; start++) {
    if (visited[start]) continue;
    const piece = [start];
    let flipped = 0, closed = true;
    visited[start] = 1;
    for (let q = 0; q < piece.length; q++) {
      const f = piece[q];
      for (let k = 0; k < 3; k++) {
        const a = F[f * 3 + k], b = F[f * 3 + (k + 1) % 3];
        const fs = facesAt.get(key(a, b));
        if (fs.length !== 2) { closed = false; continue; }
        const g = fs[0] === f ? fs[1] : fs[0];
        if (visited[g]) continue;
        if (runsForward(g, a, b)) { flip(g); flipped++; } // neighbours must run along a shared edge in opposite directions
        visited[g] = 1;
        piece.push(g);
      }
    }
    // Volume that the piece encloses, measured from its own middle (so that it does not depend on
    // where the model sits in the file), and its surface area.
    const mid = [0, 0, 0];
    for (const f of piece) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) mid[c] += P[F[f * 3 + k] * 3 + c] / (piece.length * 3);
    let volume = 0, area = 0;
    for (const f of piece) {
      const a = v3.sub(pos(F[f * 3]), mid), b = v3.sub(pos(F[f * 3 + 1]), mid), c = v3.sub(pos(F[f * 3 + 2]), mid);
      volume += v3.dot(a, v3.cross(b, c)) / 6;
      area += v3.len(v3.cross(v3.sub(b, a), v3.sub(c, a))) / 2;
    }
    if (closed || Math.abs(volume) > 0.005 * area ** 1.5) {
      // closed, or open but clearly a container (a box without a lid): the outside is where the volume is not
      if (volume < 0) for (const f of piece) flip(f);
    } else if (flipped * 2 > piece.length) {
      // a sheet (a terrain, a single wall) has no inside; the file says which side is up, so keep most of its faces as written
      for (const f of piece) flip(f);
    }
  }

  // Number the edges, in the order the faces now run. Slot k of a face is its edge from corner k to corner k + 1.
  const edgeOf = new Map(); // key → edge number
  const eA = [], eB = [], eF0 = [], eF1 = [], eInner = [];
  const faceEdges = new Int32Array(faceCount * 3);
  for (let f = 0; f < faceCount; f++) {
    for (let k = 0; k < 3; k++) {
      const a = F[f * 3 + k], b = F[f * 3 + (k + 1) % 3];
      const kk = key(a, b);
      let e = edgeOf.get(kk);
      if (e === undefined) {
        const fs = facesAt.get(kk);
        // the paper can fold here if exactly two faces meet and run along the edge in opposite directions
        // (on a one-sided surface, such as a Möbius strip, one seam cannot be made to agree: it stays cut)
        const inner = fs.length === 2 && fs[0] !== fs[1] && runsForward(fs[0], a, b) !== runsForward(fs[1], a, b);
        e = eA.push(Math.min(a, b)) - 1;
        eB.push(Math.max(a, b));
        eF0.push(fs[0]);
        eF1.push(inner ? fs[1] : -1);
        eInner.push(inner ? 1 : 0);
        edgeOf.set(kk, e);
      }
      faceEdges[f * 3 + k] = e;
    }
  }
  const edgeCount = eA.length;
  const edgeA = Int32Array.from(eA), edgeB = Int32Array.from(eB);
  const edgeF0 = Int32Array.from(eF0), edgeF1 = Int32Array.from(eF1), edgeInner = Uint8Array.from(eInner);

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < min[k]) min[k] = P[i]; if (P[i] > max[k]) max[k] = P[i]; }

  const names = groupNames.slice(0, MAX_GROUPS).map((name) => cleanName(name) || 'Group');
  const groups = new Int32Array(faceCount).fill(-1);
  if (faceGroup.length === faceCount) for (let f = 0; f < faceCount; f++) if (Number.isInteger(faceGroup[f]) && faceGroup[f] >= 0 && faceGroup[f] < names.length) groups[f] = faceGroup[f];

  return {
    positions: P, faces: F, faceEdges, faceCount, vertexCount,
    edgeA, edgeB, edgeF0, edgeF1, edgeInner, edgeCount,
    faceGroup: groups, groupNames: names,
    min, max, size: v3.sub(max, min), // size[0] = width (x), size[1] = height (y), size[2] = depth (z)
  };
}

// ---------------------------------------------------------------------------------------------
// Sample model: a hall with a gable roof and an eight-sided tower with a dome.
// ---------------------------------------------------------------------------------------------

export function sampleModel() {
  const points = [], polys = [], polyGroup = [];
  const groupNames = ['Hall', 'Roof', 'Tower', 'Dome'];
  const pt = (x, y, z) => points.push([x, y, z]) - 1;
  const poly = (group, ...idx) => { polys.push(idx); polyGroup.push(group); };

  // hall: 60 wide, 40 deep, walls 30 high, ridge at 46
  const b = [pt(-40, 0, -20), pt(20, 0, -20), pt(20, 0, 20), pt(-40, 0, 20)];
  const t = [pt(-40, 30, -20), pt(20, 30, -20), pt(20, 30, 20), pt(-40, 30, 20)];
  const r = [pt(-40, 46, 0), pt(20, 46, 0)];
  poly(0, b[0], b[1], b[2], b[3]);                 // floor
  poly(0, b[3], b[2], t[2], t[3]);                 // front
  poly(0, b[1], b[0], t[0], t[1]);                 // back
  poly(0, b[0], b[3], t[3], t[0]); poly(0, t[0], t[3], r[0]); // left wall and gable
  poly(0, b[2], b[1], t[1], t[2]); poly(0, t[2], t[1], r[1]); // right wall and gable
  poly(1, t[3], t[2], r[1], r[0]);                 // roof, front
  poly(1, t[1], t[0], r[0], r[1]);                 // roof, back

  // tower: eight sides, standing against the right wall of the hall
  const cx = 35, sides = 8;
  const ring = (y, radius) => Array.from({ length: sides }, (_, i) => {
    const a = (i + 0.5) / sides * Math.PI * 2;
    return pt(cx + Math.cos(a) * radius, y, Math.sin(a) * radius);
  });
  const base = ring(0, 16), top = ring(50, 16), d1 = ring(59, 12.5), d2 = ring(65, 7), tip = pt(cx, 68, 0);
  poly(2, ...base);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    poly(2, base[i], base[j], top[j], top[i]);
    poly(3, top[i], top[j], d1[j], d1[i]);
    poly(3, d1[i], d1[j], d2[j], d2[i]);
    poly(3, d2[i], d2[j], tip);
  }
  return { mesh: buildMesh({ points, polys, polyGroup, groupNames }), name: 'Hall with tower' };
}
