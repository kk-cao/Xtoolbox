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

test('buildShortMediaCss: zero :has(), uses xtb-m-* classes, preserves portrait aspect-ratio, fitMode & cards contracts, balanced braces', () => {
  const variants = [
    { height: 180, fitMode: true, cards: true },
    { height: 240, fitMode: false, cards: true },
    { height: 120, fitMode: true, cards: false },
    { height: 420, fitMode: false, cards: false }
  ];

  const NF = ':not(:fullscreen):not(:fullscreen *):not(:-webkit-full-screen):not(:-webkit-full-screen *)';
  const FS_EXEMPT_TARGETS = [
    'video',
    "[data-testid='videoPlayer']",
    "[data-testid='videoComponent']",
    '.xtb-m-vw',
    '.xtb-m-vwrap',
    '.xtb-m-var',
    '.xtb-m-st',
    '.xtb-m-pb',
    "[data-testid='tweetPhoto']"
  ];

  for (const state of variants) {
    const css = buildShortMediaCss(state);
    assertBalancedCssBraces(css);
    assert.ok(!css.includes(':has('), 'CSS must contain strictly ZERO :has() selectors');
    assert.ok(css.includes(`:root { --xtb-media-h: ${clampH(state.height)}px; }`));
    assert.ok(css.includes('var(--xtb-media-h)'));
    assert.ok(css.includes('html.xtb-media-on main article:not(article article):not(.xtb-media-skip):not(.xtb-media-fs):not(#layers *):not([role="dialog"] *)'));
    assert.ok(!css.includes('xtb-media-fs-active'), 'must not toggle html.xtb-media-fs-active global reflow class');
    assert.ok(!css.includes('xsm-'), 'legacy xsm-* prefix must be fully removed');
    assert.ok(!css.includes('--xsm-h'), 'legacy --xsm-h variable must be fully removed');

    // Native fullscreen zero-:has() instant exemption on video & wrapping containers
    for (const sel of FS_EXEMPT_TARGETS) {
      assert.ok(
        css.includes(`${sel}:not(:fullscreen):not(:fullscreen *)`),
        `selector ${sel} must carry native :not(:fullscreen):not(:fullscreen *) exemption`
      );
    }

    // Must NOT override native fullscreen/modal video layout with !important rules
    assert.ok(!css.includes(':fullscreen video'), 'must not override native :fullscreen video layout');
    assert.ok(!css.includes(":fullscreen [data-testid='videoPlayer']"), 'must not override native :fullscreen videoPlayer layout');
    assert.ok(!css.includes("#layers [data-testid='videoPlayer']"), 'must not override native #layers videoPlayer layout');
    assert.ok(!css.includes('html.xtb-media-on main article.xtb-media-fs'), 'must not override fullscreen article layout');
    assert.ok(!/^:fullscreen/m.test(css), 'unscoped :fullscreen rule must not exist');
    assert.ok(!/^#layers /m.test(css), 'unscoped #layers rule must not exist');

    // Photo aspect-ratio (.xtb-m-par) must preserve aspect-ratio so flex-start portrait photos keep width
    const photoAspectBlock = css.match(/\.xtb-m-par \{[\s\S]*?\}/);
    assert.ok(photoAspectBlock, '.xtb-m-par block must exist');
    assert.ok(!photoAspectBlock[0].includes('aspect-ratio: unset'), 'must preserve aspect-ratio on .xtb-m-par');
    assert.ok(photoAspectBlock[0].includes('height: var(--xtb-media-h) !important;'));
    assert.ok(photoAspectBlock[0].includes('max-width: 100% !important;'));
    assert.ok(photoAspectBlock[0].includes('overflow: hidden !important;'));

    // Video aspect-ratio (.xtb-m-var) must stretch full width and unset aspect-ratio
    const videoAspectBlock = css.match(/\.xtb-m-var:not\(:fullscreen\)[^{]*\{[\s\S]*?\}/);
    assert.ok(videoAspectBlock, '.xtb-m-var block must exist');
    assert.ok(videoAspectBlock[0].includes('align-self: stretch !important;'), '.xtb-m-var must stretch flex-start width');
    assert.ok(videoAspectBlock[0].includes('width: 100% !important;'), '.xtb-m-var must take full width');
    assert.ok(videoAspectBlock[0].includes('aspect-ratio: unset !important;'), '.xtb-m-var must unset aspect-ratio');

    // Flex-start stretch shell (.xtb-m-st) & outer padding-bottom (.xtb-m-pb)
    const stretchBlock = css.match(/\.xtb-m-st:not\(:fullscreen\)[^{]*\{[\s\S]*?\}/);
    assert.ok(stretchBlock && stretchBlock[0].includes('align-self: stretch !important;') && stretchBlock[0].includes('width: 100% !important;'));
    const pbBlock = css.match(/\.xtb-m-pb:not\(:fullscreen\)[^{]*\{[\s\S]*?\}/);
    assert.ok(pbBlock && pbBlock[0].includes('padding-bottom: 0 !important;') && pbBlock[0].includes('align-self: stretch !important;'));

    // Must NOT zero inner photo spacer padding-bottom
    assert.ok(
      !css.includes("a[href*='/photo/'] div[style*='padding-bottom']"),
      'must NOT zero inner photo spacer padding-bottom (causes blank black photo boxes on real X.com)'
    );
    assert.ok(
      !css.includes("[data-testid='tweetPhoto'] div[style*='padding-bottom']"),
      'must NOT zero tweetPhoto inner spacer padding-bottom'
    );

    // Cards toggle contract
    assert.equal(css.includes('.xtb-m-cl'), state.cards);
    assert.equal(css.includes('.xtb-m-cl-lg'), state.cards);
    assert.equal(css.includes('.xtb-m-at'), state.cards);
  }

  const fullCss = buildShortMediaCss({ height: 180, fitMode: true, cards: true });
  const IMG_SEL = "img:not([src*='/emoji/']):not([src*='/profile_images/'])";
  assert.ok(fullCss.includes(IMG_SEL), 'must exclude external emoji and profile_images');
  assert.ok(fullCss.includes("[data-testid='article-cover-image']"));
  assert.ok(fullCss.includes("[data-testid='articleCoverImage']"));
  assert.ok(fullCss.includes('.xtb-m-at'));
  assert.ok(fullCss.includes('background-size: contain !important;'), 'fitMode must handle tweetPhoto background layer');
  const photoImgBlockRe = /\[data-testid='tweetPhoto'\] img:not\(\[src\*='\/emoji\/'\]\):not\(\[src\*='\/profile_images\/'\]\):not\(\[data-testid='videoPlayer'\] \*\),\n[^\n]*a\[href\*='\/photo\/'\] img:not\(\[src\*='\/emoji\/'\]\):not\(\[src\*='\/profile_images\/'\]\) \{[\s\S]*?\}/;
  const fitPhotoImgBlock = fullCss.match(photoImgBlockRe);
  assert.ok(fitPhotoImgBlock, 'fitMode photo img block must exist');
  assert.ok(fitPhotoImgBlock[0].includes('height: auto !important;'), 'fitMode photo img must use height: auto to avoid 0px collapse');

  // fitMode: false uses height: var(--xtb-media-h) and background-size: cover
  const coverCss = buildShortMediaCss({ height: 180, fitMode: false, cards: true });
  const coverPhotoImgBlock = coverCss.match(photoImgBlockRe);
  assert.ok(coverPhotoImgBlock, 'cover mode photo img block must exist');
  assert.ok(coverPhotoImgBlock[0].includes('object-fit: cover !important;'));
  assert.ok(coverPhotoImgBlock[0].includes('height: var(--xtb-media-h) !important;'));
  assert.ok(coverCss.includes('background-size: cover !important;'), 'cover mode must set background-size: cover');

  // Regression: every img rule (including .xtb-m-vwrap & tweetPhoto) must exclude /emoji/ & /profile_images/,
  // tweetPhoto img must exclude [data-testid='videoPlayer'] *, and CSS must keep strictly 0 :has(
  for (const css of [fullCss, coverCss, buildShortMediaCss({ height: 180, fitMode: true, cards: false })]) {
    assert.ok(!css.includes(':has('), 'CSS must keep strictly 0 :has(');
    assert.ok(css.includes(`.xtb-m-vwrap${NF} ${IMG_SEL}`), '.xtb-m-vwrap img rule must carry fullscreen exemption and exclude /emoji/ and /profile_images/');
    const selectors = css
      .split('}')
      .map((rule) => rule.split('{')[0])
      .flatMap((head) => head.split(','))
      .map((s) => s.trim())
      .filter((s) => /\bimg\b/.test(s));
    assert.ok(selectors.length > 0, 'must find img selectors in buildShortMediaCss');
    for (const sel of selectors) {
      assert.ok(sel.includes(IMG_SEL), `img selector must exclude /emoji/ and /profile_images/: ${sel}`);
      if (sel.includes("[data-testid='tweetPhoto']")) {
        assert.ok(
          sel.includes(":not([data-testid='videoPlayer'] *)"),
          `tweetPhoto img selector must exclude videoPlayer descendants: ${sel}`
        );
      }
    }
  }

  // Video outer containers must not force overflow: hidden (preserves quality menu popup)
  // and must use .xtb-m-vw instead of indiscriminately matching > div
  const videoOuterBlock = fullCss.match(/\[data-testid='videoPlayer'\][\s\S]*?\}/);
  assert.ok(videoOuterBlock);
  assert.ok(!videoOuterBlock[0].includes('overflow: hidden'));
  assert.ok(videoOuterBlock[0].includes('.xtb-m-vw'));
  assert.ok(
    !/\[data-testid='video(?:Player|Component)'\] > div[, {]/.test(fullCss),
    'must not indiscriminately match non-video direct child divs of videoPlayer/videoComponent'
  );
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
    assert.equal(previewBox.className, 'xtb-ui', 'hover preview must carry xtb-ui class to avoid triggering minimal MO');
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

    // 1. Open photo modal from /home -> /alice/status/123456/photo/1 and switch slide to /photo/2
    nav('/alice/status/123456/photo/1');
    nav('/alice/status/123456/photo/2');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false, 'detailFull must not flip art0 on photo modal');
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false, 'comments:false must not flip art1 on photo modal');
    assert.equal(styleWrites, 0, 'opening/switching photo modal must not rewrite xtb-media-styles');
    assert.equal(artQueries, 0, 'opening/switching photo modal must not re-scan timeline articles');

    // 2. Close photo modal back to /home -> schedules 1 catch-up decorate via wasModal without rebuilding CSS
    nav('/home');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false);
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false);
    assert.equal(styleWrites, 0, 'closing photo modal back to /home must not rewrite xtb-media-styles');
    assert.equal(artQueries, 1, 'closing photo modal back to /home must run 1 catch-up decorate');
    nav('/home');
    assert.equal(artQueries, 1, 'subsequent same /home emission must skip redundant decorate');

    // 2b. Open video modal from /home -> /alice/status/123456/video/1 and close back to /home
    nav('/alice/status/123456/video/1');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false, 'detailFull must not flip art0 on video modal');
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false, 'comments:false must not flip art1 on video modal');
    assert.equal(styleWrites, 0, 'opening video modal must not rewrite xtb-media-styles');
    assert.equal(artQueries, 1, 'opening video modal must not re-scan timeline articles');

    nav('/home');
    assert.equal(bgArts[0].classList.contains('xtb-media-skip'), false);
    assert.equal(bgArts[1].classList.contains('xtb-media-skip'), false);
    assert.equal(styleWrites, 0, 'closing video modal back to /home must not rewrite xtb-media-styles');
    assert.equal(artQueries, 2, 'closing video modal back to /home must run 1 catch-up decorate');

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

