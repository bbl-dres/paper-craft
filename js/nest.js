// Fitting shapes on pages by their real outlines, so that one can sit in the hollow of another.
// Used by "Pack parts closely", and to find a free place for a single part. Nothing here knows about meshes or patterns: shapes in, places out.
//
// The method is simple on purpose. A page is a grid of small cells. Every shape is drawn into such a grid
// in four orientations. Then each shape in turn, largest first, takes the first free place on the first
// page that has one: as far up as possible, then as far left as possible. A place is free if the shape
// covers no cell that is taken; and a shape that is placed takes its own cells and all cells within one
// gap of them. So two shapes are never closer than the gap.

/**
 * @param {Float64Array[]} shapes  each shape as triangles: x, y per corner, three corners per triangle
 * @param {number} W  room on a page, mm
 * @param {number} H
 * @param {number} gap  least distance between two shapes, mm
 * @returns {Array<{ page: number, x: number, y: number, quarter: number } | null>}
 *   For each shape: turn it by `quarter` quarter turns (x, y → −y, x), then put the top-left corner of
 *   its box at (x, y) on page `page`. Null for a shape that fits no page.
 */
export function nest(shapes, W, H, gap) {
  const CELL = shapes.length > 80 ? 2 : 1; // mm; fine cells pack tighter, coarse ones keep many shapes fast
  const halo = Math.ceil(gap / CELL);
  const cols = Math.floor(W / CELL) + 2 * halo, rows = Math.floor(H / CELL) + 2 * halo; // a page, with room for the gap to hang over its border
  const words = Math.ceil(cols / 32) + 1;
  const pages = []; // each page: one bit per cell, row by row
  const newPage = () => pages.push(Array.from({ length: rows }, () => new Uint32Array(words))) - 1;

  const masks = shapes.map((tris) => [0, 1, 2, 3].map((q) => drawShape(tris, q, halo, CELL)).filter((m) => m.cols <= cols && m.rows <= rows));
  const order = shapes.map((_, i) => i).sort((a, b) => area(shapes[b]) - area(shapes[a]));
  const out = new Array(shapes.length).fill(null);

  for (const i of order) {
    if (!masks[i].length) continue; // fits no page in any orientation
    for (let p = 0; out[i] === null; p++) {
      if (p === pages.length) newPage();
      let best = null;
      for (const m of masks[i]) {
        const at = firstFree(pages[p], m, cols, rows);
        if (at && (!best || at.y + m.rows < best.y + best.m.rows || (at.y + m.rows === best.y + best.m.rows && at.x < best.x))) best = { ...at, m };
      }
      if (!best) continue;
      const page = pages[p], shift = best.x & 31, word = best.x >> 5;
      best.m.wide.forEach((row, j) => { // take its cells, and the gap around them
        for (let k = 0; k < row.length; k++) {
          page[best.y + j][word + k] |= row[k] << shift;
          if (shift) page[best.y + j][word + k + 1] |= row[k] >>> (32 - shift);
        }
      });
      out[i] = { page: p, x: best.x * CELL, y: best.y * CELL, quarter: best.m.quarter };
    }
  }
  return out;
}

function area(tris) {
  let sum = 0;
  for (let i = 0; i < tris.length; i += 6) sum += Math.abs((tris[i + 2] - tris[i]) * (tris[i + 5] - tris[i + 1]) - (tris[i + 4] - tris[i]) * (tris[i + 3] - tris[i + 1])) / 2;
  return sum;
}

/** Topmost, then leftmost place where the mask covers no cell that is taken. Null if there is none. */
function firstFree(page, m, cols, rows) {
  for (let y = 0; y + m.rows <= rows; y++) {
    for (let x = 0; x + m.cols <= cols; x++) {
      const shift = x & 31, word = x >> 5;
      let free = true;
      for (let j = 0; j < m.rows && free; j++) {
        const row = m.bits[j], taken = page[y + j];
        for (let k = 0; k < row.length; k++) {
          if (!row[k]) continue;
          if ((taken[word + k] & (row[k] << shift)) || (shift && (taken[word + k + 1] & (row[k] >>> (32 - shift))))) { free = false; break; }
        }
      }
      if (free) return { x, y };
    }
  }
  return null;
}

/**
 * Draw a shape into a grid of cells: turned by `quarter` quarter turns, with its box at the top-left,
 * inside a border of `halo` cells. Every cell that the shape touches is set, so the drawing is never
 * smaller than the shape.
 * @returns {{ quarter, cols, rows, bits, wide }}  bits: the shape; wide: the shape grown by `halo` cells. One bit per cell, row by row.
 */
