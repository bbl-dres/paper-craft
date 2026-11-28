// The 2D pane: pages and parts as one SVG. Pan and zoom, select, move, rotate, and the Edges tool.
// Everything inside the "sheet" group is in millimetres; the overlay above it is in screen pixels.

import { state, on, select, movePart, join, split, selectedPart } from './state.js';
import { drawing, partLabel, partLabels, sheetSize, pageOrigin, pageNumberAt, placedBox, pickEdge, edgeAction, edgeOnSheet, foldHidden, PAGE_NUMBER_SIZE } from './unfold.js';
import { GESTURE, partColour } from './view3d.js';

const PX_PER_MM = 96 / 25.4;   // zoom 100 % = true size on a 96 dpi screen
const ZOOM = { min: 0.1, max: 60 };            // screen pixels per millimetre
const STEP = Math.PI / 4;      // rotation snaps to 45°
const CATCH = (7 * Math.PI) / 180;             // a finger turns freely, but within 7° of a step it catches
// Measures of what is drawn over the pattern, in screen pixels. Colours and line widths are in styles.css.
const RING = 40;               // radius of the transform widget
const HANDLE = 6.5;            // radius of its rotate handle
const HANDLE_HIT = 22;         // radius within which a press takes the handle (styles.css enlarges nothing else for it)
const FOCUS_GAP = 3;           // between a part and its focus ring: with the ring's own width the same 2 px gap as on every control
const KEY_PAN = 60;            // how far an arrow key moves the view
const INFO_REACH = 5;          // around a cut edge within which the Select tool shows what it belongs to
const EDGE_REACH = { mouse: 7, pen: 10, touch: 20 }; // around a line within which the Edges tool finds it
const FIT_PAD = { side: 24, top: 16, caption: 32 };    // room left around the pages when the pattern is fitted to the pane
const NARROW_PANE = 520;       // below this width the pane shows one page at a time when fitted

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => +v.toFixed(3);

/**
 * @param {SVGSVGElement} svg
 * @param {HTMLElement} labels  an element on top of the SVG for text labels
 * @param {{ onZoom?: (percent: number) => void }} options
 * @returns {{ fit(): void, zoomBy(factor: number): void }}
 */
