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

  function makeNode(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; }
    };
    const node = {
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      className: '',
      textContent: '',
      value: '',
      checked: false,
      disabled: false,
      style,
      styleProps,
      parentNode: null,
      ownerDocument: null,
      isConnected: false,
      children: [],
      get innerHTML() {
        return '';
      },
      set innerHTML(val) {
        if (val === '') node.children.length = 0;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of Array.from(listeners.get(type) || [])) fn({ type, target: node, ...evt });
      },
      appendChild(child) {
        child.parentNode = node;
        child.ownerDocument = node.ownerDocument;
        child.isConnected = node.isConnected;
        node.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = node.children.indexOf(child);
        if (idx >= 0) node.children.splice(idx, 1);
        child.parentNode = null;
        child.isConnected = false;
        return child;
      }
    };
    return node;
  }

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
        getPropertyValue(k) { return rootStyleProps.get(k) || ''; },
        removeProperty(k) { rootStyleProps.delete(k); }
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
    getElementById(id) {
      return appended.find((el) => el.id === id) || null;
    },
    createElement(tag) {
      const node = makeNode(tag);
      node.ownerDocument = doc;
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

function walkTree(root, pred, out = []) {
  if (!root) return out;
  if (pred(root)) out.push(root);
  for (const child of root.children || []) {
    walkTree(child, pred, out);
  }
  return out;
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

test('buildShortMediaCss: uses xtb-* namespace, clamps photo inner ratio boxes, excludes modals & emojis, balanced braces', () => {
  const variants = [
    { height: 180, fitMode: true, cards: true },
    { height: 240, fitMode: false, cards: true },
    { height: 120, fitMode: true, cards: false },
    { height: 420, fitMode: false, cards: false }
  ];

  for (const state of variants) {
    const css = buildShortMediaCss(state);
    assertBalancedCssBraces(css);
    assert.ok(css.includes(`:root { --xtb-media-h: ${clampH(state.height)}px; }`));
    assert.ok(css.includes('var(--xtb-media-h)'));
    assert.ok(css.includes('html.xtb-media-on main article:not(article article)'));
    assert.ok(!css.includes('xtb-media-fs-active'), 'must not toggle html.xtb-media-fs-active global reflow class');
    assert.ok(css.includes(':not(.xtb-media-skip):not(.xtb-media-fs)'));
    assert.ok(css.includes(':not(:has(:fullscreen))'), 'must exclude fullscreen containers natively');
    assert.ok(!css.includes('xsm-'), 'legacy xsm-* prefix must be fully removed');
    assert.ok(!css.includes('--xsm-h'), 'legacy --xsm-h variable must be fully removed');
    assert.ok(css.includes(':not(#layers *)'), 'must exclude #layers');
    assert.ok(css.includes(':not([role="dialog"] *)'), 'must exclude [role="dialog"]');
    assert.ok(css.includes(':not([aria-modal="true"] *)'), 'must exclude [aria-modal="true"]');
    assert.ok(
      css.includes("div[style*='padding-bottom']:has([data-testid='ScrollSnap-List']):not(:has([role='group'])):not(:has([lang]))"),
      'carousel padding-bottom reset must guard against collapsing tweet body'
    );

    // Must NOT override native fullscreen/modal video layout with !important rules
    assert.ok(!css.includes(':fullscreen video'), 'must not override native :fullscreen video layout');
    assert.ok(!css.includes(":fullscreen [data-testid='videoPlayer']"), 'must not override native :fullscreen videoPlayer layout');
    assert.ok(!css.includes("#layers [data-testid='videoPlayer']"), 'must not override native #layers videoPlayer layout');
    assert.ok(!css.includes('html.xtb-media-on main article.xtb-media-fs'), 'must not override fullscreen article layout');
    assert.ok(!/^:fullscreen/m.test(css), 'unscoped :fullscreen rule must not exist');
    assert.ok(!/^#layers /m.test(css), 'unscoped #layers rule must not exist');

    // Photo wrapper & tweet-body guards (must NOT collapse inner photo spacer divs to 0px
    // and must NOT unset aspect-ratio or collapse flex-start wrappers to width: 0)
    assert.ok(
      css.includes("div[style*='aspect-ratio']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article))")
    );
    const photoAspectBlock = css.match(/div\[style\*='aspect-ratio'\]:has\(a\[href\*='\/photo\/'\]\)[\s\S]*?\}/);
    assert.ok(photoAspectBlock, 'aspect-ratio photo block must exist');
    assert.ok(!photoAspectBlock[0].includes('aspect-ratio: unset'), 'must preserve aspect-ratio so flex-start portrait photos keep width');
    assert.ok(photoAspectBlock[0].includes('height: var(--xtb-media-h) !important;'));

    const videoAspectBlock = css.match(/div\[style\*='aspect-ratio'\]:has\(video\)[\s\S]*?\}/);
    assert.ok(videoAspectBlock, 'aspect-ratio video block must exist');
    assert.ok(videoAspectBlock[0].includes('align-self: stretch !important;'), 'aspect-ratio video block must stretch flex-start width');
    assert.ok(videoAspectBlock[0].includes('width: 100% !important;'), 'aspect-ratio video block must take full width');
    assert.ok(videoAspectBlock[0].includes('aspect-ratio: unset !important;'), 'aspect-ratio video block must unset aspect-ratio for full-width video container');
    assert.ok(
      css.includes("div:has(> div[style*='aspect-ratio'] video):not(:has([role='group'])):not(:has([lang])):not(:has(article))"),
      'flex-start outer wrapper around aspect-ratio video must stretch width using flat :has()'
    );

    assert.ok(
      css.includes("div:has(> a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article))"),
      'direct photo link parent must guard against collapsing tweet text'
    );
    assert.ok(
      css.includes("div:has(> div > a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article))"),
      '2-level photo link ancestor must guard against collapsing tweet text'
    );
    assert.ok(
      css.includes("div:has(> div[style*='padding-bottom'] a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article))"),
      'flex-start outer wrapper around padding-bottom photo must stretch width using flat :has()'
    );
    assert.ok(
      !/:has\([^)]*:has\(/.test(css),
      'CSS must NOT contain nested :has(...:has(...)) which browsers drop as invalid'
    );
    assert.ok(
      css.includes("div[style*='padding-bottom']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article))"),
      'outer padding-bottom rule must target wrapper containing photo link, not inner tweetPhoto spacer'
    );
    assert.ok(
      !css.includes("a[href*='/photo/'] div[style*='padding-bottom']"),
      'must NOT zero inner photo spacer padding-bottom (causes blank black photo boxes on real X.com)'
    );
    assert.ok(
      !css.includes("[data-testid='tweetPhoto'] div[style*='padding-bottom']"),
      'must NOT zero tweetPhoto inner spacer padding-bottom'
    );
  }

  const fullCss = buildShortMediaCss({ height: 180, fitMode: true, cards: true });
  assert.ok(fullCss.includes("img:not([src*='/emoji/'])"), 'must exclude external emoji images');
  assert.ok(fullCss.includes("[data-testid='article-cover-image']"));
  assert.ok(fullCss.includes("[data-testid='articleCoverImage']"));
  assert.ok(fullCss.includes("div[style*='--article-tone']"));
  assert.ok(fullCss.includes('background-size: contain !important;'), 'fitMode must handle tweetPhoto background layer');
  const fitPhotoImgBlock = fullCss.match(/\[data-testid='tweetPhoto'\] img,\n[^\n]*a\[href\*='\/photo\/'\] img \{[\s\S]*?\}/);
  assert.ok(fitPhotoImgBlock, 'fitMode photo img block must exist');
  assert.ok(fitPhotoImgBlock[0].includes('height: auto !important;'), 'fitMode photo img must use height: auto to avoid 0px collapse');

  // fitMode: false uses height: var(--xtb-media-h) and background-size: cover
  const coverCss = buildShortMediaCss({ height: 180, fitMode: false, cards: true });
  const coverPhotoImgBlock = coverCss.match(/\[data-testid='tweetPhoto'\] img,\n[^\n]*a\[href\*='\/photo\/'\] img \{[\s\S]*?\}/);
  assert.ok(coverPhotoImgBlock, 'cover mode photo img block must exist');
  assert.ok(coverPhotoImgBlock[0].includes('object-fit: cover !important;'));
  assert.ok(coverPhotoImgBlock[0].includes('height: var(--xtb-media-h) !important;'));
  assert.ok(coverCss.includes('background-size: cover !important;'), 'cover mode must set background-size: cover');

  // Video outer containers must not force overflow: hidden (preserves quality menu popup)
  // and must only match direct child divs containing <video> (preserves source pill / control bar)
  const videoOuterBlock = fullCss.match(/\[data-testid='videoPlayer'\][\s\S]*?\}/);
  assert.ok(videoOuterBlock);
  assert.ok(!videoOuterBlock[0].includes('overflow: hidden'));
  assert.ok(videoOuterBlock[0].includes("[data-testid='videoPlayer'] > div:has(video)"));
  assert.ok(videoOuterBlock[0].includes("[data-testid='videoComponent'] > div:has(video)"));
  assert.ok(
    !/\[data-testid='video(?:Player|Component)'\] > div[, {]/.test(fullCss),
    'must not indiscriminately match non-video direct child divs of videoPlayer/videoComponent'
  );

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
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, noAutoplay: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win, rootClasses, rootStyleProps, appended } = createMinimalDocEnv();
  const dummyRouter = { onChange: () => () => {} };

  const mod = createShortMediaModule({ storage: st, pageWindow: pw, router: dummyRouter, doc, win });
  mod.init();

  assert.ok(rootClasses.has('xtb-media-on'));
  assert.equal(rootStyleProps.get('--xtb-media-h'), '180px');
  assert.ok(appended.some((el) => el.id === 'xtb-media-styles'));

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

  // 4. Fullscreen only tags its own article (no html.xtb-media-fs-active) and only allows videos inside fullscreenElement
  const fsVideo = createFakeVideo();
  const fsArtClasses = new Set();
  const fsArt = {
    classList: {
      add(c) { fsArtClasses.add(c); },
      remove(c) { fsArtClasses.delete(c); }
    }
  };
  const origQsaFs = doc.querySelectorAll;
  doc.querySelectorAll = (sel) => (sel === '.xtb-media-fs' ? (fsArtClasses.has('xtb-media-fs') ? [fsArt] : []) : origQsaFs.call(doc, sel));
  doc.fullscreenElement = {
    contains: (node) => node === fsVideo,
    closest: () => fsArt,
    querySelectorAll: () => []
  };
  doc.dispatch('fullscreenchange');
  assert.equal(rootClasses.has('xtb-media-fs-active'), false);
  assert.ok(fsArtClasses.has('xtb-media-fs'));

  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(timelineVideo),
    { name: 'NotAllowedError' }
  );
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(fsVideo), 'played');
  doc.fullscreenElement = null;
  doc.dispatch('fullscreenchange');
  assert.equal(rootClasses.has('xtb-media-fs-active'), false);
  assert.equal(fsArtClasses.has('xtb-media-fs'), false);
  doc.querySelectorAll = origQsaFs;

  // 4b. New XDS video container without data-testid="videoPlayer" still allows manual click playback
  const xdsVideo = createFakeVideo();
  const xdsArticle = {
    tagName: 'ARTICLE',
    parentElement: null,
    closest: () => null,
    querySelector: (sel) => (sel === 'video' ? xdsVideo : null),
    querySelectorAll: (sel) => (sel === 'video' ? [xdsVideo] : [])
  };
  const xdsContainer = {
    tagName: 'DIV',
    parentElement: xdsArticle,
    closest: () => null,
    querySelector: (sel) => (sel === 'video' ? xdsVideo : null),
    querySelectorAll: (sel) => (sel === 'video' ? [xdsVideo] : [])
  };
  const xdsOverlay = {
    tagName: 'DIV',
    parentElement: xdsContainer,
    closest: () => null,
    querySelector: () => null
  };
  const xdsPlayBtn = {
    tagName: 'BUTTON',
    parentElement: xdsOverlay,
    closest: () => null,
    querySelector: () => null
  };
  const tweetTextNode = {
    tagName: 'SPAN',
    parentElement: xdsArticle,
    closest: () => null,
    querySelector: () => null
  };

  // Clicking non-video tweet text inside the same article must NOT unlock xdsVideo
  doc.dispatch('click', { target: tweetTextNode });
  await assert.rejects(
    () => FakeHTMLMediaElement.prototype.play.call(xdsVideo),
    { name: 'NotAllowedError' }
  );

  // Clicking inside XDS player container unlocks xdsVideo
  doc.dispatch('click', { target: xdsPlayBtn });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(xdsVideo), 'played');

  // 5. Modal videos, GIFs, and <audio> elements pass straight through
  const modalVideo = createFakeVideo({ inModal: true });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(modalVideo), 'played');

  const gifVideo = createFakeVideo({ loop: true });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(gifVideo), 'played');

  const audioEl = createFakeVideo({ tagName: 'AUDIO' });
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(audioEl), 'played');

  // 6. Disabling module allows playback & clears style; destroy restores original prototype method and clears style
  mod.setEnabled(false);
  assert.equal(rootClasses.has('xtb-media-on'), false);
  assert.equal(rootStyleProps.get('--xtb-media-h'), undefined);
  assert.equal(doc.getElementById('xtb-media-styles')?.textContent, '');
  assert.equal(await FakeHTMLMediaElement.prototype.play.call(timelineVideo), 'played');

  mod.setEnabled(true);
  assert.ok((doc.getElementById('xtb-media-styles')?.textContent || '').length > 0);
  mod.destroy();
  assert.equal(doc.getElementById('xtb-media-styles')?.textContent, '');
  assert.equal(rootStyleProps.get('--xtb-media-h'), undefined);
  assert.equal(FakeHTMLMediaElement.prototype.play, origPlayFn);
});

