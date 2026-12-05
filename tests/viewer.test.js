import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPhotoRoute,
  computeDragMoved,
  computeNextScale,
  isTransformedState,
  createViewerModule
} from '../src/modules/viewer/index.js';
import { STORAGE_KEYS, createStorage } from '../src/core/shared.js';
import { createRouter } from '../src/core/router.js';
import { createMockStorage, createMockHistoryEnv } from './helpers/mem-env.js';

test('computeDragMoved: accumulates displacement from pointerdown origin across small frames', () => {
  const originX = 100;
  const originY = 200;
  let curX = originX;
  let curY = originY;
  let moved = false;

  // 10 frames moving 2px each => total displacement 20px > 4px
  for (let i = 0; i < 10; i++) {
    curX += 2;
    if (!moved && computeDragMoved(originX, originY, curX, curY)) {
      moved = true;
    }
  }
  assert.equal(moved, true);
  assert.equal(computeDragMoved(originX, originY, originX + 20, originY), true);

  // Within or exactly at 4px threshold must stay false
  assert.equal(computeDragMoved(0, 0, 2, 0), false);
  assert.equal(computeDragMoved(0, 0, 4, 0), false);
  assert.equal(computeDragMoved(0, 0, 3, 2), false);

  // Diagonal > 4px returns true; custom threshold respected
  assert.equal(computeDragMoved(0, 0, 3, 3), true);
  assert.equal(computeDragMoved(0, 0, 3, 3, 5), false);
  assert.equal(computeDragMoved(0, 0, NaN, 10), false);
});

test('computeNextScale: applies capped exponential step, clamps [0.1, 8], and snaps near 1', () => {
  // Zoom in (deltaY < 0) and zoom out (deltaY > 0)
  const zoomedIn = computeNextScale(1, -100, 0);
  const zoomedOut = computeNextScale(1, 100, 0);
  assert.ok(zoomedIn > 1 && zoomedIn < 1.3);
  assert.ok(zoomedOut < 1 && zoomedOut > 0.7);

  // Symmetric zoom in + zoom out snaps cleanly back to exact 1
  assert.equal(computeNextScale(zoomedIn, 100, 0), 1);
  // Values within +/-0.005 of 1 snap to 1
  assert.equal(computeNextScale(1.003, 0, 0), 1);
  assert.equal(computeNextScale(0.997, 0, 0), 1);

  // Huge trackpad deltaY is capped to single-step limit (<= exp(240 * 0.002))
  const hugeIn = computeNextScale(1, -5000, 0);
  const cappedExpected = Math.exp(240 * 0.002);
  assert.ok(Math.abs(hugeIn - cappedExpected) < 1e-12);
  assert.ok(hugeIn < 2, 'single huge wheel event must not jump straight to max scale');

  // Supports both numeric deltaMode and opts object
  const lineMode = computeNextScale(1, -5, 1);
  const lineModeObj = computeNextScale(1, -5, { deltaMode: 1 });
  assert.equal(lineMode, lineModeObj);
  assert.ok(lineMode > computeNextScale(1, -5, 0));

  // Clamped to [0.1, 8]
  let s = 1;
  for (let i = 0; i < 40; i++) s = computeNextScale(s, -240, 0);
  assert.equal(s, 8);

  s = 1;
  for (let i = 0; i < 40; i++) s = computeNextScale(s, 240, 0);
  assert.equal(s, 0.1);
});

