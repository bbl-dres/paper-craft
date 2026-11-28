// Export: the pattern as SVG, PDF or DXF, and the project file.
// Each function returns text or bytes; saving them is the caller's job.
// Nothing here touches the page, so the module also runs in Node.
//
// All three drawings show exactly what the editor shows. SVG and DXF hold the whole sheet, pages in
// the same grid as on screen. The PDF has one page per pattern page and prints what lies on that page;
// a part that reaches beyond its page is cut off there, as it is on screen.

import { meshFromData, cleanName, tooMany, MAX_TRIANGLES } from './mesh.js';
import { prepare, drawing, partLabels, sheetSize, repair, toSheet, pageOrigin, pageNumberAt, PAGE_NUMBER_SIZE, touchesPage, paperFor, sizeAllowed, defaultScale, PAGE_COLS, PAGE_GAP, PAGE_MARGIN, MAX_PAGES, ARRANGE_DEFAULTS, GAP_LIMITS, THRESHOLD_LIMITS, VIEW_DEFAULTS } from './unfold.js';

const LINE = 0.25;              // mm, line width
const DASH = { mountain: [2, 1], valley: [3, 1, 0.5, 1], guide: [0.5, 1] }; // mm
const KINDS = ['cut', 'mountain', 'valley', 'guide'];
const SHORTEST = 0.05;          // mm; shorter lines are left out (a cutter would only dwell there)
const f = (v) => String(+v.toFixed(3));

/** What one part contributes, on the sheet: lines as x1, y1, x2, y2; flap outlines; labels. */
function partOnSheet({ geo, pattern, layout, view }, lp) {
  const at = (x, y) => toSheet(lp.part, x, y);
  const d = drawing(geo, pattern, layout, lp, view);
  const out = { lp, flaps: [], texts: [] };
  for (const kind of KINDS) {
    out[kind] = [];
    for (let i = 0; i < d[kind].length; i += 2) out[kind].push(...at(d[kind][i], d[kind][i + 1]));
  }
  for (const p of d.flaps) {
    const flap = [];
    for (let i = 0; i < p.length; i += 2) flap.push(...at(p[i], p[i + 1]));
    out.flaps.push(flap);
  }
  for (const t of view.partNames ? [...d.texts, ...partLabels(lp)] : d.texts) { const [x, y] = at(t.x, t.y); out.texts.push({ ...t, x, y }); }
  return out;
}

/**
 * Join the lines of several parts, shifted by (dx, dy). Lines that lie on top of each other are kept
 * once (two faces can meet along a cut), and lines too short to matter are dropped.
 */
function gather(parts, dx, dy) {
  const out = { flaps: [], texts: [] };
  for (const kind of KINDS) {
    const seen = new Set(), lines = out[kind] = [];
    for (const part of parts) {
      const a = part[kind];
      for (let i = 0; i < a.length; i += 4) {
        const x1 = a[i] + dx, y1 = a[i + 1] + dy, x2 = a[i + 2] + dx, y2 = a[i + 3] + dy;
        if (Math.hypot(x2 - x1, y2 - y1) < SHORTEST) continue;
        const p = f(x1) + ' ' + f(y1), q = f(x2) + ' ' + f(y2), key = p < q ? p + '|' + q : q + '|' + p;
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push(x1, y1, x2, y2);
      }
    }
  }
  for (const part of parts) {
    for (const flap of part.flaps) out.flaps.push(flap.map((v, i) => v + (i % 2 ? dy : dx)));
    for (const t of part.texts) out.texts.push({ ...t, x: t.x + dx, y: t.y + dy });
  }
  return out;
}

/** How many parts reach beyond their page. Such parts are not printed whole. */
export function partsBeyondPage(layout) {
  return layout.parts.filter((lp) => !lp.inside).length;
}

// ---------------------------------------------------------------------------------------------
// SVG: the whole sheet at true size in mm. One group per page; inside it, one path per kind of line.
// Kinds differ by colour as well as by dashes, and everything that is not to be cut or folded
// (page outline, flap shading, guide lines, labels) sits in groups of its own, so that software for
// cutters can tell them apart.
// ---------------------------------------------------------------------------------------------