function splitTop(str, sep) {
  const out = [];
  let buf = '', depth = 0, quote = '';
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (quote) { buf += c; if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '(' || c === '[') { depth++; buf += c; continue; }
    if (c === ')' || c === ']') { depth--; buf += c; continue; }
    if (depth === 0 && (sep === ' ' ? /\s/.test(c) : c === sep)) {
      if (buf.trim()) out.push(buf.trim());
      buf = '';
      continue;
    }
    buf += c;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

function matchCompound(node, sel) {
  let i = 0;
  while (i < sel.length) {
    const ch = sel[i];
    if (ch === '#') {
      const m = sel.slice(i + 1).match(/^[\w-]+/);
      if (!m || node.getAttribute('id') !== m[0]) return false;
      i += 1 + m[0].length;
    } else if (ch === '.') {
      const m = sel.slice(i + 1).match(/^[\w-]+/);
      if (!m || !node.classList.contains(m[0])) return false;
      i += 1 + m[0].length;
    } else if (ch === '[') {
      const end = sel.indexOf(']', i);
      const body = sel.slice(i + 1, end);
      const m = body.match(/^([\w-]+)(?:([*^]?)=['"]([^'"]*)['"])?$/);
      if (!m) return false;
      const val = node.getAttribute(m[1]);
      if (val == null) return false;
      if (m[2] === '' && val !== m[3]) return false;
      if (m[2] === '*' && !val.includes(m[3])) return false;
      if (m[2] === '^' && !val.startsWith(m[3])) return false;
      i = end + 1;
    } else if (sel.startsWith(':not(', i)) {
      let d = 0, end = i + 4;
      for (; end < sel.length; end++) {
        if (sel[end] === '(') d++;
        else if (sel[end] === ')') { d--; if (d === 0) break; }
      }
      if (matchSel(node, sel.slice(i + 5, end))) return false;
      i = end + 1;
    } else {
      const m = sel.slice(i).match(/^[\w-]+/);
      if (!m || node.tagName !== m[0].toUpperCase()) return false;
      i += m[0].length;
    }
  }
  return true;
}

function matchSel(node, selector) {
  if (!node || node.nodeType !== 1) return false;
  return splitTop(selector, ',').some((part) => {
    const chain = splitTop(part, ' ');
    if (!matchCompound(node, chain[chain.length - 1])) return false;
    let cur = node.parentElement;
    for (let idx = chain.length - 2; idx >= 0; idx--) {
      while (cur && !matchCompound(cur, chain[idx])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  });
}

function h(tag, attrs = {}, children = []) {
  const map = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
  const cls = new Set();
  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: null,
    children: [],
    classList: {
      add(...xs) { xs.forEach((c) => cls.add(c)); },
      remove(...xs) { xs.forEach((c) => cls.delete(c)); },
      toggle(c, force) { if (force) cls.add(c); else cls.delete(c); },
      contains(c) { return cls.has(c); },
      values() { return [...cls]; }
    },
    getAttribute(k) { return map.has(k) ? map.get(k) : null; },
    matches(sel) { return matchSel(node, sel); },
    closest(sel) {
      for (let n = node; n; n = n.parentElement) if (matchSel(n, sel)) return n;
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (p) => {
        for (const c of p.children) {
          if (matchSel(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(node);
      return out;
    },
    querySelector(sel) { return node.querySelectorAll(sel)[0] || null; }
  };
  for (const c of children) { c.parentElement = node; node.children.push(c); }
  return node;
}

test('decorate & markMedia: marks quoted video (spares SMX pill), portrait photo/video, carousel, cards, skips modal & tweet body, cleans up on disable/destroy', () => {
  // 1. Quoted tweet video + SMX source badge sibling + tweet body with [lang] and [role="group"]
  const qVideo = h('video');
  const qVWrap = h('div', {}, [qVideo]);
  const qVideoChild = h('div', {}, [qVWrap, h('div', { 'aria-label': 'Controls' })]);
  const qSmxBadge = h('div', {}, [h('span', {}, [])]);
  const qPlayer = h('div', { 'data-testid': 'videoPlayer' }, [qVideoChild, qSmxBadge]);
  const qVar = h('div', { style: 'aspect-ratio: 0.5625;' }, [qPlayer]);
  const qStretch1 = h('div', {}, [qVar]);
  const qStretch2 = h('div', {}, [qStretch1]);
  const qQuoteBox = h('div', { role: 'link' }, [h('div', { lang: 'en' }), qStretch2]);
  const qBody = h('div', {}, [h('div', { lang: 'en' }), qQuoteBox, h('div', { role: 'group' })]);
  const quotedArt = h('article', {}, [qBody]);

  // 2. Portrait photo (aspect-ratio + outer padding-bottom + inner spacer that must NOT be marked)
  const innerSpacer = h('div', { style: 'padding-bottom: 133%;' });
  const photoImg = h('img', { src: 'https://pbs.twimg.com/media/a.jpg' });
  const photoLink = h('a', { href: '/alice/status/1/photo/1' }, [
    h('div', { 'data-testid': 'tweetPhoto' }, [innerSpacer, photoImg])
  ]);
  const photoPar = h('div', { style: 'aspect-ratio: 0.75;' }, [photoLink]);
  const photoPw1 = h('div', {}, [photoPar]);
  const photoOuterPb = h('div', { style: 'padding-bottom: 125%;' }, [photoPw1]);
  const photoSt1 = h('div', {}, [photoOuterPb]);
  const photoSt2 = h('div', {}, [photoSt1]);
  const photoBody = h('div', {}, [h('div', { lang: 'zh' }), photoSt2]);
  const photoArt = h('article', {}, [photoBody]);

  // 3. Carousel (ScrollSnap-List + --x-carousel-bleed-limit)
  const carSlide = h('div', { 'data-testid': 'ScrollSnap-List' }, [
    h('div', { role: 'presentation' }, [h('a', { href: '/bob/status/2/photo/1' })])
  ]);
  const carMediaChild = h('div', {}, [carSlide]);
  const carCtrlChild = h('div', {}, [h('button')]);
  const carBleed = h('div', { style: '--x-carousel-bleed-limit: 12px;' }, [carMediaChild, carCtrlChild]);
  const carParent = h('div', {}, [carBleed]);
  const carPb = h('div', { style: 'padding-bottom: 56%;' }, [carParent]);
  const carBody = h('div', {}, [h('div', { role: 'group' }), carPb]);
  const carouselArt = h('article', {}, [carBody]);

  // 4. Cards: large card link, small card link, emoji-only link, article link, --article-tone cover
  const lgCardLink = h('a', { href: 'https://example.com/big' }, [
    h('div', { 'data-testid': 'card.layoutLarge.media' }, [h('img', { src: 'https://pbs.twimg.com/card/lg.jpg' })])
  ]);
  const smCardLink = h('a', { href: 'https://example.com/sm' }, [
    h('div', { 'data-testid': 'card.layoutSmall.media' }, [h('img', { src: 'https://pbs.twimg.com/card/sm.jpg' })])
  ]);
  const emojiCardLink = h('a', { href: 'https://example.com/em' }, [
    h('img', { src: 'https://abs.twimg.com/emoji/v2/svg/1f525.svg' })
  ]);
  const cardWrap = h('div', { 'data-testid': 'card.wrapper' }, [lgCardLink, smCardLink, emojiCardLink]);
  const articleLink = h('a', { href: '/alice/article/99' }, [h('img', { src: 'https://pbs.twimg.com/media/cov.jpg' })]);
  const toneCover = h('div', {}, [h('img', { src: 'https://pbs.twimg.com/media/tone.jpg' })]);
  const toneText = h('div', {}, [h('span')]);
  const toneWrap = h('div', { style: '--article-tone: #111;' }, [toneCover, toneText]);
  const cardArt = h('article', {}, [cardWrap, articleLink, toneWrap]);

  // 5. Article inside a modal dialog inside <main>
  const modalV = h('video');
  const modalVWrap = h('div', {}, [modalV]);
  const modalArt = h('article', {}, [modalVWrap]);
  const modalDialog = h('div', { role: 'dialog', 'aria-modal': 'true' }, [modalArt]);

  const mainEl = h('main', {}, [quotedArt, photoArt, carouselArt, cardArt, modalDialog]);
  const root = h('div', {}, [mainEl]);

  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, timeline: true, cards: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win } = createMinimalDocEnv();
  doc.querySelector = (sel) => root.querySelector(sel);
  doc.querySelectorAll = (sel) => root.querySelectorAll(sel);

  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });
  try {
    mod.init();

    // Quoted video assertions
    assert.ok(qVideoChild.classList.contains('xtb-m-vw'), 'direct child div with <video> must get .xtb-m-vw');
    assert.equal(qSmxBadge.classList.contains('xtb-m-vw'), false, 'SMX source badge sibling without <video> must NOT get .xtb-m-vw');
    assert.ok(qVWrap.classList.contains('xtb-m-vwrap'), '<video> direct parent div must get .xtb-m-vwrap');
    assert.ok(qVar.classList.contains('xtb-m-var'), 'video aspect-ratio container must get .xtb-m-var');
    assert.ok(qStretch1.classList.contains('xtb-m-st'), '1st outer shell above .xtb-m-var must get .xtb-m-st');
    assert.ok(qStretch2.classList.contains('xtb-m-st'), '2nd outer shell above .xtb-m-var must get .xtb-m-st');
    assert.equal(qQuoteBox.classList.contains('xtb-m-st'), false, 'quote container with [lang] must NOT be marked');
    assert.equal(qBody.classList.contains('xtb-m-st'), false, 'tweet body with [lang]/[role=group] must NOT be marked');

    // Portrait photo assertions
    assert.ok(photoPar.classList.contains('xtb-m-par'), 'photo aspect-ratio container must get .xtb-m-par');
    assert.equal(photoPar.classList.contains('xtb-m-pw'), false, 'aspect-ratio container must NOT get .xtb-m-pw');
    assert.ok(photoPw1.classList.contains('xtb-m-pw'), 'non-aspect-ratio photo ancestor must get .xtb-m-pw');
    assert.ok(photoOuterPb.classList.contains('xtb-m-pb'), 'outer padding-bottom wrapper must get .xtb-m-pb');
    assert.ok(photoSt1.classList.contains('xtb-m-st') && photoSt2.classList.contains('xtb-m-st'), 'outer shells above photo pb must get .xtb-m-st');
    assert.equal(innerSpacer.classList.contains('xtb-m-pb'), false, 'inner photo spacer inside <a> must NEVER get .xtb-m-pb');
    assert.equal(photoBody.classList.contains('xtb-m-pw'), false, 'tweet body with [lang] must NOT get .xtb-m-pw');
    assert.equal(photoBody.classList.contains('xtb-m-st'), false, 'tweet body with [lang] must NOT get .xtb-m-st');

    // Carousel assertions
    assert.ok(carParent.classList.contains('xtb-m-cb'), 'carousel bleed parent must get .xtb-m-cb');
    assert.ok(carPb.classList.contains('xtb-m-pb'), 'carousel outer padding-bottom must get .xtb-m-pb');
    assert.ok(carMediaChild.classList.contains('xtb-m-cbh'), 'carousel bleed direct child with photo/video must get .xtb-m-cbh');
    assert.equal(carCtrlChild.classList.contains('xtb-m-cbh'), false, 'carousel bleed control child without media must NOT get .xtb-m-cbh');
    assert.equal(carBody.classList.contains('xtb-m-pb'), false, 'carousel tweet body with [role=group] must NOT be marked');

    // Card assertions
    assert.ok(lgCardLink.classList.contains('xtb-m-cl') && lgCardLink.classList.contains('xtb-m-cl-lg'), 'large card link gets .xtb-m-cl + .xtb-m-cl-lg');
    assert.ok(smCardLink.classList.contains('xtb-m-cl'), 'small card link gets .xtb-m-cl');
    assert.equal(smCardLink.classList.contains('xtb-m-cl-lg'), false, 'small card link must NOT get .xtb-m-cl-lg');
    assert.equal(emojiCardLink.classList.contains('xtb-m-cl'), false, 'emoji-only card link must NOT be marked');
    assert.ok(articleLink.classList.contains('xtb-m-cl'), 'article link with cover img gets .xtb-m-cl');
    assert.ok(toneCover.classList.contains('xtb-m-at'), '--article-tone child div with img gets .xtb-m-at');
    assert.equal(toneText.classList.contains('xtb-m-at'), false, '--article-tone child div without img must NOT get .xtb-m-at');

    // Modal article assertion
    assert.ok(modalArt.classList.contains('xtb-media-skip'), 'article inside modal dialog must be marked .xtb-media-skip');
    assert.equal(modalVWrap.classList.contains('xtb-m-vwrap'), false, 'media inside modal article must NOT be marked');

    // setEnabled(false) clears all .xtb-m-* and .xtb-media-skip
    mod.setEnabled(false);
    const leftAfterDisable = root.querySelectorAll('.xtb-m-vw, .xtb-m-vwrap, .xtb-m-var, .xtb-m-par, .xtb-m-pw, .xtb-m-st, .xtb-m-pb, .xtb-m-cb, .xtb-m-cbh, .xtb-m-cl, .xtb-m-cl-lg, .xtb-m-at, .xtb-media-skip');
    assert.equal(leftAfterDisable.length, 0, 'setEnabled(false) must clean all .xtb-m-* and .xtb-media-skip classes');

    // Re-enable then destroy() also cleans everything
    mod.setEnabled(true);
    assert.ok(qVWrap.classList.contains('xtb-m-vwrap'));
    mod.destroy();
    const leftAfterDestroy = root.querySelectorAll('.xtb-m-vw, .xtb-m-vwrap, .xtb-m-var, .xtb-m-par, .xtb-m-pw, .xtb-m-st, .xtb-m-pb, .xtb-m-cb, .xtb-m-cbh, .xtb-m-cl, .xtb-m-cl-lg, .xtb-m-at, .xtb-media-skip, .xtb-media-fs');
    assert.equal(leftAfterDestroy.length, 0, 'destroy() must clean all .xtb-m-*, .xtb-media-skip and .xtb-media-fs classes');
  } finally {
    mod.destroy();
  }
});

test('regression guards: document-start null rt, diff reconciliation on reuse/cards-off/skip, quote photo User-Name guard, carousel tweetPhoto parent, syncFs when disabled, MO removedNodes & emoji filter', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, timeline: true, cards: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win, rootClasses, rootStyleProps } = createMinimalDocEnv();

  // 1. initEarly when documentElement is still null -> init() later must still inject styles
  const savedDocEl = doc.documentElement;
  doc.documentElement = null;

  // Build DOM for reconciliation + edge cases
  const reuseVideo = h('video');
  const reuseVWrap = h('div', {}, [reuseVideo]);
  const reuseVw = h('div', {}, [reuseVWrap]);
  const reusePlayer = h('div', { 'data-testid': 'videoPlayer' }, [reuseVw]);
  const reuseBox = h('div', { style: 'aspect-ratio: 0.75;' }, [reusePlayer]);
  const reuseSt1 = h('div', {}, [reuseBox]);
  const reuseCardLink = h('a', { href: 'https://example.com/x' }, [h('img', { src: 'https://pbs.twimg.com/card/1.jpg' })]);
  const reuseCard = h('div', { 'data-testid': 'card.wrapper' }, [reuseCardLink]);
  const reuseArt = h('article', {}, [reuseSt1, reuseCard]);

  // Textless image-only quote tweet: div[role="link"] with User-Name + photo (no [lang]/[role=group])
  const qpLink = h('a', { href: '/u/status/5/photo/1' }, [h('img', { src: 'https://pbs.twimg.com/media/q.jpg' })]);
  const qpInner = h('div', {}, [qpLink]);
  const qpCard = h('div', { role: 'link' }, [h('div', { 'data-testid': 'User-Name' }), qpInner]);
  const qpArt = h('article', {}, [qpCard]);

  // Carousel bleed parent WITH data-testid="tweetPhoto" MUST get .xtb-m-cb,
  // while ScrollSnap-List direct parent WITH data-testid="tweetPhoto" must NOT get .xtb-m-cb
  const bleedInTp = h('div', { style: '--x-carousel-bleed-limit: 8px;' }, [h('div', {}, [h('video')])]);
  const bleedTpParent = h('div', { 'data-testid': 'tweetPhoto' }, [bleedInTp]);
  const ssInTp = h('div', { 'data-testid': 'ScrollSnap-List' }, []);
  const ssTpParent = h('div', { 'data-testid': 'tweetPhoto' }, [ssInTp]);
  const carEdgeArt = h('article', {}, [bleedTpParent, ssTpParent]);

  const mainEl = h('main', {}, [reuseArt, qpArt, carEdgeArt]);
  mainEl.isConnected = true;
  const root = h('div', {}, [mainEl]);
  doc.querySelector = (sel) => root.querySelector(sel);
  doc.querySelectorAll = (sel) => root.querySelectorAll(sel);

  // Capture MutationObserver callback
  const origMO = globalThis.MutationObserver;
  let moCb = null;
  globalThis.MutationObserver = class FakeMO {
    constructor(cb) { moCb = cb; }
    observe() {}
    disconnect() {}
  };

  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });
  try {
    mod.initEarly();
    assert.equal(doc.getElementById('xtb-media-styles'), null, 'initEarly with null rt skips style inject');

    doc.documentElement = savedDocEl;
    mod.init();
    assert.ok((doc.getElementById('xtb-media-styles')?.textContent || '').length > 0, 'init() must call apply() after early null rt');
    assert.ok(rootClasses.has('xtb-media-on'));
    assert.equal(rootStyleProps.get('--xtb-media-h'), '180px');

    // Initial marks on reuseArt, qpArt, carEdgeArt
    assert.ok(reuseBox.classList.contains('xtb-m-var'));
    assert.ok(reuseSt1.classList.contains('xtb-m-st'));
    assert.ok(reuseCardLink.classList.contains('xtb-m-cl') && reuseCardLink.classList.contains('xtb-m-cl-lg'));

    // Textless quote photo must NOT mark role="link" / User-Name container
    assert.ok(qpInner.classList.contains('xtb-m-pw'));
    assert.equal(qpCard.classList.contains('xtb-m-pw'), false, 'textless quote card with role="link"/User-Name must NOT get .xtb-m-pw');

    // Carousel tweetPhoto parent semantics
    assert.ok(bleedTpParent.classList.contains('xtb-m-cb'), '--x-carousel-bleed-limit parent must get .xtb-m-cb even if tweetPhoto');
    assert.equal(ssTpParent.classList.contains('xtb-m-cb'), false, 'ScrollSnap-List parent with tweetPhoto must NOT get .xtb-m-cb');

    // 2. Virtual list reuse: replace video with portrait photo inside reuseBox, trigger via MO removedNodes
    const photoA = h('a', { href: '/u/status/9/photo/1' }, [h('img', { src: 'https://pbs.twimg.com/media/p.jpg' })]);
    reuseBox.children = [photoA];
    photoA.parentElement = reuseBox;
    // Emoji-only mutation must NOT trigger decorate
    const emojiImg = h('img', { src: 'https://abs.twimg.com/emoji/v2/svg/1f600.svg' });
    moCb([{ addedNodes: [emojiImg], removedNodes: [] }]);
    assert.ok(reuseBox.classList.contains('xtb-m-var'), 'emoji img mutation must not trigger decorate');

    // Removing old video/xtb-m-vw triggers reconciliation: .xtb-m-var/.xtb-m-st removed, .xtb-m-par added
    moCb([{ addedNodes: [], removedNodes: [reusePlayer] }]);
    assert.equal(reuseBox.classList.contains('xtb-m-var'), false, 'stale .xtb-m-var must be removed on video->photo reuse');
    assert.equal(reuseSt1.classList.contains('xtb-m-st'), false, 'stale .xtb-m-st must be removed when video replaced by aspect-ratio photo');
    assert.ok(reuseBox.classList.contains('xtb-m-par'), 'reused aspect-ratio box must gain .xtb-m-par');

    // 3. Toggle cards off via pane -> stale .xtb-m-cl / .xtb-m-cl-lg removed by reconciliation
    const paneBody = doc.createElement('div');
    mod.buildPane(paneBody);
    const switches = walkTree(paneBody, (n) => n.getAttribute('role') === 'switch');
    // switches order: noAutoplay, hoverPreview, timeline, comments, cards, !detailFull
    const cardsSwitch = switches[4];
    cardsSwitch.checked = false;
    cardsSwitch.dispatch('change');
    assert.equal(reuseCardLink.classList.contains('xtb-m-cl'), false, 'disabling cards must remove stale .xtb-m-cl');
    assert.equal(reuseCardLink.classList.contains('xtb-m-cl-lg'), false, 'disabling cards must remove stale .xtb-m-cl-lg');

    // 4. Switching timeline off marks articles as skip AND cleans their .xtb-m-* marks
    const timelineSwitch = switches[2];
    timelineSwitch.checked = false;
    timelineSwitch.dispatch('change');
    assert.ok(reuseArt.classList.contains('xtb-media-skip'));
    assert.equal(reuseBox.classList.contains('xtb-m-par'), false, 'skipped article must clear internal .xtb-m-* marks');
    assert.equal(qpInner.classList.contains('xtb-m-pw'), false, 'skipped quote article must clear internal .xtb-m-* marks');

    // 5. Fullscreen tag cleaned on setEnabled(false), and syncFs is no-op when disabled
    timelineSwitch.checked = true;
    timelineSwitch.dispatch('change');
    doc.fullscreenElement = { contains: () => false, closest: () => reuseArt, querySelectorAll: () => [] };
    doc.dispatch('fullscreenchange');
    assert.ok(reuseArt.classList.contains('xtb-media-fs'));

    mod.setEnabled(false);
    assert.equal(reuseArt.classList.contains('xtb-media-fs'), false, 'setEnabled(false) must clean .xtb-media-fs');
    assert.equal(root.querySelectorAll('.xtb-m-par, .xtb-m-pw, .xtb-m-cb, .xtb-media-skip, .xtb-media-fs').length, 0);

    // Firing fullscreenchange while disabled must NOT re-add .xtb-media-fs
    doc.dispatch('fullscreenchange');
    assert.equal(reuseArt.classList.contains('xtb-media-fs'), false, 'syncFs must be no-op when module disabled');
  } finally {
    globalThis.MutationObserver = origMO;
    mod.destroy();
  }
});