test('disabled by default: initEarly/init injects empty style string with zero global CSS residue', () => {
  const st = createStorage(createMockStorage());
  const { doc, win, rootClasses, rootStyleProps } = createMinimalDocEnv();
  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });

  mod.init();
  assert.equal(mod.isEnabled(), false);
  assert.equal(rootClasses.has('xtb-media-on'), false);
  assert.equal(rootStyleProps.get('--xtb-media-h'), undefined);
  assert.equal(doc.getElementById('xtb-media-styles')?.textContent, '');

  mod.destroy();
});

test('hover preview: uses #xtb-hover-preview, hides on blur and detached host, skips /photo and /header_photo routes', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, hoverPreview: true, height: 180 })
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
    const previewBox = appended.find((el) => el.id === 'xtb-hover-preview');
    assert.ok(previewBox, 'preview box should mount with #xtb-hover-preview');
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

    // 3. Routes /<user>/photo, /<user>/header_photo, and /status/<id>/(photo|video) suppress preview
    host.isConnected = true;
    for (const p of ['/alice/photo', '/alice/header_photo', '/alice/status/123/photo/1', '/alice/status/123456/video/1', '/alice/status/123456/video']) {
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

test('module contract: id/icon/lazy name & desc getters/buildPane', () => {
  const st = createStorage(createMockStorage());
  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc: null, win: null });
  assert.equal(mod.id, 'media');
  assert.equal(mod.icon, 'media');
  assert.equal(typeof mod.buildPane, 'function');
  assert.equal('buildMenu' in mod, false);
  assert.equal('hasMenu' in mod, false);
  assert.equal('subtitle' in mod, false);

  const nameDesc = Object.getOwnPropertyDescriptor(mod, 'name');
  assert.equal(typeof nameDesc?.get, 'function');
  assert.equal(typeof mod.name, 'string');

  const descProp = Object.getOwnPropertyDescriptor(mod, 'desc');
  assert.equal(typeof descProp?.get, 'function');
  assert.equal(typeof mod.desc, 'string');
});

