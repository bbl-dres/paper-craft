// Entry point. Connects the page to the store and the views:
// screens, header, dialogs, the size form, side panel, divider, tool bar, keyboard.

import {
  state, on, loadModel, loadProject, closeModel, setName, setSize, unfoldNow, markSaved,
  movePart, turnPart, arrangeAll, setArrange, select, selectedPart, setTool, setView, setPreview, undo, redo, sizeAllowed,
} from './state.js';
import { parseModel, sampleModel, cleanName, tooLarge, MAX_FILE_BYTES } from './mesh.js';
import { prepare, fmt, PAPER_SIZES, CUSTOM_PAPER, SIZE_LIMITS, THRESHOLD_LIMITS, paperFor, paperKey, ARRANGE_DEFAULTS, GAP_LIMITS } from './unfold.js';
import { createView3D, GESTURE } from './view3d.js';
import { createView2D } from './view2d.js';
import { toSVG, toPDF, toDXF, toProject, fromProject, isProject, fileName, partsBeyondPage } from './export.js';

const $ = (id) => document.getElementById(id);
/** A number as typed, with a point or a comma for the decimals. NaN if it is not a number. */
const typed = (input) => Number(input.value.trim().replace(',', '.') || NaN);
const plural = (count, one, many) => (count === 1 ? `1 ${one}` : `${count} ${many}`);
/** Show a message in its place, or hide the place if there is none. */
const say = (el, message) => { el.textContent = message || ''; el.hidden = !message; };
const beyondPage = () => { const n = partsBeyondPage(state.layout); return n ? `${plural(n, 'part reaches beyond its page', 'parts reach beyond their pages')}.` : ''; };

// ---------------------------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------------------------

const importView = createView3D($('canvas-import'), $('labels-import'));
const modelView = createView3D($('canvas-3d'), $('labels-3d'), { onPick: (id) => select(id) });
const patternView = createView2D($('pattern'), $('labels-2d'), { onZoom: (percent) => {
  $('zoom-text').textContent = percent + '%';
  $('btn-zoom').setAttribute('aria-label', `${percent}%, zoom to fit`); // starts with what the button shows
} });

// the Import screen shows the bare model, always with its dimensions; the editor shows it with the pattern
on('model', () => importView.update({ geo: state.geo, layout: null, pattern: null, selection: null, view: { ...state.view, box3d: true }, preview: { open: false } }));
on('model pattern selection view preview', () => modelView.update(state));

// ---------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------

on('screen model', () => {
  const loaded = !!state.mesh, editor = state.screen === 'unfold';
  document.body.dataset.screen = state.screen;
  $('screen-import').hidden = editor;
  $('screen-unfold').hidden = !editor;
  $('dropzone').hidden = loaded;
  $('import-loaded').hidden = !loaded;
  $('name-block').hidden = !loaded;   // the header shows the name only while a model is loaded
  $('btn-new').hidden = !loaded;
  // "New model" opens a dialog in the editor only; on the Import screen it acts at once
  if (editor) $('btn-new').setAttribute('aria-haspopup', 'dialog'); else $('btn-new').removeAttribute('aria-haspopup');
});

// When the screen or its state changes, the control that was used is often gone. The focus then
// goes to the heading of what is now shown, so that keyboard and screen-reader users are not left nowhere.
let shownScreen = 'import', shownLoaded = false;
on('screen model', () => {
  const loaded = !!state.mesh;
  if (state.screen !== shownScreen || loaded !== shownLoaded) {
    if (document.activeElement === document.body || document.activeElement.closest('[hidden]')) {
      $(state.screen === 'unfold' ? 'title-unfold' : 'title-import').focus({ preventScroll: true });
    }
  }
  shownScreen = state.screen; shownLoaded = loaded;
});

// ---------------------------------------------------------------------------------------------
// Import: drop zone, file picker, sample
// ---------------------------------------------------------------------------------------------

const showError = (message) => say($('import-error'), message);

