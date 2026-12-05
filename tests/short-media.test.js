import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampH,
  buildShortMediaCss,
  createAutoplayBlockedError,
  createShortMediaModule
} from '../src/modules/short-media/index.js';
import { STORAGE_KEYS, createStorage } from '../src/core/shared.js';
import { createMockStorage } from './helpers/mem-env.js';

function assertBalancedCssBraces(css) {
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    assert.ok(depth >= 0, `CSS braces went negative at index ${i}`);
  }
  assert.equal(depth, 0, 'CSS braces must be balanced');
}

function createFakeVideo(opts = {}) {
  const listeners = new Map();
  return {
    tagName: opts.tagName || 'VIDEO',
    loop: Boolean(opts.loop),
    paused: opts.paused !== false,
    autoplay: Boolean(opts.autoplay),
    currentTime: opts.currentTime ?? 0,
    hasAttribute(name) {
      return name === 'loop' ? Boolean(opts.loopAttr) : false;
    },
    removeAttribute() {},
    pause() {
      this.paused = true;
    },
    closest(sel) {
      if (opts.inModal && sel.includes('#layers')) return { modal: true };
      if (opts.playerHost && sel.includes('videoPlayer')) return opts.playerHost;
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of Array.from(listeners.get(type) || [])) fn({ type });
    }
  };
}

function createMinimalDocEnv(initialVideos = []) {
  const docListeners = new Map();
  const winListeners = new Map();
  const rootClasses = new Set();
  const rootStyleProps = new Map();

  const appended = [];
  const doc = {
    fullscreenElement: null,
    webkitFullscreenElement: null,
    documentElement: {
      clientWidth: 1280,
      classList: {
        add(...cls) { cls.forEach((c) => rootClasses.add(c)); },
        remove(...cls) { cls.forEach((c) => rootClasses.delete(c)); },
        toggle(c, force) {
          if (force) rootClasses.add(c);
          else rootClasses.delete(c);
        },
        contains(c) { return rootClasses.has(c); }
      },
      style: {
        setProperty(k, v) { rootStyleProps.set(k, v); },
        getPropertyValue(k) { return rootStyleProps.get(k) || ''; }
      },
      appendChild(child) {
        child.parentNode = doc.documentElement;
        child.isConnected = true;
        appended.push(child);
        return child;
      },
      removeChild(child) {
        child.parentNode = null;
        child.isConnected = false;
        return child;
      }
    },
    head: null,
    getElementById() { return null; },
    createElement(tag) {
      const node = {
        tagName: tag.toUpperCase(),
        style: {},
        textContent: '',
        parentNode: null,
        isConnected: false,
        children: [],
        appendChild(child) {
          child.parentNode = node;
          child.isConnected = node.isConnected;
          node.children.push(child);
          return child;
        }
      };
      return node;
    },
    querySelector() { return null; },
    querySelectorAll(sel) {
      if (sel === 'main video') return initialVideos;
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of Array.from(docListeners.get(type) || [])) fn(event);
    }
  };

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    location: { href: 'https://x.com/home', pathname: '/home' },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of Array.from(winListeners.get(type) || [])) fn(event);
    },
    listenerCount(type) {
      return winListeners.get(type)?.size || 0;
    }
  };

  return { doc, win, rootClasses, rootStyleProps, appended };
}

test('clampH: clamps to [72, 360], rounds valid numbers, falls back to 180 on invalid inputs', () => {
  assert.equal(clampH(72), 72);
  assert.equal(clampH(360), 360);
  assert.equal(clampH(180), 180);
  assert.equal(clampH(10), 72);
  assert.equal(clampH(0), 72);
  assert.equal(clampH(-100), 72);
  assert.equal(clampH(420), 360);
  assert.equal(clampH(9999), 360);
  assert.equal(clampH(180.6), 181);
  assert.equal(clampH('240'), 240);

  // Invalid inputs fall back to default 180
  assert.equal(clampH(NaN), 180);
  assert.equal(clampH(Infinity), 180);
  assert.equal(clampH(-Infinity), 180);
  assert.equal(clampH(undefined), 180);
  assert.equal(clampH(null), 180);
  assert.equal(clampH(''), 180);
  assert.equal(clampH('not-a-number'), 180);
  assert.equal(clampH(false), 180);
  assert.equal(clampH({}), 180);
});

