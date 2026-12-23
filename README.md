# Xtoolbox

English | [简体中文](./README.zh-CN.md)

A standalone, modular Userscript productivity toolkit for X (Twitter) (`v1.4.0`). Natively integrated into the X left navigation bar (no intrusive floating orb), press `Alt+X` to open the centered frosted-glass Control Center. Automatically adapts to X's Black, Dim, and Light themes, follows the page language by default, and lets you manually switch between **中文 / EN** right from the Control Center header.

## Screenshots

| Minimal Layout (Dark Theme + Icon-Only Sidebar) | Compact Media (Light Theme + Full Sidebar Entry) |
| :---: | :---: |
| ![Minimal Layout · Dark Theme](./docs/screenshots/minimal-dark.png) | ![Compact Media · Light Theme](./docs/screenshots/media-light.png) |

| Keyword Filter (Dark Theme) | Image Viewer (Dim Theme) |
| :---: | :---: |
| ![Keyword Filter · Dark Theme](./docs/screenshots/filter-dark.png) | ![Image Viewer · Dim Theme](./docs/screenshots/viewer-dim.png) |

## Core Modules

- **Minimal Layout**: Hides the right sidebar (while keeping the search box), promoted posts, topic suggestions, and unused nav clutter; customizable timeline width (`600 / 800 / 1000 px`) with multi-breakpoint responsive layout support.
- **Compact Media**: Caps media heights across timelines, replies, and link/article covers, with Contain / Cover fit modes, real-time height slider, hover full-image preview, and video autoplay blocking.
- **Image Viewer**: Enhances X photo modals with mouse-wheel zoom, drag-to-pan, 90° rotation, and one-click reset via an on-demand dark frosted toolbar that automatically avoids the bottom action bar.
- **Keyword Filter**: Locally filters posts by keyword, regular expression, or username, with inline one-click quick-block buttons and optional WebDAV cloud sync (credentials isolated in Userscript GM storage). Ships with an empty rule list—fully under your control.
- **Author Origin**: Displays each author's X "Account based in" country/region badge (with Twemoji SVG flags for Windows/Edge compatibility and proxy/VPN warning markers) inline on timelines and quoted posts, featuring viewport lazy-loading, a 30-day local cache, and automatic HTTP 429 rate-limit backoff.

## Installation & Usage

1. Install the Tampermonkey or Violentmonkey browser extension.
2. One-click install: [Install xtoolbox.user.js](https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.user.js) (see [Releases](https://github.com/kk-cao/Xtoolbox/releases) for past versions; automatic update checks are built in).
3. Open or refresh `https://x.com` or `https://twitter.com`, click **Xtoolbox** in the left navigation bar, or press `Alt+X` to open the Control Center, toggle modules on demand, or switch UI language (`中文 / EN`) in the header.

## Development & Testing

Requirements: Node.js 20+. The only dev dependency is `esbuild`.

```bash
npm install          # Install esbuild
npm run build        # Build dist/xtoolbox.user.js and dist/xtoolbox.meta.js
npm run build:watch  # Watch source files and rebuild automatically
npm test             # Run all 8 native Node unit test suites
npm run check        # Full build + unit tests + bundle smoke checks
```

## Directory Structure

```text
Xtoolbox/
├─ docs/screenshots/         # README preview screenshots
├─ scripts/build.mjs         # esbuild bundler (readable IIFE + syntax verification)
├─ src/
│  ├─ meta.js                # UserScript metadata & auto-update URLs
│  ├─ index.js               # Top-level guards, module wiring & throttled scheduler
│  ├─ core/                  # shared.js (storage/style keeper/i18n/icons/controls) & router.js
│  ├─ ui/                    # tokens.css.js (theme tokens) & shell.js (entry & Control Center)
│  └─ modules/               # minimal / short-media / viewer / xblock / location feature modules
└─ tests/                    # 8 zero-dependency native unit & bundle smoke test suites
```

## License & Acknowledgments

Open-sourced under the [MIT License](./LICENSE). Feature ideas were inspired by the MIT-licensed project `X 轻净工具箱`.