test('isTransformedState: ignores floating-point noise around 1 and detects pure rotation/pan', () => {
  assert.equal(isTransformedState({ scale: 1, x: 0, y: 0, rotate: 0 }), false);
  assert.equal(isTransformedState({ scale: 0.999999, x: 0, y: 0, rotate: 0 }), false);
  assert.equal(isTransformedState({ scale: 1.004, x: 0, y: 0, rotate: 0 }), false);
  assert.equal(isTransformedState({ scale: 1, x: 0, y: 0, rotate: 360 }), false);
  assert.equal(isTransformedState({ scale: 1, x: 0, y: 0, rotate: -360 }), false);

  assert.equal(isTransformedState({ scale: 1, x: 0, y: 0, rotate: 90 }), true);
  assert.equal(isTransformedState({ scale: 1, x: 0, y: 0, rotate: -90 }), true);
  assert.equal(isTransformedState({ scale: 1, x: 1, y: 0, rotate: 0 }), true);
  assert.equal(isTransformedState({ scale: 1, x: 0, y: -2, rotate: 0 }), true);
  assert.equal(isTransformedState({ scale: 1.01, x: 0, y: 0, rotate: 0 }), true);
  assert.equal(isTransformedState({ scale: 0.99, x: 0, y: 0, rotate: 0 }), true);
});

test('isPhotoRoute: matches photo routes with optional query and rejects non-photo paths', () => {
  assert.equal(isPhotoRoute('/u/status/1/photo/1'), true);
  assert.equal(isPhotoRoute('/u/status/123456789/photo'), true);
  assert.equal(isPhotoRoute('/u/status/1/photo/2/'), true);
  assert.equal(isPhotoRoute('/u/photo'), true);
  assert.equal(isPhotoRoute('/u/header_photo'), true);
  assert.equal(isPhotoRoute('/u/header_photo/'), true);

  // Query string handling (both URL.pathname and raw path with ?s=20)
  const urlPath = new URL('https://x.com/u/status/1/photo/1?s=20').pathname;
  assert.equal(isPhotoRoute(urlPath), true);
  assert.equal(isPhotoRoute('/u/status/1/photo/1?s=20'), true);
  assert.equal(isPhotoRoute('/u/photo?s=20'), true);
  assert.equal(isPhotoRoute('/u/header_photo?s=20'), true);

  // Must not false-match similar paths
  assert.equal(isPhotoRoute('/photograph'), false);
  assert.equal(isPhotoRoute('/u/photograph'), false);
  assert.equal(isPhotoRoute('/u/status/1/photograph'), false);
  assert.equal(isPhotoRoute('/u/status/1/photograph?s=20'), false);
  assert.equal(isPhotoRoute('/u/status/notnum/photo/1'), false);
  assert.equal(isPhotoRoute('/home'), false);
  assert.equal(isPhotoRoute(''), false);
});

test('createViewerModule: honors default-enabled truth table and persists toggle via storage', () => {
  const hist = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(hist.pageWindow, hist.win);

  // Missing key => enabled === true (default on for both new & existing users)
  const backingEmpty = createMockStorage({});
  const modDefault = createViewerModule({ storage: createStorage(backingEmpty), router: routeBus });
  assert.equal(modDefault.id, 'viewer');
  assert.equal(modDefault.hasMenu, false);
  assert.equal(modDefault.isEnabled(), true);

  // Explicit '0' => disabled
  const backingOff = createMockStorage({ [STORAGE_KEYS.VW_ENABLED]: '0' });
  const modOff = createViewerModule({ storage: createStorage(backingOff), router: routeBus });
  assert.equal(modOff.isEnabled(), false);

  // Toggle writes '0' / '1' via storage wrapper
  modDefault.setEnabled(false);
  assert.equal(modDefault.isEnabled(), false);
  assert.equal(backingEmpty.getItem(STORAGE_KEYS.VW_ENABLED), '0');

  modDefault.setEnabled(true);
  assert.equal(modDefault.isEnabled(), true);
  assert.equal(backingEmpty.getItem(STORAGE_KEYS.VW_ENABLED), '1');

  assert.equal('subtitle' in modDefault, false);

  modDefault.destroy();
  modOff.destroy();
});