test('buildShortMediaCss: uses --xsm-h, excludes modals & emojis, removes .xsm-open, preserves article covers, balanced braces', () => {
  const variants = [
    { height: 180, fitMode: true, cards: true },
    { height: 240, fitMode: false, cards: true },
    { height: 120, fitMode: true, cards: false },
    { height: 420, fitMode: false, cards: false }
  ];

  for (const state of variants) {
    const css = buildShortMediaCss(state);
    assertBalancedCssBraces(css);
    assert.ok(css.includes(`:root { --xsm-h: ${clampH(state.height)}px; }`));
    assert.ok(css.includes('var(--xsm-h)'));
    assert.ok(!css.includes('.xsm-open'), 'dead .xsm-open selector must be removed');
    assert.ok(css.includes(':not(#layers *)'), 'must exclude #layers');
    assert.ok(css.includes(':not([role="dialog"] *)'), 'must exclude [role="dialog"]');
    assert.ok(css.includes(':not([aria-modal="true"] *)'), 'must exclude [aria-modal="true"]');
    assert.ok(
      css.includes("div[style*='padding-bottom']:has([data-testid='ScrollSnap-List']):not(:has([role='group'])):not(:has([lang]))"),
      'carousel padding-bottom reset must guard against collapsing tweet body'
    );
  }

  const fullCss = buildShortMediaCss({ height: 180, fitMode: true, cards: true });
  assert.ok(fullCss.includes("img:not([src*='/emoji/'])"), 'must exclude external emoji images');
  assert.ok(fullCss.includes("[data-testid='article-cover-image']"));
  assert.ok(fullCss.includes("[data-testid='articleCoverImage']"));
  assert.ok(fullCss.includes("div[style*='--article-tone']"));
  assert.ok(fullCss.includes('background-size: contain !important;'), 'fitMode must handle tweetPhoto background layer');

  // Video outer containers must not force overflow: hidden (preserves quality menu popup)
  const videoOuterBlock = fullCss.match(/\[data-testid='videoPlayer'\][\s\S]*?\}/);
  assert.ok(videoOuterBlock);
  assert.ok(!videoOuterBlock[0].includes('overflow: hidden'));

  // External link selectors must stay scoped to card.wrapper and exclude emoji images
  const httpLinkLines = fullCss.split('\n').filter((line) => line.includes("a[href^='http']"));
  assert.ok(httpLinkLines.length > 0);
  for (const line of httpLinkLines) {
    assert.ok(
      line.includes("[data-testid='card.wrapper']"),
      `external link selector must be scoped to card.wrapper: ${line}`
    );
    assert.ok(
      line.includes(":not([src*='/emoji/'])"),
      `external link image selector must exclude emojis: ${line}`
    );
  }
});

test('createAutoplayBlockedError: prefers pageWindow.DOMException and falls back to Error', () => {
  class FakeDOMException extends Error {
    constructor(message, name) {
      super(message);
      this.name = name;
    }
  }

  const err1 = createAutoplayBlockedError({ DOMException: FakeDOMException });
  assert.ok(err1 instanceof FakeDOMException);
  assert.equal(err1.name, 'NotAllowedError');
  assert.equal(err1.message, 'Autoplay blocked');

  const err2 = createAutoplayBlockedError({ DOMException: null, Error });
  assert.ok(err2 instanceof Error);
  assert.equal(err2.name, 'NotAllowedError');
  assert.equal(err2.message, 'Autoplay blocked');
});

