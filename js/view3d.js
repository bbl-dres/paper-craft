// The 3D pane: draws the folded model, or the unfolding preview, with WebGL2.
// Drag turns the model, the wheel zooms, a click picks a part.
// This is the only module that knows about WebGL.

import { v3, m4 } from './math.js';
import { modelPositions, foldedPositions, tableFor, onTable, pageOrigin, foldHidden, fmt, partLabel } from './unfold.js';

// Colour by part: a soft colour from the part's number, the same in both panes (view2d.js imports partColour).
// The golden ratio keeps neighbouring numbers far apart in hue, and every other part is a little darker,
// so that parts also differ for eyes that tell few hues apart.
const HUE_STEP = 0.61803398875, LIGHT = [0.78, 0.7], SWING = 0.18, PHASE = [0, 0.33, 0.67];
/** The colour of the part with this id as [r, g, b], each 0 to 1. The face shader below works out the same from the same numbers. */
export const partColour = (id) => PHASE.map((p) => LIGHT[id % 2] + SWING * Math.cos(2 * Math.PI * (((id * HUE_STEP) % 1) + p)));
const glsl = (v) => v.toFixed(6); // a number written so that the shader reads it as a float

const FACE_VS = `#version 300 es
in vec3 aPos;
in float aPart;
uniform mat4 uMVP;
out vec3 vPos;
flat out float vPart;
void main() { vPos = aPos; vPart = aPart; gl_Position = uMVP * vec4(aPos, 1.0); }`;

// Faces are shaded flat: the normal comes from the slope of the surface on screen.
const FACE_FS = `#version 300 es
precision highp float;
in vec3 vPos;
flat in float vPart;
uniform vec3 uColor, uSelColor, uLight;
uniform float uSel, uByPart, uFloor;
out vec4 outColor;
void main() {
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  float shade = mix(uFloor, 1.0, 0.5 + 0.5 * dot(n, uLight));
  // colour by part: see partColour above
  float hue = fract(vPart * ${glsl(HUE_STEP)});
  float light = mod(vPart, 2.0) < 0.5 ? ${glsl(LIGHT[0])} : ${glsl(LIGHT[1])};
  vec3 own = light + ${glsl(SWING)} * cos(6.2831853 * (hue + vec3(${PHASE.map(glsl).join(', ')})));
  vec3 base = abs(vPart - uSel) < 0.5 ? uSelColor : (uByPart > 0.5 && vPart > 0.5 ? own : uColor);
  outColor = vec4(base * shade, 1.0);
}`;