test('default enabled truth table: clean start defaults to false even when enabled is omitted', () => {
  const dummyRouter = { onChange: () => () => {} };

  // Missing MEDIA_STATE => disabled
  const stMissing = createStorage(createMockStorage({
    [STORAGE_KEYS.UI_STATE]: '{}',
    [STORAGE_KEYS.MINIMAL_SETTINGS]: '{}'
  }));
  const modMissing = createShortMediaModule({ storage: stMissing, router: dummyRouter, doc: null, win: null });
  assert.equal(modMissing.isEnabled(), false);

  // Existing MEDIA_STATE without explicit boolean `enabled` => remains false (no legacy true fallback)
  const stNoFlag = createStorage(createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ height: 200 })
  }));
  const modNoFlag = createShortMediaModule({ storage: stNoFlag, router: dummyRouter, doc: null, win: null });
  assert.equal(modNoFlag.isEnabled(), false);

  // Explicit enabled: false => false
  const stOff = createStorage(createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ height: 200, enabled: false })
  }));
  const modOff = createShortMediaModule({ storage: stOff, router: dummyRouter, doc: null, win: null });
  assert.equal(modOff.isEnabled(), false);

  // Explicit enabled: true => true
  const stOn = createStorage(createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ height: 200, enabled: true })
  }));
  const modOn = createShortMediaModule({ storage: stOn, router: dummyRouter, doc: null, win: null });
  assert.equal(modOn.isEnabled(), true);
});