test('autoplay blocker: rejects with NotAllowedError Promise, allows player click window, resets on emptied/loadstart, skips modal/GIF/audio', async () => {
  class FakeDOMException extends Error {
    constructor(message, name) {
      super(message);
      this.name = name;
    }
  }

  let origPlayCalls = 0;
  class FakeHTMLMediaElement {}
  FakeHTMLMediaElement.prototype.play = function () {
    origPlayCalls += 1;
    return Promise.resolve('played');
  };
  const origPlayFn = FakeHTMLMediaElement.prototype.play;

  const pw = {
    HTMLMediaElement: FakeHTMLMediaElement,
    DOMException: FakeDOMException,
    Promise,
    location: { href: 'https://x.com/home', pathname: '/home' }
  };

  const backing = createMockStorage({
    [STORAGE_KEYS.SM_STATE]: JSON.stringify({ enabled: true, noAutoplay: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win } = createMinimalDocEnv();
  const dummyRouter = { onChange: () => () => {} };

  const mod = createShortMediaModule({ storage: st, pageWindow: pw, router: dummyRouter, doc, win });
  mod.init();

  // 1. Autoplay on timeline video returns a genuinely rejected NotAllowedError Promise
  const timelineVideo = createFakeVideo();
  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(timelineVideo),
    (err) => err instanceof FakeDOMException && err.name === 'NotAllowedError' && err.message === 'Autoplay blocked'
  );
  assert.equal(origPlayCalls, 0);

  // 2. Direct interaction inside [data-testid='videoPlayer'] opens 1500ms allow window
  const playerHost = {
    querySelectorAll: (sel) => (sel === 'video' ? [timelineVideo] : [])
  };
  const clickTarget = {
    closest: (sel) => (sel.includes('videoPlayer') ? playerHost : null)
  };
  doc.dispatch('pointerdown', { target: clickTarget });

  const played = await FakeHTMLMediaElement.prototype.play.call(timelineVideo);
  assert.equal(played, 'played');
  assert.equal(origPlayCalls, 1);

  // 3. Recycled video firing `emptied` or `loadstart` clears allow window immediately
  timelineVideo.emit('emptied');
  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(timelineVideo),
    { name: 'NotAllowedError' }
  );

  doc.dispatch('click', { target: clickTarget });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(timelineVideo), 'played');
  timelineVideo.emit('loadstart');
  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(timelineVideo),
    { name: 'NotAllowedError' }
  );

  // 4. Fullscreen only allows videos inside fullscreenElement (not unrelated timeline videos)
  const fsVideo = createFakeVideo();
  doc.fullscreenElement = { contains: (node) => node === fsVideo };
  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(timelineVideo),
    { name: 'NotAllowedError' }
  );
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(fsVideo), 'played');
  doc.fullscreenElement = null;

  // 5. Modal videos, GIFs, and <audio> elements pass straight through
  const modalVideo = createFakeVideo({ inModal: true });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(modalVideo), 'played');

  const gifVideo = createFakeVideo({ loop: true });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(gifVideo), 'played');

  const audioEl = createFakeVideo({ tagName: 'AUDIO' });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(audioEl), 'played');

  // 6. Disabling module allows playback; destroy restores original prototype method
  mod.setEnabled(false);
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(timelineVideo), 'played');

  mod.destroy();
  assert.equal(FakeHTMLMediaElement.prototype.play, origPlayFn);
});