test('fullscreen race regression: decorate preserves .xtb-media-fs and skips re-marking fullscreen article, listens in capture phase, tick syncs fs', () => {
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, timeline: true, cards: true, height: 180 })
  });
  const st = createStorage(backing);
  const { doc, win } = createMinimalDocEnv();

  const fsCaptureFlags = new Map();
  const origAdd = doc.addEventListener;
  doc.addEventListener = (type, fn, opts) => {
    if (type === 'fullscreenchange' || type === 'webkitfullscreenchange') {
      fsCaptureFlags.set(type, Boolean(opts === true || opts?.capture));
    }
    return origAdd.call(doc, type, fn, opts);
  };

  // Fullscreen article with video hierarchy (initially unmarked)
  const fsVideo = h('video');
  const fsVWrap = h('div', {}, [fsVideo]);
  const fsVw = h('div', {}, [fsVWrap]);
  const fsPlayer = h('div', { 'data-testid': 'videoPlayer' }, [fsVw]);
  const fsVar = h('div', { style: 'aspect-ratio: 0.5625;' }, [fsPlayer]);
  const fsArt = h('article', {}, [fsVar]);

  // Normal sibling article in timeline
  const otherVideo = h('video');
  const otherVWrap = h('div', {}, [otherVideo]);
  const otherVw = h('div', {}, [otherVWrap]);
  const otherPlayer = h('div', { 'data-testid': 'videoPlayer' }, [otherVw]);
  const otherVar = h('div', { style: 'aspect-ratio: 0.5625;' }, [otherPlayer]);
  const otherArt = h('article', {}, [otherVar]);

  const mainEl = h('main', {}, [fsArt, otherArt]);
  mainEl.isConnected = true;
  const root = h('div', {}, [mainEl]);
  doc.querySelector = (sel) => root.querySelector(sel);
  doc.querySelectorAll = (sel) => root.querySelectorAll(sel);

  // Fullscreen element already active before decorate runs (simulating race where fullscreenchange hasn't fired yet)
  doc.fullscreenElement = fsPlayer;

  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });
  try {
    mod.init();

    // Capture phase listeners registered for both fullscreenchange events
    assert.equal(fsCaptureFlags.get('fullscreenchange'), true, 'fullscreenchange must use capture phase');
    assert.equal(fsCaptureFlags.get('webkitfullscreenchange'), true, 'webkitfullscreenchange must use capture phase');

    // Fullscreen article gets .xtb-media-fs preserved and is NOT re-marked with .xtb-m-*
    assert.ok(fsArt.classList.contains('xtb-media-fs'), 'decorate() must preserve .xtb-media-fs when doc.fullscreenElement is active');
    assert.equal(fsVw.classList.contains('xtb-m-vw'), false, 'fullscreen article must not get .xtb-m-vw during decorate()');
    assert.equal(fsVWrap.classList.contains('xtb-m-vwrap'), false, 'fullscreen article must not get .xtb-m-vwrap during decorate()');
    assert.equal(fsVar.classList.contains('xtb-m-var'), false, 'fullscreen article must not get .xtb-m-var during decorate()');

    // Sibling timeline article is still marked normally
    assert.ok(otherVw.classList.contains('xtb-m-vw'), 'non-fullscreen article must still be marked');
    assert.ok(otherVWrap.classList.contains('xtb-m-vwrap'), 'non-fullscreen article must still be marked');
    assert.ok(otherVar.classList.contains('xtb-m-var'), 'non-fullscreen article must still be marked');

    // tick() restores .xtb-media-fs if dropped while fullscreenElement is active
    fsArt.classList.remove('xtb-media-fs');
    mod.tick();
    assert.ok(fsArt.classList.contains('xtb-media-fs'), 'tick() must call syncFs() fallback when fsEl() is active');
  } finally {
    mod.destroy();
  }
});