function drawShape(tris, quarter, halo, CELL) {
  const c = [1, 0, -1, 0][quarter], s = [0, 1, 0, -1][quarter];
  const pts = new Float64Array(tris.length);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < tris.length; i += 2) {
    const x = c * tris[i] - s * tris[i + 1], y = s * tris[i] + c * tris[i + 1];
    pts[i] = x; pts[i + 1] = y;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const cols = Math.max(1, Math.ceil((maxX - minX) / CELL)) + 2 * halo, rows = Math.max(1, Math.ceil((maxY - minY) / CELL)) + 2 * halo;
  const grid = new Uint8Array(cols * rows); // one byte per cell while drawing
  const set = (x, y) => { // the cell that holds the point (x, y) of the shape
    const i = Math.min(cols - 1 - halo, Math.floor((x - minX) / CELL) + halo), j = Math.min(rows - 1 - halo, Math.floor((y - minY) / CELL) + halo);
    grid[j * cols + i] = 1;
  };
  paint(pts, CELL, minY, set);
  const pack = (cells) => Array.from({ length: rows }, (_, j) => {
    const row = new Uint32Array(Math.ceil(cols / 32));
    for (let i = 0; i < cols; i++) if (cells[j * cols + i]) row[i >> 5] |= 1 << (i & 31);
    return row;
  });
  return { quarter, cols, rows, bits: pack(grid), wide: pack(grown(grid, cols, rows, halo)) };
}

/** The cells of a grid and all cells within `halo` cells of them: first sideways, then up and down. */
function grown(cells, cols, rows, halo) {
  for (let pass = 0; pass < 2 && halo > 0; pass++) {
    const next = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (!cells[j * cols + i]) continue;
        const a = Math.max(0, (pass ? j : i) - halo), z = Math.min((pass ? rows : cols) - 1, (pass ? j : i) + halo);
        for (let d = a; d <= z; d++) next[pass ? d * cols + i : j * cols + d] = 1;
      }
    }
    cells = next;
  }
  return cells;
}

/**
 * Call `set(x, y)` for points of the triangles in `pts`, dense enough that every cell of size CELL
 * which a triangle touches gets at least one point. Rows of cells start at `top`.
 */
function paint(pts, CELL, top, set) {
  for (let t = 0; t < pts.length; t += 6) {
    // the outline, in steps of half a cell: this catches triangles too thin to hold the middle of a cell
    for (let k = 0; k < 3; k++) {
      const ax = pts[t + k * 2], ay = pts[t + k * 2 + 1], bx = pts[t + ((k + 1) % 3) * 2], by = pts[t + ((k + 1) % 3) * 2 + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (CELL / 2)));
      for (let n = 0; n <= steps; n++) set(ax + ((bx - ax) * n) / steps, ay + ((by - ay) * n) / steps);
    }
    // the inside: along the middle line of every row of cells, from where the triangle begins to where it ends
    const y0 = Math.min(pts[t + 1], pts[t + 3], pts[t + 5]), y1 = Math.max(pts[t + 1], pts[t + 3], pts[t + 5]);
    for (let j = Math.floor((y0 - top) / CELL); j <= Math.floor((y1 - top) / CELL); j++) {
      const y = top + (j + 0.5) * CELL;
      let from = Infinity, to = -Infinity;
      for (let k = 0; k < 3; k++) {
        const ax = pts[t + k * 2], ay = pts[t + k * 2 + 1], bx = pts[t + ((k + 1) % 3) * 2], by = pts[t + ((k + 1) % 3) * 2 + 1];
        if ((ay <= y && by >= y) || (by <= y && ay >= y)) {
          const x = ay === by ? ax : ax + ((bx - ax) * (y - ay)) / (by - ay);
          if (x < from) from = x;
          if (x > to) to = x;
          if (ay === by) { from = Math.min(from, bx); to = Math.max(to, bx); }
        }
      }
      for (let x = from; x <= to; x += CELL / 2) set(x, y);
      if (to >= from) set(to, y);
    }
  }
}

// ---- moving one shape among others that stay where they are ----

/** The box of a shape: [minX, minY, maxX, maxY]. */
function boxOf(shape) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < shape.length; i += 2) {
    if (shape[i] < minX) minX = shape[i]; if (shape[i] > maxX) maxX = shape[i];
    if (shape[i + 1] < minY) minY = shape[i + 1]; if (shape[i + 1] > maxY) maxY = shape[i + 1];
  }
  return [minX, minY, maxX, maxY];
}

