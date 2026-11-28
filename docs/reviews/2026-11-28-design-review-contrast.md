# Design review: colour and contrast

Specialist report of 28 November 2026, one of five behind the [design review](2026-11-28-design-review.md). That document records what was done about each finding; the numbers here are the ones it uses (C1 to C13).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's scripts, screenshots and trial style sheets were throw-away and are not kept.

**Method:** WCAG 2.x ratios. "Computed" = from `css/tokens.css` and the shader formula; "sampled" = pixels of 1440×900 Chromium screenshots (Playwright, scale 1), plus a computed-style audit of every text node in 20 states; colour-vision loss simulated with the Machado 2009 matrices. Many-part states were made with the app's own `split()`; trial values were set in the browser only. Repository untouched. Scripts and logs: the reviewer's scratch folder

## Findings

**C1.** **[high] `js/view3d.js:29, 339–340` – "Colours" mode, lines on part colours.** Fold `#5B6168` / cut `#2447D8` on the purple part: lit `#C592EA` 2.59 / 2.92, shaded `#AE81D0` 2.04 / 2.31, `#A479CC` 1.84 / 2.08; need 3 (sampled, `3d-colours-2parts.png`). Computed over all hues: lit worst 2.62 / 2.96, darkest shade 1.50 / 1.70; every hue fails when shaded. A paler palette does not rescue the blue (palest tried: 2.75). Fix: in this mode stroke both line sets with `--c-ink`, cut thick, fold thin: worst 4.27 (computed).

**C2.** **[high] `js/view3d.js:341` – the dark outline of the selected part is never drawn.** It repeats the cut-edge geometry at equal depth and fails the default `LESS` depth test: 0 ink pixels in the canvas (sampled, `3d-selected-front.png`). Selection in 3D is then a tint at 1.55 against unselected faces (sampled `#E4BCA9` / `#F4F2EC`) plus the tag; blue cut edges on the shaded tint reach 2.43–2.83 (sampled faces). In Colours mode the tint `#E6BEAA` is almost part 8's own colour `#F2BA9B` (ΔE00 4.5, computed). Fix: `gl.depthFunc(gl.LEQUAL)` in `setup()`. Browser trial: the outline appears at 7.13–9.92 on the tint (sampled, `3dL-selected-front.png`; computed 5.79–10.48).

**C3.** **[high] `css/styles.css:28–32` with `:359–360` – no visible focus on the three canvases.** `.stage { overflow: hidden }` clips the outline and halo of `#canvas-3d`, `#canvas-size`, `#canvas-import`: no ring pixels when focused (sampled, `focus-canvas-now.png`). Fix: `.stage > canvas:focus-visible { outline-offset: -4px; box-shadow: none; }`, as the divider does. Trial: ink ring on pane 15.26 (sampled, `focus-canvas-inset.png`).

**C4.** **[medium] `css/styles.css:234` – `.modal p` overrides `.error` and `.hint`.** In dialogs both size errors and `#export-warn` render `#3A4046`, not `--c-error` (computed style; sampled, `ui-dlg-size-error.png`). Contrast is fine (10.49) but the error colour is lost; the export warning has no other cue. Fix: `.modal p:not(.error):not(.hint)` → error 6.57, hint 6.26.

**C5.** **[medium] `css/tokens.css:37` – `--c-model-line` on tinted and shaded faces.** On the selected tint: 3.07 on `#D3AE9C`, 2.15 on `#B09182` (sampled, `3d-selected-low.png`); computed darkest 2.03. On plain faces the 3:1 claimed in the token comment holds (3.05–5.59) only at full pixel coverage: the antialiased 1 px line has a median of 2.6–3.3 (sampled). Fix `#3A4046`, see table. Trial: medians on plain faces 3.7–4.7, `#B09182` 3.61 (sampled, `trial-line-selected-back-low.png`).

**C6.** **[medium] `css/tokens.css:12` – `--c-border`** is 2.87 on pane (`#btn-play`, `#btn-show-panel`, divider grip; sampled, `ui-editor.png`), 2.85 on tint (button in the drag-over drop zone, computed), 2.72 on flap (`.edge-hi--off`, computed); need 3. Fix `#7C838B`, see table. Disabled tool icons become 3.83, still far from enabled 10.49.

**C7.** **[medium] Colour meaning.** Orange marks hover, not selection: `.edge-hi` (`css/styles.css:522`) on the edge under the pointer, with Select and with Edges (sampled `#C2410C`, `2d-select-hover.png`). Blue marks things that do nothing: edge numbers `.pt-id` (`:502`), the "Prototype" tag (`:168`), 3D cut edges. Fix: `.edge-hi` → `--c-action` (7.08 paper, 5.73 flap); `.pt-id` → `--c-ink-2` (10.49 / 8.50); "Prototype" as `tag--plain`; for cut edges, either write the second meaning into the rules or draw them in ink.

**C8.** **[medium] `css/styles.css:488` – page edge.** `.pg` hairline: 1.13 against pane, 1.32 against paper; paper against pane 1.17 (sampled, `2d-page-edge.png`). The page limit is information; need 3. Fix: `stroke: var(--c-border)` → 3.28 / 3.83 with the new value.

**C9.** **[low] `css/styles.css:498` – guide lines.** Dotted 1 px `--c-border`: peak 2.61 on paper, 2.11 on flap (sampled, `guide-z100-only.png`; nominal 3.36 / 2.72). Fix: `--c-ink-3`, nominal 6.26 / 5.07.

