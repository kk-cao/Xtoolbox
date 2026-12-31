# Xtoolbox

English | [简体中文](./README.zh-CN.md)

A standalone, modular Userscript productivity toolkit for X (Twitter) (`v1.5.0`). Natively integrated into the X left navigation bar (no intrusive floating orb), press `Alt+X` to open the centered frosted-glass Control Center. Automatically adapts to X's Black, Dim, and Light themes, follows the page language by default, and lets you manually switch between **中文 / EN** right from the Control Center header.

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
- **Media Download** lets you choose video quality, save original photos or animated GIFs, and package selected attachments into one ZIP.
- **Image Viewer**: Enhances X photo modals with mouse-wheel zoom, drag-to-pan, 90° rotation, and one-click reset via an on-demand dark frosted toolbar that automatically avoids the bottom action bar.
- **Keyword Filter**: Locally filters posts by keyword, regular expression, or username, with inline one-click quick-block buttons and optional WebDAV cloud sync (credentials isolated in Userscript GM storage). Ships with an empty rule list—fully under your control.
- **Author Origin**: Displays each author's X "Account based in" country/region badge (with Twemoji SVG flags for Windows/Edge compatibility and proxy/VPN warning markers) inline on timelines and quoted posts, featuring viewport lazy-loading, a 30-day local cache, and automatic HTTP 429 rate-limit backoff.

## Installation & Usage

1. Install the Tampermonkey or Violentmonkey browser extension.
2. One-click install: [Install xtoolbox.user.js](https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.user.js) (see [Releases](https://github.com/kk-cao/Xtoolbox/releases) for past versions; automatic update checks are built in).
3. Open or refresh `https://x.com` or `https://twitter.com`, click **Xtoolbox** in the left navigation bar, or press `Alt+X` to open the Control Center, toggle modules on demand, or switch UI language (`中文 / EN`) in the header.

## Media Download

On media posts, the download arrow takes the place of Share. Click it to choose attachments. Shift-click the arrow or choose **Share post** to open X's share menu. Text posts keep their original controls. Press `Alt+X` and open **Media Download** to change the defaults or turn the module off.

- **Video** defaults to the highest available MP4 resolution, with the highest bitrate for that size. Pick a resolution for each clip or set a preferred limit of 1080p, 720p or 480p based on the shorter side. When every variant exceeds the limit, the smallest available one is used.
- **Animations** are converted to looping GIFs locally. The converter keeps the duration, targets 15 fps and limits output to a 640 px long edge, 180 frames and 24 million pixels in total. Choose **Source MP4** for clips over 30 seconds, unsupported codecs or original quality.
- **Photos** default to X's original size (`name=orig`). Large is also available. In the photo viewer, the bottom action bar saves the current item.
- **Multiple attachments** are selected by default. Use the arrow on a row to save just that file, or check the ones you want. A single selection saves as a file. Multiple selections create one ZIP under 4 GiB. Close the dialog to cancel before the browser takes over.

The module checks the selected post on demand and downloads from X's media hosts. It requires access to the media and a complete file. Live streams, HLS-only video and external cards are unsupported. Respect creators' rights.

## Development & Testing

Requires Node.js 20+. `esbuild` bundles [gifenc](https://github.com/mattdesl/gifenc) with its MIT license. No external scripts are loaded at runtime.

```bash
npm ci               # Install locked dependencies
npm run build        # Build dist/xtoolbox.user.js and dist/xtoolbox.meta.js
npm run build:watch  # Watch source files and rebuild automatically
npm test             # Run the native Node tests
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
│  └─ modules/               # minimal / short-media / download / viewer / xblock / location
└─ tests/                    # Native Node unit tests & bundle smoke checks
```

## License & Acknowledgments

Open-sourced under the [MIT License](./LICENSE). Feature ideas were inspired by the MIT-licensed project `X 轻净工具箱`.