test('buildPane: preserves shell .xtb-pane__head & .xtb-banner, renders controls per DESIGN.md 4.4', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, height: 240, fitMode: true, detailFull: true })
  });
  const st = createStorage(backing);
  const { doc, win, rootStyleProps } = createMinimalDocEnv();
  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });

  const paneBody = doc.createElement('div');
  const paneHead = doc.createElement('div');
  paneHead.className = 'xtb-pane__head';
  const paneBanner = doc.createElement('div');
  paneBanner.className = 'xtb-banner';
  paneBody.appendChild(paneHead);
  paneBody.appendChild(paneBanner);

  mod.buildPane(paneBody);
  // Rebuild once more to verify idempotent cleanup without wiping shell-owned nodes
  mod.buildPane(paneBody);

  assert.equal(paneBody.children[0], paneHead, '.xtb-pane__head must remain intact');
  assert.equal(paneBody.children[1], paneBanner, '.xtb-banner must remain intact');
  assert.equal(
    walkTree(paneBody, (n) => n.className === 'xtb-section').length,
    3,
    'repeated buildPane must not duplicate own sections'
  );

  // Slider
  const ranges = walkTree(paneBody, (n) => n.tagName === 'INPUT' && n.type === 'range');
  assert.equal(ranges.length, 1);
  assert.equal(ranges[0].min, '72');
  assert.equal(ranges[0].max, '360');
  assert.equal(ranges[0].step, '4');
  assert.equal(ranges[0].value, '240');

  const sliderVal = walkTree(paneBody, (n) => n.className === 'xtb-slider__value')[0];
  assert.equal(sliderVal.textContent, '240 px');

  // Segmented fitMode
  const radios = walkTree(paneBody, (n) => n.getAttribute('role') === 'radio');
  assert.equal(radios.length, 2);
  assert.equal(radios[0].getAttribute('aria-checked'), 'true');
  assert.equal(radios[1].getAttribute('aria-checked'), 'false');

  radios[1].dispatch('click');
  assert.equal(JSON.parse(backing.getItem(STORAGE_KEYS.MEDIA_STATE)).fitMode, false);

  // Switches (detailFull is inverted relative to "compact main post on detail page")
  const switches = walkTree(paneBody, (n) => n.getAttribute('role') === 'switch');
  assert.equal(switches.length, 6);
  const detailSwitch = switches[switches.length - 1];
  assert.equal(detailSwitch.checked, false);
  detailSwitch.checked = true;
  detailSwitch.dispatch('change');
  assert.equal(JSON.parse(backing.getItem(STORAGE_KEYS.MEDIA_STATE)).detailFull, false);

  // Actions footer: single ghost sm button, no primary button
  const primaryBtns = walkTree(paneBody, (n) => String(n.className).includes('xtb-btn--primary'));
  assert.equal(primaryBtns.length, 0);

  const resetBtns = walkTree(paneBody, (n) => String(n.className).includes('xtb-btn--ghost'));
  assert.equal(resetBtns.length, 1);
  resetBtns[0].dispatch('click');
  assert.equal(ranges[0].value, '180');
  assert.equal(sliderVal.textContent, '180 px');
  assert.equal(rootStyleProps.get('--xtb-media-h'), '180px');
  assert.equal(JSON.parse(backing.getItem(STORAGE_KEYS.MEDIA_STATE)).height, 180);
});