test('createViewerModule: name getter reflects runtime html[lang] changes without subtitle', () => {
  const prevDoc = globalThis.document;
  const docStub = { documentElement: { lang: 'en', getAttribute: (k) => (k === 'lang' ? docStub.documentElement.lang : '') } };
  globalThis.document = docStub;
  try {
    const hist = createMockHistoryEnv('https://x.com/home');
    const mod = createViewerModule({
      storage: createStorage(createMockStorage({})),
      router: createRouter(hist.pageWindow, hist.win)
    });
    assert.equal(mod.name, 'Image Viewer');
    assert.equal('subtitle' in mod, false);

    docStub.documentElement.lang = 'zh-CN';
    assert.equal(mod.name, '看图增强');
    mod.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

function createMiniDom(initialUrl) {
  function makeStyle() {
    const map = new Map();
    const style = {
      setProperty(k, v, pri = '') {
        map.set(k, [String(v), pri || '']);
      },
      getPropertyValue(k) {
        return map.has(k) ? map.get(k)[0] : '';
      },
      getPropertyPriority(k) {
        return map.has(k) ? map.get(k)[1] : '';
      },
      removeProperty(k) {
        map.delete(k);
      },
      get cssText() {
        return Array.from(map.entries()).map(([k, [v, p]]) => `${k}: ${v}${p ? ' !' + p : ''}`).join('; ');
      },
      set cssText(val) {
        map.clear();
        for (const decl of String(val).split(';')) {
          const idx = decl.indexOf(':');
          if (idx === -1) continue;
          const k = decl.slice(0, idx).trim();
          const v = decl.slice(idx + 1).trim();
          if (k) map.set(k, [v, '']);
        }
      }
    };
    for (const [prop, cssName] of [
      ['opacity', 'opacity'],
      ['pointerEvents', 'pointer-events'],
      ['left', 'left'],
      ['bottom', 'bottom'],
      ['zIndex', 'z-index'],
      ['cursor', 'cursor'],
      ['transform', 'transform'],
      ['backgroundImage', 'background-image'],
      ['backgroundColor', 'background-color']
    ]) {
      Object.defineProperty(style, prop, {
        get() { return style.getPropertyValue(cssName); },
        set(v) { style.setProperty(cssName, v); }
      });
    }
    return style;
  }

  function makeEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      parentElement: null,
      children: [],
      dataset: {},
      style: makeStyle(),
      isConnected: true,
      _rect: opts.rect || { left: 0, top: 0, width: 0, height: 0 },
      _computed: opts.computed || {
        opacity: '1',
        visibility: 'visible',
        display: 'block',
        position: 'relative',
        overflow: 'visible',
        overflowX: 'visible',
        overflowY: 'visible',
        backgroundColor: 'rgb(0, 0, 0)'
      },
      get offsetWidth() { return this._rect.width; },
      get offsetHeight() { return this._rect.height; },
      get firstElementChild() { return this.children[0] || null; },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      appendChild(child) {
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      remove() {
        if (el.parentElement) {
          el.parentElement.children = el.parentElement.children.filter((c) => c !== el);
          el.parentElement = null;
        }
        el.isConnected = false;
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      getBoundingClientRect() { return el._rect; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        const event = { stopPropagation() {}, preventDefault() {}, ...evt };
        for (const fn of Array.from(listeners.get(type) || [])) fn(event);
      },
      matches(selector) {
        return selector.split(',').some((raw) => {
          const s = raw.trim();
          if (s === '#xtk-root') return el.id === 'xtk-root';
          if (s === 'article') return el.tagName === 'ARTICLE';
          if (s === 'img') return el.tagName === 'IMG';
          if (s === 'button') return el.tagName === 'BUTTON';
          if (s === 'img[src*="twimg.com"]') return el.tagName === 'IMG' && (el.getAttribute('src') || '').includes('twimg.com');
          if (s === '[role="dialog"]') return el.getAttribute('role') === 'dialog';
          if (s === '[role="dialog"][aria-modal="true"]') return el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true';
          if (s === '[data-testid="tweetTextarea_0"]') return el.getAttribute('data-testid') === 'tweetTextarea_0';
          if (s === '[data-testid="app-bar-close"]') return el.getAttribute('data-testid') === 'app-bar-close';
          if (s === '[data-testid="sidebarColumn"]') return el.getAttribute('data-testid') === 'sidebarColumn';
          if (s === '[role="group"]') return el.getAttribute('role') === 'group';
          return false;
        });
      },
      closest(selector) {
        let cur = el;
        while (cur) {
          if (cur.matches(selector)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(selector) {
        const res = [];
        const walk = (node) => {
          for (const ch of node.children) {
            if (ch.matches(selector)) res.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return res;
      },
      querySelector(selector) {
        return el.querySelectorAll(selector)[0] || null;
      }
    };
    return el;
  }

  const urlObj = new URL(initialUrl);
  const locationObj = {
    get href() { return urlObj.href; },
    set href(v) {
      const next = new URL(String(v), urlObj.href);
      urlObj.href = next.href;
    },
    get pathname() { return urlObj.pathname; }
  };

  const docEl = makeEl('html', { attrs: { lang: 'zh-CN' } });
  const body = makeEl('body');
  docEl.appendChild(body);
  const layers = makeEl('div', { id: 'layers' });
  body.appendChild(layers);

  const doc = {
    documentElement: docEl,
    body,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => {
      const stack = [docEl];
      while (stack.length) {
        const cur = stack.shift();
        if (cur.id === id) return cur;
        stack.push(...cur.children);
      }
      return null;
    },
    querySelectorAll: (sel) => docEl.querySelectorAll(sel),
    querySelector: (sel) => docEl.querySelector(sel)
  };

  const winListeners = new Map();
  const win = {
    innerWidth: 1400,
    innerHeight: 900,
    location: locationObj,
    getComputedStyle: (el) => el._computed || {},
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    }
  };

  return { makeEl, doc, body, layers, win, locationObj };
}

test('createViewerModule: carousel switch retargets slide2 before toolbar transform & recheck, excludes ALT button in elevateUI, and ignores nested/hovercard dialogs', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;

  const dom = createMiniDom('https://x.com/u/status/1/photo/1');
  globalThis.window = dom.win;
  globalThis.document = dom.doc;
  globalThis.location = dom.locationObj;

  const hist = createMockHistoryEnv('https://x.com/u/status/1/photo/1');
  const routeBus = createRouter(hist.pageWindow, hist.win);
  routeBus.start();

  // Build photo modal with carousel (slide1 centered, slide2 offscreen right), ALT btn inside slide1, close btn, sidebar, nested dialog, and non-modal hovercard
  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const layoutRow = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1400, height: 900 } });
  const stage = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1000, height: 900 } });
  const closeBtn = dom.makeEl('button', {
    attrs: { 'data-testid': 'app-bar-close' },
    rect: { left: 20, top: 20, width: 36, height: 36 }
  });
  stage.appendChild(closeBtn);

  const track = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1000, height: 900 } });
  const slide1 = dom.makeEl('div', { rect: { left: 200, top: 150, width: 600, height: 600 } });
  const img1 = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/1.jpg' },
    rect: { left: 200, top: 150, width: 600, height: 600 }
  });
  const altBtn = dom.makeEl('button', { rect: { left: 210, top: 710, width: 42, height: 24 } });
  slide1.appendChild(img1);
  slide1.appendChild(altBtn);

  const slide2 = dom.makeEl('div', { rect: { left: 1600, top: 150, width: 600, height: 600 } });
  const img2 = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/2.jpg' },
    rect: { left: 1600, top: 150, width: 600, height: 600 }
  });
  slide2.appendChild(img2);

  track.appendChild(slide1);
  track.appendChild(slide2);
  stage.appendChild(track);

  const sidebar = dom.makeEl('div', {
    attrs: { 'data-testid': 'sidebarColumn' },
    rect: { left: 1020, top: 0, width: 380, height: 900 }
  });
  // Nested non-blocking dialog inside photoModal
  const nestedDialog = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 1040, top: 80, width: 200, height: 120 }
  });
  sidebar.appendChild(nestedDialog);

  layoutRow.appendChild(stage);
  layoutRow.appendChild(sidebar);
  modal.appendChild(layoutRow);
  dom.layers.appendChild(modal);

  // External non-modal HoverCard should not obstruct photo modal
  const hoverCard = dom.makeEl('div', {
    attrs: { role: 'dialog' },
    rect: { left: 1050, top: 120, width: 260, height: 180 }
  });
  dom.layers.appendChild(hoverCard);

  const mod = createViewerModule({
    storage: createStorage(createMockStorage({})),
    router: routeBus
  });

  try {
    mod.init();

    const toolbar = dom.doc.getElementById('x-fusion-toolbar');
    assert.ok(toolbar, 'toolbar should be created on photo route');
    // Nested dialog + small non-modal hovercard must NOT pause viewer
    assert.equal(toolbar.style.opacity, '1');

    // elevateUI must skip ALT button inside activeElement and never elevate track containing activeElement to 20000
    assert.equal(altBtn.style.getPropertyValue('z-index'), '');
    assert.equal(track.style.getPropertyValue('z-index'), '');
    // Regular modal close button outside activeElement is elevated
    assert.equal(closeBtn.style.getPropertyValue('z-index'), '20000');

    // Route changes to /photo/2 at t=0ms while slide1 is still centered and slide2 is still offscreen
    dom.locationObj.href = 'https://x.com/u/status/1/photo/2';
    hist.history.pushState({}, '', '/u/status/1/photo/2');
    await new Promise((r) => queueMicrotask(r));

    // Carousel finishes sliding: slide1 moves offscreen left, slide2 moves into center
    slide1._rect = { left: -1000, top: 150, width: 600, height: 600 };
    img1._rect = { left: -1000, top: 150, width: 600, height: 600 };
    slide2._rect = { left: 200, top: 150, width: 600, height: 600 };
    img2._rect = { left: 200, top: 150, width: 600, height: 600 };

    // Clicking toolbar '+' before 360ms must retarget slide2 BEFORE mutating scale so slide2 is NOT hidden
    const zoomInBtn = toolbar.children[3];
    zoomInBtn.dispatch('click');
    assert.match(slide2.style.getPropertyValue('transform'), /scale\(1\.2\)/);
    assert.equal(slide2.style.getPropertyValue('opacity'), '');
    assert.equal(slide1.style.getPropertyValue('opacity'), '0');

    // Switch back to /photo/1 (carousel slides after route microtask) and verify 360ms post-slide recheck binds drag to centered slide
    dom.locationObj.href = 'https://x.com/u/status/1/photo/1';
    hist.history.pushState({}, '', '/u/status/1/photo/1');
    await new Promise((r) => queueMicrotask(r));

    // After pushState microtask, slide1 returns to center and slide2 exits right
    slide1._rect = { left: 200, top: 150, width: 600, height: 600 };
    img1._rect = { left: 200, top: 150, width: 600, height: 600 };
    slide2._rect = { left: 1600, top: 150, width: 600, height: 600 };
    img2._rect = { left: 1600, top: 150, width: 600, height: 600 };

    await new Promise((r) => setTimeout(r, 400));
    assert.equal(slide1.style.getPropertyValue('cursor'), 'grab');

    // Opening a real modal reply dialog above photoModal must pause toolbar
    const replyDialog = dom.makeEl('div', {
      attrs: { role: 'dialog', 'aria-modal': 'true' },
      rect: { left: 400, top: 150, width: 600, height: 420 }
    });
    replyDialog.appendChild(dom.makeEl('div', { attrs: { 'data-testid': 'tweetTextarea_0' } }));
    dom.layers.appendChild(replyDialog);

    // Re-sync via route or tick/reset -> simulate resize or route trigger
    dom.locationObj.href = 'https://x.com/u/status/1/photo/1?s=20';
    hist.history.pushState({}, '', '/u/status/1/photo/1?s=20');
    await new Promise((r) => queueMicrotask(r));
    assert.equal(toolbar.style.opacity, '0');
  } finally {
    mod.destroy();
    routeBus.destroy();
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevLoc === undefined) delete globalThis.location;
    else globalThis.location = prevLoc;
  }
});
