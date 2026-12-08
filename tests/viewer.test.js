import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPhotoRoute,
  computeDragMoved,
  computeNextScale,
  isTransformedState,
  formatZoomPercent,
  createViewerModule
} from '../src/modules/viewer/index.js';
import { STORAGE_KEYS, createStorage, setLang, syncLangCache } from '../src/core/shared.js';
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
  const zoomedIn = computeNextScale(1, -100, 0);
  const zoomedOut = computeNextScale(1, 100, 0);
  assert.ok(zoomedIn > 1 && zoomedIn < 1.3);
  assert.ok(zoomedOut < 1 && zoomedOut > 0.7);

  // Symmetric zoom in + zoom out snaps cleanly back to exact 1
  assert.equal(computeNextScale(zoomedIn, 100, 0), 1);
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

test('isTransformedState & formatZoomPercent: detect transforms cleanly and format percentages', () => {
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

  assert.equal(formatZoomPercent(1), '100%');
  assert.equal(formatZoomPercent(1.2), '120%');
  assert.equal(formatZoomPercent(0.854), '85%');
  assert.equal(formatZoomPercent(NaN), '100%');
});

test('isPhotoRoute: matches photo routes with optional query and rejects non-photo paths', () => {
  assert.equal(isPhotoRoute('/u/status/1/photo/1'), true);
  assert.equal(isPhotoRoute('/u/status/123456789/photo'), true);
  assert.equal(isPhotoRoute('/u/status/1/photo/2/'), true);
  assert.equal(isPhotoRoute('/u/photo'), true);
  assert.equal(isPhotoRoute('/u/header_photo'), true);
  assert.equal(isPhotoRoute('/u/header_photo/'), true);

  const urlPath = new URL('https://x.com/u/status/1/photo/1?s=20').pathname;
  assert.equal(isPhotoRoute(urlPath), true);
  assert.equal(isPhotoRoute('/u/status/1/photo/1?s=20'), true);
  assert.equal(isPhotoRoute('/u/photo?s=20'), true);
  assert.equal(isPhotoRoute('/u/header_photo?s=20'), true);

  assert.equal(isPhotoRoute('/photograph'), false);
  assert.equal(isPhotoRoute('/u/photograph'), false);
  assert.equal(isPhotoRoute('/u/status/1/photograph'), false);
  assert.equal(isPhotoRoute('/u/status/1/photograph?s=20'), false);
  assert.equal(isPhotoRoute('/u/status/notnum/photo/1'), false);
  assert.equal(isPhotoRoute('/home'), false);
  assert.equal(isPhotoRoute(''), false);
});

test('createViewerModule: honors v1 contract, default-enabled truth table, and VIEWER_ENABLED persistence', () => {
  const hist = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(hist.pageWindow, hist.win);

  const backingEmpty = createMockStorage({});
  const modDefault = createViewerModule({ storage: createStorage(backingEmpty), router: routeBus });
  assert.equal(modDefault.id, 'viewer');
  assert.equal(modDefault.icon, 'viewer');
  assert.equal(typeof modDefault.buildPane, 'function');
  assert.equal('hasMenu' in modDefault, false);
  assert.equal('subtitle' in modDefault, false);
  assert.equal(modDefault.isEnabled(), true);

  const backingOff = createMockStorage({ [STORAGE_KEYS.VIEWER_ENABLED]: '0' });
  const modOff = createViewerModule({ storage: createStorage(backingOff), router: routeBus });
  assert.equal(modOff.isEnabled(), false);

  modDefault.setEnabled(false);
  assert.equal(modDefault.isEnabled(), false);
  assert.equal(backingEmpty.getItem(STORAGE_KEYS.VIEWER_ENABLED), '0');

  modDefault.setEnabled(true);
  assert.equal(modDefault.isEnabled(), true);
  assert.equal(backingEmpty.getItem(STORAGE_KEYS.VIEWER_ENABLED), '1');

  modDefault.destroy();
  modOff.destroy();
});

