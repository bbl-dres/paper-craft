// The one store. It holds the data, changes it through the functions below,
// and tells listeners what changed. Views never change data on their own.

import { prepare, autoUnfold, derive, arrange, joinEdge, splitEdge, clonePattern, paperFor, sizeAllowed as allowed, defaultScale, ARRANGE_DEFAULTS, GAP_LIMITS, VIEW_DEFAULTS } from './unfold.js';

export const state = {
  screen: 'import',        // 'import' | 'unfold'
  name: '',                // project name
  mesh: null,              // the model as read from the file (never changes)
  size: { scale: [1, 1, 1], aspect: true }, // mm per file unit for x, y, z
  paper: 'a4p',            // key of the paper, see paperFor() in unfold.js
  arrange: { ...ARRANGE_DEFAULTS }, // how parts are laid out on pages: { gap in mm, tight ("Pack parts closely") }
  geo: null,               // mesh at its finished size                  (derived from mesh + size)
  pattern: null,           // cuts and placed parts: what the user edits (undo, redo and the project file store this)
  layout: null,            // flat coordinates, flaps, pages             (derived from geo + pattern)
  selection: null,         // id of the selected part
  tool: 'select',          // 'select' | 'edges'
  view: { ...VIEW_DEFAULTS },
  preview: { open: false, playing: false, t: 0 }, // unfolding preview; t from 0 (folded) to 1 (flat)
  canUndo: false,
  canRedo: false,
  unsaved: false,          // the pattern has changes by hand that no downloaded project file holds
};

const HISTORY = 100;       // undo steps kept
const MERGE_MS = 800;      // nudges of one part that follow each other this closely are one undo step

// ---- change notifications -------------------------------------------------------------------
// Topics: screen, model (mesh or size), name, size (scale, aspect, paper), pattern, fit (pages were
// laid out anew), selection, tool, view, arrange (the settings for laying out), preview, history

const listeners = new Map();

/** Call `fn` whenever one of the topics changes. `topics` is a space-separated list. */
export function on(topics, fn) {
  for (const t of topics.split(' ')) {
    if (!listeners.has(t)) listeners.set(t, []);
    listeners.get(t).push(fn);
  }
}

function emit(...topics) {
  const done = new Set();
  for (const t of topics) {
    for (const fn of listeners.get(t) || []) {
      if (done.has(fn)) continue;
      done.add(fn);
      // one listener that fails must not keep the others from hearing about the change
      try { fn(); } catch (err) { console.error(err); }
    }
  }
}

// ---- undo and redo ---------------------------------------------------------------------------
// Patterns are never changed in place, so the history is simply a list of earlier patterns.

let undoStack = [], redoStack = [];
let lastMerge = { key: null, at: 0 };

function setHistory(undo, redo) {
  undoStack = undo; redoStack = redo;
  lastMerge.key = null; // whatever changes the history ends a run of merged edits
  state.canUndo = undo.length > 0;
  state.canRedo = redo.length > 0;
}

function setPattern(pattern) {
  state.pattern = pattern;
  state.layout = pattern ? derive(state.geo, pattern, state.paper) : null;
  if (state.selection !== null && !(state.layout && state.layout.byId.has(state.selection))) state.selection = null;
}

/**
 * Replace the pattern as one undoable step.
 * @param {string} [mergeKey]  edits with the same key that follow each other closely count as one step
 */
function edit(pattern, mergeKey) {
  if (!pattern) return false;
  const now = Date.now();
  const merge = mergeKey && mergeKey === lastMerge.key && now - lastMerge.at < MERGE_MS && undoStack.length > 0;
  if (!merge) setHistory([...undoStack, state.pattern].slice(-HISTORY), []);
  lastMerge = { key: mergeKey || null, at: now };
  state.unsaved = true;
  setPattern(pattern);
  emit('pattern', 'selection', 'history');
  return true;
}