/**
 * The ground on which one shape is moved: a grid of 1 mm cells from (left, top), in which the other shapes
 * and everything within `gap` of them are taken.
 * @returns {(dx: number, dy: number) => boolean}  is the shape free when moved by so many whole millimetres?
 */
function ground(shape, others, gap, left, top, cols, rows) {
  let taken = new Uint8Array(cols * rows);
  const cellOf = (x, y) => { const i = Math.floor(x - left), j = Math.floor(y - top); return i >= 0 && i < cols && j >= 0 && j < rows ? j * cols + i : -1; };
  for (const other of others) paint(other, 1, top, (x, y) => { const c = cellOf(x, y); if (c >= 0) taken[c] = 1; });
  taken = grown(taken, cols, rows, Math.ceil(gap));
  const own = new Set();
  paint(shape, 1, top, (x, y) => { const c = cellOf(x, y); if (c >= 0) own.add(c); });
  const cells = [...own];
  return (dx, dy) => { const shift = dy * cols + dx; for (const c of cells) if (taken[c + shift]) return false; return true; };
}

/**
 * How far to move a shape so that it is at least `gap` mm away from all other shapes: the shortest move
 * in the direction `dir` if there is one within `reach` mm, else the shortest in any direction.
 * With a `room`, only places where the shape stays inside the room count.
 * @param {Float64Array} shape  triangles: x, y per corner
 * @param {Float64Array[]} others  the shapes to keep clear of, in the same coordinates
 * @param {number[]} dir  preferred direction, a unit vector
 * @param {number[] | null} room  [minX, minY, maxX, maxY] that the shape must stay in, e.g. the printable area of its page
 * @returns {number[] | null} the move [dx, dy] in mm; [0, 0] if the shape is clear where it is.
 *   If no free place was found: null with a room, [0, 0] without.
 */
export function clearOf(shape, others, gap, dir, reach = 200, room = null) {
  const [minX, minY, maxX, maxY] = boxOf(shape);
  const pad = reach + Math.ceil(gap) + 2; // a grid around the shape, as far as it may travel
  const free = ground(shape, others, gap, minX - pad, minY - pad, Math.ceil(maxX - minX + 2 * pad), Math.ceil(maxY - minY + 2 * pad));
  const ok = room ? (dx, dy) => minX + dx >= room[0] && maxX + dx <= room[2] && minY + dy >= room[1] && maxY + dy <= room[3] && free(dx, dy) : free;
  if (ok(0, 0)) return [0, 0];
  for (let d = 1; d <= reach; d++) {
    const dx = Math.round(dir[0] * d), dy = Math.round(dir[1] * d);
    if (ok(dx, dy)) return [dx, dy];
  }
  for (let d = 1; d <= reach; d++) {
    for (let n = 0; n < 32; n++) {
      const dx = Math.round(Math.cos((n * Math.PI) / 16) * d), dy = Math.round(Math.sin((n * Math.PI) / 16) * d);
      if (ok(dx, dy)) return [dx, dy];
    }
  }
  return room ? null : [0, 0];
}

/**
 * A free place for a shape anywhere inside `room`: the topmost, then the leftmost, at which it is at
 * least `gap` mm away from all other shapes. The shape is not turned.
 * @param {number[]} room  [minX, minY, maxX, maxY], e.g. the printable area of a page
 * @returns {number[] | null} the move [dx, dy] in mm; null if the room has no such place
 */
export function placeIn(shape, others, gap, room) {
  const [minX, minY, maxX, maxY] = boxOf(shape);
  const W = room[2] - room[0], H = room[3] - room[1];
  const spareX = Math.floor(W - (maxX - minX) + 1e-6), spareY = Math.floor(H - (maxY - minY) + 1e-6);
  if (spareX < 0 || spareY < 0) return null; // larger than the room
  const sx = room[0] - minX, sy = room[1] - minY; // first, its box into the top-left corner of the room
  const pad = Math.ceil(gap) + 2;                 // a grid over the room, with a border for what lies just beside it
  const free = ground(shape.map((v, i) => v + (i % 2 ? sy : sx)), others, gap, room[0] - pad, room[1] - pad, Math.ceil(W + 2 * pad), Math.ceil(H + 2 * pad));
  const step = Math.max(1, Math.ceil(Math.max(W, H) / 300)); // a large sheet is searched in coarser steps, so that it takes no longer
  for (let dy = 0; dy <= spareY; dy += step) for (let dx = 0; dx <= spareX; dx += step) if (free(dx, dy)) return [sx + dx, sy + dy];
  return null;
}