test('createViewerModule: name & desc getters reflect runtime html[lang] changes', () => {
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
    assert.equal(mod.desc, 'Zoom, pan, and rotate images smoothly inside X photo modals.');

    docStub.documentElement.lang = 'zh-CN';
    assert.equal(mod.name, '看图增强');
    assert.equal(mod.desc, '在 X 大图弹窗中支持滚轮缩放、自由拖拽与 90° 旋转。');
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

  let doc;

  function makeEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    let htmlContent = '';
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      textContent: opts.textContent || '',
      hidden: Boolean(opts.hidden),
      parentElement: null,
      children: [],
      dataset: {},
      style: makeStyle(),
      isConnected: true,
      get ownerDocument() { return doc; },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v)); },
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
      get innerHTML() { return htmlContent; },
      set innerHTML(val) {
        htmlContent = String(val);
        if (el.tagName === 'TEMPLATE') {
          const svg = makeEl('svg');
          svg._rawMarkup = htmlContent;
          el.content = { firstElementChild: svg };
        }
      },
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
          if (s.startsWith('.')) {
            const clsList = (el.className || '').split(/\s+/).filter(Boolean);
            return clsList.includes(s.slice(1));
          }
          if (s === 'article') return el.tagName === 'ARTICLE';
          if (s === 'img') return el.tagName === 'IMG';
          if (s === 'button') return el.tagName === 'BUTTON';
          if (s === 'img[src*="twimg.com"]') return el.tagName === 'IMG' && (el.getAttribute('src') || '').includes('twimg.com');
          if (s === '[role="dialog"]') return el.getAttribute('role') === 'dialog';
          if (s === '[role="dialog"][aria-modal="true"]') return el.getAttribute('role') === 'dialog' && el.getAttribute('aria-modal') === 'true';
          if (s === '[data-testid="tweetTextarea_0"]') return el.getAttribute('data-testid') === 'tweetTextarea_0';
          if (s === '[data-testid="app-bar-close"]') return el.getAttribute('data-testid') === 'app-bar-close';
          if (s === '[data-testid="sidebarColumn"]') return el.getAttribute('data-testid') === 'sidebarColumn';
          if (s === '[data-testid="like"]') return el.getAttribute('data-testid') === 'like';
          if (s === '[role="group"]') return el.getAttribute('role') === 'group';
          if (s === '[role="textbox"]') return el.getAttribute('role') === 'textbox';
          if (s === '[contenteditable="true"]') return el.getAttribute('contenteditable') === 'true';
          if (s === '[contenteditable=""]') return el.getAttribute('contenteditable') === '';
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

  doc = {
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
    addEventListener(type, fn, opts) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push({ fn, capture });
    },
    removeEventListener(type, fn, opts) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      const list = winListeners.get(type);
      if (!list) return;
      winListeners.set(type, list.filter((item) => !(item.fn === fn && item.capture === capture)));
    },
    getListeners(type) {
      return (winListeners.get(type) || []).slice();
    },
    dispatch(type, evt = {}) {
      let prevented = false;
      let stopped = false;
      let stoppedImmediate = false;
      const event = {
        preventDefault() { prevented = true; },
        stopPropagation() { stopped = true; },
        stopImmediatePropagation() { stoppedImmediate = true; },
        ...evt
      };
      for (const item of (winListeners.get(type) || []).slice()) {
        item.fn(event);
        if (stoppedImmediate) break;
      }
      return { prevented, stopped, stoppedImmediate, event };
    }
  };

  return { makeEl, doc, body, layers, win, locationObj };
}

