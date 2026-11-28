# Design review: tokens and hard-coded styles

Specialist report of 28 November 2026, one of five behind the [design review](2026-11-28-design-review.md). That document records what was done about each finding; the numbers here are the ones it uses (T1 to T14).

The reviewer had read access only and changed nothing. File and line references are to the code as it was before the changes. The reviewer's scripts, screenshots and trial style sheets were throw-away and are not kept.

**Method.** Scripted an inventory of `css/styles.css` (770 declarations, every literal by family, token use counts) and of style literals in `index.html` and the UI scripts; a computed-style census of every visible element in 11 app states; and a patch test that serves modified copies of the style sheets from the scratch folder and diffs every element box and screenshot against the original. "(run)" = measured in Chromium; the rest is from reading. Bare line numbers are `css/styles.css`. The repository was not touched.

The rendering-neutral patch (findings 2, 4, 5 and the 12px replacements in 8) moved no box and no pixel in 11 states at 1440 px and 800 px, and cuts non-zero px literals from 120 to 89.

## Findings

**T1.** **[high] :234** – `.modal p { color: var(--c-ink-2) }` outranks `.error` (:51) and `.hint` (:49). (run) In the "Size and paper" dialog the error "Enter a number above 0." computes to rgb(58,64,70), as does `#export-warn`; the same form on Import gives `--c-error`. `.dropzone .error` (:321) matches nothing; `.panel__foot .error` (:436) is redundant. Fix: `:where(.modal) p {…}`, delete :321 and :436 (run: colours correct).

**T2.** **[high] :247-248, :355, :397, :402, :407, :411, :356, :420, :272/:277** – bar measures are bare numbers off the space scale: 6px ×6, 56px ×3, 61px ×2, and `--header-h: 65px` with 10px padding. They are sums: 56 = 44 + 2·6, 61 = 44 + 2·8 + 1, 65 = 44 + 2·10 + 1. Fix: `--bar-pad`, `--bar-h`, `--strip-h` (table). Separate decision: header padding 10px → `var(--sp-2)` makes the header 61px like the pane feet, **−4px** (run); otherwise keep `--header-h` and the 10px.

**T3.** **[medium] :111, :215, :281, :435, :326** – 10px and 2px gaps off the scale. `.tip` and `.popover--up` `calc(100% + 10px)` → `var(--sp-3)` (**2px** higher, run); `.brand` gap → `var(--sp-2)` (**−2px**, run); `.panel__foot` gap 2px → `var(--sp-1)` (**+2px per line**, run); `.namecard .icon` margin 10px → `calc((var(--control-h) - 24px) / 2)` (0 px).

**T4.** **[medium] :441, :435, :203, :215, :392, :222, :150, :255, :233, :301; app.js:161** – numbers that are sums of tokens; write the sum (0 px, run): `30px` → `calc(var(--check) + var(--sp-3))`; `76px` → `calc(var(--control-h) + 2 * var(--sp-4))`; `32px` ×3 → `2 * var(--sp-4)`; `48px` → `2 * var(--sp-6)`; `18px` ×4 → `var(--check)`; `960px` ×2 → `var(--content-w)`. app.js `+ 18px` repeats `.title-input` padding and border: let JS set `--chars`, CSS compute `calc(var(--chars) * 1ch + 2 * var(--sp-2) + 2px)` (0 px, run).

**T5.** **[medium] :196-218, :283, :352, :407, :433** – literals in declarations that never apply: delete, do not tokenise. `.popover` `top: 58px; width: 340px` is always overridden by `.popover--up`, the only popover (merge the two); `.popover--confirm` and `.popover__foot--end` are unused; `.menu` (:196) is undone by :214. Min-heights 24px, 38px, 56px (`.playbar`), 36px change nothing when removed (run).

**T6.** **[medium] :28-32, :507-509; view2d.js:117-118** – the focus ring exists three times with two geometries: controls have ink at 2–4px, halo 0–5px; parts have ink at 4–6px, halo 2–8px (run), though :507 says "the same ring". Fix: view2d.js offsets 5/10 → 3/6 as a named constant (**2px** closer), or draw it as an HTML element in `.stage__labels` sharing the `:focus-visible` rule.

**T7.** **[medium] tokens.css:63; :82, :326** – `--icon-stroke: 1.6` is in icon units, so "1.6px stroke" fails for three icons (run): 1.28px (index.html:36, 16px from a 20 grid), 1.92px (index.html:53), 2px (index.html:66, override at :326). Fix: `--icon-stroke: 1.6px`, `.icon > * { vector-effect: non-scaling-stroke }`, delete the override (run: every icon 1.6px). Sizes 22px (index.html:311) and 24px (index.html:66) break "16 or 20": snap or record as exceptions.

**T8.** **[medium] :216, :238, :282, :319, :332, :353, :489, :519** – heading styles repeated and drifting. Of the 20px headings, :319 lacks the `-0.01em` of :238 and :332 (run). Of the 16px ones, only :353 sets `line-height: 22px` (others 22.4px). Fix: one grouped rule per size, drop :353's line-height (+0.39px, run); tracking and line-height then occur once and need no token. Tracking on :319 narrows it by **4px** (run). `12px` at :489, :519 → `var(--fs-12)`.