const SVG_STYLE = {
  cut: 'stroke="#000000"',
  mountain: `stroke="#D40000" stroke-dasharray="${DASH.mountain.join(' ')}"`,
  valley: `stroke="#0050C8" stroke-dasharray="${DASH.valley.join(' ')}"`,
  guide: `stroke="#999999" stroke-width="0.15" stroke-dasharray="${DASH.guide.join(' ')}"`,
};

/** Text for XML: the five special characters, and nothing that XML 1.0 forbids. */
const xml = (s) => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

export function toSVG(doc) {
  const { layout, view } = doc, { w, h } = layout.paper, [sw, sh] = sheetSize(layout);
  const parts = layout.parts.map((lp) => partOnSheet(doc, lp));
  const path = (a) => { let d = ''; for (let i = 0; i < a.length; i += 4) d += `M${f(a[i])} ${f(a[i + 1])}L${f(a[i + 2])} ${f(a[i + 3])}`; return d; };
  const number = pageNumberAt(layout.paper);
  let s = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(sw)}mm" height="${f(sh)}mm" viewBox="0 0 ${f(sw)} ${f(sh)}">\n`;
  s += `<title>${xml(doc.name || 'Pattern')}</title>\n`;
  for (let i = 0; i < layout.pageCount; i++) {
    const [ox, oy] = pageOrigin(i, layout.paper), id = `page-${i + 1}`;
    const page = gather(parts.filter((part) => part.lp.page === i), 0, 0);
    s += `<g id="${id}" fill="none" stroke-width="${LINE}" stroke-linecap="round">\n`;
    s += `<g id="${id}-guides">\n<rect x="${f(ox)}" y="${f(oy)}" width="${f(w)}" height="${f(h)}" stroke="#bbbbbb" stroke-width="0.1"/>\n`;
    s += `<path fill="#e6e8e3" d="${page.flaps.map((p) => 'M' + p.map(f).join(' ') + 'Z').join('')}"/>\n`;
    s += `<path ${SVG_STYLE.guide} d="${path(page.guide)}"/>\n</g>\n`;
    for (const kind of ['cut', 'mountain', 'valley']) s += `<path id="${id}-${kind}" ${SVG_STYLE[kind]} d="${path(page[kind])}"/>\n`;
    s += `<g id="${id}-labels" fill="#333333" font-family="Helvetica, Arial, sans-serif" text-anchor="middle">\n`;
    for (const t of page.texts) s += `<text x="${f(t.x)}" y="${f(t.y + t.size * 0.35)}" font-size="${f(t.size)}"${t.kind === 'letter' ? ' font-weight="bold"' : ''}>${xml(t.text)}</text>\n`;
    if (view.pageNumbers) s += `<text x="${f(ox + number[0])}" y="${f(oy + number[1] + PAGE_NUMBER_SIZE * 0.35)}" font-size="${PAGE_NUMBER_SIZE}" text-anchor="end">Page ${i + 1} of ${layout.pageCount}</text>\n`;
    s += '</g>\n</g>\n';
  }
  return s + '</svg>\n';
}

// ---------------------------------------------------------------------------------------------
// PDF: one page per pattern page, true size. Lines and labels only; written by hand, no library.
// ---------------------------------------------------------------------------------------------

// Widths of Helvetica for the characters 32 to 126, in thousandths of the type size (from the font's metrics).
const HELVETICA = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WIDER = { '°': 400, '·': 278, '–': 556, '—': 1000, '€': 556, '’': 222, '‘': 222, '“': 333, '”': 333, 'ß': 611, 'Æ': 1000, 'æ': 889, 'Œ': 1000, 'œ': 944 };
/** Width of a text in Helvetica, in units of the type size. Letters with accents are as wide as without. */
function textWidth(text) {
  let sum = 0;
  for (const ch of text) {
    const base = ch.normalize('NFD')[0], code = base.charCodeAt(0);
    sum += WIDER[ch] ?? (code >= 32 && code <= 126 ? HELVETICA[code - 32] : 556);
  }
  return sum / 1000;
}