test('createViewerModule: buildPane renders clean DESIGN 4.4 section & rows without dashes', () => {
  const prevDoc = globalThis.document;
  const dom = createMiniDom('https://x.com/home');
  globalThis.document = dom.doc;
  try {
    const hist = createMockHistoryEnv('https://x.com/home');
    const mod = createViewerModule({
      storage: createStorage(createMockStorage({})),
      router: createRouter(hist.pageWindow, hist.win)
    });
    const paneBody = dom.makeEl('div', { attrs: { class: 'xtb-pane' } });
    mod.buildPane(paneBody);

    const section = paneBody.querySelector('.xtb-section');
    assert.ok(section, 'should render .xtb-section');
    const title = section.querySelector('.xtb-section__title');
    assert.equal(title?.textContent, '交互说明');

    const rows = section.querySelectorAll('.xtb-row');
    assert.equal(rows.length, 4);
    const labels = rows.map((r) => r.querySelector('.xtb-row__label')?.textContent);
    assert.deepEqual(labels, ['滚轮缩放', '左键拖拽平移', '双击或点重置复原', '左右旋转 90°']);
    for (const r of rows) {
      const hint = r.querySelector('.xtb-row__hint')?.textContent || '';
      assert.ok(hint.length > 0);
      assert.equal(hint.includes('—'), false, 'must not use em-dash in copy');
    }

    mod.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('createViewerModule: renders DESIGN 4.5 .xtb-viewerbar, updates zoom %, handles dblclick reset, carousel retarget, elevateUI & dialog guards', async () => {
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

  // Build photo modal with carousel (slide1 centered, slide2 offscreen right), ALT btn inside slide1, close btn, sidebar, nested dialog, Xtoolbox overlay dialog, and non-modal hovercard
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

  // Xtoolbox own control center overlay dialog must be ignored by inspectDialogs()
  const xtbOverlay = dom.makeEl('div', {
    attrs: { class: 'xtb-overlay xtb-ui' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const xtbModal = dom.makeEl('section', {
    attrs: { class: 'xtb-modal', role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 380, top: 210, width: 640, height: 480 }
  });
  xtbOverlay.appendChild(xtbModal);
  dom.body.appendChild(xtbOverlay);

  const mod = createViewerModule({
    storage: createStorage(createMockStorage({})),
    router: routeBus
  });

  try {
    mod.init();

    const toolbar = dom.doc.querySelector('.xtb-viewerbar');
    assert.ok(toolbar, '.xtb-viewerbar should be created on photo route');
    assert.equal(dom.doc.getElementById('x-fusion-toolbar'), null);
    assert.equal(toolbar.getAttribute('role'), 'toolbar');
    assert.equal(toolbar.hidden, false, 'toolbar should be visible via hidden=false');

    // No legacy inline chrome styles; only horizontal left offset when sidebar splits the stage
    assert.equal(toolbar.style.getPropertyValue('background'), '');
    assert.equal(toolbar.style.getPropertyValue('border-radius'), '');
    assert.equal(toolbar.style.getPropertyValue('opacity'), '');
    assert.equal(toolbar.style.getPropertyValue('bottom'), '');
    assert.equal(toolbar.style.getPropertyValue('left'), '510px');

    // Verify exact DESIGN 4.5 child layout (8 elements)
    assert.equal(toolbar.children.length, 8);
    const [zoomOutBtn, zoomLabel, zoomInBtn, sep1, rotLeftBtn, rotRightBtn, sep2, resetBtn] = toolbar.children;
    assert.equal(zoomOutBtn.className, 'xtb-viewerbar__btn');
    assert.match(zoomOutBtn.firstElementChild._rawMarkup, /M5 12h14/);
    assert.equal(zoomLabel.className, 'xtb-viewerbar__zoom');
    assert.equal(zoomLabel.textContent, '100%');
    assert.equal(zoomInBtn.className, 'xtb-viewerbar__btn');
    assert.match(zoomInBtn.firstElementChild._rawMarkup, /M12 5v14M5 12h14/);
    assert.equal(sep1.className, 'xtb-viewerbar__sep');
    assert.equal(rotLeftBtn.className, 'xtb-viewerbar__btn');
    assert.match(rotLeftBtn.firstElementChild._rawMarkup, /M3 4v6h6/);
    assert.equal(rotRightBtn.className, 'xtb-viewerbar__btn');
    assert.match(rotRightBtn.firstElementChild._rawMarkup, /M21 4v6h-6/);
    assert.equal(sep2.className, 'xtb-viewerbar__sep');
    assert.equal(resetBtn.className, 'xtb-viewerbar__btn');
    assert.match(resetBtn.firstElementChild._rawMarkup, /M4 9V4h5/);

    // Control center open hides toolbar via hidden=true, close restores it
    mod.onMenuToggle(true);
    assert.equal(toolbar.hidden, true);
    mod.onMenuToggle(false);
    assert.equal(toolbar.hidden, false);

    // elevateUI skips ALT button inside activeElement and never elevates track containing activeElement
    assert.equal(altBtn.style.getPropertyValue('z-index'), '');
    assert.equal(track.style.getPropertyValue('z-index'), '');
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

    // Clicking zoom-in before 360ms retargets slide2 BEFORE mutating scale & updates percentage readout
    zoomInBtn.dispatch('click');
    assert.match(slide2.style.getPropertyValue('transform'), /scale\(1\.2\)/);
    assert.equal(zoomLabel.textContent, '120%');
    assert.equal(slide2.style.getPropertyValue('opacity'), '');
    assert.equal(slide1.style.getPropertyValue('opacity'), '0');

    // Double-clicking transformed slide resets view & zoom percentage back to 100%
    slide2.dispatch('dblclick');
    assert.equal(slide2.style.getPropertyValue('transform'), '');
    assert.equal(zoomLabel.textContent, '100%');

    // Switch back to /photo/1 (carousel slides after route microtask) and verify 360ms post-slide recheck binds drag to centered slide
    dom.locationObj.href = 'https://x.com/u/status/1/photo/1';
    hist.history.pushState({}, '', '/u/status/1/photo/1');
    await new Promise((r) => queueMicrotask(r));

    slide1._rect = { left: 200, top: 150, width: 600, height: 600 };
    img1._rect = { left: 200, top: 150, width: 600, height: 600 };
    slide2._rect = { left: 1600, top: 150, width: 600, height: 600 };
    img2._rect = { left: 1600, top: 150, width: 600, height: 600 };

    await new Promise((r) => setTimeout(r, 400));
    assert.equal(slide1.style.getPropertyValue('cursor'), 'grab');

    // Opening a real modal reply dialog above photoModal must hide toolbar via hidden=true
    const replyDialog = dom.makeEl('div', {
      attrs: { role: 'dialog', 'aria-modal': 'true' },
      rect: { left: 400, top: 150, width: 600, height: 420 }
    });
    replyDialog.appendChild(dom.makeEl('div', { attrs: { 'data-testid': 'tweetTextarea_0' } }));
    dom.layers.appendChild(replyDialog);

    dom.locationObj.href = 'https://x.com/u/status/1/photo/1?s=20';
    hist.history.pushState({}, '', '/u/status/1/photo/1?s=20');
    await new Promise((r) => queueMicrotask(r));
    assert.equal(toolbar.hidden, true);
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

test('createViewerModule: handles split-view sidebar tweetTextarea_0, avoids bottom actionGroup, and captures Escape only when transformed on non-editable target', async () => {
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

  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const layoutRow = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1400, height: 900 } });
  const stage = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1000, height: 900 } });
  const slide = dom.makeEl('div', { rect: { left: 200, top: 120, width: 600, height: 600 } });
  const img = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/split.jpg' },
    rect: { left: 200, top: 120, width: 600, height: 600 }
  });
  slide.appendChild(img);
  stage.appendChild(slide);

  // Bottom native actionGroup inside photo stage (top=848, height=40 => bottom=888 > 900-84)
  const actionGroup = dom.makeEl('div', {
    attrs: { role: 'group' },
    rect: { left: 250, top: 848, width: 500, height: 40 }
  });
  const likeBtn = dom.makeEl('button', {
    attrs: { 'data-testid': 'like' },
    rect: { left: 480, top: 852, width: 32, height: 32 }
  });
  actionGroup.appendChild(likeBtn);
  stage.appendChild(actionGroup);

  // Right sidebar containing inline reply composer [data-testid="tweetTextarea_0"]
  const sidebar = dom.makeEl('div', {
    attrs: { 'data-testid': 'sidebarColumn' },
    rect: { left: 1020, top: 0, width: 380, height: 900 }
  });
  const sidebarComposer = dom.makeEl('div', {
    attrs: { 'data-testid': 'tweetTextarea_0', role: 'textbox', contenteditable: 'true' },
    rect: { left: 1040, top: 200, width: 320, height: 80 }
  });
  sidebar.appendChild(sidebarComposer);

  layoutRow.appendChild(stage);
  layoutRow.appendChild(sidebar);
  modal.appendChild(layoutRow);
  dom.layers.appendChild(modal);

  const mod = createViewerModule({
    storage: createStorage(createMockStorage({})),
    router: routeBus
  });

  try {
    mod.init();

    // 1. Split-view photo modal with sidebar reply composer MUST still be recognized as photo modal
    const toolbar = dom.doc.querySelector('.xtb-viewerbar');
    assert.ok(toolbar, 'toolbar should be created even when sidebar contains tweetTextarea_0');
    assert.equal(toolbar.hidden, false);

    // 2. Toolbar must clear bottom native actionGroup: max(24, 900 - 848 + 12) = 64px, aligned to actionGroup center (500px)
    assert.equal(toolbar.style.getPropertyValue('left'), '500px');
    assert.equal(toolbar.style.getPropertyValue('bottom'), '64px');

    // 3. keydown listener MUST be registered on capture phase
    const keydownListeners = dom.win.getListeners('keydown');
    assert.equal(keydownListeners.length, 1);
    assert.equal(keydownListeners[0].capture, true);

    // 4. Untransformed state: Escape MUST NOT be intercepted (passes through to X to close photo modal)
    const escUntransformed = dom.win.dispatch('keydown', { key: 'Escape', target: dom.body });
    assert.equal(escUntransformed.prevented, false);
    assert.equal(escUntransformed.stoppedImmediate, false);
    assert.equal(escUntransformed.stopped, false);

    // Zoom in -> state becomes transformed
    const zoomInBtn = toolbar.children[2];
    const zoomLabel = toolbar.children[1];
    zoomInBtn.dispatch('click');
    assert.equal(zoomLabel.textContent, '120%');
    assert.match(slide.style.getPropertyValue('transform'), /scale\(1\.2\)/);

    // 5. Transformed state with editable target (sidebar composer): Escape MUST pass through & keep zoom
    const escEditable = dom.win.dispatch('keydown', { key: 'Escape', target: sidebarComposer });
    assert.equal(escEditable.prevented, false);
    assert.equal(escEditable.stoppedImmediate, false);
    assert.equal(zoomLabel.textContent, '120%');

    // 6. Transformed state with control center open: Escape MUST pass through & keep zoom; active drag ends on open
    slide.dispatch('pointerdown', { button: 0, clientX: 400, clientY: 400, pointerId: 1 });
    assert.equal(slide.style.getPropertyValue('cursor'), 'grabbing');
    mod.onMenuToggle(true);
    assert.equal(toolbar.hidden, true);
    assert.equal(slide.style.getPropertyValue('cursor'), 'grab');
    const escMenuOpen = dom.win.dispatch('keydown', { key: 'Escape', target: dom.body });
    assert.equal(escMenuOpen.prevented, false);
    assert.equal(escMenuOpen.stoppedImmediate, false);
    assert.equal(zoomLabel.textContent, '120%');
    mod.onMenuToggle(false);
    assert.equal(toolbar.hidden, false);

    // 7. Transformed state with non-editable target & control center closed: Escape MUST intercept in capture & reset
    const escTransformed = dom.win.dispatch('keydown', { key: 'Escape', target: dom.body });
    assert.equal(escTransformed.prevented, true);
    assert.equal(escTransformed.stoppedImmediate, true);
    assert.equal(escTransformed.stopped, true);
    assert.equal(zoomLabel.textContent, '100%');
    assert.equal(slide.style.getPropertyValue('transform'), '');

    // 8. Removing bottom actionGroup restores default CSS bottom (removes inline bottom)
    actionGroup.remove();
    dom.win.dispatch('resize');
    assert.equal(toolbar.style.getPropertyValue('bottom'), '');

    // 9. Standalone composer dialog (tweetTextarea_0 outside sidebar, even with an image) is NOT a photo dialog
    dom.locationObj.href = 'https://x.com/home';
    hist.history.pushState({}, '', '/home');
    await new Promise((r) => queueMicrotask(r));
    assert.equal(toolbar.hidden, true);
    assert.equal(dom.win.getListeners('keydown').length, 0, 'capture keydown listener must be removed on teardown');

    modal.remove();
    const composeDialog = dom.makeEl('div', {
      attrs: { role: 'dialog', 'aria-modal': 'true' },
      rect: { left: 100, top: 50, width: 1200, height: 800 }
    });
    composeDialog.appendChild(dom.makeEl('div', {
      attrs: { 'data-testid': 'tweetTextarea_0' },
      rect: { left: 140, top: 100, width: 500, height: 120 }
    }));
    composeDialog.appendChild(dom.makeEl('img', {
      attrs: { src: 'https://pbs.twimg.com/media/attach.jpg' },
      rect: { left: 140, top: 240, width: 400, height: 300 }
    }));
    dom.layers.appendChild(composeDialog);

    dom.locationObj.href = 'https://x.com/u/status/2/photo/1';
    hist.history.pushState({}, '', '/u/status/2/photo/1');
    await new Promise((r) => queueMicrotask(r));
    assert.equal(toolbar.hidden, true, 'composer dialog with non-sidebar tweetTextarea_0 must not activate viewer');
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

test('viewer drag/wheel hot path: zero repeated layout reads and GPU translate3d', () => {
  const dom = createMiniDom('https://x.com/u/status/9/photo/1');
  const hist = createMockHistoryEnv('https://x.com/u/status/9/photo/1');
  const routeBus = createRouter(hist.pageWindow, hist.win);
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;

  let styleReads = 0;
  let rectReads = 0;
  const origGetStyle = dom.win.getComputedStyle;
  dom.win.getComputedStyle = (el) => { styleReads += 1; return origGetStyle(el); };

  globalThis.window = dom.win;
  globalThis.document = dom.doc;
  globalThis.location = dom.locationObj;

  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const origRect = modal.getBoundingClientRect;
  modal.getBoundingClientRect = () => { rectReads += 1; return origRect.call(modal); };

  const slide = dom.makeEl('div', { rect: { left: 300, top: 100, width: 800, height: 700 } });
  const img = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/perf.jpg' },
    rect: { left: 300, top: 100, width: 800, height: 700 }
  });
  slide.appendChild(img);
  modal.appendChild(slide);
  dom.layers.appendChild(modal);

  const mod = createViewerModule({ storage: createStorage(createMockStorage({})), router: routeBus });
  try {
    mod.init();
    // First wheel enters transformed state & runs one-time prepare
    dom.win.dispatch('wheel', { deltaY: -120, deltaMode: 0, target: img });
    assert.match(slide.style.getPropertyValue('transform'), /translate3d\(0px,0px,0\)/);
    assert.equal(slide.style.getPropertyValue('will-change'), 'transform');
    assert.equal(slide.style.getPropertyValue('transition'), 'none');

    // Subsequent 10 wheel ticks + 20 pointermoves must trigger ZERO extra style/rect reads
    const baseStyles = styleReads;
    const baseRects = rectReads;
    for (let i = 0; i < 10; i += 1) {
      dom.win.dispatch('wheel', { deltaY: -40, deltaMode: 0, target: img });
    }
    slide.dispatch('pointerdown', { button: 0, clientX: 500, clientY: 400, pointerId: 1 });
    for (let i = 1; i <= 20; i += 1) {
      dom.win.dispatch('pointermove', { clientX: 500 + i * 5, clientY: 400 + i * 3, pointerId: 1 });
    }
    assert.equal(styleReads, baseStyles, 'hot drag/wheel path must not call getComputedStyle');
    assert.equal(rectReads, baseRects, 'hot drag/wheel path must not call getBoundingClientRect');
    assert.match(slide.style.getPropertyValue('transform'), /translate3d\(100px,60px,0\)/);
    dom.win.dispatch('pointerup', { pointerId: 1 });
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

test('createViewerModule: keeps will-change:transform on reset and wheel back to 100%, clears on leave/destroy', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;

  const dom = createMiniDom('https://x.com/u/status/10/photo/1');
  const hist = createMockHistoryEnv('https://x.com/u/status/10/photo/1');
  const routeBus = createRouter(hist.pageWindow, hist.win);
  routeBus.start();

  globalThis.window = dom.win;
  globalThis.document = dom.doc;
  globalThis.location = dom.locationObj;

  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const slide = dom.makeEl('div', { rect: { left: 300, top: 100, width: 800, height: 700 } });
  const img = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/gpu.jpg' },
    rect: { left: 300, top: 100, width: 800, height: 700 }
  });
  slide.appendChild(img);
  modal.appendChild(slide);
  dom.layers.appendChild(modal);

  const mod = createViewerModule({ storage: createStorage(createMockStorage({})), router: routeBus });
  try {
    mod.init();

    // 1. Zoom in then wheel symmetrically back to 100%: keeps will-change:transform
    dom.win.dispatch('wheel', { deltaY: -100, deltaMode: 0, target: img });
    assert.equal(slide.style.getPropertyValue('will-change'), 'transform');
    assert.notEqual(slide.style.getPropertyValue('transform'), '');

    dom.win.dispatch('wheel', { deltaY: 100, deltaMode: 0, target: img });
    assert.equal(slide.style.getPropertyValue('transform'), '');
    assert.equal(slide.style.getPropertyValue('z-index'), '');
    assert.equal(slide.style.getPropertyValue('transition'), '');
    assert.equal(slide.style.getPropertyValue('will-change'), 'transform', 'zooming back to 100% must retain GPU layer');

    // 2. Zoom in then reset() via dblclick: keeps will-change:transform
    dom.win.dispatch('wheel', { deltaY: -120, deltaMode: 0, target: img });
    slide.dispatch('dblclick');
    assert.equal(slide.style.getPropertyValue('transform'), '');
    assert.equal(slide.style.getPropertyValue('will-change'), 'transform', 'reset() must retain will-change:transform');

    // 3. Leaving photo route clears will-change completely
    dom.locationObj.href = 'https://x.com/home';
    hist.history.pushState({}, '', '/home');
    await new Promise((r) => queueMicrotask(r));
    assert.equal(slide.style.getPropertyValue('will-change'), '', 'leaving photo route must clear will-change');

    // 4. Re-entering, zooming, then destroy() also clears will-change completely
    dom.locationObj.href = 'https://x.com/u/status/10/photo/1';
    hist.history.pushState({}, '', '/u/status/10/photo/1');
    await new Promise((r) => queueMicrotask(r));
    dom.win.dispatch('wheel', { deltaY: -100, deltaMode: 0, target: img });
    assert.equal(slide.style.getPropertyValue('will-change'), 'transform');

    mod.destroy();
    assert.equal(slide.style.getPropertyValue('will-change'), '', 'destroy() must clear will-change');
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

test('createViewerModule: liftUI batches reads before writes and caches lifted buttons across repeated sync/resize', () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;

  const dom = createMiniDom('https://x.com/u/status/11/photo/1');
  const hist = createMockHistoryEnv('https://x.com/u/status/11/photo/1');
  const routeBus = createRouter(hist.pageWindow, hist.win);

  globalThis.window = dom.win;
  globalThis.document = dom.doc;
  globalThis.location = dom.locationObj;

  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const layoutRow = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1400, height: 900 } });
  const stage = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1000, height: 900 } });
  const btnWrap = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1000, height: 60 } });
  const closeBtn = dom.makeEl('button', {
    attrs: { 'data-testid': 'app-bar-close' },
    rect: { left: 20, top: 20, width: 36, height: 36 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'transparent' }
  });
  const nextBtn = dom.makeEl('button', {
    rect: { left: 940, top: 430, width: 40, height: 40 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'transparent' }
  });
  const lateBtn = dom.makeEl('button', {
    rect: { left: 0, top: 0, width: 0, height: 0 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'transparent' }
  });
  btnWrap.appendChild(closeBtn);
  btnWrap.appendChild(nextBtn);
  btnWrap.appendChild(lateBtn);
  stage.appendChild(btnWrap);

  const slide = dom.makeEl('div', { rect: { left: 200, top: 120, width: 600, height: 600 } });
  const img = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/lift.jpg' },
    rect: { left: 200, top: 120, width: 600, height: 600 }
  });
  slide.appendChild(img);
  stage.appendChild(slide);

  const actionGroup = dom.makeEl('div', {
    attrs: { role: 'group' },
    rect: { left: 250, top: 848, width: 500, height: 40 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'flex', backgroundColor: 'transparent' }
  });
  actionGroup.appendChild(dom.makeEl('button', {
    attrs: { 'data-testid': 'like' },
    rect: { left: 480, top: 852, width: 32, height: 32 }
  }));
  stage.appendChild(actionGroup);

  const sb = dom.makeEl('div', {
    attrs: { 'data-testid': 'sidebarColumn' },
    rect: { left: 1020, top: 0, width: 380, height: 900 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'rgb(21, 32, 43)' }
  });

  layoutRow.appendChild(stage);
  layoutRow.appendChild(sb);
  modal.appendChild(layoutRow);
  dom.layers.appendChild(modal);

  // Track read/write order during open and per-node counts across repeated sync/resize
  const events = [];
  const rectCounts = new Map();
  const cssCounts = new Map();
  const liftedBtns = new Set([closeBtn, nextBtn, lateBtn]);
  const trackedNodes = new Set([sb, actionGroup, closeBtn, nextBtn, lateBtn, btnWrap]);

  for (const node of [sb, actionGroup, closeBtn, nextBtn, lateBtn, btnWrap]) {
    rectCounts.set(node, 0);
    cssCounts.set(node, 0);
    const origRect = node.getBoundingClientRect;
    node.getBoundingClientRect = () => {
      rectCounts.set(node, rectCounts.get(node) + 1);
      if (liftedBtns.has(node)) events.push('R:btn');
      return origRect.call(node);
    };
    const origSet = node.style.setProperty;
    node.style.setProperty = (k, v, p) => {
      events.push('W:lift');
      return origSet.call(node.style, k, v, p);
    };
  }
  const origGetCss = dom.win.getComputedStyle;
  dom.win.getComputedStyle = (node) => {
    if (trackedNodes.has(node)) {
      cssCounts.set(node, cssCounts.get(node) + 1);
      events.push('R:css');
    }
    return origGetCss(node);
  };

  const mod = createViewerModule({ storage: createStorage(createMockStorage({})), router: routeBus });
  try {
    mod.init();

    // 1. Open phase: all liftUI reads (buttons + computed positions) must precede the first liftUI style write
    const firstWriteIdx = events.indexOf('W:lift');
    const lastReadIdx = Math.max(events.lastIndexOf('R:btn'), events.lastIndexOf('R:css'));
    assert.ok(firstWriteIdx > 0, 'liftUI should read before writing');
    assert.ok(lastReadIdx < firstWriteIdx, `liftUI must batch all reads before writes, got order: ${events.join(',')}`);

    // Verify expected styles & removed backdrop-filter
    assert.equal(closeBtn.style.getPropertyValue('z-index'), '20000');
    assert.equal(closeBtn.style.getPropertyValue('position'), 'relative');
    assert.equal(nextBtn.style.getPropertyValue('z-index'), '20000');
    assert.equal(lateBtn.style.getPropertyValue('z-index'), '', 'zero-sized button must not be lifted yet');
    assert.equal(sb.style.getPropertyValue('z-index'), '30000');
    assert.equal(sb.style.getPropertyValue('position'), 'relative');
    assert.equal(sb.style.getPropertyValue('background-color'), 'rgb(21, 32, 43)');
    assert.equal(actionGroup.style.getPropertyValue('background'), 'rgba(15,20,25,.72)');
    assert.equal(actionGroup.style.getPropertyValue('backdrop-filter'), '');

    // 2. Repeated sync / resize: zero repeated rect or css reads for already-lifted buttons, zero css reads for sb/grp
    const snap = (m) => new Map(m);
    const baseRects = snap(rectCounts);
    const baseCss = snap(cssCounts);
    for (let i = 0; i < 3; i += 1) dom.win.dispatch('resize');

    assert.equal(rectCounts.get(closeBtn), baseRects.get(closeBtn), 'lifted closeBtn must have 0 extra rect reads');
    assert.equal(cssCounts.get(closeBtn), baseCss.get(closeBtn), 'lifted closeBtn must have 0 extra css reads');
    assert.equal(rectCounts.get(nextBtn), baseRects.get(nextBtn), 'lifted nextBtn must have 0 extra rect reads');
    assert.equal(cssCounts.get(nextBtn), baseCss.get(nextBtn), 'lifted nextBtn must have 0 extra css reads');
    assert.equal(cssCounts.get(actionGroup), baseCss.get(actionGroup), 'lifted actionGroup must have 0 extra css reads');
    assert.equal(cssCounts.get(sb), baseCss.get(sb), 'lifted sidebar must have 0 extra css reads');

    // 3. Late-rendered button becomes visible -> gets lifted on next resize, then cached on subsequent resize
    lateBtn._rect = { left: 940, top: 20, width: 36, height: 36 };
    dom.win.dispatch('resize');
    assert.equal(lateBtn.style.getPropertyValue('z-index'), '20000', 'late-rendered button must be lifted once sized');

    const lateRectAfter = rectCounts.get(lateBtn);
    const lateCssAfter = cssCounts.get(lateBtn);
    dom.win.dispatch('resize');
    assert.equal(rectCounts.get(lateBtn), lateRectAfter, 'newly lifted button must be cached on subsequent resizes');
    assert.equal(cssCounts.get(lateBtn), lateCssAfter);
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

test('createViewerModule: switching zoomed photo within same modal resets media only, preserves lifted UI, and lifts new prev arrow', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLoc = globalThis.location;

  const dom = createMiniDom('https://x.com/u/status/20/photo/1');
  const hist = createMockHistoryEnv('https://x.com/u/status/20/photo/1');
  const routeBus = createRouter(hist.pageWindow, hist.win);
  routeBus.start();

  globalThis.window = dom.win;
  globalThis.document = dom.doc;
  globalThis.location = dom.locationObj;

  const modal = dom.makeEl('div', {
    attrs: { role: 'dialog', 'aria-modal': 'true' },
    rect: { left: 0, top: 0, width: 1400, height: 900 }
  });
  const layoutRow = dom.makeEl('div', { rect: { left: 0, top: 0, width: 1400, height: 900 } });
  const stage = dom.makeEl('div', {
    rect: { left: 0, top: 0, width: 1000, height: 900 },
    computed: { opacity: '1', visibility: 'visible', display: 'block', position: 'relative', overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden', backgroundColor: 'transparent' }
  });
  const closeBtn = dom.makeEl('button', {
    attrs: { 'data-testid': 'app-bar-close' },
    rect: { left: 20, top: 20, width: 36, height: 36 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'transparent' }
  });
  stage.appendChild(closeBtn);

  const track = dom.makeEl('div', {
    rect: { left: 0, top: 0, width: 1000, height: 900 },
    computed: { opacity: '1', visibility: 'visible', display: 'block', position: 'relative', overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden', backgroundColor: 'transparent' }
  });
  const slide1 = dom.makeEl('div', {
    rect: { left: 200, top: 150, width: 600, height: 600 },
    computed: { opacity: '1', visibility: 'visible', display: 'block', position: 'relative', overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden', backgroundColor: 'transparent' }
  });
  const img1 = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/s1.jpg' },
    rect: { left: 200, top: 150, width: 600, height: 600 }
  });
  slide1.appendChild(img1);

  const slide2 = dom.makeEl('div', { rect: { left: 1600, top: 150, width: 600, height: 600 } });
  const img2 = dom.makeEl('img', {
    attrs: { src: 'https://pbs.twimg.com/media/s2.jpg' },
    rect: { left: 1600, top: 150, width: 600, height: 600 }
  });
  slide2.appendChild(img2);
  track.appendChild(slide1);
  track.appendChild(slide2);
  stage.appendChild(track);

  const actionGroup = dom.makeEl('div', {
    attrs: { role: 'group' },
    rect: { left: 250, top: 848, width: 500, height: 40 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'flex', backgroundColor: 'transparent' }
  });
  actionGroup.appendChild(dom.makeEl('button', {
    attrs: { 'data-testid': 'like' },
    rect: { left: 480, top: 852, width: 32, height: 32 }
  }));
  stage.appendChild(actionGroup);

  const sb = dom.makeEl('div', {
    attrs: { 'data-testid': 'sidebarColumn' },
    rect: { left: 1020, top: 0, width: 380, height: 900 },
    computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'rgb(21, 32, 43)' }
  });

  layoutRow.appendChild(stage);
  layoutRow.appendChild(sb);
  modal.appendChild(layoutRow);
  dom.layers.appendChild(modal);

  // Spy UI style mutations & layout reads on lifted modal UI nodes + zoom batch order
  const uiStyleWrites = new Map([[sb, 0], [actionGroup, 0], [closeBtn, 0]]);
  const btnRectReads = new Map([[closeBtn, 0]]);
  const btnCssReads = new Map([[closeBtn, 0]]);
  const zoomEvents = [];

  for (const node of [sb, actionGroup, closeBtn]) {
    const origSet = node.style.setProperty;
    const origRm = node.style.removeProperty;
    node.style.setProperty = (k, v, p) => {
      uiStyleWrites.set(node, uiStyleWrites.get(node) + 1);
      return origSet.call(node.style, k, v, p);
    };
    node.style.removeProperty = (k) => {
      uiStyleWrites.set(node, uiStyleWrites.get(node) + 1);
      return origRm.call(node.style, k);
    };
  }
  const origCloseRect = closeBtn.getBoundingClientRect;
  closeBtn.getBoundingClientRect = () => {
    btnRectReads.set(closeBtn, btnRectReads.get(closeBtn) + 1);
    return origCloseRect.call(closeBtn);
  };
  for (const anc of [slide1, track, stage]) {
    const origSet = anc.style.setProperty;
    anc.style.setProperty = (k, v, p) => {
      if (k === 'overflow') zoomEvents.push('W:ov');
      return origSet.call(anc.style, k, v, p);
    };
  }
  const origGetCss = dom.win.getComputedStyle;
  dom.win.getComputedStyle = (node) => {
    if (btnCssReads.has(node)) btnCssReads.set(node, btnCssReads.get(node) + 1);
    if (node === slide1 || node === track || node === stage) zoomEvents.push('R:ov');
    return origGetCss(node);
  };

  const mod = createViewerModule({ storage: createStorage(createMockStorage({})), router: routeBus });
  try {
    mod.init();
    const toolbar = dom.doc.querySelector('.xtb-viewerbar');
    const zoomLabel = toolbar.children[1];

    // 1. Zoom in photo 1 -> verifies batched ancestor overflow reads before writes & media-level mutations
    zoomEvents.length = 0;
    dom.win.dispatch('wheel', { deltaY: -120, deltaMode: 0, target: img1 });
    assert.notEqual(slide1.style.getPropertyValue('transform'), '');
    assert.equal(slide1.style.getPropertyValue('will-change'), 'transform');
    assert.equal(track.style.getPropertyValue('overflow'), 'visible');
    assert.equal(stage.style.getPropertyValue('overflow'), 'visible');
    assert.equal(slide2.style.getPropertyValue('opacity'), '0');
    assert.notEqual(zoomLabel.textContent, '100%');
    const firstOvWrite = zoomEvents.indexOf('W:ov');
    const lastOvRead = zoomEvents.lastIndexOf('R:ov');
    assert.ok(firstOvWrite > 0 && lastOvRead < firstOvWrite, `applyXf must batch ancestor reads before writes, got: ${zoomEvents.join(',')}`);

    // Snapshot counts before switching /photo/1 -> /photo/2
    const writesBefore = new Map(uiStyleWrites);
    const closeRectBefore = btnRectReads.get(closeBtn);
    const closeCssBefore = btnCssReads.get(closeBtn);

    // 2. Switch to /photo/2 in same modal and mount a new prev-arrow button
    slide1._rect = { left: -1000, top: 150, width: 600, height: 600 };
    img1._rect = { left: -1000, top: 150, width: 600, height: 600 };
    slide2._rect = { left: 200, top: 150, width: 600, height: 600 };
    img2._rect = { left: 200, top: 150, width: 600, height: 600 };
    const prevBtn = dom.makeEl('button', {
      attrs: { 'aria-label': 'Previous' },
      rect: { left: 24, top: 430, width: 40, height: 40 },
      computed: { position: 'static', opacity: '1', visibility: 'visible', display: 'block', backgroundColor: 'transparent' }
    });
    stage.appendChild(prevBtn);

    dom.locationObj.href = 'https://x.com/u/status/20/photo/2';
    hist.history.pushState({}, '', '/u/status/20/photo/2');
    await new Promise((r) => queueMicrotask(r));

    // (a) Photo 1 transform / ancestor overflow / sibling opacity / will-change cleanly restored & zoom back to 100%
    assert.equal(slide1.style.getPropertyValue('transform'), '');
    assert.equal(slide1.style.getPropertyValue('will-change'), '');
    assert.equal(slide1.style.getPropertyValue('overflow'), '');
    assert.equal(track.style.getPropertyValue('overflow'), '');
    assert.equal(stage.style.getPropertyValue('overflow'), '');
    assert.equal(slide2.style.getPropertyValue('opacity'), '');
    assert.equal(slide2.style.getPropertyValue('cursor'), 'grab');
    assert.equal(zoomLabel.textContent, '100%');

    // (b) Existing modal UI (sb, actionGroup, closeBtn) never torn down or rewritten; lifted closeBtn has 0 extra rect/css reads
    assert.equal(uiStyleWrites.get(sb), writesBefore.get(sb), 'sidebar styles must not be torn down/rebuilt on photo switch');
    assert.equal(uiStyleWrites.get(actionGroup), writesBefore.get(actionGroup), 'actionGroup styles must not be torn down/rebuilt on photo switch');
    assert.equal(uiStyleWrites.get(closeBtn), writesBefore.get(closeBtn), 'closeBtn styles must not be torn down/rebuilt on photo switch');
    assert.equal(btnRectReads.get(closeBtn), closeRectBefore, 'already-lifted closeBtn must have 0 rect reads on photo switch');
    assert.equal(btnCssReads.get(closeBtn), closeCssBefore, 'already-lifted closeBtn must have 0 css reads on photo switch');
    assert.equal(sb.style.getPropertyValue('z-index'), '30000');
    assert.equal(sb.style.getPropertyValue('background-color'), 'rgb(21, 32, 43)');
    assert.equal(actionGroup.style.getPropertyValue('background'), 'rgba(15,20,25,.72)');
    assert.equal(closeBtn.style.getPropertyValue('z-index'), '20000');

    // (c) Newly mounted prev-arrow button on /photo/2 gets incrementally lifted
    assert.equal(prevBtn.style.getPropertyValue('z-index'), '20000');
    assert.equal(prevBtn.style.getPropertyValue('position'), 'relative');

    // (d) onLangChange refreshes .xtb-viewerbar toolbar and all button labels/titles
    const barButtons = toolbar.children.filter((c) => c.tagName === 'BUTTON');
    assert.equal(barButtons.length, 5);
    setLang('en');
    mod.onLangChange();
    assert.equal(toolbar.getAttribute('aria-label'), 'Image viewer toolbar');
    assert.deepEqual(
      barButtons.map((b) => [b.getAttribute('aria-label'), b.title]),
      [
        ['Zoom out', 'Zoom out'],
        ['Zoom in', 'Zoom in'],
        ['Rotate left 90°', 'Rotate left 90°'],
        ['Rotate right 90°', 'Rotate right 90°'],
        ['Reset', 'Reset']
      ]
    );
    setLang('zh');
    mod.onLangChange();
    assert.equal(toolbar.getAttribute('aria-label'), '看图增强工具栏');
    assert.deepEqual(
      barButtons.map((b) => [b.getAttribute('aria-label'), b.title]),
      [
        ['缩小', '缩小'],
        ['放大', '放大'],
        ['逆时针旋转 90°', '逆时针旋转 90°'],
        ['顺时针旋转 90°', '顺时针旋转 90°'],
        ['重置', '重置']
      ]
    );
  } finally {
    syncLangCache();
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