const LINE_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uMVP;
uniform vec2 uShift;
void main() { vec4 p = uMVP * vec4(aPos, 1.0); p.xy += uShift * p.w; gl_Position = p; }`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

const FOV = (32 * Math.PI) / 180;
/**
 * How the pointer behaves, the same in the 3D and in the 2D pane (view2d.js imports this).
 * slop: how far a press may wander, in pixels, and still count as a click or tap; a finger is less steady than a mouse.
 * wheel: zoom per unit of wheel movement. keyZoom: zoom per press of plus or minus.
 */
export const GESTURE = { slop: { mouse: 3, pen: 6, touch: 10 }, wheel: 0.0015, keyZoom: 1.2 };

// How the model is lit and coloured. The colours themselves come from tokens.css.
const SHADE_FLOOR = 0.74;   // brightness of a face that looks away from the light; 1 faces it. The contrast of the lines is checked against this.
const SELECT_MIX = 0.3;     // share of the selection colour in the faces of the selected part

/** Read a colour token such as --c-action from tokens.css as [r, g, b] in 0…1. The token must be written as a hex colour. */
function token(name) {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} labels  an element on top of the canvas for text labels
 * @param {{ onPick?: (partId: number | null) => void }} options
 * @returns {{ update(shown): void }}  call update whenever what is to be shown changes. `shown` is the
 *   store's state, or any object with its fields geo, layout, pattern, selection, view and preview.
 */
export function createView3D(canvas, labels, { onPick } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) {
    const msg = document.createElement('p');
    msg.className = 'stage__msg';
    msg.textContent = 'The 3D model cannot be shown: this browser does not provide WebGL 2. Everything else still works.';
    canvas.parentElement.append(msg);
    canvas.hidden = true;
    return { update() {} };
  }

  const colour = {
    pane: token('--c-pane'), model: token('--c-model'), line: token('--c-model-line'), ink: token('--c-ink'),
    cut: token('--c-action'), select: token('--c-select'), paper: token('--c-paper'), border: token('--c-line'),
  };
  // the selected part: an orange tint on its faces, a dark outline (orange on orange would not stand out)
  const selTint = colour.model.map((c, i) => c * (1 - SELECT_MIX) + colour.select[i] * SELECT_MIX);

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aPart');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  // Everything that lives on the graphics card is made in setup(), so that it can be made again
  // when the browser has taken the context away (after the computer slept, or under memory pressure).
  let faceProg, lineProg, meshVAO, posBuf, partBuf, lines, auxVAO, auxBuf;
  function setup() {
    faceProg = program(FACE_VS, FACE_FS);
    lineProg = program(LINE_VS, LINE_FS);
    // the model: one buffer of corner positions (three per face), one with the part of each corner
    meshVAO = gl.createVertexArray(); posBuf = gl.createBuffer(); partBuf = gl.createBuffer();
    gl.bindVertexArray(meshVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);
    // lines of the model are index lists into the same corners
    lines = { fold: { buf: gl.createBuffer(), n: 0 }, cut: { buf: gl.createBuffer(), n: 0 }, sel: { buf: gl.createBuffer(), n: 0 } };
    // extras: bounding box and the pages of the preview
    auxVAO = gl.createVertexArray(); auxBuf = gl.createBuffer();
    gl.bindVertexArray(auxVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, auxBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }
  setup();
  let aux = { box: 0, pageFill: 0, pageLines: 0 }; // vertex counts, in buffer order

  // what is shown
  const NOTHING = { geo: null, layout: null, pattern: null, selection: null, hideFlat: null, threshold: null, t: null, names: false, box: true, colours: false };
  let cur = { ...NOTHING };
  let shown = null;          // what update() was last called with
  let shownMesh = null;      // the mesh the camera was last set up for
  let lost = false;          // the graphics context is gone for the moment
  let positions = null;      // current corner positions (model or preview)
  let faceCount = 0;
  let table = null;
  let partCentres = new Map(); // part id → 3D point for its label
  const cam = { yaw: -0.62, pitch: 0.42, zoom: 1 };
  let mvp = m4.identity(), eye = [0, 0, 1], camBasis = null;

  function setLines(target, list) {
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, target.buf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(list), gl.STATIC_DRAW);
    target.n = list.length;
  }

  function rebuildLines() {
    const { geo, pattern, layout } = cur, mesh = geo.mesh, view = { hideFlat: cur.hideFlat, threshold: cur.threshold };
    const fold = [], cut = [];
    for (let f = 0; f < mesh.faceCount; f++) {
      for (let k = 0; k < 3; k++) {
        const e = mesh.faceEdges[f * 3 + k], a = f * 3 + k, b = f * 3 + (k + 1) % 3;
        if (!mesh.edgeInner[e]) { (pattern ? cut : fold).push(a, b); continue; }
        if (pattern && pattern.cuts.has(e)) { cut.push(a, b); continue; } // both sides: they part during the preview
        if (mesh.edgeF0[e] === f && !foldHidden(geo, e, view)) fold.push(a, b);
      }
    }
    setLines(lines.fold, fold);
    setLines(lines.cut, cut);

    const part = new Float32Array(mesh.faceCount * 3).fill(-1);
    partCentres = new Map();
    if (layout) {
      for (let f = 0; f < mesh.faceCount; f++) part.fill(layout.parts[layout.facePart[f]].id, f * 3, f * 3 + 3); // the id: a part keeps its colour when others come and go
      const model = modelPositions(geo);
      for (const lp of layout.parts) partCentres.set(lp.id, middleOf(lp, model));
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, part, gl.STATIC_DRAW);
  }

  function rebuildSelection() {
    const { geo, pattern, layout, selection } = cur, list = [];
    const lp = layout && selection !== null ? layout.byId.get(selection) : null;
    if (lp) {
      const mesh = geo.mesh;
      for (const f of lp.faces) {
        for (let k = 0; k < 3; k++) {
          const e = mesh.faceEdges[f * 3 + k];
          if (!mesh.edgeInner[e] || pattern.cuts.has(e)) list.push(f * 3 + k, f * 3 + (k + 1) % 3);
        }
      }
    }
    setLines(lines.sel, list);
  }

  function rebuildAux() {
    const s = cur.geo.size, v = [];
    const corner = (i) => [i & 1 ? s[0] : 0, i & 2 ? s[1] : 0, i & 4 ? s[2] : 0];
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) v.push(...corner(i), ...corner(i | bit));
    aux = { box: v.length / 3, pageFill: 0, pageLines: 0 };
    if (cur.layout) {
      table = tableFor(cur.geo, cur.layout);
      const paper = cur.layout.paper, quads = [];
      for (let i = 0; i < cur.layout.pageCount; i++) {
        const [x, y] = pageOrigin(i, paper);
        quads.push([onTable(table, x, y), onTable(table, x + paper.w, y), onTable(table, x + paper.w, y + paper.h), onTable(table, x, y + paper.h)]);
      }
      for (const q of quads) v.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
      for (const q of quads) for (let k = 0; k < 4; k++) v.push(...q[k], ...q[(k + 1) % 4]);
      aux.pageFill = quads.length * 6;
      aux.pageLines = quads.length * 8;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, auxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  }

  function setPositions(p) {
    positions = p;
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, p, gl.DYNAMIC_DRAW);
  }

  /** Bring the view in line with the store. Cheap when little changed. */
  function update(s) {
    shown = s;
    if (lost) return; // shown again when the context is back
    if (!s.geo) { cur = { ...cur, geo: null, layout: null, pattern: null }; faceCount = 0; shownMesh = null; labels.replaceChildren(); return; }
    const t = s.preview.open && s.layout ? s.preview.t : null;
    const geoChanged = s.geo !== cur.geo, meshChanged = s.geo.mesh !== shownMesh;
    const linesChanged = geoChanged || s.layout !== cur.layout || s.view.hideFlat !== cur.hideFlat || s.view.threshold !== cur.threshold;
    const selChanged = linesChanged || s.selection !== cur.selection;
    const posChanged = linesChanged || t !== cur.t;
    cur = { geo: s.geo, layout: s.layout, pattern: s.pattern, selection: s.selection, hideFlat: s.view.hideFlat, threshold: s.view.threshold, t, names: !!s.view.partNames, box: s.view.box3d !== false, colours: !!s.view.colors };
    faceCount = s.geo.mesh.faceCount;
    if (meshChanged) { cam.yaw = -0.62; cam.pitch = 0.42; cam.zoom = 1; shownMesh = s.geo.mesh; }
    if (linesChanged) { rebuildLines(); rebuildAux(); }
    if (selChanged) rebuildSelection();
    if (posChanged) setPositions(t === null ? modelPositions(s.geo) : foldedPositions(s.geo, s.pattern, s.layout, ease(t), table));
    draw();
  }

  const ease = (t) => t * t * (3 - 2 * t);

  // ---- camera ----

  function camera(w, h) {
    const s = cur.geo.size, t = cur.t === null ? 0 : ease(cur.t);
    let target = v3.scale(s, 0.5), radius = v3.len(s) / 2;
    if (t > 0 && table) { // the preview ends on the pages, which are wider than the model
      target = v3.lerp(target, [table.ox, table.oy, table.oz], t);
      radius = radius + (Math.hypot(table.w, table.h) / 2 - radius) * t;
    }
    const aspect = w / h;
    const half = Math.min(FOV / 2, Math.atan(Math.tan(FOV / 2) * aspect)); // the tighter of the two view angles
    const dist = (radius * 1.18 / Math.sin(half)) * cam.zoom;
    const dir = [Math.cos(cam.pitch) * Math.sin(cam.yaw), Math.sin(cam.pitch), Math.cos(cam.pitch) * Math.cos(cam.yaw)];
    eye = v3.add(target, v3.scale(dir, dist));
    const view = m4.lookAt(eye, target, [0, 1, 0]);
    mvp = m4.mul(m4.perspective(FOV, aspect, dist / 50, dist * 20), view);
    const fwd = v3.norm(v3.sub(target, eye)), right = v3.norm(v3.cross(fwd, [0, 1, 0]));
    camBasis = { fwd, right, up: v3.cross(right, fwd), aspect };
  }

  /** 3D point → pixel position in the pane, or null if it is behind the camera. */
  function toScreen(p, w, h) {
    const c = m4.project(mvp, p);
    if (c[3] <= 0) return null;
    return [(c[0] / c[3] * 0.5 + 0.5) * w, (0.5 - c[1] / c[3] * 0.5) * h];
  }

  // ---- drawing ----

  let queued = false;
  function draw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  function render() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (lost || !w || !h || !cur.geo || !positions) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    camera(w, h);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(...colour.pane, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const t = cur.t;

    gl.useProgram(lineProg.p);
    gl.uniformMatrix4fv(lineProg.u.uMVP, false, mvp);
    gl.uniform2f(lineProg.u.uShift, 0, 0);
    gl.bindVertexArray(auxVAO);
    if (t !== null && aux.pageFill) { // the pages, lying on the table; drawn first, the parts land on top
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const fade = Math.min(1, t * 3);
      gl.uniform4f(lineProg.u.uColor, ...colour.paper, fade);
      gl.drawArrays(gl.TRIANGLES, aux.box, aux.pageFill);
      gl.uniform4f(lineProg.u.uColor, ...colour.border, fade);
      gl.drawArrays(gl.LINES, aux.box + aux.pageFill, aux.pageLines);
      gl.disable(gl.BLEND);
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL); // a line drawn where another already is replaces it: the outline of the selected part lies on its cut edges
    gl.enable(gl.POLYGON_OFFSET_FILL); // push faces back a little so that lines on them stay visible
    gl.polygonOffset(1, 1);
    gl.useProgram(faceProg.p);
    gl.uniformMatrix4fv(faceProg.u.uMVP, false, mvp);
    gl.uniform3f(faceProg.u.uColor, ...colour.model);
    gl.uniform3f(faceProg.u.uSelColor, ...selTint);
    gl.uniform3f(faceProg.u.uLight, ...v3.norm([0.35, 0.85, 0.45]));
    const sel = cur.layout && cur.selection !== null ? cur.layout.byId.get(cur.selection) : null;
    gl.uniform1f(faceProg.u.uSel, sel ? sel.id : -10);
    gl.uniform1f(faceProg.u.uByPart, cur.colours ? 1 : 0);
    gl.uniform1f(faceProg.u.uFloor, SHADE_FLOOR);
    gl.bindVertexArray(meshVAO);
    gl.drawArrays(gl.TRIANGLES, 0, faceCount * 3);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.useProgram(lineProg.p);
    const px = [2 / canvas.width, 2 / canvas.height];
    const stroke = (set, rgb, thick) => {
      if (!set.n) return;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, set.buf);
      gl.uniform4f(lineProg.u.uColor, ...rgb, 1);
      // WebGL lines are one pixel wide; thicker lines are drawn several times, slightly shifted
      const shifts = thick ? [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] : [[0, 0]];
      for (const [sx, sy] of shifts) {
        gl.uniform2f(lineProg.u.uShift, sx * px[0] * dpr, sy * px[1] * dpr);
        gl.drawElements(gl.LINES, set.n, gl.UNSIGNED_INT, 0);
      }
    };
    // on the colours of the parts neither grey nor blue stands out enough, so there both kinds of line are drawn dark
    stroke(lines.fold, cur.colours ? colour.ink : colour.line, false);
    stroke(lines.cut, cur.colours ? colour.ink : colour.cut, true);
    stroke(lines.sel, colour.ink, true);

    if (t === null && cur.box) { // bounding box
      gl.bindVertexArray(auxVAO);
      gl.uniform2f(lineProg.u.uShift, 0, 0);
      gl.uniform4f(lineProg.u.uColor, ...colour.line, 1);
      gl.drawArrays(gl.LINES, 0, aux.box);
    }
    gl.bindVertexArray(null);
    renderLabels(w, h);
  }

  function renderLabels(w, h) {
    const out = [];
    const put = (text, cls, p) => {
      const at = p && toScreen(p, w, h);
      if (!at) return;
      const el = document.createElement('span');
      el.className = cls;
      el.textContent = text;
      el.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -50%)`;
      out.push(el);
    };
    if (cur.t === null && cur.box) {
      // dimensions: for each direction, label the box edge that lies furthest out on screen
      const s = cur.geo.size, mid = toScreen(v3.scale(s, 0.5), w, h);
      [['W', 0], ['H', 1], ['D', 2]].forEach(([letter, axis]) => {
        let best = null, bestD = -1;
        for (let i = 0; i < 4; i++) {
          const p = [0, 0, 0], o = [(axis + 1) % 3, (axis + 2) % 3];
          p[axis] = s[axis] / 2; p[o[0]] = i & 1 ? s[o[0]] : 0; p[o[1]] = i & 2 ? s[o[1]] : 0;
          const at = toScreen(p, w, h);
          const d = at && mid ? Math.hypot(at[0] - mid[0], at[1] - mid[1]) : -1;
          if (d > bestD) { bestD = d; best = p; }
        }
        put(`${letter} ${fmt(s[axis])} mm`, 'dim num', best);
      });
    }
    if (cur.layout) { // part names: the selected part always, the others if switched on; they travel with the parts as they unfold
      for (const lp of cur.layout.parts) {
        const selected = lp.id === cur.selection;
        if (!selected && !cur.names) continue;
        put(partLabel(lp.part), selected ? 'tag tag--select' : 'tag tag--plain', cur.t === null ? partCentres.get(lp.id) : middleOf(lp));
      }
    }
    labels.replaceChildren(...out);
  }

  /** Middle of a part in the corner positions `at` (the model, or the preview as it is now), weighted by the size of its faces. */
  function middleOf(lp, at = positions) {
    const c = [0, 0, 0];
    let total = 0;
    for (const f of lp.faces) {
      const w = cur.geo.area[f];
      for (let i = 0; i < 9; i++) c[i % 3] += (at[f * 9 + i] * w) / 3;
      total += w;
    }
    return v3.scale(c, 1 / (total || 1));
  }

  // ---- pointer and keys: turn, zoom, pick ----
  // The mouse, a pen or one finger turns the model; two fingers zoom it. A press that hardly moves picks a part.

  const down = new Map(); // pointers that are down: id → [x, y]
  let drag = null;        // the one pointer that turns the model
  let spread = 0;         // distance between two fingers when it was last looked at
  const spreadNow = () => { const [a, b] = [...down.values()]; return Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; };
  const turnBy = (dYaw, dPitch) => {
    cam.yaw += dYaw;
    cam.pitch = Math.max(-0.2, Math.min(1.5, cam.pitch + dPitch));
    draw();
  };
  const zoomBy = (factor) => {
    cam.zoom = Math.max(0.3, Math.min(3, cam.zoom * factor));
    draw();
  };
  // a finger that turns the model must not count as a flick to the browser, which would swallow the next tap (see view2d.js)
  // Not where the page may be scrolled across the canvas (the previews beside the size form): there the browser keeps the touch.
  canvas.addEventListener('touchstart', (ev) => {
    if (ev.cancelable && getComputedStyle(canvas.parentElement).touchAction === 'none') ev.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.isPrimary) down.clear(); // a first pointer: nothing else can still be down
    canvas.setPointerCapture(ev.pointerId);
    down.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (down.size === 1) {
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, from: [ev.clientX, ev.clientY], slop: GESTURE.slop[ev.pointerType] || GESTURE.slop.mouse, still: true, button: ev.button };
    } else { // a second finger: the two zoom, nothing turns, and lifting them picks nothing
      drag = null;
      if (down.size === 2) spread = spreadNow();
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!down.has(ev.pointerId)) return;
    down.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (down.size === 2) {
      const now = spreadNow();
      zoomBy(spread / now); // fingers apart: closer
      spread = now;
      return;
    }
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (Math.hypot(ev.clientX - drag.from[0], ev.clientY - drag.from[1]) > drag.slop) drag.still = false;
    drag.x = ev.clientX; drag.y = ev.clientY;
    turnBy(-dx * 0.008, dy * 0.008);
  });
  const lift = (ev, cancelled) => {
    down.delete(ev.pointerId);
    if (!drag || ev.pointerId !== drag.id) return;
    const wasClick = !cancelled && drag.still && drag.button === 0; // only the main button picks
    drag = null;
    if (wasClick && onPick && cur.layout && cur.t === null) {
      const r = canvas.getBoundingClientRect();
      const f = pick(ev.clientX - r.left, ev.clientY - r.top, r.width, r.height);
      onPick(f < 0 ? null : cur.layout.parts[cur.layout.facePart[f]].id);
    }
  };
  canvas.addEventListener('pointerup', (ev) => lift(ev, false));
  canvas.addEventListener('pointercancel', (ev) => lift(ev, true));
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    zoomBy(Math.exp(ev.deltaY * GESTURE.wheel));
  }, { passive: false });
  // without a pointer: arrow keys turn, plus and minus zoom
  canvas.addEventListener('keydown', (ev) => {
    const turn = { ArrowLeft: [0.15, 0], ArrowRight: [-0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[ev.key];
    if (turn) turnBy(turn[0], turn[1]);
    else if (ev.key === '+' || ev.key === '=') zoomBy(1 / GESTURE.keyZoom);
    else if (ev.key === '-') zoomBy(GESTURE.keyZoom);
    else return;
    ev.preventDefault();
    ev.stopPropagation(); // these keys are for the view, not for the selected part
  });

  /** Face under a pixel, or −1. Tests the ray from the eye against every triangle. */
  function pick(x, y, w, h) {
    const tan = Math.tan(FOV / 2), b = camBasis;
    const dir = v3.norm(v3.add(b.fwd, v3.add(v3.scale(b.right, (x / w * 2 - 1) * tan * b.aspect), v3.scale(b.up, (1 - y / h * 2) * tan))));
    let best = -1, bestT = Infinity;
    const P = positions;
    for (let f = 0; f < faceCount; f++) {
      const o = f * 9;
      const a = [P[o], P[o + 1], P[o + 2]];
      const e1 = [P[o + 3] - a[0], P[o + 4] - a[1], P[o + 5] - a[2]], e2 = [P[o + 6] - a[0], P[o + 7] - a[1], P[o + 8] - a[2]];
      const pv = v3.cross(dir, e2), det = v3.dot(e1, pv);
      if (Math.abs(det) < 1e-12) continue;
      const tv = v3.sub(eye, a), u = v3.dot(tv, pv) / det;
      if (u < 0 || u > 1) continue;
      const qv = v3.cross(tv, e1), v = v3.dot(dir, qv) / det;
      if (v < 0 || u + v > 1) continue;
      const t = v3.dot(e2, qv) / det;
      if (t > 0 && t < bestT) { bestT = t; best = f; }
    }
    return best;
  }

  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault(); // tells the browser that we will take the context back
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    setup();
    cur = { ...NOTHING }; // forget what was uploaded, so that update() sends everything again
    positions = null;
    if (shown) update(shown);
  });

  new ResizeObserver(() => draw()).observe(canvas);
  return { update };
}
