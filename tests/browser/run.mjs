// The editor in a real browser, driven with real pointer and key input.
// Run with:  node tests/browser/run.mjs [--shots <folder>]
// Needs Edge or Chrome (see driver.mjs). Prints one line per check; exits with 1 if any check fails.

import { launch, serve } from './driver.mjs';
import { CUBE, sphere, tetraBinarySTL, assertValidLayout, distanceBetween } from '../helpers.mjs';
import { fromProject } from '../../js/export.js';
import { derive } from '../../js/unfold.js';

const shotsAt = process.argv.indexOf('--shots');
const site = await serve();
const b = await launch({ shots: shotsAt > 0 ? process.argv[shotsAt + 1] : undefined });

let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else failed++; console.log(cond ? '  ok  ' : '  FAIL', msg); };
const section = (name) => console.log('\n== ' + name);
/** Evaluate an expression in the page, with `s` as the store's state. */
const S = (expr) => b.js(`(() => { const s = paperCraft.state; return ${expr}; })()`);
const text = (selector) => b.js(`document.querySelector(${JSON.stringify(selector)}).textContent`);
const hidden = (selector) => b.js(`document.querySelector(${JSON.stringify(selector)}).hidden`);
const count = (selector) => b.js(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const key = (k, vk, modifiers = 0, code = k) => b.key(k, { code, vk, modifiers });
const ESC = () => key('Escape', 27);
const type = (selector, value, event) => b.js(`(() => { const f = document.querySelector(${JSON.stringify(selector)}); f.focus(); f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);

/** A point on part i, on screen: the middle of the face furthest from the part's centre, clear of the transform widget. */
const partPoint = (i) => b.js(`(() => { const s = paperCraft.state, lp = s.layout.parts[${i}], p = lp.part, c = Math.cos(p.rot), sn = Math.sin(p.rot), fl = s.layout.flat;
  const cx = (lp.box[0] + lp.box[2]) / 2, cy = (lp.box[1] + lp.box[3]) / 2;
  let best = null, bestD = -1;
  for (const f of lp.faces) {
    if (s.geo.area[f] < 60) continue;
    const lx = (fl[f * 6] + fl[f * 6 + 2] + fl[f * 6 + 4]) / 3, ly = (fl[f * 6 + 1] + fl[f * 6 + 3] + fl[f * 6 + 5]) / 3;
    const x = p.x + c * lx - sn * ly, y = p.y + sn * lx + c * ly, d = Math.hypot(x - cx, y - cy);
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  const m = document.querySelector('#pattern .sheet').getScreenCTM(); return [m.a * best[0] + m.e, m.d * best[1] + m.f]; })()`);
const part = (i) => S(`(() => { const lp = s.layout.parts[${i}]; return { id: lp.id, x: lp.part.x, y: lp.part.y, rot: lp.part.rot, page: lp.page, box: lp.box }; })()`);
const zoom = () => b.js(`document.querySelector('#pattern .sheet').getScreenCTM().a`);
const edgeMid = (e) => b.js(`(async () => { const U = await import('./js/unfold.js'); const s = paperCraft.state;
  const seg = U.edgeOnSheet(s.geo, s.layout, s.geo.mesh.edgeF0[${e}], ${e}); const m = document.querySelector('#pattern .sheet').getScreenCTM();
  return [m.a * (seg[0] + seg[2]) / 2 + m.e, m.d * (seg[1] + seg[3]) / 2 + m.f]; })()`);
/** The longest edge on which a click with the Edges tool would do `action`. */
const findEdge = (action) => b.js(`(async () => { const U = await import('./js/unfold.js'); const s = paperCraft.state, m = s.geo.mesh;
  let best = -1, bestLen = 0;
  for (let e = 0; e < m.edgeCount; e++) if (U.edgeAction(s.geo, s.pattern, s.layout, e, s.view) === '${action}' && s.geo.edgeLen[e] > bestLen) { best = e; bestLen = s.geo.edgeLen[e]; }
  return best; })()`);
const widget = () => b.js(`(() => { const w = document.querySelector('#pattern .widget'), h = w.querySelector('.widget__handle').getBoundingClientRect(), c = w.querySelector('.widget__centre').getBoundingClientRect(); return { h: [h.left + h.width / 2, h.top + h.height / 2], c: [c.left + c.width / 2, c.top + c.height / 2] }; })()`);
/** Hand a file to the app as if it had been picked. `base64` for binary content. */
const give = (name, content, base64) => b.js(`(async () => { const data = ${base64 ? `Uint8Array.from(atob(${JSON.stringify(content)}), (c) => c.charCodeAt(0))` : JSON.stringify(content)};
  const dt = new DataTransfer(); dt.items.add(new File([data], ${JSON.stringify(name)})); const i = document.getElementById('file-input'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400)); })()`);
const startFresh = async () => { await b.clickOn('#btn-new'); await b.clickOn('#btn-fresh'); };
const deg = (rad) => (rad * 180) / Math.PI;

try {
  await b.open(site.url + '#sample', 1800);
  ok(await S('s.screen') === 'unfold', '#sample opens the editor');
  ok(!b.problems.some((p) => /Content Security Policy|Refused to/.test(p)), 'the page runs under its Content-Security-Policy');
  await b.shot('editor');

  section('as the app starts');
  ok(await S('s.arrange.tight') === true && await b.js(`document.getElementById('arrange-tight').checked`) && await S('s.layout.pageCount') === 1 && await S('s.layout.parts.every((lp) => lp.inside)'), 'parts are packed closely from the start: the two parts of the sample share one A4 page');
  ok(await S('s.view.partNames') === true && await count('#pattern .pt-letter') === 2 && await count('#labels-3d .tag') === 2, 'part names show in the pattern and on the model');
  ok(await count('.pane--3d [data-view]') === 1 && await count('.pane--3d [data-view="box3d"]') === 1, 'under the model only "Dimensions" is left; what both panes share is switched in the side panel');
  await b.clickOn('[data-view="partNames"]');
  ok(await count('#pattern .pt-letter') === 0 && await count('#labels-3d .tag') === 0, 'the "Part names" switch of the side panel hides them in both panes');
  await b.clickOn('[data-view="partNames"]');
  await b.clickOn('[data-view="colors"]');
  const tints = await b.js(`(async () => { const V = await import('./js/view3d.js'); return [...document.querySelectorAll('#pattern .part')].map((g) => { const t = g.querySelector('.pt-tint'); return !!t && t.getAttribute('fill') === 'rgb(' + V.partColour(Number(g.dataset.id)).map((c) => Math.round(c * 255)).join(',') + ')'; }); })()`);
  ok(await S('s.view.colors') === true && tints.length === 2 && tints.every(Boolean) && await count('#pattern .pt-face') === 0, '"Part colours" gives every part a colour of its own, in the pattern the same as on the model');
  await b.shot('part-colours');
  await b.clickOn('[data-view="colors"]');
  ok(await count('#pattern .pt-tint') === 0 && await b.js(`document.querySelector('#panel input:disabled').closest('label').textContent`) === 'Textures', 'switched off the faces are paper again; "Textures" is listed and switched off, for there are none yet');
  // The checks that follow were written for parts in rows, one to a page. Switch the packing off and open the
  // pattern again as a project: the same pattern, with nothing to undo.
  await b.clickOn('#arrange-tight');
  ok(await S('s.arrange.tight') === false && await S('s.layout.pageCount') === 2, 'with "Pack parts closely" off the parts lie in rows: one page each');
  const inRowsProject = await b.js(`paperCraft.buildExport('project').data`);
  await startFresh();
  await give('Hall with tower.papercraft.json', inRowsProject);
  ok(await S('s.screen') === 'unfold' && await S('s.canUndo') === false && await S('s.arrange.tight') === false && await S('s.layout.pageCount') === 2, 'the project file brings the pattern back as it was, with its arrange settings');

  section('select');
  let p0 = await partPoint(0);
  await b.click(p0[0], p0[1]);
  ok(await S('s.selection') === (await part(0)).id, 'a click on a part selects it');
  ok((await text('#sel-live')).startsWith('Part A') && await count('#panel .badge, #panel [data-turn]') === 0, 'the selection shows on the part, not in the side panel; a screen reader is told in words');
  ok(await count('#pattern .over .sel-box') === 1 && await count('#pattern .over .widget') === 1, 'selection box and transform widget are drawn');
  ok(await text('#labels-3d .tag--select') !== '', 'the 3D pane labels the selected part');
  ok(await b.js(`document.querySelector('#pattern .part[aria-pressed="true"]').dataset.id`) === String((await part(0)).id), 'the selected part says so to assistive technology');
  await b.shot('selected');

  section('move');
  let before = await part(0), z = await zoom();
  await b.drag(p0[0], p0[1], p0[0] + 40, p0[1] + 25);
  let after = await part(0);
  ok(Math.abs(after.x - before.x - 40 / z) < 0.6 && Math.abs(after.y - before.y - 25 / z) < 0.6, 'dragging moves the part');
  ok(await S('s.canUndo') && await b.js(`document.getElementById('btn-undo').getAttribute('aria-disabled')`) === 'false', 'undo becomes available');
  ok(await S('s.unsaved') === true, 'the pattern counts as unsaved after an edit');
  await b.clickOn('#btn-undo');
  after = await part(0);
  ok(Math.abs(after.x - before.x) < 1e-6 && Math.abs(after.y - before.y) < 1e-6, 'Undo puts it back');
  await b.clickOn('#btn-redo');
  ok(Math.abs((await part(0)).x - before.x - 40 / z) < 0.6, 'Redo moves it again');
  await key('z', 90, 2, 'KeyZ');
  ok(Math.abs((await part(0)).x - before.x) < 1e-6, 'Ctrl+Z undoes');
  await b.click(p0[0], p0[1]); // a click without a drag
  ok(await S('s.canUndo') === false, 'a click that moves nothing adds no undo step');

  section('move while zooming');
  before = await part(0);
  await b.move(p0[0], p0[1]);
  await b.press(p0[0], p0[1]);
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0[0] + 30, y: p0[1], button: 'left', buttons: 1 });
  await b.wheel(p0[0] + 30, p0[1], -300);
  const zNow = await zoom();
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0[0] + 60, y: p0[1], button: 'left', buttons: 1 });
  await b.release(p0[0] + 60, p0[1]);
  await b.sleep(150);
  after = await part(0);
  ok(Math.abs((after.x - before.x) - (30 / z + 30 / zNow)) < 1.5, 'a part that is dragged stays under the pointer when the wheel zooms meanwhile');
  await b.clickOn('#btn-undo');
  await b.clickOn('#btn-zoom');

  section('move to another page');
  p0 = await partPoint(0); z = await zoom(); before = await part(0);
  const pitch = await S('s.layout.paper.w + 20');
  await b.drag(p0[0], p0[1], p0[0] + pitch * z, p0[1]);
  ok((await part(0)).page === before.page + 1, 'dropping on the next page moves the part there');
  await b.clickOn('#btn-undo');

  section('rotate');
  before = await part(0);
  let w = await widget();
  const turned = (wd, degrees) => { const a = (degrees * Math.PI) / 180, r = [wd.h[0] - wd.c[0], wd.h[1] - wd.c[1]]; return [wd.c[0] + r[0] * Math.cos(a) - r[1] * Math.sin(a), wd.c[1] + r[0] * Math.sin(a) + r[1] * Math.cos(a)]; };
  let to = turned(w, 97);
  await b.drag(w.h[0], w.h[1], to[0], to[1], { steps: 12 });
  after = await part(0);
  ok(Math.abs(deg(after.rot - before.rot) - 90) < 1e-6, 'dragging the ring turns in 45° steps');
  const mid = (q) => [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2];
  ok(Math.hypot(mid(after)[0] - mid(before)[0], mid(after)[1] - mid(before)[1]) < 0.5, 'the part turns about its middle');
  w = await widget(); to = turned(w, 20);
  await b.drag(w.h[0], w.h[1], to[0], to[1], { steps: 10, modifiers: 8 });
  ok(Math.abs(deg((await part(0)).rot - after.rot) - 20) < 1.5, 'Shift turns freely');
  await b.clickOn('#btn-undo'); await b.clickOn('#btn-undo');

  section('keyboard');
  await b.js('document.activeElement.blur()');
  before = await part(0);
  await key('ArrowRight', 39); await key('ArrowRight', 39); await key('ArrowDown', 40, 8);
  after = await part(0);
  ok(Math.abs(after.x - before.x - 2) < 1e-6 && Math.abs(after.y - before.y - 10) < 1e-6, 'arrow keys nudge by 1 mm, with Shift by 10 mm');
  await key('r', 82, 0, 'KeyR');
  ok(Math.abs((await part(0)).rot - after.rot - Math.PI / 4) < 1e-6, 'R turns by 45°');
  await b.clickOn('#btn-undo'); await b.clickOn('#btn-undo');
  after = await part(0);
  ok(Math.abs(after.x - before.x) < 1e-6 && Math.abs(after.y - before.y) < 1e-6 && await S('s.canUndo') === false, 'a run of nudges is one undo step');
  // focus stays on the part while it is moved with the keys
  await b.js(`document.querySelector('#pattern .part').focus()`);
  await key('ArrowRight', 39);
  ok(await b.js(`document.activeElement.classList.contains('part')`), 'the keyboard focus stays on a part when the pattern is redrawn');
  await b.clickOn('#btn-undo');
  // the same keys do something else when another control has the focus
  before = await part(0);
  await b.js(`document.getElementById('canvas-3d').focus()`);
  await key('ArrowRight', 39);
  await b.js(`document.querySelector('[data-view="flaps"]').focus()`);
  await key('ArrowRight', 39); await key('r', 82, 0, 'KeyR');
  ok((await part(0)).x === before.x && (await part(0)).rot === before.rot, 'arrow keys and R leave the part alone while another control has the focus');
  await key('z', 90, 2, 'KeyZ');
  await b.js('document.activeElement.blur()');
  await ESC();
  ok(await S('s.selection') === null, 'Esc clears the selection');
  const bg = await b.at('#pattern');
  await b.click(bg[0], bg[1] + 200); // empty background
  ok(await b.js(`document.activeElement.id !== 'pattern' && getComputedStyle(document.getElementById('pattern')).outlineStyle === 'none'`), 'a click on the background does not put a focus ring around the whole pane');

  section('3D pane');
  const c3 = await b.at('#canvas-3d');
  await b.click(c3[0] + 60, c3[1] - 40);
  ok(await S('s.selection') !== null, 'a click on the model selects a part');
  await b.click(c3[0] - c3[2] / 2 + 12, c3[1] - c3[3] / 2 + 12);
  ok(await S('s.selection') === null, 'a click beside the model clears the selection');
  ok(await count('#labels-3d .dim') === 3, 'the bounding box shows its three dimensions');
  await b.clickOn('[data-view="box3d"]');
  ok(await count('#labels-3d .dim') === 0, 'the Dimensions switch hides them');
  await b.shot('3d-without-box');
  await b.clickOn('[data-view="box3d"]');
  // the browser may take the graphics context away; the view must come back
  await b.js(`(async () => { const gl = document.getElementById('canvas-3d').getContext('webgl2'), x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise((r) => setTimeout(r, 200)); x.restoreContext(); await new Promise((r) => setTimeout(r, 400)); })()`);
  ok(await count('#labels-3d .dim') === 3 && await b.js(`!document.getElementById('canvas-3d').getContext('webgl2').isContextLost()`), 'the 3D pane recovers after the graphics context was lost');
  await b.shot('3d-after-context-loss');

  section('edges tool');
  await b.clickOn('[data-tool="edges"]');
  ok(await S('s.tool') === 'edges', 'the Edges tool is active');
  const partsBefore = await S('s.pattern.parts.length'), cutsBefore = await S('s.pattern.cuts.size');
  const fold = await findEdge('split');
  let m = await edgeMid(fold);
  await b.move(m[0] + 1, m[1] + 1);
  await b.sleep(80);
  ok(await text('#labels-2d .tag--dark') === 'Click to split the part here' && await count('#pattern .over .edge-hi') === 1 && await count('#pattern .over .edge-arrow') === 0, 'hovering a fold line offers to split, without an arrow');
  await b.shot('split-hover');
  await b.click(m[0] + 1, m[1] + 1);
  ok(await S('s.pattern.parts.length') === partsBefore + 1 && await S('s.pattern.cuts.size') === cutsBefore + 1, 'a click splits the part in two');
  m = await edgeMid(fold);
  await b.move(m[0], m[1] + 1);
  await b.sleep(80);
  ok(await text('#labels-2d .tag--dark') === 'Click to join the parts here' && await count('#pattern .over .edge-hi') === 2, 'hovering the open edge offers to join and shows both edges');
  await b.press(m[0], m[1] + 1); await b.release(m[0], m[1] + 1); await b.sleep(150); // a click without moving first
  ok(await S('s.pattern.parts.length') === partsBefore, 'a click joins the two parts again');
  await b.press(m[0], m[1] + 1); await b.release(m[0], m[1] + 1); await b.sleep(150); // and again, on the same spot
  ok(await S('s.pattern.parts.length') === partsBefore + 1, 'a second click on the same spot acts on the edge that is there now');
  ok(await S('s.tool') === 'edges', 'the tool stays active');
  await ESC();
  ok(await S('s.tool') === 'select', 'Esc returns to Select');
  await b.clickOn('#btn-undo'); await b.clickOn('#btn-undo'); await b.clickOn('#btn-undo');
  ok(await S('s.canUndo') === false && await S('s.pattern.parts.length') === partsBefore, 'everything can be undone');
  const cut = await S('[...s.pattern.cuts].sort((a, b) => s.geo.edgeLen[b] - s.geo.edgeLen[a])[0]');
  m = await edgeMid(cut);
  await b.move(m[0], m[1]);
  await b.sleep(80);
  ok(await count('#pattern .over .edge-hi') === 2 && await hidden('#labels-2d .tag--dark'), 'with Select, hovering a cut edge shows which edges belong together');

  section('arrange, zoom, switches');
  p0 = await partPoint(0);
  await b.drag(p0[0], p0[1], p0[0] + 30, p0[1] + 60);
  await b.clickOn('#btn-arrange');
  ok(await S('s.layout.parts.every((lp) => lp.inside)'), 'Arrange puts every part back inside a page');
  const pat = await b.at('#pattern');
  await b.wheel(pat[0], pat[1], -400);
  const zIn = parseInt(await text('#zoom-text'));
  await b.clickOn('#btn-zoom');
  ok(zIn > parseInt(await text('#zoom-text')), 'the wheel zooms, the Zoom button fits all pages');
  ok((await b.js(`document.getElementById('btn-zoom').getAttribute('aria-label')`)).startsWith(await text('#zoom-text')), 'the Zoom button is named after what it shows');
  for (const k of ['edgeIds', 'foldAngles', 'pageNumbers']) await b.clickOn(`[data-view="${k}"]`);
  ok(await count('#pattern .pt-id') > 0 && await count('#pattern .pt-angle') > 0 && await count('#pattern .pg-number') === await S('s.layout.pageCount'), 'Edge numbers, Fold angles and Page numbers appear');
  // a switch with more to set has a button beside it, which opens a dialog; what is set there applies at once
  const isOpen = (id) => b.js(`document.getElementById(${JSON.stringify(id)}).open`);
  const idsAt = () => b.js(`[...document.querySelectorAll('#pattern .pt-id')].map((t) => t.getAttribute('transform')).join(';')`);
  const inside = await idsAt();
  await b.clickOn('[data-dialog="dlg-edge-ids"]');
  ok(await isOpen('dlg-edge-ids') && await b.js(`document.activeElement.dataset.view`) === 'edgeIdsOutside', 'the button beside "Edge numbers" opens its settings in a dialog, with the focus on the setting');
  await b.clickOn('[data-view="edgeIdsOutside"]');
  ok(await S('s.view.edgeIdsOutside') === true && await idsAt() !== inside, '"Keep numbers off the model" moves the numbers at once');
  await b.clickOn('#dlg-edge-ids .modal__foot .btn');
  ok(!(await isOpen('dlg-edge-ids')) && await b.js(`document.activeElement.dataset.dialog`) === 'dlg-edge-ids', '"Done" closes the dialog, and the focus returns to the button');
  // the numbers moved to flaps and to the waste paper lie on no face; the few that found no room stay on their face
  const where = await b.js(`(async () => { const U = await import('./js/unfold.js'); const s = paperCraft.state; const n = { flap: 0, outside: 0, face: 0, wrong: 0 };
    for (const lp of s.layout.parts) { const d = U.drawing(s.geo, s.pattern, s.layout, lp, s.view);
      for (const t of d.texts) { if (t.kind !== 'id') continue; n[t.where]++;
        if (t.where === 'face') continue;
        for (let i = 0; i < d.faces.length; i += 6) { const [ax, ay, bx, by, cx, cy] = d.faces.slice(i, i + 6);
          const side = (px, py, qx, qy) => (qx - px) * (t.y - py) - (qy - py) * (t.x - px), a = side(ax, ay, bx, by), b2 = side(bx, by, cx, cy), c = side(cx, cy, ax, ay);
          if ((a > 1e-9 && b2 > 1e-9 && c > 1e-9) || (a < -1e-9 && b2 < -1e-9 && c < -1e-9)) n.wrong++; } } }
    return n; })()`);
  ok(where.wrong === 0 && where.flap > 0 && where.outside > 0 && where.face < (where.flap + where.outside) / 4, `the numbers then sit on flaps (${where.flap}) or beside the cut (${where.outside}); ${where.face} stay on a face for want of room`);
  const pp = await partPoint(1);
  for (let i = 0; i < 4; i++) await b.wheel(pp[0], pp[1], -300);
  await b.shot('edge-ids-outside');
  await b.clickOn('#btn-zoom');
  await b.clickOn('[data-dialog="dlg-edge-ids"]');
  await b.clickOn('[data-view="edgeIdsOutside"]');
  await ESC();
  ok(!(await isOpen('dlg-edge-ids')) && await S('s.view.edgeIdsOutside') === false, 'Esc closes the dialog too; what was set stays');
  await b.clickOn('[data-view="flaps"]');
  ok(await b.js(`[...document.querySelectorAll('#pattern .pt-flap')].every((q) => q.getAttribute('d') === '')`), 'the Flaps switch hides all flaps');
  await b.clickOn('[data-view="flaps"]');
  for (const k of ['edgeIds', 'foldAngles', 'pageNumbers']) await b.clickOn(`[data-view="${k}"]`);
  const foldInk = () => b.js(`[...document.querySelectorAll('#pattern .pt-mountain, #pattern .pt-valley')].reduce((n, q) => n + q.getAttribute('d').length, 0)`);
  const ink = await foldInk();
  await b.clickOn('[data-dialog="dlg-flat"]');
  ok(await isOpen('dlg-flat') && await b.js(`document.activeElement.id`) === 'threshold' && await b.js(`document.getElementById('threshold').value`) === '175', 'the button beside "Hide nearly flat fold lines" opens the angle from which a fold counts as flat');
  await type('#threshold', '100', 'input');
  ok(await S('s.view.threshold') === 100 && await foldInk() < ink, 'a lower angle hides more fold lines at once');
  await type('#threshold', '999', 'input');
  ok(await S('s.view.threshold') === 100 && await b.js(`document.getElementById('threshold').getAttribute('aria-invalid')`) === 'true', 'an angle out of range is marked and not taken');
  await type('#threshold', '175', 'input');
  await key('Enter', 13);
  ok(!(await isOpen('dlg-flat')) && await S('s.view.threshold') === 175 && await foldInk() === ink, 'Enter closes the dialog');
  ok(await count('#panel details, #panel input:not([type="checkbox"])') === 0 && await count('#panel .hint') === 0, 'the side panel holds switches only: no section to unfold, no field, no slider, no line of explanation');
  ok(await b.js(`getComputedStyle(document.querySelector('.legend__angles')).display`) === 'none', 'the legend says what the angles mean only while they are shown');
  await b.clickOn('[data-view="foldAngles"]');
  ok(await b.js(`getComputedStyle(document.querySelector('.legend__angles')).display`) !== 'none', 'and then it does, also where nothing can be hovered');
  await b.clickOn('[data-view="foldAngles"]');

  section('side panel and divider');
  await b.clickOn('#btn-hide-panel');
  ok(await hidden('#panel') && !(await hidden('#btn-show-panel')), 'the X hides the side panel');
  await b.clickOn('#btn-show-panel');
  ok(!(await hidden('#panel')), 'the icon shows it again');
  const w3 = (await b.at('.pane--3d'))[2], dv = await b.at('#divider');
  await b.drag(dv[0], dv[1], dv[0] + 150, dv[1]);
  ok((await b.at('.pane--3d'))[2] > w3 + 100, 'dragging the divider resizes the panes');
  await b.drag(dv[0] + 150, dv[1], dv[0] + 900, dv[1]);
  ok(await b.js(`document.getElementById('divider').getAttribute('aria-valuenow')`) === '70', 'the divider stops at 70 % and reports its position');
  await b.js(`document.getElementById('divider').focus()`);
  await key('Home', 36); await key('ArrowLeft', 37);
  ok(await b.js(`document.getElementById('divider').getAttribute('aria-valuenow')`) === '48', 'Home resets to 50 %, an arrow key moves by 2 %');
  await key('Home', 36);

  section('size and paper');
  const pickPaper = (root, size) => b.js(`(() => { const sel = document.querySelector('${root} [data-size="paper"]'); sel.value = '${size}'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  p0 = await partPoint(0);
  await b.drag(p0[0], p0[1], p0[0] + 20, p0[1] + 20); // an edit, so that there is history to lose
  await b.clickOn('#btn-setup');
  ok(await isOpen('dlg-size') && await count('#dlg-size canvas') === 1, '"Size and paper" opens a dialog with the model and the size form');
  await b.sleep(300);
  await b.shot('size-dialog');
  const heightBefore = await S('s.geo.size[1]');
  await type('#dlg-size [data-size="h"]', '60', 'input');
  ok(await S('s.geo.size[1]') === heightBefore && await S('s.canUndo') === true && await isOpen('dlg-size'), 'typing changes the preview only: the pattern and its history stay');
  ok(/H 60 mm/.test(await b.js(`[...document.querySelectorAll('#labels-size .dim')].map((e) => e.textContent).join('|')`)) || (await b.sleep(200), /H 60 mm/.test(await b.js(`[...document.querySelectorAll('#labels-size .dim')].map((e) => e.textContent).join('|')`))), 'the preview in the dialog shows the size that was entered');
  await type('#dlg-size [data-size="h"]', 'abc', 'input');
  ok(await b.js(`document.querySelector('#dlg-size [data-size="h"]').getAttribute('aria-invalid')`) === 'true' && !(await hidden('#dlg-size [data-size="error"]')), 'an entry that is not a number is marked, with a message');
  await type('#dlg-size [data-size="h"]', '9000000', 'change');
  ok(/between/.test(await text('#dlg-size [data-size="error"]')), 'a size beyond the limit is refused, with a message');
  await b.clickOn('#dlg-size [data-close-dialog]');
  ok(!(await isOpen('dlg-size')) && await S('s.geo.size[1]') === heightBefore && await S('s.canUndo') === true, 'Cancel closes the dialog and changes nothing');
  await b.clickOn('#btn-setup');
  ok(Math.abs(Number(await b.js(`document.querySelector('#dlg-size [data-size="h"]').value`)) - heightBefore) < 0.06, 'opened again, the dialog starts from the model as it is');
  await type('#dlg-size [data-size="h"]', '60', 'change');
  await pickPaper('#dlg-size', 'a3');
  await b.clickOn('#btn-size-apply');
  ok(!(await isOpen('dlg-size')) && Math.abs(await S('s.geo.size[1]') - 60) < 1e-9 && await S('s.paper') === 'a3p', 'Apply takes over size and paper');
  ok(await S('s.canUndo') === false, 'and clears the undo history');
  // all ISO sizes, either way round, and a custom size
  await b.clickOn('#btn-setup');
  ok(await count('#dlg-size [data-size="paper"] option') === 11, 'the paper list has A6 to A0, B5, B4, Letter and Custom');
  await pickPaper('#dlg-size', 'a5');
  await b.js(`(() => { const sel = document.querySelector('#dlg-size [data-size="orient"]'); sel.value = 'l'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await b.clickOn('#btn-size-apply');
  ok(await S('s.paper') === 'a5l' && await S('s.layout.paper.w') === 210 && await S('s.layout.paper.h') === 148, 'A5 landscape is 210 × 148 mm');
  await b.clickOn('#btn-setup');
  await pickPaper('#dlg-size', 'custom');
  ok(!(await hidden('#dlg-size [data-size="pw-row"]')) && await hidden('#dlg-size [data-size="orient-row"]'), 'Custom shows a width and a height instead of the orientation');
  await type('#dlg-size [data-size="pw"]', '10', 'change');
  ok(!(await hidden('#dlg-size [data-size="paper-error"]')), 'a custom size that is too small is refused, with a message');
  await type('#dlg-size [data-size="pw"]', '320', 'change');
  await type('#dlg-size [data-size="ph"]', '250', 'change');
  await b.clickOn('#btn-size-apply');
  ok(await S('s.paper') === 'custom:320x250' && await S('s.layout.paper.w') === 320 && /Custom 320 × 250 mm/.test(await text('#foot-size')), 'a custom paper of 320 × 250 mm is used and named in the side panel');
  // new proportions change the flat shapes, so the model is unfolded again
  await b.clickOn('#btn-setup');
  await pickPaper('#dlg-size', 'a3');
  await b.js(`document.querySelector('#dlg-size [data-size="aspect"]').click()`);
  await type('#dlg-size [data-size="w"]', '160', 'change');
  await b.clickOn('#btn-size-apply');
  ok(Math.abs(await S('s.geo.size[0]') - 160) < 1e-9 && Math.abs(await S('s.geo.size[1]') - 60) < 1e-9, 'with "Keep proportions" off one side changes alone');
  { // check the new pattern here in Node, with the same checks as the geometry tests
    const loaded = fromProject(await b.js(`paperCraft.buildExport('project').data`));
    let message = '';
    try { assertValidLayout({ mesh: loaded.mesh, geo: loaded.geo, pattern: loaded.pattern, layout: derive(loaded.geo, loaded.pattern, loaded.paper) }); } catch (err) { message = err.message; }
    ok(message === '', 'after new proportions the pattern is unfolded anew and free of overlaps' + (message ? ': ' + message : ''));
  }
  await b.clickOn('#btn-setup');
  await ESC();
  ok(!(await isOpen('dlg-size')) && await b.js(`document.activeElement.id`) === 'btn-setup', 'Esc closes the dialog and returns the focus to its button');
  await b.clickOn('#btn-reunfold');
  ok(await isOpen('dlg-reunfold') && await S('s.canUndo') === false, '"Unfold again" says what it does and asks first');
  await b.shot('unfold-again-dialog');
  await b.clickOn('#btn-reunfold-go');
  ok(await S('s.canUndo') === true && !(await isOpen('dlg-reunfold')), 'confirmed, it is one undoable step');

  section('arrange settings');
  // back to the sample as it comes: 100 mm on A4
  await b.clickOn('#btn-setup');
  await pickPaper('#dlg-size', 'a4');
  await b.js(`(() => { const sel = document.querySelector('#dlg-size [data-size="orient"]'); sel.value = 'p'; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await b.js(`document.querySelector('#dlg-size [data-size="aspect"]').click()`);
  await type('#dlg-size [data-size="w"]', '100', 'change');
  await b.clickOn('#btn-size-apply');
  ok(await S('s.paper') === 'a4p' && await S('s.layout.pageCount') === 2 && await S('s.layout.parts.length') === 2, 'in rows the two parts of the sample take two A4 pages');
  const placed = () => S('JSON.stringify(s.pattern.parts.map((q) => [q.x.toFixed(3), q.y.toFixed(3), q.rot.toFixed(4)]))');
  ok(await count('#panel #arrange-tight') === 1 && await count('#panel input[type="range"], .toolbar input, .toolbar [aria-expanded]') === 0, 'the side panel holds the switch "Pack parts closely"; the gap is in its dialog, and the tool bar has no settings');
  await b.clickOn('#arrange-tight');
  ok(await S('s.arrange.tight') === true && await S('s.layout.pageCount') === 1 && await S('s.layout.parts.every((lp) => lp.inside)'), '"Pack parts closely" fits both parts on one page');
  { // the gap is kept: measured here in Node between the real outlines
    const loaded = fromProject(await b.js(`paperCraft.buildExport('project').data`));
    const lay = derive(loaded.geo, loaded.pattern, loaded.paper);
    const least = distanceBetween(lay.parts[0], lay.parts[1]);
    ok(least >= 5 - 1e-6, `the parts are at least the gap apart (${least.toFixed(1)} mm)`);
    ok(loaded.arrange.tight === true && loaded.arrange.gap === 5, 'the project file remembers the arrange settings');
  }
  await b.shot('packed');
  await b.clickOn('[data-dialog="dlg-arrange"]');
  ok(await isOpen('dlg-arrange') && await text('#arrange-gap-text') === '5 mm' && await b.js(`document.getElementById('arrange-reset').disabled`), 'the settings button beside the switch opens the gap between parts: 5 mm, nothing to reset');
  ok(await b.js(`document.getElementById('arrange-gap').labels.length`) === 1 && await text('#arrange-reset') === 'Reset to 5 mm', 'the slider has a name, and the reset button says what it resets to');
  await b.js(`(() => { const r = document.getElementById('arrange-gap'); r.value = 12; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  ok(await S('s.arrange.gap') === 12 && await text('#arrange-gap-text') === '12 mm' && await S('s.layout.pageCount') === 2, 'a gap of 12 mm no longer fits one page: two pages');
  await b.shot('arrange-dialog');
  await b.clickOn('#arrange-reset');
  ok(await S('s.arrange.gap') === 5 && await S('s.arrange.tight') === true && await S('s.layout.pageCount') === 1, 'the reset sets the gap back and leaves the switch as it is');
  await ESC();
  ok(!(await isOpen('dlg-arrange')), 'Esc closes the dialog');
  await b.sleep(900);
  const packed = await placed();
  await b.clickOn('#arrange-tight');
  ok(await S('s.layout.pageCount') === 2, 'switched off, the parts lie in rows again');
  await key('z', 90, 2, 'KeyZ');
  ok(await placed() === packed, 'a change of the settings arranges as one undoable step');
  // a split leaves the cut-off piece clear of everything
  await b.clickOn('[data-tool="edges"]');
  const fold2 = await findEdge('split');
  const at2 = await edgeMid(fold2);
  await b.click(at2[0] + 1, at2[1] + 1);
  {
    const loaded = fromProject(await b.js(`paperCraft.buildExport('project').data`));
    const lay = derive(loaded.geo, loaded.pattern, loaded.paper), piece = lay.parts[lay.parts.length - 1];
    const least = Math.min(...lay.parts.filter((q) => q !== piece).map((q) => distanceBetween(piece, q)));
    ok(lay.parts.length === 3 && least >= 5 - 1e-6 && piece.inside, `after a split the new part lies on a page, clear of every other part, flaps included (${least.toFixed(1)} mm)`);
  }
  await b.shot('after-split');
  await ESC();
  await b.clickOn('#btn-undo');

  section('export');
  await b.clickOn('#btn-export');
  ok(await b.js(`document.getElementById('dlg-export').open`), 'Export opens the dialog');
  await b.shot('export');
  await b.clickOn('input[value="svg"]');
  ok(await text('#download-text') === 'Download SVG', 'the download button follows the choice');
  ok(await S('s.view.edgeIds') === false && !(await hidden('#export-note')) && /Edge numbers are switched off/.test(await text('#export-note')), 'with edge numbers off, the dialog says that the file will not show which edges belong together');
  await b.clickOn('input[value="dxf"]');
  ok(await hidden('#export-note'), 'not for the DXF, which holds lines only');
  await b.clickOn('input[value="svg"]');
  const files = await b.js(`(() => { const out = {}; for (const f of ['pdf', 'dxf', 'svg', 'project']) { const x = paperCraft.buildExport(f); out[f] = { name: x.name, text: typeof x.data === 'string' ? x.data.slice(0, 400) : Array.from(x.data.slice(0, 20), (c) => String.fromCharCode(c)).join('') }; } return out; })()`);
  ok(files.pdf.name === 'Hall with tower.pdf' && files.project.name === 'Hall with tower.papercraft.json', 'file names come from the project name');
  ok(files.pdf.text.startsWith('%PDF-1.4') && /^<\?xml/.test(files.svg.text) && /mm"/.test(files.svg.text) && files.dxf.text.includes('AC1009'), 'PDF, SVG and DXF are built');
  await ESC();
  ok(!(await b.js(`document.getElementById('dlg-export').open`)), 'Esc closes the dialog');
  // leaving the page with unsaved work asks first; downloading the project file settles it
  await b.send('Page.setDownloadBehavior', { behavior: 'deny' });
  ok(await S('s.unsaved') === true && await b.js(`(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`), 'leaving the page with changes asks first');
  await b.clickOn('#btn-export'); await b.clickOn('input[value="project"]'); await b.clickOn('#btn-download');
  ok(await S('s.unsaved') === false && !(await b.js(`(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`)), 'after the project file was downloaded it does not ask any more');
  // a file dropped on the editor must not replace the app
  ok(await b.js(`(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'other.obj')); const e = new DragEvent('drop', { dataTransfer: dt, cancelable: true, bubbles: true }); document.body.dispatchEvent(e); return e.defaultPrevented && paperCraft.state.screen === 'unfold'; })()`), 'a file dropped on the editor is ignored instead of replacing the page');
  ok(await b.js(`document.querySelector('.github').target === '_blank'`), 'the link to the source opens in a new tab');

  section('unfolding preview');
  await b.clickOn('#btn-play');
  await b.sleep(2600);
  const t1 = await S('s.preview.t');
  ok(await S('s.preview.open && s.preview.playing') && t1 > 0.2 && t1 < 0.5, '"Play unfolding" runs');
  ok(!(await hidden('#playbar')) && await hidden('#btn-play') && !(await hidden('#preview-tag')), 'the playback bar replaces the button');
  await b.clickOn('#btn-playpause');
  ok(await S('s.preview.playing') === false, 'pause works');
  await b.clickOn('#btn-playpause'); await b.clickOn('#btn-playpause'); await b.clickOn('#btn-playpause'); // play, pause, play in quick succession
  const tA = await S('s.preview.t');
  await b.sleep(1000);
  const speed = (await S('s.preview.t')) - tA;
  ok(speed > 0.08 && speed < 0.18, 'pressing play repeatedly does not make it run faster');
  await b.clickOn('#btn-playpause');
  await b.js(`(() => { const r = document.getElementById('play-range'); r.value = 55; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await b.sleep(250);
  ok(await count('#labels-3d .tag') === await S('s.layout.parts.length') && await count('#labels-3d .dim') === 0, 'part names are shown while the model unfolds; dimensions are not');
  await b.shot('preview-with-names');
  const pp2 = await partPoint(0);
  await b.click(pp2[0], pp2[1]);
  ok(await S('s.selection') !== null, 'the 2D pane stays usable during the preview');
  await b.clickOn('#btn-close-preview');
  ok(await S('!s.preview.open') && await hidden('#playbar') && !(await hidden('#btn-play')), 'the X closes the preview');

  section('new model');
  await b.clickOn('#btn-new');
  ok(await b.js(`document.getElementById('dlg-new').open`), '"New model" asks before leaving the editor');
  await b.shot('new-model-dialog');
  await b.clickOn('#btn-fresh');
  ok(await S('s.screen') === 'import' && !(await hidden('#dropzone')) && await hidden('#name-block'), 'confirmed, it returns to the empty Import screen');

  section('files');
  await give('My box.obj', 'o Box\nv 0 0 0\nv 20 0 0\nv 20 10 0\nv 0 10 0\nv 0 0 30\nv 20 0 30\nv 20 10 30\nv 0 10 30\nf 1 2 3 4\nf 5 8 7 6\nf 1 5 6 2\nf 2 6 7 3\nf 3 7 8 4\nf 4 8 5 1\n');
  ok(await S('s.mesh && s.mesh.faceCount') === 12 && await S('s.name') === 'My box', 'an OBJ file loads; the project name comes from the file name');
  ok(await b.js(`document.getElementById('header-name').value === 'My box' && document.getElementById('import-name').value === 'My box'`), 'the name shows in the row and in the header');
  const fields = () => b.js(`[...document.querySelectorAll('#import-loaded [data-size]')].slice(0, 3).map((e) => e.value).join()`);
  ok(await fields() === '33.3,66.7,100', 'the longest side is pre-filled with 100 mm');
  await type('#import-loaded [data-size="h"]', '50', 'input');
  ok(Math.abs(await S('s.geo.size[1]') - 50) < 1e-9, 'on the Import screen the model follows the entry at once');
  await b.js(`document.querySelector('#import-loaded [data-size="aspect"]').click()`);
  await type('#import-loaded [data-size="w"]', '50', 'change');
  ok(await fields() === '50,50,150' && await b.js(`document.querySelector('#import-loaded [data-size="scale"]').disabled`), 'with "Keep proportions" off the sizes are independent and the scale field is off');
  await b.shot('import-box');
  await type('#import-name', 'Renamed', 'input');
  ok(await b.js(`document.getElementById('header-name').value`) === 'Renamed', 'renaming in the row updates the header');
  await b.clickOn('#btn-unfold');
  await b.sleep(500);
  ok(await S('s.screen') === 'unfold' && await S('s.pattern.parts.length') >= 1, '"Unfold model" opens the editor');
  ok(await b.js(`document.activeElement.id`) === 'title-unfold', 'the focus moves to the new screen');
  const project = await b.js(`paperCraft.buildExport('project').data`);
  await startFresh();
  await give('whatever.json', project);
  ok(await S('s.screen') === 'unfold' && await S('s.name') === 'Renamed' && await S('s.mesh.faceCount') === 12, 'a project file opens straight in the editor');
  await startFresh();
  await give('broken.obj', 'this is not a model');
  ok(!(await hidden('#import-error')) && await text('#import-error') === 'This file has no faces. Export the model as a mesh and try again.', 'a broken file shows a message');
  await give('model.3ds', 'xx');
  ok(/not supported/.test(await text('#import-error')), 'an unknown file type shows a message');
  await b.clickOn('#btn-sample');
  await give('broken.obj', 'v 1 2 x\n');
  ok(await S('s.name') === 'Hall with tower' && /not a number/.test(await text('#import-error')), 'a file that fails leaves the loaded model in place');
  await b.clickOn('#btn-new');
  ok(await S('s.mesh') === null && !(await b.js(`document.getElementById('dlg-new').open`)), '"New model" on the Import screen returns to empty without asking');

  section('larger models');
  await give('ball.obj', sphere(24, 40));
  ok(await S('s.mesh.faceCount') > 1500, 'a sphere of 1 800 triangles loads');
  const t0 = Date.now();
  await b.clickOn('#btn-unfold');
  for (let i = 0; i < 200 && (await S('s.screen')) !== 'unfold'; i++) await b.sleep(50);
  ok(Date.now() - t0 < 5000, `it unfolds within seconds (${Date.now() - t0} ms)`);
  const speeds = await b.js(`(async () => { const U = await import('./js/unfold.js'); const s = paperCraft.state; const t = performance.now(); for (let i = 0; i < 3; i++) U.derive(s.geo, s.pattern, s.paper); return (performance.now() - t) / 3; })()`);
  ok(speeds < 500, `an edit stays responsive (layout in ${Math.round(speeds)} ms)`);
  await b.shot('sphere');
  await startFresh();
  await give('cube.obj', CUBE);
  await type('#import-loaded [data-size="h"]', '80', 'change');
  await b.clickOn('#btn-unfold');
  await b.sleep(500);
  ok(await S('s.pattern.parts.length') === 2, 'an 80 mm cube does not fit A4 in one part: two parts');
  await b.clickOn('[data-tool="edges"]');
  const open = await findEdge('join');
  m = await edgeMid(open);
  await b.move(m[0], m[1]);
  await b.sleep(100);
  ok(await count('#pattern .over .edge-arrow') === 1, 'hovering an open edge shows an arrow to the edge it will be glued to');
  await b.shot('join-arrow');
  const keep = await S(`s.layout.parts[s.layout.facePart[s.geo.mesh.edgeF0[${open}]]].id`);
  const keptAt = await S(`(() => { const q = s.pattern.parts.find((x) => x.id === ${keep}); return [q.x, q.y, q.rot]; })()`);
  await b.click(m[0], m[1]);
  const now = await S('(() => { const q = s.pattern.parts[0]; return [q.id, q.x, q.y, q.rot]; })()');
  ok(await S('s.pattern.parts.length') === 1 && now[0] === keep && Math.abs(now[1] - keptAt[0]) < 1e-9, 'a click joins the two parts; the part under the pointer stays where it is');
  ok(!(await hidden('#foot-warn')) && (await text('#foot-warn')).startsWith('1 part reaches beyond its page. Arrange again'), 'a part that no longer fits its page is reported in the side panel, with what to do');
  await b.clickOn('#btn-export');
  ok(await b.js(`document.querySelector('input[name="fmt"]:checked').value`) === 'project' && await hidden('#export-warn'), 'the export dialog says nothing of it for the project file, which holds the pattern as it is');
  await b.clickOn('input[value="pdf"]');
  ok(!(await hidden('#export-warn')) && /The PDF leaves out/.test(await text('#export-warn')), 'but it does for the PDF, which shows only what lies on a page');
  await ESC();
  await startFresh();
  await give('Pyramid.stl', Buffer.from(tetraBinarySTL()).toString('base64'), true);
  ok(await S('s.mesh && s.mesh.faceCount') === 4 && await S('s.name') === 'Pyramid', 'a binary STL loads');

  section('smaller windows');
  await b.clickOn('#btn-unfold');
  await b.sleep(400);
  const fits = () => b.js('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight');
  const box = async (selector) => { const [x, y, w, h] = await b.at(selector); return { left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2, w, h }; };
  const shown = (selector) => b.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden'; })()`);
  for (const [width, height] of [[1280, 720], [1119, 800], [900, 700], [768, 1024], [700, 900], [390, 844], [320, 568], [844, 390]]) {
    await b.device({ width, height });
    ok(await fits(), `the editor fills a window of ${width} × ${height} px and scrolls in neither direction`);
  }
  await b.device({ width: 1280, height: 720 });
  ok(await shown('#panel') && (await box('.toolbar')).h < 60 && await shown('.tool--later'), 'at 1280 px the side panel stands beside the panes, and the whole tool bar fits in one row');
  await b.device({ width: 900, height: 700 });
  ok((await box('.toolbar')).h < 60 && !(await shown('.tool--later')), 'in a narrower pane the bar stays one row by leaving out the tools that do nothing yet');
  await b.device({ width: 1100, height: 800 });
  ok(!(await shown('#panel')) && await shown('#btn-show-panel'), 'below 1120 px the side panel starts closed');
  await b.clickOn('#btn-show-panel');
  const over = await box('#panel'), pane2d = await box('.pane--2d');
  ok(await shown('#panel') && over.left < pane2d.right - 100, 'opened, it lies over the pattern pane instead of pushing it aside');
  await ESC();
  ok(!(await shown('#panel')), 'Esc closes it');
  await b.clickOn('#btn-show-panel');
  await b.click(pane2d.left + 60, pane2d.top + 200);
  ok(!(await shown('#panel')), 'so does a press beside it');
  await b.device({ width: 768, height: 1024 });
  const top3d = await box('.pane--3d'), top2d = await box('.pane--2d');
  ok(top3d.bottom <= top2d.top + 1 && top2d.h > top3d.h && (await box('#btn-export')).w === 44, 'on an upright tablet the model lies above the pattern, and the buttons of the header show icons');
  ok(await b.js(`document.getElementById('btn-export').textContent.trim()`) === 'Export', 'their labels are still there for screen readers');
  await b.shot('tablet');

  // the pattern follows the window until the user has zoomed or panned
  await b.device({ width: 1440, height: 880 });
  await b.clickOn('#btn-zoom');
  const fitted = await zoom();
  await b.device({ width: 1200, height: 700 });
  ok(await zoom() < fitted, 'the pattern is fitted again when the window gets smaller');
  await b.device({ width: 1440, height: 880 });
  ok(Math.abs(await zoom() - fitted) < 1e-6, 'and when it grows back');
  const [sx, sy] = await b.at('#pattern');
  await b.wheel(sx, sy, -200);
  const own = await zoom();
  await b.device({ width: 1200, height: 700 });
  ok(Math.abs(await zoom() - own) < 1e-6, 'after the user has zoomed, the view is left alone');
  await b.device({ width: 1440, height: 880 });
  await b.clickOn('#btn-zoom');

  section('dialogs and colours');
  await b.clickOn('#btn-setup');
  await type('#dlg-size [data-size="h"]', 'abc', 'input');
  ok(await b.js(`getComputedStyle(document.querySelector('#dlg-size [data-size="error"]')).color`) === await b.js(`(() => { const e = document.createElement('i'); e.style.color = 'var(--c-error)'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; })()`), 'an error inside a dialog is shown in the error colour');
  const [fx, fy] = await b.at('#dlg-size [data-size="w"]');
  await b.move(fx, fy);
  await b.press(fx, fy);
  await b.move(8, 8);
  await b.release(8, 8);
  await b.sleep(150);
  ok(await b.js(`document.getElementById('dlg-size').open`), 'a drag that starts in a field and ends beside the dialog does not close it');
  await b.click(8, 8);
  ok(!(await b.js(`document.getElementById('dlg-size').open`)), 'a click beside the dialog does');
  const tokens = await b.js(`(() => { const c = getComputedStyle(document.documentElement); return ['--c-border', '--c-pane', '--c-surface', '--c-flap', '--c-tint'].map((n) => c.getPropertyValue(n).trim()); })()`);
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b2) => { const [hi, lo] = [lum(a), lum(b2)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  ok(tokens.slice(1).every((surface) => ratio(tokens[0], surface) >= 3), 'the edge of a control has a contrast of 3:1 or more on every surface it sits on');

  section('hover text and keys');
  const tipShown = () => b.js(`(() => { const t = document.getElementById('tip'); return t.hidden ? '' : t.textContent; })()`);
  const rest = async (selector) => { const [x, y] = await b.at(selector); await b.move(x - 3, y); await b.move(x, y); await b.sleep(650); return tipShown(); };
  ok(await rest('#btn-undo') === 'Undo (Ctrl+Z)', 'resting the mouse on a tool shows its name and its key');
  ok(await rest('#btn-arrange') === 'Arrange all parts again' && /zoom to fit \(0\)$/.test(await rest('#btn-zoom')), 'the names say what the button does');
  const about = await rest('label:has(#arrange-tight)'), tipAt = await box('#tip');
  ok(/free space/.test(about) && tipAt.left >= 0 && tipAt.right <= 1440 && tipAt.top >= 0 && tipAt.bottom <= 880, 'a switch of the side panel explains itself on hover, inside the window');
  ok((await b.js(`document.getElementById('arrange-tight').getAttribute('aria-description')`)) === about && await count('[title]') === 0, 'screen readers get the same words as its description; no control has a second, native hover text');
  ok(/roof/.test(await rest('.legend > span:nth-child(2)')), 'the legend says which way a mountain fold goes');
  await b.move(700, 300);
  await b.sleep(100);
  ok(await tipShown() === '', 'the text goes when the mouse leaves');
  await b.js('document.activeElement.blur()');
  let focusTip = '';
  for (let i = 0; i < 15 && !focusTip; i++) { await key('Tab', 9); focusTip = await tipShown(); } // on to the next control that has something to say
  const focusOn = () => b.js(`document.activeElement.id + '|' + document.activeElement.className + '|' + (document.activeElement.dataset.view || '')`);
  const focusedThen = await focusOn(), selectedThen = await S('s.selection');
  ok(focusTip !== '', `keyboard focus shows the text as well (${focusTip.slice(0, 40)})`);
  await ESC();
  ok(await tipShown() === '' && await S('s.selection') === selectedThen && await focusOn() === focusedThen, 'Esc hides it and does nothing else');
  await b.js('document.activeElement.blur()');
  const zKeys = await zoom();
  await key('=', 187, 0, 'Equal');
  ok(await zoom() > zKeys, 'plus zooms the pattern while the focus is on nothing in particular');
  await key('0', 48, 0, 'Digit0');
  ok(Math.abs(await zoom() - zKeys) < 1e-6, 'and 0 fits it again, as the hover text of the zoom button says');

  section('phone, by touch');
  await b.device({ width: 390, height: 844, touch: true });
  await b.open('about:blank', 200);
  await b.open(site.url + '#sample', 1500);
  ok(await b.js(`matchMedia('(pointer: coarse)').matches`) && await fits(), 'the editor opens on a phone and fills the screen without scrolling');
  const stage = await box('#pattern');
  ok(stage.h > 844 * 0.6 && !(await shown('#canvas-3d')) && !(await shown('#panel')), 'the pattern has most of the screen: the model is one tap away, the side panel closed');
  ok((await box('.toolbar')).h < 60 && (await box('.header')).h < 110, 'the tool bar is one row and the header two');
  await b.shot('phone');
  const places = () => S('s.pattern.parts.map((q) => [q.x, q.y, q.rot])');
  const phoneStart = JSON.stringify(await places()), page0 = await box('#pattern .pg'), z0 = await zoom();
  await b.pinch(stage.left + stage.w / 2, stage.top + 420, 80, 240);
  ok(await zoom() > z0 * 2.5 && JSON.stringify(await places()) === phoneStart && await S('s.selection') === null, 'two fingers moving apart zoom in, and move or select nothing');
  await b.tapOn('#btn-zoom');
  ok(Math.abs(await zoom() - z0) < 1e-6, 'the zoom button fits the page again');
  p0 = await partPoint(0);
  await b.pinch(p0[0] + 60, p0[1], 80, 200, { firstAt: p0 });
  ok(JSON.stringify(await places()) === phoneStart && await S('s.canUndo') === false, 'a pinch whose first finger lands on a part does not move the part');
  await b.tapOn('#btn-zoom');
  p0 = await partPoint(0);
  await b.swipe(p0[0], p0[1], p0[0] + 40, p0[1] + 60);
  ok(JSON.stringify(await places()) === phoneStart && await S('s.selection') === null && Math.abs((await box('#pattern .pg')).left - page0.left) > 20, 'dragging a part that is not selected moves the view, not the part');
  await b.tapOn('#btn-zoom');
  ok(Math.abs((await box('#pattern .pg')).left - page0.left) < 1, 'the tap that follows a drag is not lost');
  p0 = await partPoint(0);
  await b.tap(p0[0] + 4, p0[1] + 5);
  ok(await S('s.selection') === (await part(0)).id, 'a tap on a part selects it');
  await b.swipe(p0[0], p0[1], p0[0] + 30, p0[1] + 40);
  ok(JSON.stringify(await places()) !== phoneStart && await S('s.canUndo') === true, 'dragging the selected part moves it');
  await b.tapOn('#btn-undo');
  ok(JSON.stringify(await places()) === phoneStart, 'and Undo is a button within reach');
  ok(await b.js(`getComputedStyle(document.querySelector('#pattern .widget__handle-hit')).pointerEvents`) === 'all' && await b.js(`getComputedStyle(document.querySelector('#pattern .widget__ring-hit')).strokeWidth`) === '36px', 'for a finger the handles of the selected part take a press over a wider band');
  await b.tap(stage.left + 30, stage.bottom - 140);
  ok(await S('s.selection') === null, 'a tap on empty space clears the selection');

  await b.tapOn('[data-tool="edges"]');
  const fold3 = await findEdge('split'), at3 = await edgeMid(fold3), parts3 = await S('s.layout.parts.length');
  await b.tap(at3[0] + 6, at3[1] + 6);
  ok(await S('s.layout.parts.length') === parts3 && await shown('#labels-2d .edge-confirm') && await text('#labels-2d .edge-confirm') === 'Split part here', 'Edges tool: a first tap near a fold changes nothing; it marks the fold and offers a button');
  const offer = await box('#labels-2d .edge-confirm');
  ok(offer.h >= 44 && offer.left >= 0 && offer.right <= 390, 'the button is a full-size target inside the screen');
  await b.shot('phone-edges');
  await b.tap(stage.left + 30, stage.bottom - 140);
  ok(!(await shown('#labels-2d .edge-confirm')), 'a tap elsewhere takes the offer back');
  await b.tap(at3[0] + 6, at3[1] + 6);
  await b.tapOn('#labels-2d .edge-confirm');
  ok(await S('s.layout.parts.length') === parts3 + 1 && !(await shown('#labels-2d .edge-confirm')), 'pressing the button splits the part');
  await b.tapOn('#btn-undo');
  await b.tapOn('[data-tool="select"]');

  const zb = await zoom();
  await b.tapOn('#btn-zoom-in');
  ok(await zoom() > zb, 'a plus button zooms in, for those who cannot pinch');
  await b.tapOn('#btn-zoom');
  await b.tapOn('#btn-show-panel');
  const sheet = await box('#panel');
  ok(await shown('#panel') && sheet.bottom >= 843 && sheet.top > 300, 'the side panel comes up from the bottom edge and leaves the pattern in view above it');
  await b.shot('phone-panel');
  ok(await tipShown() === '', 'a finger gets no hover text');
  await b.js(`document.querySelector('.panel__scroll').scrollTop = 999`); // the settings of the flat folds are further down the sheet
  await b.tapOn('[data-dialog="dlg-flat"]');
  ok(await b.js(`document.getElementById('dlg-flat').open`) && (await box('#dlg-flat')).bottom >= 843 && await b.js(`document.activeElement.id`) !== 'threshold', 'a settings button opens its dialog as a sheet; the keyboard stays away until the field is tapped');
  await b.shot('phone-setting');
  await b.tapOn('#dlg-flat .modal__foot .btn');
  ok(await shown('#panel'), 'closing the dialog leaves the side panel open');
  await b.tap(195, 200);
  ok(!(await shown('#panel')), 'a tap beside it closes it');

  await b.tapOn('label:has(#view-3d)');
  ok(await shown('#canvas-3d') && !(await shown('#pattern')), 'the switch in the header shows the model instead of the pattern');
  const model = await box('#canvas-3d'), dimAt = () => b.js(`document.querySelector('#labels-3d .dim').style.transform`);
  const dim0 = await dimAt();
  await b.pinch(model.left + model.w / 2, model.top + model.h / 2, 80, 220);
  ok(await dimAt() !== dim0, 'two fingers zoom the model');
  await b.tap(model.left + model.w / 2 - 30, model.top + model.h / 2 + 40);
  ok(await S('s.selection') !== null, 'a tap on the model selects a part');
  await b.shot('phone-3d');
  await b.tapOn('label:has(#view-2d)');
  await b.tapOn('#btn-setup');
  const apply = await box('#btn-size-apply'), dlg = await box('#dlg-size');
  ok(dlg.bottom >= 843 && dlg.w === 390 && apply.bottom <= 844 && apply.top > 700, 'a dialog comes up from the bottom edge as a sheet, with its buttons in view');
  await b.shot('phone-dialog');
  await b.tapOn('#dlg-size [data-close-dialog]');
  await b.device({ width: 1440, height: 880 });
} catch (err) {
  failed++;
  console.log('ERROR', err.stack || err.message);
  await b.shot('error');
}

// a font server that cannot be reached is not a fault of the app: it then uses the system font
const problems = b.problems.filter((p) => !/favicon|fonts\.(googleapis|gstatic)\.com/.test(p));
console.log('\nbrowser console:', problems.length ? '\n  ' + problems.join('\n  ') : 'clean');
if (problems.length) failed++;
console.log(failed ? `\n${failed} problem(s); ${passed} checks passed` : `\nall ${passed} checks passed`);
await b.close();
site.close();
process.exit(failed ? 1 : 0);