export function createView2D(svg, labels, { onZoom } = {}) {
  svg.innerHTML = '<g class="sheet"><g class="pages"></g><g class="parts"></g></g><g class="over"></g>';
  const sheet = svg.querySelector('.sheet'), pagesG = svg.querySelector('.pages'), partsG = svg.querySelector('.parts'), over = svg.querySelector('.over');
  const tagSel = document.createElement('span'), tagHint = document.createElement('span'), confirm = document.createElement('button');
  tagSel.className = 'tag tag--select';
  tagHint.className = 'tag tag--dark';
  confirm.className = 'btn btn--dark edge-confirm'; // for touch: does what the Edges tool shows
  confirm.type = 'button';
  confirm.hidden = true;
  labels.append(tagSel, tagHint, confirm);

  const vp = { x: 0, y: 0, z: 2 }; // sheet → screen: screen = sheet × z + (x, y)
  let live = null;                 // placement of the part being dragged, before it is written to the store
  let hover = null;                // edge under the pointer
  let gesture = null;              // the drag in progress; one at a time
  let lastPointer = null;          // where the pointer was last seen over the pane, in pixels
  let focusId = null;              // part that has the keyboard focus
  let wantFit = true;              // fit as soon as there is something to fit and room to fit it in
  let follow = true;               // fit again when the pane changes size: until the user pans or zooms
  let kind = 'mouse';              // the kind of pointer seen last: mouse, pen or touch
  let armed = null;                // touch only: the edge that a first tap has shown and a second will act on

  const toScreen = (x, y) => [x * vp.z + vp.x, y * vp.z + vp.y];
  const toSheet = (x, y) => [(x - vp.x) / vp.z, (y - vp.y) / vp.z];
  const pointer = (ev) => { const r = svg.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };

  // ---- drawing ----

  function applyView() {
    sheet.setAttribute('transform', `translate(${n(vp.x)} ${n(vp.y)}) scale(${vp.z})`);
    svg.style.setProperty('--px', String(1 / vp.z));
    renderOverlay();
    if (onZoom) onZoom(Math.round((vp.z / PX_PER_MM) * 100));
  }

  const legendGuide = document.getElementById('legend-guide');
  let guides = false; // does the pattern, as drawn, hold a guide line?

  function renderPattern() {
    const { layout, view } = state;
    if (gesture && gesture.kind !== 'pan' && gesture.kind !== 'pinch') endGesture(null, true); // the pattern changed under a drag (undo, for example): let go
    live = null;
    if (!layout) { pagesG.innerHTML = ''; partsG.innerHTML = ''; hover = null; renderOverlay(); return; }
    // the parts are drawn anew, so remember which one had the keyboard focus
    const focused = partsG.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const paper = layout.paper, at = pageNumberAt(paper);
    let pages = '';
    for (let i = 0; i < layout.pageCount; i++) {
      const [x, y] = pageOrigin(i, paper);
      pages += `<rect class="pg" x="${x}" y="${y}" width="${paper.w}" height="${paper.h}"/>`;
      pages += `<text class="pg-caption" x="${x}" y="${y + paper.h}" dy="1.6em">Page ${i + 1}</text>`;
      if (view.pageNumbers) pages += `<text class="pg-number" x="${x + at[0]}" y="${y + at[1]}" font-size="${PAGE_NUMBER_SIZE}" dominant-baseline="central">Page ${i + 1} of ${layout.pageCount}</text>`;
    }
    pagesG.innerHTML = pages;
    guides = false;
    partsG.innerHTML = layout.parts.map(partMarkup).join('');
    if (legendGuide) legendGuide.hidden = !guides; // the legend names the guide line only while the pattern has one
    if (focused !== null) {
      const el = partsG.querySelector(`.part[data-id="${focused}"]`);
      if (el) el.focus({ preventScroll: true });
    }
    findHover(lastPointer); // the edge under the pointer may be another one now
    if (wantFit) fit();
  }

  function partMarkup(lp) {
    const { geo, pattern, layout, view } = state;
    const d = drawing(geo, pattern, layout, lp, view), part = lp.part, deg = n((part.rot * 180) / Math.PI);
    if (d.guide.length) guides = true;
    let faces = '';
    for (let i = 0; i < d.faces.length; i += 6) faces += `M${n(d.faces[i])} ${n(d.faces[i + 1])}L${n(d.faces[i + 2])} ${n(d.faces[i + 3])}L${n(d.faces[i + 4])} ${n(d.faces[i + 5])}Z`;
    const segs = (a) => { let s = ''; for (let i = 0; i < a.length; i += 4) s += `M${n(a[i])} ${n(a[i + 1])}L${n(a[i + 2])} ${n(a[i + 3])}`; return s; };
    const flaps = d.flaps.map((p) => `M${n(p[0])} ${n(p[1])}L${n(p[2])} ${n(p[3])}L${n(p[4])} ${n(p[5])}L${n(p[6])} ${n(p[7])}Z`).join('');
    // text stays upright however the part is turned
    let texts = '';
    for (const t of d.texts) texts += `<text class="pt-${t.kind}" font-size="${t.size}" dominant-baseline="central" transform="translate(${n(t.x)} ${n(t.y)}) rotate(${-deg})">${esc(t.text)}</text>`;
    if (view.partNames && lp.labelAt) { // letter and name turn about the label spot together
      texts += `<g transform="translate(${n(lp.labelAt[0])} ${n(lp.labelAt[1])}) rotate(${-deg})">`;
      for (const t of partLabels(lp)) texts += `<text class="pt-${t.kind}" font-size="${n(t.size)}" y="${n(t.y - lp.labelAt[1])}" dominant-baseline="central">${esc(t.text)}</text>`;
      texts += '</g>';
    }
    const label = `Part ${part.letter}${part.name ? ', ' + part.name : ''}, page ${lp.page + 1}`;
    // with a colour per part the faces carry that colour, the same as on the model; else they are paper
    const face = view.colors ? `class="pt-tint" fill="rgb(${partColour(part.id).map((c) => Math.round(c * 255)).join(',')})"` : 'class="pt-face"';
    return `<g class="part" data-id="${part.id}" tabindex="0" role="button" aria-pressed="${part.id === state.selection}" aria-label="${esc(label)}" transform="translate(${n(part.x)} ${n(part.y)}) rotate(${deg})">`
      + `<path class="pt-flap" d="${flaps}"/><path ${face} d="${faces}"/><path class="pt-guide" d="${segs(d.guide)}"/><path class="pt-mountain" d="${segs(d.mountain)}"/><path class="pt-valley" d="${segs(d.valley)}"/><path class="pt-cut" d="${segs(d.cut)}"/>${texts}</g>`;
  }

  /** Selection box, focus box, transform widget and edge highlight. Drawn in screen pixels so they keep their size. */
  function renderOverlay() {
    let html = '';
    const boxOf = (lp) => {
      const at = live && live.id === lp.id ? live : lp.part;
      const b = placedBox(lp.pts, at.x, at.y, at.rot);
      return [...toScreen(b[0], b[1]), ...toScreen(b[2], b[3])];
    };
    const lp = selectedPart();
    tagSel.hidden = !lp;
    if (lp) {
      const [x0, y0, x1, y1] = boxOf(lp);
      html += `<rect class="sel-box" x="${n(x0)}" y="${n(y0)}" width="${n(x1 - x0)}" height="${n(y1 - y0)}"/>`;
      tagSel.textContent = partLabel(lp.part);
      tagSel.style.transform = `translate(${n(x0)}px, ${n(y1 + 6)}px)`;
      if (state.tool === 'select') html += widgetMarkup((x0 + x1) / 2, (y0 + y1) / 2, live && live.turn ? live.turn : 0);
    }
    const focus = focusId !== null && state.layout ? state.layout.byId.get(focusId) : null;
    if (focus) { // the focus ring of a part: SVG groups get none of their own that can be relied on
      const [x0, y0, x1, y1] = boxOf(focus);
      const box = `x="${n(x0 - FOCUS_GAP)}" y="${n(y0 - FOCUS_GAP)}" width="${n(x1 - x0 + 2 * FOCUS_GAP)}" height="${n(y1 - y0 + 2 * FOCUS_GAP)}"`;
      html += `<rect class="focus-box focus-box--halo" ${box}/><rect class="focus-box" ${box}/>`;
    }
    tagHint.hidden = confirm.hidden = true;
    if (hover && !gesture) {
      const { geo, layout } = state, mesh = geo.mesh;
      const line = (seg, off) => {
        const [ax, ay] = toScreen(seg[0], seg[1]), [bx, by] = toScreen(seg[2], seg[3]);
        html += `<line class="edge-hi${off ? ' edge-hi--off' : hover.action === 'info' ? ' edge-hi--info' : ''}" x1="${n(ax)}" y1="${n(ay)}" x2="${n(bx)}" y2="${n(by)}"/>`;
        return [(ax + bx) / 2, (ay + by) / 2];
      };
      const off = hover.action === null;
      const here = line(edgeOnSheet(geo, layout, hover.f, hover.e), off);
      if (hover.action !== 'split') { // a cut edge: show the edge it belongs to, and an arrow to it
        const g = mesh.edgeF0[hover.e] === hover.f ? mesh.edgeF1[hover.e] : mesh.edgeF0[hover.e];
        const there = line(edgeOnSheet(geo, layout, g, hover.e), off);
        const dx = there[0] - here[0], dy = there[1] - here[1], len = Math.hypot(dx, dy);
        if (len > 14 && !off) {
          const ux = dx / len, uy = dy / len;
          const tip = [there[0] - ux * 4, there[1] - uy * 4];
          const path = `M${n(here[0])} ${n(here[1])}L${n(tip[0])} ${n(tip[1])}M${n(tip[0] - ux * 9 - uy * 5)} ${n(tip[1] - uy * 9 + ux * 5)}L${n(tip[0])} ${n(tip[1])}L${n(tip[0] - ux * 9 + uy * 5)} ${n(tip[1] - uy * 9 - ux * 5)}`;
          html += `<path class="edge-arrow-halo" d="${path}"/><path class="edge-arrow" d="${path}"/>`;
        }
      }
      if (state.tool === 'edges') {
        // a mouse or pen gets a note beside it; a finger gets a button, above where it tapped so that the hand does not cover it
        const touch = kind === 'touch', el = touch && armed ? confirm : tagHint;
        el.hidden = false;
        el.textContent = touch && armed ? (hover.action === 'join' ? 'Join parts here' : 'Split part here')
          : hover.action === 'join' ? 'Click to join the parts here' : hover.action === 'split' ? 'Click to split the part here' : 'Cannot join: both edges are on the same part';
        const w = el.offsetWidth, h = el.offsetHeight, room = svg.clientWidth;
        const x = touch ? hover.at[0] - w / 2 : hover.at[0] + 14;
        const y = touch ? (hover.at[1] - h - 28 > 8 ? hover.at[1] - h - 28 : hover.at[1] + 28) : hover.at[1] + 18;
        el.style.transform = `translate(${n(Math.max(8, Math.min(x, room - w - 8)))}px, ${n(y)}px)`;
      }
    }
    over.innerHTML = html;
  }

  function widgetMarkup(cx, cy, turn) {
    let ticks = '';
    for (let i = 0; i < 8; i++) {
      const c = Math.cos(i * STEP), s = Math.sin(i * STEP);
      ticks += `M${n(c * RING)} ${n(s * RING)}L${n(c * (RING + 7))} ${n(s * (RING + 7))}`;
    }
    const arrows = 'M0 0H30M30 0l-7 -5M30 0l-7 5M0 0V-30M0 -30l-5 7M0 -30l5 7';
    const ha = -STEP + turn; // the handle sits top right and travels with the rotation
    return `<g class="widget" transform="translate(${n(cx)} ${n(cy)})">`
      + `<circle class="widget__halo" r="${RING}"/><path class="widget__halo" d="${ticks}${arrows}"/>`
      + `<circle class="widget__line" r="${RING}"/><path class="widget__line" d="${ticks}${arrows}"/>`
      + '<rect class="widget__centre" x="-5" y="-5" width="10" height="10"/>'
      + '<text x="14" y="16">X</text><text x="8" y="-14">Y</text>'
      + `<circle class="widget__ring-hit" r="${RING}" data-drag="rotate"/>`
      + '<line class="widget__axis-hit widget__axis-hit--x" x1="9" y1="0" x2="34" y2="0" data-drag="x"/>'
      + '<line class="widget__axis-hit widget__axis-hit--y" x1="0" y1="-9" x2="0" y2="-34" data-drag="y"/>'
      + `<circle class="widget__handle-hit" cx="${n(Math.cos(ha) * RING)}" cy="${n(Math.sin(ha) * RING)}" r="${HANDLE_HIT}" data-drag="rotate"/>`
      + `<circle class="widget__handle" cx="${n(Math.cos(ha) * RING)}" cy="${n(Math.sin(ha) * RING)}" r="${HANDLE}" data-drag="rotate"/></g>`;
  }

  /** Show the dragged part at its temporary place without touching the store. */
  function showLive() {
    const el = partsG.querySelector(`.part[data-id="${live.id}"]`);
    // labels were turned back by the old angle; while dragging they simply turn with the part
    if (el) el.setAttribute('transform', `translate(${n(live.x)} ${n(live.y)}) rotate(${n((live.rot * 180) / Math.PI)})`);
    renderOverlay();
  }

  // ---- zoom and pan ----

  /**
   * Show the pattern as a whole: all pages, or in a narrow pane the page of the selected part (else the first),
   * because all pages side by side would be too small to work on there.
   * From now on the view keeps fitting when the pane changes size, until the user pans or zooms.
   */
  function fit() {
    const w = svg.clientWidth, h = svg.clientHeight;
    follow = true;
    if (!state.layout || !w || !h) { wantFit = true; return; }
    wantFit = false;
    const layout = state.layout, paper = layout.paper, one = w < NARROW_PANE && layout.pageCount > 1;
    const lp = selectedPart();
    const [fw, fh] = one ? [paper.w, paper.h] : sheetSize(layout);
    const [ox, oy] = one ? pageOrigin(lp ? lp.page : 0, paper) : [0, 0];
    // room below for the page caption and for the tool bar, however high that is
    const bar = svg.parentElement.querySelector('.toolbar');
    const padBottom = (bar ? svg.getBoundingClientRect().bottom - bar.getBoundingClientRect().top : 0) + FIT_PAD.caption;
    vp.z = Math.max(ZOOM.min, Math.min((w - 2 * FIT_PAD.side) / fw, (h - FIT_PAD.top - padBottom) / fh));
    vp.x = (w - fw * vp.z) / 2 - ox * vp.z;
    vp.y = FIT_PAD.top + Math.max(0, (h - FIT_PAD.top - padBottom - fh * vp.z) / 2) - oy * vp.z;
    applyView();
  }

  /** Zoom by `factor`, keeping the pixel (px, py) of the pane where it is. */
  function zoomAt(px, py, factor) {
    const z = Math.max(ZOOM.min, Math.min(ZOOM.max, vp.z * factor));
    vp.x = px - (px - vp.x) * (z / vp.z);
    vp.y = py - (py - vp.y) * (z / vp.z);
    vp.z = z;
    follow = false;
    if (gesture && gesture.kind === 'pan' && lastPointer) { gesture.start = lastPointer; gesture.x = vp.x; gesture.y = vp.y; } // a pan goes on from here
    applyView();
    if (live) showLive();
  }
  /** Zoom about the middle of the pane: for buttons and keys. */
  const zoomBy = (factor) => zoomAt(svg.clientWidth / 2, svg.clientHeight / 2, factor);

  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const [px, py] = pointer(ev);
    zoomAt(px, py, Math.exp(-ev.deltaY * GESTURE.wheel));
  }, { passive: false });

  // ---- pointer: pan, pinch, select, move, rotate, edges ----
  // A mouse or a pen acts where it points. A finger is less exact and cannot hover, so for touch: a tap selects;
  // only the part that is selected is dragged, anything else moves the view; two fingers zoom and move the view;
  // and the Edges tool first shows what a tap would do, with a button to do it.

  const pointers = new Map(); // pointers that are down: id → [x, y] in the pane
  const twoFingers = () => { const [a, b] = [...pointers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1 }; };

  // To the browser a finger that drags the view is a flick, and it spends the next tap on stopping that flick: the tap
  // would be lost. Taking the touch away from the browser leaves every gesture on the drawing to the pointer events below.
  svg.addEventListener('touchstart', (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button > 1 || !state.layout) return;
    if (!gesture) pointers.clear(); // nothing is in progress, so nothing can still be down
    const p = pointer(ev);
    pointers.set(ev.pointerId, p);
    svg.setPointerCapture(ev.pointerId);
    if (gesture) {
      // a second finger: what the first was doing is dropped, and the two zoom and move the view together
      if (pointers.size === 2 && gesture.kind !== 'pinch') {
        const dragged = live;
        live = null;
        gesture = { kind: 'pinch', last: twoFingers() };
        svg.classList.remove('is-panning');
        if (dragged) renderPattern(); else renderOverlay(); // a part that was being dragged goes back
      }
      return;
    }
    lastPointer = p;
    kind = ev.pointerType || 'mouse';
    const touch = kind === 'touch';
    const handle = ev.button === 0 && ev.target.closest ? ev.target.closest('[data-drag]') : null;
    const partEl = ev.target.closest ? ev.target.closest('.part') : null;
    const id = partEl ? Number(partEl.dataset.id) : null;
    if (handle && selectedPart()) {
      const lp = selectedPart(), b = lp.box;
      const centre = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], c = toScreen(centre[0], centre[1]);
      gesture = { kind: handle.dataset.drag, lp, centre, from: Math.atan2(p[1] - c[1], p[0] - c[0]) };
    } else if (ev.button === 0 && id !== null && state.tool === 'select' && (!touch || id === state.selection)) {
      if (!touch) select(id);
      gesture = { kind: 'move', lp: selectedPart() };
    } else {
      gesture = { kind: 'pan', x: vp.x, y: vp.y, onPart: id };
      svg.classList.add('is-panning');
    }
    Object.assign(gesture, { pointerId: ev.pointerId, button: ev.button, touch, slop: GESTURE.slop[kind] || GESTURE.slop.mouse, start: p, grab: toSheet(p[0], p[1]), moved: false });
    renderOverlay();
  });

  svg.addEventListener('pointermove', (ev) => {
    const p = pointer(ev);
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, p);
    if (gesture && gesture.kind === 'pinch') {
      if (pointers.size === 2) {
        const now = twoFingers(), was = gesture.last;
        gesture.last = now;
        vp.x += now.x - was.x; vp.y += now.y - was.y; // the fingers carry the sheet with them…
        zoomAt(now.x, now.y, now.d / was.d);          // …and spreading them zooms about the point between them
      }
      return;
    }
    if (gesture && ev.pointerId !== gesture.pointerId) return;
    lastPointer = p;
    if (!gesture) { kind = ev.pointerType || 'mouse'; findHover(p); return; }
    const dx = p[0] - gesture.start[0], dy = p[1] - gesture.start[1];
    if (Math.hypot(dx, dy) > gesture.slop) gesture.moved = true;
    if (!gesture.moved) return;
    const g = gesture, part = g.lp && g.lp.part;
    if (g.kind === 'pan') {
      vp.x = g.x + dx; vp.y = g.y + dy;
      follow = false;
      applyView();
    } else if (g.kind === 'rotate') {
      const c = toScreen(g.centre[0], g.centre[1]);
      let turn = Math.atan2(p[1] - c[1], p[0] - c[0]) - g.from;
      const step = Math.round(turn / STEP) * STEP;
      // 45° steps; Shift turns freely. A finger has no Shift key: it turns freely and catches at every step.
      if (g.touch ? Math.abs(turn - step) < CATCH : !ev.shiftKey) turn = step;
      const cs = Math.cos(turn), sn = Math.sin(turn), ox = part.x - g.centre[0], oy = part.y - g.centre[1];
      live = { id: part.id, x: g.centre[0] + cs * ox - sn * oy, y: g.centre[1] + sn * ox + cs * oy, rot: part.rot + turn, turn };
      showLive();
    } else { // move, or move along one axis. Measured on the sheet, so that zooming meanwhile does no harm.
      const [sx, sy] = toSheet(p[0], p[1]);
      live = { id: part.id, x: part.x + (g.kind === 'y' ? 0 : sx - g.grab[0]), y: part.y + (g.kind === 'x' ? 0 : sy - g.grab[1]), rot: part.rot };
      showLive();
    }
  });

  /** End the drag in progress. `ev` is null when it is called because the pattern changed. */
  function endGesture(ev, cancelled) {
    if (ev) pointers.delete(ev.pointerId);
    if (gesture && gesture.kind === 'pinch') { // over when the last finger is lifted; one finger left behind does nothing
      if (!ev || !pointers.size) { gesture = null; renderOverlay(); }
      return;
    }
    if (!gesture || (ev && ev.pointerId !== gesture.pointerId)) return;
    const g = gesture;
    gesture = null;
    svg.classList.remove('is-panning');
    if (!ev) { try { svg.releasePointerCapture(g.pointerId); } catch { /* already released */ } live = null; return; }
    if (g.kind === 'pan') {
      if (!g.moved && !cancelled && g.button === 0) click(g); // the middle button pans; it does not click
    } else if (live && g.moved && !cancelled) {
      const done = live;
      live = null;
      if (!movePart(done.id, done.x, done.y, done.rot)) renderPattern(); // one undo step; the store redraws, unless nothing moved
      return;
    } else if (live) {
      live = null;
      renderPattern();
      return;
    }
    renderOverlay();
  }
  svg.addEventListener('pointerup', (ev) => endGesture(ev, false));
  svg.addEventListener('pointercancel', (ev) => endGesture(ev, true));
  svg.addEventListener('pointerleave', (ev) => {
    if (ev.pointerType === 'touch') return; // a finger that is lifted "leaves"; what its tap showed stays
    lastPointer = null;
    if (!gesture && hover) { hover = null; armed = null; renderOverlay(); }
  });

  function click(g) {
    if (state.tool === 'edges') {
      findHover(g.start); // look again: a touch has no hover, and the pattern may have changed since the pointer last moved
      if (!hover || !hover.action) return;
      if (g.touch && !(armed && armed.e === hover.e)) { armed = { e: hover.e }; renderOverlay(); return; } // a finger: first show, then do
      act();
    } else if (g.onPart === null) {
      select(null);
    } else if (g.touch) {
      select(g.onPart); // a finger selects when it is lifted, so that a pan or a pinch that starts on a part does not grab it
    }
  }

  /** Join or split at the edge that is shown. */
  function act() {
    const h = hover;
    if (!h || !h.action || h.action === 'info') return;
    if (kind === 'touch') { lastPointer = null; hover = null; } // nothing points there any more
    armed = null;
    if (h.action === 'join') join(h.e, h.part.id); else split(h.e);
  }
  confirm.addEventListener('click', act);

  /** Which edge is under the pointer at p? Select shows what belongs together; Edges also offers folds to split. */
  function findHover(p) {
    const { geo, pattern, layout, view } = state;
    let next = null;
    if (layout && p) {
      const [x, y] = toSheet(p[0], p[1]), mesh = geo.mesh, edges = state.tool === 'edges';
      const hit = pickEdge(geo, layout, x, y, (edges ? EDGE_REACH[kind] || EDGE_REACH.mouse : INFO_REACH) / vp.z,
        (e) => mesh.edgeInner[e] && (pattern.cuts.has(e) || (edges && !foldHidden(geo, e, view))));
      if (hit) next = { ...hit, at: p, action: edges ? edgeAction(geo, pattern, layout, hit.e, view) : 'info' };
    }
    hover = next;
    if (!hover || !armed || armed.e !== hover.e) armed = null;
    renderOverlay();
  }

  // ---- keyboard ----
  // Parts are reached with Tab and selected with Enter or Space. Plus and minus zoom, 0 shows all pages.
  // Arrow keys move the view while nothing is selected; with a selection they move the part (see app.js).

  svg.addEventListener('keydown', (ev) => {
    const el = ev.target.closest ? ev.target.closest('.part') : null;
    if (el && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); select(Number(el.dataset.id)); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const pan = { ArrowLeft: [KEY_PAN, 0], ArrowRight: [-KEY_PAN, 0], ArrowUp: [0, KEY_PAN], ArrowDown: [0, -KEY_PAN] }[ev.key];
    if (ev.key === '+' || ev.key === '=') zoomBy(GESTURE.keyZoom);
    else if (ev.key === '-') zoomBy(1 / GESTURE.keyZoom);
    else if (ev.key === '0') fit();
    else if (pan && state.selection === null) { vp.x += pan[0]; vp.y += pan[1]; follow = false; applyView(); }
    else return;
    ev.preventDefault();
  });
  // Which part has the keyboard focus? Listened for on the element around the drawing, not on the drawing:
  // Chromium treats an SVG element with focus listeners as focusable, and a click on the background
  // would then put a focus ring around the whole pane.
  svg.parentElement.addEventListener('focusin', (ev) => {
    const el = ev.target.closest ? ev.target.closest('.part') : null;
    focusId = el && el.matches(':focus-visible') ? Number(el.dataset.id) : null;
    renderOverlay();
  });
  svg.parentElement.addEventListener('focusout', () => { focusId = null; renderOverlay(); });

  on('pattern view', renderPattern);
  on('selection', () => {
    for (const el of partsG.children) el.setAttribute('aria-pressed', String(Number(el.dataset.id) === state.selection));
    renderOverlay();
  });
  on('tool', () => { svg.classList.toggle('tool-edges', state.tool === 'edges'); armed = null; findHover(lastPointer); });
  on('fit', fit);
  new ResizeObserver(() => { if (wantFit || follow) fit(); }).observe(svg);

  return { fit, zoomBy };
}
