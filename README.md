# Paper Craft

[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://bbl-dres.github.io/paper-craft/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> [!CAUTION]
> Unofficial prototype for demonstration only. It is an independent concept based on the desktop tool Pepakura Designer, not that vendor's product, and not every function of the design study is built.

Browser-based prototype that turns a 3D model into a printable paper pattern: load a model, set its finished size, unfold it, adjust the pattern, download it.

## Demo

**Live demo:** https://bbl-dres.github.io/paper-craft/ (add `#sample` to start with the sample model)

<p align="center">
  <img src="assets/preview-1.jpg" alt="Paper Craft editor: the 3D model beside its 2D pattern, with one part selected in both" width="49%" align="top"/>
  <img src="assets/preview-2.jpg" alt="Paper Craft unfolding preview: the parts half way between folded and flat" width="49%" align="top"/>
</p>

Models are processed locally in the browser. Nothing is uploaded or stored.

## Features

- Read OBJ and STL files, and the app's own project files.
- Unfold the model into parts with glue flaps that do not overlap and fit the paper: A6 to A0, B5, B4, Letter, or a custom size.
- Select, move and turn parts, join or split them along edges, with undo and redo.
- Arrange the parts on pages, packed closely or in rows, with a gap you set.
- View the model in 3D, linked to the pattern, and play the unfolding as an animation.
- Export PDF (print at true size), SVG, DXF, or a project file to continue later.
- Work on a phone, a tablet or a desktop, with mouse, pen, keyboard or touch.
- Static HTML, CSS and JavaScript with no build step and no packages.

Not built yet: textures, the Measure and Note tools, the assembly guide. See the [known limits](docs/implementation-plan.md#9-known-limits).

## Run locally

```bash
python -m http.server 8000
```

Open <http://localhost:8000/>. The app uses JavaScript modules, so it does not run from `file://`. It needs Chrome or Edge 108, Safari 16, Firefox 121, or newer.

To run the tests (Node 22 or later, no packages; the second needs Edge or Chrome):

```bash
node --test
node tests/browser/run.mjs
```

## Documentation

- [Implementation plan](docs/implementation-plan.md): scope, decisions, file structure, modules, data model.
- [Code review](docs/reviews/2026-11-28-code-review.md), [design review](docs/reviews/2026-11-28-design-review.md) and [text review](docs/reviews/2026-11-28-text-review.md): findings and what was done about them.
- [Research](docs/research/mesh-unfolding-and-layout.md): prior art for mesh unfolding and page layout.
- [Design study](docs/wireframes/): the frames this prototype follows.

## License

[MIT License](LICENSE). The Inter typeface is loaded from Google Fonts under the SIL Open Font License.