test('markMedia: marks outer padding-bottom/aspect-ratio shells for poster-only videoPlayer and players containing internal [role=group]/[lang]', () => {
  // 1. Poster-only quoted videoPlayer (no <video> mounted yet) with internal attribution [lang] and [role=group]
  const posterImg = h('img', { src: 'https://pbs.twimg.com/ext_tw_video_thumb/1.jpg' });
  const internalSource = h('span', { lang: 'tr' });
  const internalControls = h('div', { role: 'group' }, [h('button')]);
  const posterPlayer = h('div', { 'data-testid': 'videoPlayer' }, [posterImg, internalSource, internalControls]);
  const posterPb = h('div', { style: 'padding-bottom: 125%;' }, [posterPlayer]);
  const posterSt1 = h('div', {}, [posterPb]);
  const posterSt2 = h('div', {}, [posterSt1]);
  const quoteBox = h('div', { role: 'link' }, [h('div', { lang: 'tr' }), posterSt2]);
  const artBody = h('div', {}, [h('div', { lang: 'tr' }), quoteBox, h('div', { role: 'group' })]);
  const posterArt = h('article', {}, [artBody]);

  // 2. Mounted <video> whose videoPlayer also contains internal [role=group] and [lang]
  const v = h('video');
  const vWrap = h('div', {}, [v]);
  const vChild = h('div', {}, [vWrap]);
  const vPlayer = h('div', { 'data-testid': 'videoPlayer' }, [vChild, h('div', { role: 'group' }), h('span', { lang: 'en' })]);
  const vVar = h('div', { style: 'aspect-ratio: 0.75;' }, [vPlayer]);
  const vSt1 = h('div', {}, [vVar]);
  const vBody = h('div', {}, [h('div', { lang: 'en' }), vSt1, h('div', { role: 'group' })]);
  const mountedArt = h('article', {}, [vBody]);

  // 3. New XDS video card without data-testid="videoPlayer": inner role="group" + outer aspect-ratio border shell
  const xdsVideo = h('video');
  const xdsInner = h('div', {}, [xdsVideo]);
  const xdsGroupVar = h('div', { role: 'group', style: 'aspect-ratio: 0.75;' }, [xdsInner]);
  const xdsOuterVar = h('div', { style: 'aspect-ratio: 0.75; max-width: 382px;' }, [xdsGroupVar]);
  const xdsBody = h('div', {}, [h('div', { lang: 'zh' }), xdsOuterVar, h('div', { role: 'group' })]);
  const xdsArt = h('article', {}, [xdsBody]);

  const mainEl = h('main', {}, [posterArt, mountedArt, xdsArt]);
  const root = h('div', {}, [mainEl]);
  const backing = createMockStorage({
    [STORAGE_KEYS.MEDIA_STATE]: JSON.stringify({ enabled: true, timeline: true, height: 360 })
  });
  const st = createStorage(backing);
  const { doc, win } = createMinimalDocEnv();
  doc.querySelector = (sel) => root.querySelector(sel);
  doc.querySelectorAll = (sel) => root.querySelectorAll(sel);

  const mod = createShortMediaModule({ storage: st, router: { onChange: () => () => {} }, doc, win });
  try {
    mod.init();

    assert.ok(posterPb.classList.contains('xtb-m-pb'), 'poster-only videoPlayer outer padding-bottom must get .xtb-m-pb');
    assert.ok(posterSt1.classList.contains('xtb-m-st') && posterSt2.classList.contains('xtb-m-st'), 'outer shells above poster-only pb must get .xtb-m-st');
    assert.equal(quoteBox.classList.contains('xtb-m-st'), false, 'quote container with external [lang] must NOT be marked');
    assert.equal(artBody.classList.contains('xtb-m-st'), false, 'tweet body with external [role=group] must NOT be marked');

    assert.ok(vVar.classList.contains('xtb-m-var'), 'mounted video with internal [role=group]/[lang] must still mark outer aspect-ratio');
    assert.ok(vSt1.classList.contains('xtb-m-st'), 'outer shell above mounted video aspect-ratio must get .xtb-m-st');
    assert.equal(vBody.classList.contains('xtb-m-st'), false, 'tweet body outside videoPlayer must NOT be marked');

    assert.ok(xdsGroupVar.classList.contains('xtb-m-var'), 'XDS inner role=group video aspect-ratio must get .xtb-m-var');
    assert.ok(xdsOuterVar.classList.contains('xtb-m-var'), 'XDS outer aspect-ratio shell above role=group video must also get .xtb-m-var');
    assert.equal(xdsBody.classList.contains('xtb-m-st'), false, 'XDS tweet body with external [lang]/[role=group] must NOT be marked');
  } finally {
    mod.destroy();
  }
});