**T9.** **[low] :422-424** – legend lines are 1.6px; the lines they explain are 1.2px (cut) and 1px (folds), :496-499. Fix: use `.pt-cut`, `.pt-mountain`, `.pt-valley` on index.html:171-173 and delete the legend rules.

**T10.** **[low] tokens.css:12/17/22/72/79** – names and comments. `--c-action-hover` is a text colour in 3 of 6 uses (:103, :168, :502); `--sh-page-colour` is a colour among shadows; `--c-border` also colours disabled icons and guide lines (:104, :498, :523); `--c-bg` also disabled fields (:137, :260); `--z-float` has no comment. `--z-pop` (10) sits inside the tool bar's stacking context (2), so it is below `--z-float` (5) (run): harmless today, worth a comment.

**T11.** **[low] :463** – the breakpoint 960 exists only as a number. Custom properties do not work in `@media`: add a "Breakpoints" comment in tokens.css giving 960px (= `--content-w`) and where it is repeated.

**T12.** **[low] view2d.js:111/144/154-166/190; view3d.js:26/29/75/78** – visual constants in code. Keep them in JS, named at the top of each file: widget geometry, `padBottom = 104` (tool bar 56 + 16 + 32), shade floor 0.74 (the "3:1" comment at tokens.css:37 depends on it), part colours 0.76/0.2, selection mix 0.7/0.3. `colour.border` reads `--c-line`. `token()` reads hex only: say so in tokens.css. Page-number size 3.5 is written in view2d.js:62 and export.js:113/189: one constant in unfold.js.

**T13.** **[low] :506-525** – near-duplicate overlay strokes: lines 1.8/2/2.5px, halos 5/6px, hit widths 16/18px. Snap to 2px, 6px and one hit width (≤0.5px each); they stay literals.

**T14.** **[low] docs/implementation-plan.md:161/162/172/176** – the token table disagrees with tokens.css (`--c-model-line` #7A8088 vs #5B6168, font stack, `--sh-page`, no `--z-raised`). Replace it with a pointer to tokens.css.

## Proposed token set

| token | value | replaces | where |
|---|---|---|---|
| `--check` (add) | `18px` | 4 literals, derives 30px | :150, :255, :441 |
| `--bar-pad` (add) | `6px` | 6 | :248, :397, :402, :411 |
| `--bar-h` (add) | `calc(var(--control-h) + 2 * var(--bar-pad))` = 56px | 3 | :247, :355 (:407 deleted) |
| `--strip-h` (replaces `--header-h`) | `calc(var(--control-h) + 2 * var(--sp-2) + 1px)` = 61px | 2 + one token | :356, :420, :272 (**header −4px**) |
| `--content-w` (add) | `960px` | 2 | :233, :301 |
| `--icon-stroke` (change) | `1.6px` | 1 override | :82, :326 |
| `--c-action-hover` → `--c-action-strong` | unchanged | 6 uses | :24, :74, :103, :168, :502 |
| `--sh-page-colour` → `--c-page-shadow` | unchanged | 1 use | :488 |

Net +4 tokens. No new type, space, radius, shadow, border, duration or line-height tokens.

## Literals that should stay

- Border and outline widths: only 1px (×15) and 2px (×7), used consistently (hairline; state and emphasis).
- One-place measures, per the style sheet's own policy: Import padding 40/48 (:300), drop zone 32 (:312), dialog and popover widths, min-heights 420/560/640, flex bases, field widths, badge 36, divider 24.
- `.playbar__pos` 44px (:417): a text width, not `--control-h`.
- `.tag`/`.dim` 2px padding, opacity 0.6 (:79, the only one), dashes `1 3` (:498) and `3 3` (index.html:53), line-height 1.4 and 1.2.
- Icon `width`/`height` attributes: they cannot hold tokens, and use is consistent (16 beside text, 20 alone).
- `rgba(21, 24, 27, α)` ×6 inside tokens.css, the favicon colour (index.html:10), `--px` and `--split` (runtime state), the computed part colours in the shader, everything in export.js.

## Checked and sound

- No hex or rgb colour in styles.css, the markup (favicon aside), view2d.js, view3d.js or app.js; no inline `style` attribute.
- All 53 tokens are used. 17 are used once, which is fine for named colours, scale ends, shadows and layers; `--header-h` and `--panel-w` are one-place measures, against the style sheet's own policy (finding 2 resolves the first).
- In effect across 11 states (run): font sizes only 12/14/16/20/28, weights 400–700, one font stack, radii 6/8/12 plus the round button, z-index 2/5/10, shadows only from tokens.
- No transition or animation anywhere: no duration tokens needed.
- The space scale 4…24 is sufficient once findings 2–4 are applied.

Scripts (`inventory.py`, `census.py`, `checks.py`, `patch.py`, `compare.py`), patched style sheets (`neutral`, `snap`) and screenshots are in the reviewer's scratch folder