**C10.** **[low] `css/tokens.css:83–84` – mountain vs valley** differ by dash pattern only, and weakly. At 100 % the valley's 2 px gap is one clear pixel plus one at 4.2, and its dot is 1 px; at fit zoom marks are 4.83, gaps 1.67 (sampled, `valley2-fit-pt-valley.png`). Fix, for example: `--dash-valley: 8 3 2 3`.

**C11.** **[low] `js/view3d.js:28–29` – part colours rely on hue.** Simulated deuteranopia: parts 4/5 ΔE00 7.2, 8/9 11.8 (protanopia 8.7), 2/7 1.4 (computed; `cvd-deutan-3d-colours-many-names.png`). Outlines and "Part names" tags carry it; alternate lightness by part number if colour must stand alone.

**C12.** **[low] Native controls.** Empty slider track `#EFEFEF`, edge `#B2B2B2`: 1.15 / 2.12 on white (sampled, `ui-arrange.png`). Disabled checkbox box `#D1D1D1` is 1.53 while its label stays 17.82 (sampled, `ui-more-options.png`): the state is nearly invisible. Fix: `.switch:has(input:disabled) { color: var(--c-ink-3); }` (6.26); style the track with `--c-border`.

**C13.** **[low] `css/styles.css:503` – fold angles** in `--c-ink-3` at 7 px (zoom 100 %): darkest glyph pixel 3.80 minimum, 6.31 median (sampled, `2d-z100.png`). Fix: `--c-ink-2` (10.49). At fit zoom all pattern labels are 2–2.5 px high: size, not colour.

## Proposed token changes

| token | now | proposed | ratios before → after (computed) |
|---|---|---|---|
| `--c-model-line` | `#5B6168` | `#3A4046` | plain face lit / darkest 5.69 / 3.04 → 9.54 / 5.09; selected tint 3.68 / 2.03 → 6.17 / 3.41; bounding box on pane 5.36 → 8.98 |
| `--c-border` | `#868D95` | `#7C838B` | surface 3.36 → 3.83; bg 3.04 → 3.47; pane 2.87 → 3.28; tint 2.85 → 3.25; flap 2.72 → 3.11 |

No new token is needed; all other tokens stay, and the rest are usage changes (findings 1, 7, 8, 9, 13). Neither change breaks a pair: both only darken marks on light surfaces. Fold line against cut blue remains a hue-and-width difference (luminance 1.13 → 1.48).

## Contrast table

Computed from tokens; s = sampled. Columns: surface / bg / pane / tint / flap.

| foreground | ratios | need |
|---|---|---|
| ink | 17.82 / 16.14 / 15.26 / 15.12 / 14.44 | 4.5 |
| ink-2 | 10.49 / 9.50 / 8.98 / 8.90 / 8.50 | 4.5 |
| ink-3 | 6.26 / 5.67 / 5.36 / 5.31 / 5.07 | 4.5 |
| action | 7.08 / 6.41 / 6.06 / 6.01 / 5.73 | 4.5 |
| action-hover | 9.83 / 8.90 / 8.42 / 8.34 / 7.96 | 4.5 |
| error | 6.57 / 5.95 / 5.63 / 5.58 / 5.33 | 4.5 |
| select | 5.18 / 4.69 / 4.43 / 4.39 / 4.20 | 3 as line; as text only on its white halo, 5.18 s |
| ok (icon only) | 5.02 / 4.55 / 4.30 | 3 |
| border | 3.36 / 3.04 / **2.87** / **2.85** / **2.72** | 3 |
| line | 1.35 / 1.22 / 1.15 | separator only |
| white on action / action-hover / ink / ink-2 / select | 7.08 / 9.83 / 17.82 / 10.49 / 5.18 | 4.5 |
| checkbox box `#767676` s | 4.54 surface, 3.89 pane; radio 3.84 | 3 |
| focus ring on its white halo s | 17.82; divider ring on pane 15.26 | 3 |
| pressed-tool ring s | 7.08 surface, 6.01 tint | 3 |
| 2D selection box | 5.18 paper s; 4.43 pane | 3 |
| 2D cut and fold lines s | 17.82 paper, 14.44 flap | 3 |
| edge numbers s | 9.83 paper, 7.96 flap | 4.5 |
| 3D plain faces, fold / cut | 3.05–5.59 / 3.45–6.32 | 3 |
| disabled (exempt) | button text 4.66, primary 2.98, tool icon 3.36 s, field text 5.67 | – |
| modal against scrim s | 4.66 over surface `#737476`, 5.17 over pane `#6B6D6E` | – |

## Checked and sound

- Every HTML text pair in 20 states: lowest enabled 5.18 (white on orange). Covers hints, labels, units, legend, page caption, tooltips, tags, dark and primary buttons with hover, error text outside dialogs, text on tint. No placeholders exist.
- The earlier numbers are right. The orange X/Y letters are not borderline: with their white stroke they measure 5.18 (sampled).
- Focus ring on the other 29 tab stops, including blue, dark and pressed controls and pattern parts.
- Tool states differ by ring, fill and lightness, not hue; a checked option keeps its radio dot; an invalid field has a 2 px border and a message.
- Orange vs blue under deuteranopia / protanopia: ΔE00 65 / 59. Orange vs error red is close for everyone (9.1) but never shares a role. Cut vs fold in 3D also differ by width.
- 2D lines, dimension labels (15.26), dialogs, scrim.
