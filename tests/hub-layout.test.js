import test from 'node:test';
import assert from 'node:assert/strict';
import { Z_INDEX, STORAGE_KEYS, createStorage } from '../src/core/shared.js';
import { createMockStorage } from './helpers/mem-env.js';
import {
  HUB_W,
  PANEL_W,
  getHubLogicalHeight,
  computeHubPos,
  computeMenuPos,
  computeToastPos,
  detectThemeFromRgb,
  computeTopBtnPos
} from '../src/hub/layout.js';
import HUB_CSS from '../src/hub/hub.css.js';
import { shouldShowOnboarding } from '../src/hub/hub.js';

function assertBalancedCssBraces(css) {
  let depth = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      assert.ok(depth >= 0, `unexpected closing brace at index ${i}`);
    }
  }
  assert.equal(depth, 0, 'CSS braces must be balanced');
}

test('computeHubPos: collapsed/expanded logical height clamp and dockRight mode', () => {
  const collapsedH = getHubLogicalHeight(false, 4, HUB_W);
  const expandedH = getHubLogicalHeight(true, 4, HUB_W);
  assert.equal(collapsedH, 40);
  assert.equal(expandedH, 40 + 10 + 4 * 46);

  // Docked right mode clamps top against logical expanded height
  const dockedExpanded = computeHubPos({
    vw: 1280,
    vh: 500,
    hubW: HUB_W,
    hubH: expandedH,
    dockRight: true,
    left: 100,
    top: 450
  });
  assert.equal(dockedExpanded.dockRight, true);
  assert.equal(dockedExpanded.right, 20);
  assert.equal(dockedExpanded.left, 1280 - HUB_W - 20);
  assert.equal(dockedExpanded.top, 500 - expandedH - 4);
  assert.ok(dockedExpanded.top + expandedH <= 500 - 4);

  // Free drag mode clamps both left and top, and defaults invalid coords
  const freeOutOfBounds = computeHubPos({
    vw: 400,
    vh: 300,
    hubW: HUB_W,
    hubH: collapsedH,
    dockRight: false,
    left: -50,
    top: 999
  });
  assert.equal(freeOutOfBounds.dockRight, false);
  assert.equal(freeOutOfBounds.right, null);
  assert.equal(freeOutOfBounds.left, 4);
  assert.equal(freeOutOfBounds.top, 300 - collapsedH - 4);

  const freeShortViewport = computeHubPos({
    vw: 360,
    vh: 150,
    hubW: HUB_W,
    hubH: expandedH,
    dockRight: false,
    left: 500,
    top: 100
  });
  assert.equal(freeShortViewport.left, 360 - HUB_W - 4);
  assert.equal(freeShortViewport.top, 4, 'top must never become negative in very short viewports');

  const defaultCoords = computeHubPos({
    vw: 1000,
    vh: 800,
    hubW: HUB_W,
    hubH: collapsedH,
    dockRight: false,
    left: NaN,
    top: undefined
  });
  assert.equal(defaultCoords.left, 1000 - HUB_W - 20);
  assert.equal(defaultCoords.top, 68);
});

test('computeMenuPos: narrow 300px screen, short 200px screen, and panelH < 44 stay in bounds', () => {
  // 1) Narrow screen (< 332px) clamps panel width to vw - 2 * margin and keeps horizontal bounds
  const narrow = computeMenuPos({
    vw: 300,
    vh: 700,
    hubRect: { left: 240, right: 280, top: 80, width: 40 },
    btnRect: { top: 130, height: 36 },
    panelW: PANEL_W,
    panelH: 300
  });
  assert.equal(narrow.width, 280);
  assert.equal(narrow.openLeft, true);
  assert.ok(narrow.left >= 10, 'left must stay inside left margin');
  assert.ok(narrow.left + narrow.width <= 290, 'right edge must stay inside right margin');

  // 1b) Narrow screen with vertical scrollbar (clientWidth=315 < 332) computes exact pos.width
  const narrowScrollbar = computeMenuPos({
    vw: 315,
    vh: 700,
    hubRect: { left: 255, right: 295, top: 80, width: 40 },
    btnRect: { top: 130, height: 36 },
    panelW: PANEL_W,
    panelH: 300
  });
  assert.equal(narrowScrollbar.width, 295);
  assert.equal(narrowScrollbar.left, 10);
  assert.equal(narrowScrollbar.left + narrowScrollbar.width, 305);

  // 2) Short 200px viewport: panel fits -> clamped inside [10, vh - panelH - 10]
  const shortFit = computeMenuPos({
    vw: 1200,
    vh: 200,
    hubRect: { left: 1140, right: 1180, top: 120, width: 40 },
    btnRect: { top: 170, height: 36 },
    panelW: PANEL_W,
    panelH: 150
  });
  assert.equal(shortFit.top, 40);
  assert.ok(shortFit.top >= 10 && shortFit.top + 150 <= 190);
  assert.ok(shortFit.ay >= 22 && shortFit.ay <= 150 - 22);

  // 3) Short 200px viewport where panelH > vh - 20: top clamps to margin (never negative)
  const shortOverflow = computeMenuPos({
    vw: 1200,
    vh: 200,
    hubRect: { left: 1140, right: 1180, top: 100, width: 40 },
    btnRect: { top: 140, height: 36 },
    panelW: PANEL_W,
    panelH: 260
  });
  assert.equal(shortOverflow.top, 10);

  // 4) panelH < 44: arrow ay centers at panelH / 2 instead of overflowing [22, panelH - 22]
  const tinyPanel = computeMenuPos({
    vw: 1200,
    vh: 800,
    hubRect: { left: 20, right: 60, top: 100, width: 40 },
    btnRect: { top: 180, height: 36 },
    panelW: PANEL_W,
    panelH: 30
  });
  assert.equal(tinyPanel.openLeft, false);
  assert.equal(tinyPanel.ay, 15);
  assert.ok(tinyPanel.ay >= 0 && tinyPanel.ay <= 30);
});