test('hover preview: hides on window blur and detached host pointerover, skips /photo and /header_photo routes', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.SM_STATE]: JSON.stringify({ enabled: true, hoverPreview: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win, appended } = createMinimalDocEnv();
  const dummyRouter = { onChange: () => () => {} };

  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const timers = new Map();
  let nextTimerId = 1;
  globalThis.setTimeout = (fn) => {
    const id = nextTimerId++;
    timers.set(id, fn);
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timers.delete(id);
  };

  const mod = createShortMediaModule({ storage: st, router: dummyRouter, doc, win });
  try {
    mod.init();
    assert.equal(win.listenerCount('blur'), 1);

    const art = { classList: { contains: () => false } };
    const host = {
      isConnected: true,
      contains: (node) => node === host || node === img,
      querySelector: () => img
    };
    const img = {
      nodeType: 1,
      tagName: 'IMG',
      isConnected: true,
      naturalWidth: 600,
      naturalHeight: 400,
      currentSrc: 'https://pbs.twimg.com/media/test.jpg',
      src: 'https://pbs.twimg.com/media/test.jpg',
      getAttribute: () => 'https://pbs.twimg.com/media/test.jpg',
      getBoundingClientRect: () => ({ left: 100, top: 100, right: 300, bottom: 260, width: 200, height: 160 }),
      closest(sel) {
        if (sel.includes('#layers')) return null;
        if (sel.includes('main article')) return art;
        if (sel.includes('tweetPhoto')) return host;
        return null;
      }
    };

    const flushTimers = () => {
      for (const [id, fn] of Array.from(timers.entries())) {
        timers.delete(id);
        fn();
      }
    };

    // 1. Trigger preview on timeline image and verify blur hides it
    doc.dispatch('pointerover', { target: img });
    flushTimers();
    const previewBox = appended.find((el) => el.id === 'xsm-hover-preview');
    assert.ok(previewBox, 'preview box should mount');
    const previewImg = previewBox.children[0];
    previewImg.onload?.();
    assert.equal(previewBox.style.opacity, '1');

    win.dispatch('blur');
    assert.equal(previewBox.style.opacity, '0');

    // 2. Re-open preview, detach host, move pointer to blank area => auto-hides
    doc.dispatch('pointerover', { target: img });
    flushTimers();
    previewImg.onload?.();
    assert.equal(previewBox.style.opacity, '1');

    host.isConnected = false;
    const blankEl = { nodeType: 1, tagName: 'DIV', closest: () => null };
    doc.dispatch('pointerover', { target: blankEl });
    assert.equal(previewBox.style.opacity, '0');

    // 3. Routes /<user>/photo and /<user>/header_photo (without trailing slash) suppress preview
    host.isConnected = true;
    for (const p of ['/alice/photo', '/alice/header_photo', '/alice/status/123/photo/1']) {
      win.location.pathname = p;
      win.location.href = `https://x.com${p}`;
      doc.dispatch('pointerover', { target: img });
      assert.equal(timers.size, 0, `route ${p} must not schedule hover preview`);
    }

    mod.destroy();
    assert.equal(win.listenerCount('blur'), 0);
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }
});

test('module contract: name is lazy getter and dead subtitle field is removed', () => {
  const st = createStorage(createMockStorage());
  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc: null, win: null });
  const desc = Object.getOwnPropertyDescriptor(mod, 'name');
  assert.equal(typeof desc?.get, 'function');
  assert.equal(typeof mod.name, 'string');
  assert.equal('subtitle' in mod, false);
});

test('legacy enabled truth table: missing key => false, key without enabled => true, explicit boolean preserved', () => {
  const dummyRouter = { onChange: () => () => {} };

  // Missing SM_STATE (even if other module keys exist) => disabled
  const stMissing = createStorage(createMockStorage({
    [STORAGE_KEYS.HUB]: '{}',
    [STORAGE_KEYS.MN_SETTINGS]: '{}'
  }));
  const modMissing = createShortMediaModule({ storage: stMissing, router: dummyRouter, doc: null, win: null });
  assert.equal(modMissing.isEnabled(), false);

  // Existing SM_STATE without boolean `enabled` => legacy enabled = true
  const stLegacy = createStorage(createMockStorage({
    [STORAGE_KEYS.SM_STATE]: JSON.stringify({ height: 200 })
  }));
  const modLegacy = createShortMediaModule({ storage: stLegacy, router: dummyRouter, doc: null, win: null });
  assert.equal(modLegacy.isEnabled(), true);

  // Explicit enabled: false => false
  const stOff = createStorage(createMockStorage({
    [STORAGE_KEYS.SM_STATE]: JSON.stringify({ height: 200, enabled: false })
  }));
  const modOff = createShortMediaModule({ storage: stOff, router: dummyRouter, doc: null, win: null });
  assert.equal(modOff.isEnabled(), false);

  // Explicit enabled: true => true
  const stOn = createStorage(createMockStorage({
    [STORAGE_KEYS.SM_STATE]: JSON.stringify({ height: 200, enabled: true })
  }));
  const modOn = createShortMediaModule({ storage: stOn, router: dummyRouter, doc: null, win: null });
  assert.equal(modOn.isEnabled(), true);
});