/** Take the newest pattern from one stack and put the present one on the other. */
function step(from, to, put) {
  if (!from.length) return;
  const pattern = from[from.length - 1];
  put(from.slice(0, -1), [...to, state.pattern]);
  setPattern(pattern);
  emit('pattern', 'selection', 'history');
}
export const undo = () => step(undoStack, redoStack, (u, r) => setHistory(u, r));
export const redo = () => step(redoStack, undoStack, (r, u) => setHistory(u, r));

/** The project file was downloaded: nothing is unsaved any more. */
export function markSaved() {
  state.unsaved = false;
}

// ---- model, size, paper ----------------------------------------------------------------------

function reset(values) {
  Object.assign(state, { selection: null, tool: 'select', unsaved: false }, values);
  state.preview = { open: false, playing: false, t: 0 };
  setHistory([], []);
}

/** A new model was read. Shows the size step of the Import screen. */
export function loadModel(mesh, name) {
  reset({ mesh, name, size: { scale: defaultScale(mesh), aspect: true }, screen: 'import' });
  state.geo = prepare(mesh, state.size.scale);
  setPattern(null);
  emit('screen', 'model', 'name', 'size', 'pattern', 'selection', 'tool', 'preview', 'history');
}

/** A project file was read: go straight to the editor. `project` comes from export.js. */
export function loadProject(project) {
  reset({ mesh: project.mesh, name: project.name, size: project.size, paper: project.paper, screen: 'unfold' });
  state.view = { ...state.view, ...project.view };
  state.arrange = { ...ARRANGE_DEFAULTS, ...project.arrange };
  state.geo = project.geo;
  setPattern(project.pattern);
  emit('screen', 'model', 'name', 'size', 'pattern', 'fit', 'selection', 'tool', 'view', 'arrange', 'preview', 'history');
}

/** Back to the empty Import screen. */
export function closeModel() {
  reset({ mesh: null, geo: null, name: '', screen: 'import' });
  setPattern(null);
  emit('screen', 'model', 'name', 'size', 'pattern', 'selection', 'tool', 'preview', 'history');
}

export function setName(name) {
  state.name = name;
  emit('name');
}

/** Do these three scale factors give a model whose longest side lies within the limits? */
export const sizeAllowed = (scale) => allowed(state.mesh, scale);

/**
 * Change the finished size or the paper.
 * In the editor: a new size with the same proportions, or another paper, keeps the cuts and arranges
 * the parts again. New proportions change the flat shapes themselves, so the model is unfolded anew.
 * Either way the undo history is cleared, because earlier placements no longer fit.
 * @param {{ scale?: number[], aspect?: boolean, paper?: string }} change
 * @returns {boolean} false if the size is outside SIZE_LIMITS or the paper is not one; nothing changes then
 */
export function setSize(change) {
  const old = state.size.scale;
  const scale = change.scale ? change.scale.slice() : old;
  const aspect = change.aspect !== undefined ? change.aspect : state.size.aspect;
  const named = change.paper ? paperFor(change.paper) : null;
  if (change.paper && !named) return false;
  const paper = named ? named.key : state.paper;
  if (!sizeAllowed(scale)) return false;

  const resized = scale.some((v, k) => v !== old[k]);
  if (!resized && aspect === state.size.aspect && paper === state.paper) return true; // nothing to do
  const reshaped = scale.some((v, k) => Math.abs(v / old[k] - scale[0] / old[0]) > 1e-9);
  state.size = { scale, aspect };
  if (resized) state.geo = prepare(state.mesh, scale);
  if (state.pattern && (resized || paper !== state.paper)) {
    state.paper = paper;
    setHistory([], []);
    setPattern(reshaped ? autoUnfold(state.geo, paper, state.arrange) : arrange(state.geo, state.pattern, paper, state.arrange));
    emit('model', 'size', 'pattern', 'fit', 'selection', 'history');
  } else {
    state.paper = paper;
    emit(...(resized ? ['model', 'size'] : ['size']));
  }
  return true;
}