test('computeToastPos: respects right edge, left edge, and vertical flip bounds', () => {
  // Near right edge & near top: flips below hub and aligns right edge inside margin
  const rightTop = computeToastPos({
    vw: 360,
    vh: 640,
    hubRect: { left: 300, right: 340, top: 20, bottom: 60, width: 40 },
    elW: 260,
    elH: 42
  });
  assert.equal(rightTop.top, 68);
  assert.equal(rightTop.left, 80);
  assert.ok(rightTop.left >= 8 && rightTop.left + 260 <= 352);

  // Wide toast on narrow screen: clamps to margin without overflowing right edge
  const narrowEdge = computeToastPos({
    vw: 300,
    vh: 640,
    hubRect: { left: 250, right: 290, top: 100, bottom: 140, width: 40 },
    elW: 290,
    elH: 40
  });
  assert.equal(narrowEdge.left, 8);
  assert.equal(narrowEdge.top, 52);

  // Hub on left edge near bottom: places above hub and stays inside left margin
  const leftBottom = computeToastPos({
    vw: 1000,
    vh: 200,
    hubRect: { left: 4, right: 44, top: 150, bottom: 190, width: 40 },
    elW: 200,
    elH: 40
  });
  assert.equal(leftBottom.left, 8);
  assert.equal(leftBottom.top, 102);
});

test('detectThemeFromRgb: returns null for transparent/invalid and distinguishes dark, dim, light', () => {
  assert.equal(detectThemeFromRgb('rgba(0, 0, 0, 0)'), null);
  assert.equal(detectThemeFromRgb('rgba(255, 255, 255, 0)'), null);
  assert.equal(detectThemeFromRgb('rgb(0 0 0 / 0)'), null);
  assert.equal(detectThemeFromRgb('rgb(0 0 0 / 0%)'), null);
  assert.equal(detectThemeFromRgb('transparent'), null);
  assert.equal(detectThemeFromRgb(''), null);
  assert.equal(detectThemeFromRgb(null), null);

  assert.equal(detectThemeFromRgb('rgb(21, 32, 43)'), 'dim');
  assert.equal(detectThemeFromRgb('rgba(21, 32, 43, 0.9)'), 'dim');
  assert.equal(detectThemeFromRgb('rgb(0, 0, 0)'), 'dark');
  assert.equal(detectThemeFromRgb('rgb(22, 24, 28)'), 'dark');
  assert.equal(detectThemeFromRgb('rgb(255, 255, 255)'), 'light');
  assert.equal(detectThemeFromRgb('rgb(247, 249, 249)'), 'light');
});

test('computeTopBtnPos: prioritizes primaryColumn rect and falls back to timelineWidth', () => {
  const fromCol = computeTopBtnPos({
    vw: 1440,
    colRect: { left: 320, right: 920, width: 600 },
    fallbackTimelineWidth: 800
  });
  assert.equal(fromCol.left, 932);
  assert.equal(fromCol.bottom, 28);

  // Near right edge raises bottom to avoid overlapping right-side controls
  const nearRight = computeTopBtnPos({
    vw: 800,
    colRect: { left: 100, right: 720, width: 620 }
  });
  assert.equal(nearRight.left, 732);
  assert.equal(nearRight.bottom, 86);

  // Fallback when column rect is absent
  const fallback = computeTopBtnPos({
    vw: 1200,
    colRect: null,
    fallbackTimelineWidth: 800
  });
  assert.equal(fallback.left, 1012);
  assert.equal(fallback.bottom, 28);
});

test('hub.css.js: balanced braces, :root theme vars, Z_INDEX layers, and no XB styles', () => {
  assertBalancedCssBraces(HUB_CSS);

  assert.ok(HUB_CSS.includes(':root[data-xtk-theme="dim"]'));
  assert.ok(HUB_CSS.includes(':root[data-xtk-theme="light"]'));
  assert.ok(HUB_CSS.includes('#xtk-root[data-theme="dim"]'));
  assert.ok(HUB_CSS.includes('#xtk-root[data-theme="light"]'));
  assert.ok(HUB_CSS.includes('--xtk-border'));
  assert.ok(HUB_CSS.includes('max-width:calc(100vw - 20px)'));
  assert.ok(HUB_CSS.includes('var(--n, 4)'));

  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_ROOT}`));
  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_TOP_BTN}`));
  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_DOCK}`));
  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_PANEL}`));
  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_BANNER}`));
  assert.ok(HUB_CSS.includes(`z-index:${Z_INDEX.HUB_TOAST}`));

  // XB-specific styles must be stripped out of hub.css.js
  assert.ok(!HUB_CSS.includes('.xtk-xb-add'));
  assert.ok(!HUB_CSS.includes('.xtk-qb-btn'));
  assert.ok(!HUB_CSS.includes('.xtk-list'));
});

test('shouldShowOnboarding: triggers only when all 4 legacy keys and ONBOARDED are absent', () => {
  const emptySt = createStorage(createMockStorage({}));
  assert.equal(shouldShowOnboarding(emptySt), true);

  for (const key of [
    STORAGE_KEYS.ONBOARDED,
    STORAGE_KEYS.HUB,
    STORAGE_KEYS.MN_SETTINGS,
    STORAGE_KEYS.SM_STATE,
    STORAGE_KEYS.XB_RULES
  ]) {
    const st = createStorage(createMockStorage({ [key]: '1' }));
    assert.equal(shouldShowOnboarding(st), false, `must not trigger when ${key} exists`);
  }
});