let loads = 0; // the file asked for last wins; an earlier one that finishes later is ignored
async function openFile(file) {
  const mine = ++loads;
  showError('');
  try {
    if (file.size > MAX_FILE_BYTES) throw tooLarge();
    const buffer = await file.arrayBuffer();
    if (mine !== loads) return;
    const head = new TextDecoder().decode(buffer.slice(0, 2000));
    if (/\.json$/i.test(file.name) || isProject(head)) {
      loadProject(fromProject(new TextDecoder().decode(buffer)));
    } else {
      const { mesh, name } = parseModel(file.name, buffer);
      loadModel(mesh, name);
    }
  } catch (err) {
    if (mine === loads) showError(err.message || 'This file could not be read.'); // whatever was loaded before stays
  }
}

$('btn-browse').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (file) openFile(file);
});
$('btn-sample').addEventListener('click', () => {
  loads++;
  showError('');
  const { mesh, name } = sampleModel();
  loadModel(mesh, name);
});

// A file dropped anywhere on the Import screen is opened. Anywhere else a drop does nothing:
// left to the browser, it would replace the app with the file and the pattern would be gone.
const hasFiles = (ev) => ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
window.addEventListener('dragover', (ev) => {
  if (!hasFiles(ev)) return;
  ev.preventDefault();
  const here = state.screen === 'import';
  ev.dataTransfer.dropEffect = here ? 'copy' : 'none';
  $('dropzone').classList.toggle('is-over', here);
});
window.addEventListener('dragleave', () => $('dropzone').classList.remove('is-over'));
window.addEventListener('drop', (ev) => {
  if (!hasFiles(ev)) return;
  ev.preventDefault();
  $('dropzone').classList.remove('is-over');
  if (state.screen === 'import' && ev.dataTransfer.files[0]) openFile(ev.dataTransfer.files[0]);
});

// Nothing is stored: warn before the page is left with changes that no project file holds.
window.addEventListener('beforeunload', (ev) => {
  if (!state.unsaved) return;
  ev.preventDefault();
  ev.returnValue = '';
});