/** Unfold the model automatically. From the Import screen this opens the editor. */
export function unfoldNow() {
  const pattern = autoUnfold(state.geo, state.paper, state.arrange);
  if (state.pattern) { // "Unfold again": one undoable step
    setHistory([...undoStack, state.pattern].slice(-HISTORY), []);
    state.unsaved = true;
  } else {
    setHistory([], []);
  }
  state.selection = null;
  setPattern(pattern);
  state.screen = 'unfold';
  emit('screen', 'pattern', 'fit', 'selection', 'history');
}

// ---- editing the pattern ---------------------------------------------------------------------

/** The selected part as the layout knows it, or null. */
export function selectedPart() {
  return state.layout && state.selection !== null ? state.layout.byId.get(state.selection) || null : null;
}

/**
 * Place a part. One undo step; a move that changes nothing is ignored.
 * @param {string} [mergeKey]  see edit(): a run of nudges is one step
 */
export function movePart(id, x, y, rot, mergeKey) {
  const now = state.pattern.parts.find((p) => p.id === id);
  if (!now || (Math.abs(now.x - x) < 1e-9 && Math.abs(now.y - y) < 1e-9 && Math.abs(now.rot - rot) < 1e-12)) return false;
  const next = clonePattern(state.pattern);
  Object.assign(next.parts.find((p) => p.id === id), { x, y, rot });
  return edit(next, mergeKey);
}

/** Turn a part about the middle of its box. */
export function turnPart(id, turn, mergeKey) {
  const lp = state.layout.byId.get(id);
  if (!lp) return false;
  const c = Math.cos(turn), s = Math.sin(turn), part = lp.part;
  const cx = (lp.box[0] + lp.box[2]) / 2, cy = (lp.box[1] + lp.box[3]) / 2;
  return movePart(id, cx + c * (part.x - cx) - s * (part.y - cy), cy + s * (part.x - cx) + c * (part.y - cy), part.rot + turn, mergeKey);
}

export function arrangeAll() {
  edit(arrange(state.geo, state.pattern, state.paper, state.arrange));
  emit('fit');
}

/**
 * Change how parts are laid out: the gap between them, and whether to pack them closely by fitting them
 * into each other. With a pattern on screen the parts are arranged again at once, as one undo step.
 * @param {{ gap?: number, tight?: boolean }} change
 */
export function setArrange(change) {
  const gap = Math.max(GAP_LIMITS.min, Math.min(GAP_LIMITS.max, Number.isFinite(change.gap) ? change.gap : state.arrange.gap));
  const tight = change.tight !== undefined ? !!change.tight : state.arrange.tight;
  if (gap === state.arrange.gap && tight === state.arrange.tight) return;
  state.arrange = { gap, tight };
  emit('arrange');
  if (!state.pattern) return;
  edit(arrange(state.geo, state.pattern, state.paper, state.arrange), 'arrange'); // dragging the slider is one step
  emit('fit');
}

/** Glue two parts at edge e. The part `keepId` stays where it is. Returns false if that is not possible. */
export function join(e, keepId) {
  const ok = edit(joinEdge(state.geo, state.pattern, state.layout, e, keepId));
  if (ok && state.layout.byId.has(keepId)) select(keepId);
  return ok;
}

/** Cut a part in two along edge e. Returns false if that is not possible. */
export function split(e) {
  return edit(splitEdge(state.geo, state.pattern, state.layout, e, state.arrange.gap));
}

// ---- things that are not part of the document --------------------------------------------------

export function select(id) {
  if (state.selection === id) return;
  state.selection = id;
  emit('selection');
}

export function setTool(tool) {
  if (state.tool === tool) return;
  state.tool = tool;
  emit('tool');
}

export function setView(key, value) {
  if (state.view[key] === value) return;
  state.view = { ...state.view, [key]: value };
  emit('view');
}

export function setPreview(change) {
  state.preview = { ...state.preview, ...change };
  emit('preview');
}