// Characters of Windows-1252 that are not Latin-1: the PDF font knows them at these codes.
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F };
/** Text as a PDF string in the font's encoding. Characters the standard font does not have become "?". */
function pdfString(text) {
  let s = '';
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') s += '\\' + ch;
    else if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) s += ch;
    else if (CP1252[ch]) s += String.fromCharCode(CP1252[ch]);
    else s += '?';
  }
  return '(' + s + ')';
}
/** Text of any script for the document information: UTF-16 as hexadecimal. */
const pdfHex = (text) => '<FEFF' + text.split('').map((unit) => unit.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';

// A printed page explains its own lines: whoever builds from paper has no legend beside it. The key stands in the
// margin at the foot of every page: with what each fold asks for where there is room, the names alone on narrow
// paper, and nothing where even those do not fit.
const KEYS = [
  [['cut', 'Cut'], ['mountain', 'Mountain fold: away from you'], ['valley', 'Valley fold: towards you']],
  [['cut', 'Cut'], ['mountain', 'Mountain fold'], ['valley', 'Valley fold']],
];
const KEY = { size: 2.8, line: 10, space: 1.5, gap: 5 }; // mm: type size, length of a sample line, space before its name, gap between entries
const keyWidth = (key) => key.reduce((sum, [, text]) => sum + KEY.line + KEY.space + textWidth(text) * KEY.size, (key.length - 1) * KEY.gap);

/** @returns {Uint8Array} */
export function toPDF(doc) {
  const { layout, view } = doc, { w, h } = layout.paper;
  const parts = layout.parts.map((lp) => partOnSheet(doc, lp));
  const k = 72 / 25.4; // points per mm
  const count = layout.pageCount, number = pageNumberAt(layout.paper);
  const key = KEYS.find((entries) => keyWidth(entries) <= w - 2 * PAGE_MARGIN) || [];
  const objects = [];  // object n is objects[n − 1]
  const add = (body) => objects.push(body);
  const kids = Array.from({ length: count }, (_, i) => `${5 + i * 2} 0 R`).join(' ');
  // "PrintScaling None" asks the print dialog not to shrink the page: the pattern must come out at true size
  add('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${count} >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add(`<< /Title ${pdfHex(doc.name || 'Pattern')} /Producer (Paper Craft) >>`);

  for (let i = 0; i < count; i++) {
    const [ox, oy] = pageOrigin(i, layout.paper);
    // everything that reaches into this page; the page itself clips what lies beyond it
    const page = gather(parts.filter((part) => touchesPage(part.lp.box, i, layout.paper)), -ox, -oy);
    // work in millimetres, y down, like the pattern
    let c = `q\n${k.toFixed(6)} 0 0 ${(-k).toFixed(6)} 0 ${(h * k).toFixed(4)} cm\n${LINE} w 1 J 1 j 0 G\n`;
    const stroke = (a, dash) => {
      if (!a.length) return;
      c += `[${dash.join(' ')}] 0 d\n`;
      for (let j = 0; j < a.length; j += 4) c += `${f(a[j])} ${f(a[j + 1])} m ${f(a[j + 2])} ${f(a[j + 3])} l\n`;
      c += 'S\n';
    };
    stroke(page.cut, []);
    stroke(page.mountain, DASH.mountain);
    stroke(page.valley, DASH.valley);
    const texts = page.texts.slice();
    let kx = PAGE_MARGIN;
    for (const [kind, text] of key) { // a sample of the line, then its name
      stroke([kx, h - PAGE_MARGIN / 2, kx + KEY.line, h - PAGE_MARGIN / 2], DASH[kind] || []);
      texts.push({ x: kx + KEY.line + KEY.space, y: h - PAGE_MARGIN / 2, text, size: KEY.size, kind: 'key' });
      kx += KEY.line + KEY.space + textWidth(text) * KEY.size + KEY.gap;
    }
    c += '0.15 w 0.6 G\n';
    stroke(page.guide, DASH.guide);
    c += '0.2 g\n';
    if (view.pageNumbers) texts.push({ x: number[0], y: number[1], text: `Page ${i + 1} of ${count}`, size: PAGE_NUMBER_SIZE, kind: 'page' });
    for (const t of texts) {
      const tw = textWidth(t.text) * t.size;
      const x = t.kind === 'page' ? t.x - tw : t.kind === 'key' ? t.x : t.x - tw / 2; // the page number ends at its place, the key begins at its own, the rest is centred
      // the page is flipped (y down), so the text is flipped back
      c += `BT /F1 ${f(t.size)} Tf 1 0 0 -1 ${f(x)} ${f(t.y + t.size * 0.35)} Tm ${pdfString(t.text)} Tj ET\n`;
    }
    c += 'Q';
    const n = objects.length + 1;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(w * k).toFixed(4)} ${(h * k).toFixed(4)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n + 1} 0 R >>`);
    add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
  }

  // the second line holds four bytes above 127: it tells transfer programs that this is not plain text
  let out = '%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n';
  const offsets = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // every character is below 256, so one character is one byte and the offsets above are exact
  return Uint8Array.from(out, (ch) => ch.charCodeAt(0));
}

// ---------------------------------------------------------------------------------------------
// DXF: lines only, for a laser or knife cutter. The whole sheet; units are mm.
// Layers: CUT, MOUNTAIN and VALLEY (fold lines to score), GUIDE (neither cut nor folded).
// Written as the old and widely read R12 format, with the layers and their colours declared.
// ---------------------------------------------------------------------------------------------

const DXF_LAYER = { cut: ['CUT', 7], mountain: ['MOUNTAIN', 1], valley: ['VALLEY', 5], guide: ['GUIDE', 8] }; // name, colour number

export function toDXF(doc) {
  const { layout } = doc, sh = sheetSize(layout)[1];
  const all = gather(layout.parts.map((lp) => partOnSheet(doc, lp)), 0, 0);
  const rows = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(KINDS.length)];
  for (const kind of KINDS) rows.push('0', 'LAYER', '2', DXF_LAYER[kind][0], '70', '0', '62', String(DXF_LAYER[kind][1]), '6', 'CONTINUOUS');
  rows.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  for (const kind of KINDS) {
    const a = all[kind];
    for (let j = 0; j < a.length; j += 4) { // DXF has y pointing up
      rows.push('0', 'LINE', '8', DXF_LAYER[kind][0], '10', f(a[j]), '20', f(sh - a[j + 1]), '11', f(a[j + 2]), '21', f(sh - a[j + 3]));
    }
  }
  rows.push('0', 'ENDSEC', '0', 'EOF');
  return rows.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------------------------
// Project file: the model, its size, the paper and the pattern, as JSON. The only way to keep work.
// ---------------------------------------------------------------------------------------------

const FORMAT = 'papercraft-project';
const VERSION = 1;
const VIEW_SWITCHES = Object.keys(VIEW_DEFAULTS).filter((key) => typeof VIEW_DEFAULTS[key] === 'boolean');

export function toProject({ name, mesh, size, paper, pattern, view, arrange }) {
  return JSON.stringify({
    format: FORMAT, version: VERSION, name,
    mesh: { positions: Array.from(mesh.positions), faces: Array.from(mesh.faces), faceGroup: Array.from(mesh.faceGroup), groupNames: mesh.groupNames },
    size, paper, arrange,
    pattern: {
      cuts: [...pattern.cuts].sort((a, b) => a - b).map((e) => [mesh.edgeA[e], mesh.edgeB[e]]), // as pairs of vertices
      parts: pattern.parts, nextId: pattern.nextId, nextLetter: pattern.nextLetter,
    },
    view,
  });
}

/** Does this text look like a project file? */
export const isProject = (text) => /^\s*\{/.test(text) && text.includes(`"${FORMAT}"`);

/**
 * Read a project file. Nothing in it is trusted: every value is checked or brought into range.
 * @returns {{ name, mesh, geo, size, paper, arrange, pattern, view }}
 * @throws {Error} with a message that can be shown to the user
 */
export function fromProject(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This project file could not be read.'); }
  const m = data && data.mesh, p = data && data.pattern;
  const numbers = (a) => Array.isArray(a) && a.every((v) => typeof v === 'number' && Number.isFinite(v));
  if (!data || data.format !== FORMAT || !m || !p || !numbers(m.positions) || !numbers(m.faces) || !Array.isArray(p.cuts) || !Array.isArray(p.parts)) {
    throw new Error('This is not a Paper Craft project file.');
  }
  if (typeof data.version === 'number' && data.version > VERSION) throw new Error('This project file was made with a newer version of Paper Craft.');
  const vertices = m.positions.length / 3;
  if (!m.faces.length || m.faces.length % 3 || m.positions.length % 3 || m.faces.some((v) => !Number.isInteger(v) || v < 0 || v >= vertices)) throw new Error('This project file is damaged.');
  if (m.faces.length / 3 > MAX_TRIANGLES) throw tooMany(m.faces.length / 3);

  const mesh = meshFromData({ positions: m.positions, faces: m.faces, faceGroup: Array.isArray(m.faceGroup) ? m.faceGroup : [], groupNames: Array.isArray(m.groupNames) ? m.groupNames : [] });
  // the size: three positive factors that give a model within the limits; anything else falls back to the default
  const scale = data.size && sizeAllowed(mesh, data.size.scale) ? data.size.scale.slice() : defaultScale(mesh);
  const size = { scale, aspect: !!(data.size && data.size.aspect) };
  const paper = (typeof data.paper === 'string' && paperFor(data.paper) ? paperFor(data.paper) : paperFor('a4p')).key;
  const geo = prepare(mesh, scale);

  const edgeAt = new Map();
  for (let e = 0; e < mesh.edgeCount; e++) edgeAt.set(mesh.edgeA[e] * mesh.vertexCount + mesh.edgeB[e], e);
  const cuts = new Set();
  for (const pair of p.cuts) {
    const e = Array.isArray(pair) ? edgeAt.get(Math.min(pair[0], pair[1]) * mesh.vertexCount + Math.max(pair[0], pair[1])) : undefined;
    if (e !== undefined) cuts.add(e);
  }
  // placements must stay on a sheet of sensible size, or the page count runs away
  const reach = (MAX_PAGES / PAGE_COLS) * (paperFor(paper).h + PAGE_GAP);
  const place = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-reach, Math.min(reach, v)) : 0);
  const angle = (v) => (typeof v === 'number' && Number.isFinite(v) ? v % (2 * Math.PI) : 0);
  const parts = p.parts.filter((q) => q && typeof q === 'object').map((q, i) => ({
    id: i + 1, letter: cleanName(q.letter, 4) || '?', name: cleanName(q.name),
    root: q.root, x: place(q.x), y: place(q.y), rot: angle(q.rot),
  }));
  const counter = typeof p.nextLetter === 'number' && Number.isFinite(p.nextLetter) ? Math.min(Math.floor(p.nextLetter), 1e6) : 0;
  const pattern = repair(geo, { cuts, parts, nextId: parts.length + 1, nextLetter: Math.max(parts.length, counter) });

  const view = {};
  for (const key of VIEW_SWITCHES) if (data.view && typeof data.view[key] === 'boolean') view[key] = data.view[key];
  if (data.view && typeof data.view.threshold === 'number' && data.view.threshold >= THRESHOLD_LIMITS.min && data.view.threshold <= THRESHOLD_LIMITS.max) view.threshold = data.view.threshold;
  const a = data.arrange && typeof data.arrange === 'object' ? data.arrange : {};
  const arrange = {
    gap: typeof a.gap === 'number' && a.gap >= GAP_LIMITS.min && a.gap <= GAP_LIMITS.max ? a.gap : ARRANGE_DEFAULTS.gap,
    tight: typeof a.tight === 'boolean' ? a.tight : ARRANGE_DEFAULTS.tight,
  };
  return { name: cleanName(data.name, 120) || 'Pattern', mesh, geo, size, paper, arrange, pattern, view };
}

/** File name from the project name: nothing that a file system refuses. */
export function fileName(name, ext) {
  let base = Array.from(cleanName(name).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('').replace(/[. ]+$/, '');
  if (!base || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base = base ? `${base} pattern` : 'pattern'; // names Windows keeps for itself
  return `${base}.${ext}`;
}