$('btn-unfold').addEventListener('click', () => {
  const btn = $('btn-unfold'), error = $('unfold-error');
  btn.disabled = true; // the unfold can take a moment on large models; let the button show it first
  btn.setAttribute('aria-busy', 'true');
  say(error, '');
  setTimeout(() => {
    try {
      unfoldNow();
    } catch (err) {
      console.error(err);
      say(error, 'This model could not be unfolded. Try another file.');
    } finally {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  }, 30);
});

// ---------------------------------------------------------------------------------------------
// Project name: in the Import row and in the header
// ---------------------------------------------------------------------------------------------

const nameInputs = [$('import-name'), $('header-name')];
for (const input of nameInputs) {
  input.addEventListener('input', () => setName(input.value));
  input.addEventListener('change', () => setName(cleanName(input.value, 120))); // tidy once typing is done
}
on('name', () => {
  for (const input of nameInputs) if (input.value !== state.name) input.value = state.name;
  $('header-name').style.setProperty('--chars', Math.max(4, state.name.length)); // the style sheet turns this into a width
  document.title = state.name ? `${state.name} – Paper Craft` : 'Paper Craft';
});

// ---------------------------------------------------------------------------------------------
// Size form: twice on the page (Import screen, "Size and paper" dialog), one behaviour
// ---------------------------------------------------------------------------------------------
// A form works on a "model" with get() and set(). On the Import screen that is the store itself: the
// model follows every keystroke. In the dialog it is a draft: the preview follows, and the pattern
// changes only when "Apply" is pressed.

const AXIS = { w: 0, h: 1, d: 2 };
const OUT_OF_RANGE = `The longest side must be between ${SIZE_LIMITS.min} and ${SIZE_LIMITS.max} mm.`;

/**
 * Fill a slot with the size form and connect it to `model`.
 * @param {{ get(): { scale: number[], aspect: boolean, paper: string }, set(change): boolean }} model
 * @returns {(all?: boolean) => void}  writes the model's values into the fields; the field being typed in is left alone unless `all`
 */
function sizeForm(slot, model) {
  slot.append($('tpl-size').content.cloneNode(true));
  const el = (key) => slot.querySelector(`[data-size="${key}"]`);
  el('paper').innerHTML = Object.entries(PAPER_SIZES).map(([key, [name, w, h]]) => `<option value="${key}">${name} · ${fmt(w)} × ${fmt(h)} mm</option>`).join('') + '<option value="custom">Custom size</option>';

  function show(all = false) {
    if (!state.mesh || !model.get()) return;
    const { scale, aspect, paper: key } = model.get(), u = state.mesh.size;
    const put = (k, text) => { if (all || document.activeElement !== el(k)) el(k).value = text; };
    put('h', fmt(u[1] * scale[1])); put('w', fmt(u[0] * scale[0])); put('d', fmt(u[2] * scale[2]));
    for (const k of ['h', 'w', 'd']) el(k).disabled = !(u[AXIS[k]] > 0);
    el('aspect').checked = aspect;
    el('scale').disabled = !aspect; // without a common scale there is no single number to show
    if (aspect) put('scale', fmt(scale[0], 3)); else el('scale').value = '–';
    el('units').textContent = `${fmt(u[1])} × ${fmt(u[0])} × ${fmt(u[2])}`;
    const paper = paperFor(key), custom = paper.size === 'custom';
    el('paper').value = paper.size;
    el('orient').value = paper.landscape ? 'l' : 'p';
    el('orient-row').hidden = custom; // a custom size has its two numbers instead
    el('pw-row').hidden = el('ph-row').hidden = !custom;
    if (custom) { put('pw', fmt(paper.w)); put('ph', fmt(paper.h)); }
  }

  /** The scale that the entry in field `key` asks for, or null if the entry is not usable. */
  const wanted = (key) => {
    const v = typed(el(key));
    if (!Number.isFinite(v) || v <= 0) return null;
    if (key === 'scale') return [v, v, v];
    const units = state.mesh.size[AXIS[key]];
    if (!(units > 0)) return null;
    const scale = model.get().scale.slice();
    if (model.get().aspect) scale.fill(v / units); else scale[AXIS[key]] = v / units;
    return scale;
  };
  const flag = (key, message) => {
    for (const k of ['h', 'w', 'd', 'scale']) el(k).removeAttribute('aria-invalid');
    if (message) el(key).setAttribute('aria-invalid', 'true');
    say(el('error'), message);
  };
  for (const key of ['h', 'w', 'd', 'scale', 'pw', 'ph']) el(key).addEventListener('focus', () => el(key).select());
  for (const key of ['h', 'w', 'd', 'scale']) {
    el(key).addEventListener('input', () => {
      const scale = wanted(key);
      if (!scale) flag(key, el(key).value.trim() ? 'Enter a number above 0.' : '');
      else flag(key, model.set({ scale }) ? '' : OUT_OF_RANGE);
    });
    el(key).addEventListener('change', () => { // Enter, or the field was left
      const scale = wanted(key), ok = scale && model.set({ scale });
      flag(key, ok || !el(key).value.trim() ? '' : scale ? OUT_OF_RANGE : 'Enter a number above 0.');
      if (ok || !el(key).value.trim()) show(true); // an entry that was refused stays to be corrected
    });
  }
  el('aspect').addEventListener('change', () => {
    // switching it on makes the three scales equal again; height decides
    if (el('aspect').checked) model.set({ aspect: true, scale: new Array(3).fill(model.get().scale[1]) });
    else model.set({ aspect: false });
  });

  // Paper: a size with its orientation, or "Custom" with a width and a height
  const paperError = (message) => say(el('paper-error'), message);
  const choosePaper = () => {
    for (const k of ['pw', 'ph']) el(k).removeAttribute('aria-invalid');
    paperError('');
    if (el('paper').value !== 'custom') { model.set({ paper: paperKey(el('paper').value, el('orient').value === 'l') }); return; }
    const w = typed(el('pw')), h = typed(el('ph')), within = (v) => v >= CUSTOM_PAPER.min && v <= CUSTOM_PAPER.max;
    if (within(w) && within(h)) { model.set({ paper: paperKey('custom', false, w, h) }); return; }
    for (const [k, v] of [['pw', w], ['ph', h]]) if (!within(v)) el(k).setAttribute('aria-invalid', 'true');
    paperError(`Enter a width and a height between ${CUSTOM_PAPER.min} and ${CUSTOM_PAPER.max} mm.`);
  };
  el('paper').addEventListener('change', () => {
    if (el('paper').value === 'custom') { // start from the paper there is
      const now = paperFor(model.get().paper);
      el('pw').value = fmt(now.w); el('ph').value = fmt(now.h);
    }
    choosePaper();
  });
  for (const k of ['orient', 'pw', 'ph']) el(k).addEventListener('change', choosePaper);
  return show;
}

// On the Import screen the form works on the store
const showImportSize = sizeForm($('size-form-import'), {
  get: () => ({ scale: state.size.scale, aspect: state.size.aspect, paper: state.paper }),
  set: (change) => setSize(change),
});
on('size model', () => showImportSize());

// ---------------------------------------------------------------------------------------------
// Dialogs, over a dimmed page: every button in the header opens one, and so does the settings
// button beside a switch in the side panel. There is no other kind of menu.
// ---------------------------------------------------------------------------------------------

const anyDialogOpen = () => !!document.querySelector('dialog[open]');
for (const dlg of document.querySelectorAll('dialog.modal')) {
  // a click on the dimmed page beside the dialog, or on a button marked for it, closes the dialog; Esc does so by itself
  let pressedOn = null;
  dlg.addEventListener('pointerdown', (ev) => { pressedOn = ev.target; });
  dlg.addEventListener('click', (ev) => {
    // beside the dialog: only if the press began there too. Dragging over a number and letting go outside must not close it.
    if ((ev.target === dlg && pressedOn === dlg) || ev.target.closest('[data-close-dialog]')) dlg.close();
  });
}

// "New model": on the Import screen nothing is lost, so it acts at once; in the editor it asks first
$('btn-new').addEventListener('click', () => { if (state.screen === 'import') closeModel(); else $('dlg-new').showModal(); });
$('btn-fresh').addEventListener('click', () => { $('dlg-new').close(); closeModel(); });
$('link-save').addEventListener('click', (ev) => { ev.preventDefault(); $('dlg-new').close(); openExport('project'); });

// "Unfold again" replaces the pattern, so it says what it does and asks first
$('btn-reunfold').addEventListener('click', () => $('dlg-reunfold').showModal());
$('btn-reunfold-go').addEventListener('click', () => { $('dlg-reunfold').close(); unfoldNow(); });

// "Size and paper": the card of the Import screen again, working on a draft. "Apply" takes the draft over.
let draft = null;
const sizeView = createView3D($('canvas-size'), $('labels-size'));
const showDraft = () => sizeView.update({ geo: prepare(state.mesh, draft.scale), layout: null, pattern: null, selection: null, view: { ...state.view, box3d: true, colors: false }, preview: { open: false } });
const showDraftSize = sizeForm($('size-form-dialog'), {
  get: () => draft,
  set(change) {
    const next = { ...draft, ...change };
    if (!sizeAllowed(next.scale) || !paperFor(next.paper)) return false;
    draft = { scale: next.scale.slice(), aspect: next.aspect, paper: paperFor(next.paper).key };
    showDraft();
    showDraftSize();
    return true;
  },
});
$('btn-setup').addEventListener('click', () => {
  draft = { scale: state.size.scale.slice(), aspect: state.size.aspect, paper: state.paper };
  showDraft();
  showDraftSize(true);
  $('dlg-size').showModal();
  if (matchMedia('(pointer: fine)').matches) $('size-form-dialog').querySelector('[data-size="h"]').focus();
});
$('btn-size-apply').addEventListener('click', () => { $('dlg-size').close(); setSize(draft); });

// A switch of the side panel that has more to set: the button beside it opens the dialog it names.
// The focus goes to the first setting; to a text field only where that does not bring up a keyboard.
for (const btn of document.querySelectorAll('[data-dialog]')) {
  btn.addEventListener('click', () => {
    const dlg = $(btn.dataset.dialog), first = dlg.querySelector('input');
    dlg.showModal();
    if (first.type === 'checkbox' || matchMedia('(pointer: fine)').matches) first.focus();
  });
}

// ---------------------------------------------------------------------------------------------
// Export dialog
// ---------------------------------------------------------------------------------------------

const dialog = $('dlg-export');
const chosenFormat = () => dialog.querySelector('input[name="fmt"]:checked');

/** The button names the chosen format, and two notes say what the file will lack. */
function showFormat() {
  const format = chosenFormat().value;
  $('download-text').textContent = chosenFormat().dataset.cta;
  // only the PDF cuts the sheet into pages; the project file holds the pattern as it is
  say($('export-warn'), format !== 'project' && beyondPage() && (format === 'pdf' ? `${beyondPage()} The PDF leaves out what lies beyond a page.` : beyondPage()));
  // the file shows what the switches of the side panel show; without edge numbers nobody can tell which edges belong together
  say($('export-note'), (format === 'pdf' || format === 'svg') && !state.view.edgeIds && 'Edge numbers are switched off: the pattern will not show which edges to glue together.');
}

function openExport(format) {
  if (format) dialog.querySelector(`input[value="${format}"]`).checked = true;
  showFormat();
  dialog.showModal();
  chosenFormat().focus(); // the arrow keys then move between the formats
}

/** Build the chosen file. Returns { name, data, type }. */
function buildExport(format) {
  const doc = { name: state.name, geo: state.geo, pattern: state.pattern, layout: state.layout, view: state.view };
  switch (format) {
    case 'pdf': return { name: fileName(state.name, 'pdf'), data: toPDF(doc), type: 'application/pdf' };
    case 'dxf': return { name: fileName(state.name, 'dxf'), data: toDXF(doc), type: 'application/dxf' };
    case 'svg': return { name: fileName(state.name, 'svg'), data: toSVG(doc), type: 'image/svg+xml' };
    default: return { name: fileName(state.name, 'papercraft.json'), data: toProject(state), type: 'application/json' };
  }
}

function download({ name, data, type }) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('btn-export').addEventListener('click', () => openExport());
dialog.addEventListener('change', showFormat);
$('btn-download').addEventListener('click', () => {
  const format = chosenFormat().value;
  download(buildExport(format));
  if (format === 'project') markSaved(); // the project file holds everything: nothing is unsaved now
  dialog.close();
});

// ---------------------------------------------------------------------------------------------
// Editor: divider, side panel, tool bar, switches, unfolding preview
// ---------------------------------------------------------------------------------------------

// Divider: the 3D pane takes 30 to 70 percent of the room left of the side panel
const editor = $('screen-unfold'), divider = $('divider');
let split = 50;
function setSplit(v) {
  split = Math.max(30, Math.min(70, Math.round(v)));
  editor.style.setProperty('--split', split);
  divider.setAttribute('aria-valuenow', split);
}
let dividing = false;
divider.addEventListener('pointerdown', (ev) => {
  if (dividing) return; // one pointer at a time
  dividing = true;
  divider.setPointerCapture(ev.pointerId);
  const move = (e) => {
    const r = editor.getBoundingClientRect(), side = $('panel').hidden || overPanes.matches ? 0 : $('panel').getBoundingClientRect().width;
    setSplit(((e.clientX - r.left) / (r.width - side)) * 100);
  };
  const stop = () => { dividing = false; divider.removeEventListener('pointermove', move); divider.removeEventListener('pointerup', stop); divider.removeEventListener('pointercancel', stop); };
  divider.addEventListener('pointermove', move);
  divider.addEventListener('pointerup', stop);
  divider.addEventListener('pointercancel', stop);
});
divider.addEventListener('keydown', (ev) => {
  if (ev.key === 'ArrowLeft') setSplit(split - 2);
  else if (ev.key === 'ArrowRight') setSplit(split + 2);
  else if (ev.key === 'Home') setSplit(50);
  else return;
  ev.preventDefault();
});

// Side panel: its X hides it, the icon at the top right of the 2D pane shows it again.
// On a wide screen it stands beside the panes. Below that (the same width is written in styles.css) it lies over them:
// it then starts closed, and a press beside it closes it again.
const overPanes = matchMedia('(max-width: 1119px)');
function showPanel(show, focus = true) {
  $('panel').hidden = !show;
  $('btn-show-panel').hidden = show;
  $('btn-show-panel').setAttribute('aria-expanded', String(show));
  if (focus) (show ? $('btn-hide-panel') : $('btn-show-panel')).focus();
}
$('btn-hide-panel').addEventListener('click', () => showPanel(false));
$('btn-show-panel').addEventListener('click', () => showPanel(true));
const placePanel = () => showPanel(!overPanes.matches, false);
overPanes.addEventListener('change', placePanel);
placePanel();
document.addEventListener('pointerdown', (ev) => {
  if (overPanes.matches && !$('panel').hidden && !ev.target.closest('#panel, #btn-show-panel, dialog')) showPanel(false, false);
});

// Tool bar
for (const btn of document.querySelectorAll('[data-tool]')) {
  // choosing the Edges tool a second time returns to Select
  btn.addEventListener('click', () => setTool(btn.dataset.tool === state.tool ? 'select' : btn.dataset.tool));
}
on('tool', () => {
  for (const btn of document.querySelectorAll('[data-tool]')) btn.setAttribute('aria-pressed', String(btn.dataset.tool === state.tool));
});
$('btn-undo').addEventListener('click', undo);
$('btn-redo').addEventListener('click', redo);
$('btn-arrange').addEventListener('click', arrangeAll);

// Arrange settings: the switch in the side panel packs the parts closely, its dialog holds the gap between them.
// A change arranges the pattern again at once, as one step that can be undone.
$('arrange-tight').addEventListener('change', (ev) => setArrange({ tight: ev.target.checked }));
$('arrange-gap').addEventListener('input', (ev) => { $('arrange-gap-text').textContent = `${ev.target.value} mm`; }); // while dragging: only the number
$('arrange-gap').addEventListener('change', (ev) => setArrange({ gap: Number(ev.target.value) }));                   // on release: arrange
$('arrange-reset').addEventListener('click', () => setArrange({ gap: ARRANGE_DEFAULTS.gap }));
$('arrange-reset').textContent = `Reset to ${ARRANGE_DEFAULTS.gap} mm`;
function showArrange() {
  $('arrange-tight').checked = state.arrange.tight;
  $('arrange-gap').min = GAP_LIMITS.min; $('arrange-gap').max = GAP_LIMITS.max;
  $('arrange-gap').value = state.arrange.gap;
  $('arrange-gap-text').textContent = `${state.arrange.gap} mm`;
  $('arrange-reset').disabled = state.arrange.gap === ARRANGE_DEFAULTS.gap;
}
on('arrange', showArrange);
$('btn-zoom').addEventListener('click', () => patternView.fit());
$('btn-zoom-in').addEventListener('click', () => patternView.zoomBy(GESTURE.keyZoom));
$('btn-zoom-out').addEventListener('click', () => patternView.zoomBy(1 / GESTURE.keyZoom));
on('history', () => {
  $('btn-undo').setAttribute('aria-disabled', String(!state.canUndo));
  $('btn-redo').setAttribute('aria-disabled', String(!state.canRedo));
});

// Switches for what is shown: under the 3D pane, in the side panel, and in the settings dialogs of two of them
const viewSwitches = [...document.querySelectorAll('[data-view]')];
for (const input of viewSwitches) input.addEventListener('change', () => setView(input.dataset.view, input.checked));
const threshold = $('threshold'); // in the dialog of "Hide nearly flat fold lines"
threshold.addEventListener('input', () => {
  const v = typed(threshold), ok = v >= THRESHOLD_LIMITS.min && v <= THRESHOLD_LIMITS.max;
  if (ok || threshold.value.trim() === '') threshold.removeAttribute('aria-invalid'); else threshold.setAttribute('aria-invalid', 'true');
  if (ok) setView('threshold', v);
});
threshold.addEventListener('change', () => { threshold.removeAttribute('aria-invalid'); threshold.value = fmt(state.view.threshold); });
threshold.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') $('dlg-flat').close(); }); // Enter, or "Done" on a phone's keyboard
function showViewSettings() {
  for (const input of viewSwitches) input.checked = !!state.view[input.dataset.view];
  if (document.activeElement !== threshold) threshold.value = fmt(state.view.threshold);
}
on('view', showViewSettings);

// Which part is selected shows on the part itself, in both panes. Screen readers are told in words.
let told = null;
on('selection pattern', () => {
  const lp = selectedPart(), text = lp ? `Part ${lp.part.letter}${lp.part.name ? ', ' + lp.part.name : ''}, selected, on page ${lp.page + 1}.` : '';
  if (text !== told) $('sel-live').textContent = told = text;
});

// Side panel: footer

on('pattern size view', () => {
  if (!state.layout) return;
  const { parts, pageCount, paper } = state.layout;
  $('foot-parts').textContent = `${plural(parts.length, 'part', 'parts')} on ${plural(pageCount, 'page', 'pages')}`;
  $('pattern').setAttribute('aria-label', `Pattern: ${$('foot-parts').textContent}`);
  $('foot-size').textContent = paper.label;
  // two things the user has to act on, and neither shows at fit zoom
  say($('foot-warn'), beyondPage() && `${beyondPage()} Arrange again, split what is too large, or choose larger paper.`);
  const bare = state.layout.edgeNumber.size - state.layout.flapCount; // a cut edge without room gets no flap; it has to be glued edge to edge
  say($('foot-flaps'), bare && state.view.flaps ? `${plural(bare, 'edge has', 'edges have')} no room for a flap. Glue ${bare === 1 ? 'it' : 'them'} edge to edge.` : '');
});

// Unfolding preview: "Play unfolding" swaps the button for a playback bar
const PREVIEW_MS = 8000;
let lastFrame = 0, ticking = false;
function tick(now) {
  if (!state.preview.playing) { ticking = false; return; }
  // a frame never counts for more than a tenth of a second, so the preview does not jump ahead after the tab was in the background
  const t = Math.min(1, state.preview.t + Math.min(now - lastFrame, 100) / PREVIEW_MS);
  lastFrame = now;
  setPreview({ t, playing: t < 1 }); // stops at the end
  requestAnimationFrame(tick);
}
function play(fromStart) {
  lastFrame = performance.now();
  setPreview({ open: true, playing: true, t: fromStart || state.preview.t >= 1 ? 0 : state.preview.t });
  if (!ticking) { ticking = true; requestAnimationFrame(tick); } // never two loops at once
}
$('btn-play').addEventListener('click', () => { play(true); $('btn-playpause').focus(); });
$('btn-playpause').addEventListener('click', () => { if (state.preview.playing) setPreview({ playing: false }); else play(false); });
$('play-range').addEventListener('input', (ev) => setPreview({ t: Number(ev.target.value) / 100, playing: false }));
$('btn-close-preview').addEventListener('click', () => { setPreview({ open: false, playing: false }); $('btn-play').focus(); });
on('preview', () => {
  const { open, playing, t } = state.preview, percent = Math.round(t * 100);
  $('playbar').hidden = !open;
  $('btn-play').hidden = open;
  $('preview-tag').hidden = !open;
  $('ico-play').style.display = playing ? 'none' : '';
  $('ico-pause').style.display = playing ? '' : 'none';
  $('btn-playpause').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('play-range').value = percent;
  $('play-range').setAttribute('aria-valuetext', `${percent}% unfolded`);
  $('play-pos').textContent = percent + '%';
});

// ---------------------------------------------------------------------------------------------
// Hover text: one tooltip for the whole app
// ---------------------------------------------------------------------------------------------
// What a control does stands in its `data-tip`. A button that shows only an icon is named by its
// aria-label, and its key by aria-keyshortcuts. The text shows beside the control while a mouse rests
// on it or the keyboard focus is on it, and screen readers get it as the control's description.
// A finger gets none: what is needed to use the app never stands here alone.

const tip = $('tip'), TIP_DELAY = 400, TIP_GAP = 8; // ms a mouse must rest; px between control and text, and to the window's edge
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
let tipOwner = null, tipTimer = 0;

const tipTarget = (node) => (node instanceof Element ? node.closest('[data-tip], .tool, .btn--icon') : null);
/** The hover text of a control: what it does, or its name, then its first key in brackets. */
function tipText(el) {
  const text = el.dataset.tip || el.getAttribute('aria-label') || '';
  const key = (el.getAttribute('aria-keyshortcuts') || '').split(' ')[0].replace('Control', MAC ? 'Cmd' : 'Ctrl').replace('Escape', 'Esc');
  return key ? `${text} (${key})` : text;
}
function showTip(el) {
  const text = tipText(el);
  if (!text || !el.isConnected) return;
  (el.closest('dialog') || document.querySelector('.app')).append(tip); // an open dialog lies over all else, so the text goes inside it
  tip.textContent = text;
  tip.hidden = false;
  // under the control, or above it where there is no room below; never over the window's edge
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const x = Math.max(TIP_GAP, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - TIP_GAP));
  const y = r.bottom + h + 2 * TIP_GAP <= innerHeight ? r.bottom + TIP_GAP : r.top - h - TIP_GAP;
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
function hideTip() { clearTimeout(tipTimer); tipOwner = null; tip.hidden = true; }

document.addEventListener('pointerover', (ev) => {
  const el = ev.pointerType === 'mouse' ? tipTarget(ev.target) : null;
  if (el === tipOwner) return; // still on the same control
  hideTip();
  if (el) { tipOwner = el; tipTimer = setTimeout(() => showTip(el), TIP_DELAY); }
});
document.addEventListener('focusin', (ev) => {
  const el = tipTarget(ev.target);
  hideTip();
  if (el && ev.target.matches(':focus-visible')) { tipOwner = el; showTip(el); } // reached with the keyboard
});
for (const type of ['focusout', 'pointerdown', 'wheel', 'scroll']) document.addEventListener(type, hideTip, true);
document.documentElement.addEventListener('pointerleave', hideTip);
// the same words for screen readers, as the description of the control itself
for (const el of document.querySelectorAll('[data-tip]')) {
  const control = el.matches('button, input, select, a, [tabindex]') ? el : el.querySelector('input, select');
  if (control) control.setAttribute('aria-description', el.dataset.tip);
}

// ---------------------------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------------------------

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { // one step back: hide the hover text, else close the side panel if it lies over the panes, else leave the Edges tool, else clear the selection
    if (anyDialogOpen()) return; // a dialog closes itself
    if (!tip.hidden) hideTip();
    else if (overPanes.matches && !$('panel').hidden) showPanel(false);
    else if (state.tool !== 'select') setTool('select');
    else select(null);
    return;
  }
  if (state.screen !== 'unfold' || anyDialogOpen()) return;
  const at = ev.target;
  const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase();

  // Undo and redo work everywhere except where they belong to the text being typed
  if (mod && (key === 'z' || key === 'y') && !at.closest('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea')) {
    ev.preventDefault();
    if (key === 'y' || ev.shiftKey) redo(); else undo();
    return;
  }
  if (mod || ev.altKey) return;

  // Plus, minus and 0 zoom the pattern while the focus is on nothing in particular or on the tool bar.
  // With the focus on the pattern, view2d.js hears them itself; on the model they zoom the model.
  if (at === document.body || at.closest('.toolbar, .zoombar')) {
    const zoom = { '+': GESTURE.keyZoom, '=': GESTURE.keyZoom, '-': 1 / GESTURE.keyZoom }[ev.key];
    if (zoom) { patternView.zoomBy(zoom); return; }
    if (ev.key === '0') { patternView.fit(); return; }
  }

  // A selected part moves with the arrow keys and turns with R, while the focus is on the pattern or
  // on nothing in particular. Anywhere else these keys belong to the control that has the focus.
  const lp = selectedPart();
  if (!lp || !(at === document.body || at.closest('#pattern'))) return;
  const step = ev.shiftKey ? 10 : 1, part = lp.part;
  const nudge = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
  if (nudge) {
    ev.preventDefault();
    movePart(part.id, part.x + nudge[0], part.y + nudge[1], part.rot, `nudge ${part.id}`); // a run of nudges is one undo step
  } else if (key === 'r') {
    ev.preventDefault();
    turnPart(part.id, ((ev.shiftKey ? -1 : 1) * Math.PI) / 4, `turn ${part.id}`);
  }
});

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

showViewSettings();
showArrange();

// The typeface comes from Google Fonts. It is asked for only now, when the app already runs: a style
// sheet in the page's head would hold everything up until that server answers, or fails to.
// Until the font arrives, and without it, the system font is used.
const font = document.createElement('link');
font.rel = 'stylesheet';
font.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
document.head.append(font);

// index.html#sample opens the editor with the sample model: a shortcut for demos and checks
if (location.hash === '#sample') {
  const { mesh, name } = sampleModel();
  loadModel(mesh, name);
  unfoldNow();
}

// for the browser console and for automated checks
window.paperCraft = { state, buildExport };