test('photo modal route change: does not flip background timeline xtb-media-skip or rebuild CSS', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({
      enabled: true,
      timeline: true,
      comments: false,
      detailFull: true,
      height: 180
    })
  });
  const st = createStorage(backing);
  const { doc, win } = createMinimalDocEnv();

  const makeArt = () => {
    const cls = new Set();
    return {
      classList: {
        add(c) { cls.add(c); },
        remove(c) { cls.delete(c); },
        toggle(c, force) {
          if (force) cls.add(c);
          else cls.delete(c);
        },
        contains(c) { return cls.has(c); }
      },
      closest() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
  };

  const bgArts = [makeArt(), makeArt()];
  let artQueries = 0;
  const origQsa = doc.querySelectorAll;
  doc.querySelectorAll = (sel) => {
    if (sel === 'main article:not(article article)') {
      artQueries += 1;
      return bgArts;
    }
    return origQsa.call(doc, sel);
  };

  const listeners = new Set();
  const fakeRouter = {
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit() {
      for (const fn of Array.from(listeners)) fn();
    }
  };
  const nav = (p) => {
    win.location.pathname = p;
    win.location.href = `https://x.com${p}`;
    fakeRouter.emit();
  };

  const mod = createShortMediaModule({ storage: st, router: fakeRouter, doc, win });
  try {
    mod.init();
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false);
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false);

    const styleEl = doc.getElementById('xtb-media-styles');
    assert.ok(styleEl, 'xtb-media-styles must be injected');
    let styleCss = styleEl.textContent;
    let styleWrites = 0;
    Object.defineProperty(styleEl, 'textContent', {
      get() { return styleCss; },
      set(v) { styleWrites += 1; styleCss = v; }
    });
    artQueries = 0;

    // 1. Open photo modal from /home -> /alice/status/123456/photo/1
    nav('/alice/status/123456/photo/1');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false, 'detailFull must not flip art0 on photo modal');
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false, 'comments:false must not flip art1 on photo modal');
    assert.equal(styleWrites, 0, 'opening photo modal must not rewrite xtb-media-styles');
    assert.equal(artQueries, 0, 'opening photo modal must not re-scan timeline articles');

    // 2. Close photo modal back to /home
    nav('/home');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false);
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false);
    assert.equal(styleWrites, 0, 'closing photo modal back to /home must not rewrite xtb-media-styles');
    assert.equal(artQueries, 0, 'returning to same /home path must skip redundant decorate');

    // 2b. Open video modal from /home -> /alice/status/123456/video/1 and close back to /home
    nav('/alice/status/123456/video/1');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false, 'detailFull must not flip art0 on video modal');
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false, 'comments:false must not flip art1 on video modal');
    assert.equal(styleWrites, 0, 'opening video modal must not rewrite xtb-media-styles');
    assert.equal(artQueries, 0, 'opening video modal must not re-scan timeline articles');

    nav('/home');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false);
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false);
    assert.equal(styleWrites, 0, 'closing video modal back to /home must not rewrite xtb-media-styles');
    assert.equal(artQueries, 0, 'returning from video modal to /home must skip redundant decorate');

    // 3. Navigate to /bob -> path changed, should decorate normally without rebuilding CSS
    const bobArt = makeArt();
    bobArt.classList.add('xtb-media-skip');
    bgArts.push(bobArt);
    nav('/bob');
    assert.ok(artQueries > 0, 'navigating to /bob must trigger decorate');
    assert.equal(bobArt.classList.contains('xtb-media-skip'), false, 'new timeline route /bob must be decorated');
    assert.equal(styleWrites, 0, 'normal route change must not rebuild CSS');
  } finally {
    mod.destroy();
  }
});
