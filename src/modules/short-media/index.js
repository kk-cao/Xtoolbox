import {
  L,
  STORAGE_KEYS,
  Z_INDEX,
  buildSection,
  buildSegmentedRow,
  buildSliderRow,
  buildSwitchRow,
  injectStyle,
  pageWindow as defaultPageWindow,
  patchPageMethod,
  storage as defaultStorage
} from '../../core/shared.js';
import { router as defaultRouter } from '../../core/router.js';

const STYLE_ID = 'xtb-media-styles';
const PREVIEW_ID = 'xtb-hover-preview';
const DEFAULT_HEIGHT = 180;
const MIN_HEIGHT = 72;
const MAX_HEIGHT = 360;
const PLAY_ALLOW_WINDOW_MS = 1500;
const HOVER_DELAY_MS = 240;

const VIDEO_PLAYER_SELECTOR = "[data-testid='videoPlayer'], [data-testid='videoComponent']";
const MODAL_SELECTOR = "#layers, [role='dialog'], [aria-modal='true']";
const PREVIEW_HOST_SELECTOR = [
  "[data-testid='tweetPhoto']",
  "[data-testid='card.layoutLarge.media']",
  "[data-testid='article-cover-image']",
  "[data-testid='articleCoverImage']",
  "div[style*='--article-tone']"
].join(', ');
const QUOTE_SELECTOR = "[data-testid='quoteTweet'], div[role='link']";
const PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
const BOOL_KEYS = ['fitMode', 'timeline', 'comments', 'noAutoplay', 'detailFull', 'cards', 'hoverPreview'];

const BAKED = Object.freeze({
  height: DEFAULT_HEIGHT,
  fitMode: true,
  timeline: true,
  comments: true,
  noAutoplay: true,
  detailFull: true,
  cards: true,
  hoverPreview: true,
  enabled: false
});

export function clampH(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean' || typeof v === 'symbol') {
    return DEFAULT_HEIGHT;
  }
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_HEIGHT;
  return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(n)));
}

export function createAutoplayBlockedError(pw = defaultPageWindow) {
  const DomEx = pw?.DOMException || (typeof DOMException === 'function' ? DOMException : null);
  if (typeof DomEx === 'function') {
    try {
      return new DomEx('Autoplay blocked', 'NotAllowedError');
    } catch {
      // Fall back to Error when DOMException is unavailable or non-constructible
    }
  }
  const ErrCtor = pw?.Error || Error;
  const err = new ErrCtor('Autoplay blocked');
  err.name = 'NotAllowedError';
  return err;
}

export function buildShortMediaCss(state = BAKED) {
  const h = clampH(state?.height);
  const fitMode = state?.fitMode !== false;
  const cards = state?.cards !== false;
  const fit = fitMode ? 'contain' : 'cover';

  const ART =
    'html.xtb-media-on:not(.xtb-media-fs-active) main article:not(article article):not(.xtb-media-skip):not(.xtb-media-fs):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *):not(:has(:fullscreen)):not(:has(:-webkit-full-screen))';
  const ART_CARD =
    'html.xtb-media-on:not(.xtb-media-fs-active) main article:not(article article):not(.xtb-media-skip):not(.xtb-media-fs):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *)';

  const photoImgCss = fitMode
    ? [
        `${ART} [data-testid='tweetPhoto'] img,`,
        `${ART} a[href*='/photo/'] img {`,
        '  object-fit: contain !important;',
        '  object-position: center !important;',
        '  max-height: var(--xtb-media-h) !important;',
        '  width: 100% !important;',
        '  height: auto !important;',
        '}',
        `${ART} [data-testid='tweetPhoto'] div[style*='background-image'] {`,
        '  background-size: contain !important;',
        '  background-position: center !important;',
        '  background-repeat: no-repeat !important;',
        '}'
      ].join('\n')
    : [
        `${ART} [data-testid='tweetPhoto'] img,`,
        `${ART} a[href*='/photo/'] img {`,
        '  object-fit: cover !important;',
        '  object-position: center !important;',
        '  max-height: var(--xtb-media-h) !important;',
        '  height: var(--xtb-media-h) !important;',
        '  width: 100% !important;',
        '}',
        `${ART} [data-testid='tweetPhoto'] div[style*='background-image'] {`,
        '  background-size: cover !important;',
        '  background-position: center !important;',
        '  background-repeat: no-repeat !important;',
        '}'
      ].join('\n');

  const cardCss = cards
    ? [
        `${ART_CARD} [data-testid='card.wrapper'] {`,
        '  max-height: calc(var(--xtb-media-h) + 64px) !important;',
        '  overflow: hidden !important;',
        '}',
        `${ART_CARD} [data-testid='card.layoutLarge.media'],`,
        `${ART_CARD} [data-testid='card.layoutSmall.media'] {`,
        '  max-height: var(--xtb-media-h) !important;',
        '  overflow: hidden !important;',
        '}',
        `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']),`,
        `${ART_CARD} [data-testid='card.layoutSmall.media'] img:not([src*='/emoji/']) {`,
        `  object-fit: ${fit} !important;`,
        '  max-height: var(--xtb-media-h) !important;',
        '}',
        `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']) {`,
        '  width: 100% !important;',
        `  height: ${fitMode ? 'auto' : 'var(--xtb-media-h)'} !important;`,
        '}',
        `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:has(img:not([src*='/emoji/'])),`,
        `${ART_CARD} [data-testid='card.wrapper'] div[style*='aspect-ratio'],`,
        `${ART_CARD} a[href*='/article/']:has(img:not([src*='/emoji/'])),`,
        `${ART_CARD} a[href*='/i/article/']:has(img:not([src*='/emoji/'])),`,
        `${ART_CARD} a[href*='/article/'] div[style*='aspect-ratio'],`,
        `${ART_CARD} [data-testid='article-cover-image'],`,
        `${ART_CARD} [data-testid='articleCoverImage'] {`,
        '  max-height: var(--xtb-media-h) !important;',
        '  aspect-ratio: unset !important;',
        '  padding-bottom: 0 !important;',
        '  overflow: hidden !important;',
        '}',
        `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:not(:has([data-testid='card.layoutSmall.media'])) img:not([src*='/emoji/']):not([data-testid='card.layoutSmall.media'] img),`,
        `${ART_CARD} a[href*='/article/'] img:not([src*='/emoji/']),`,
        `${ART_CARD} a[href*='/i/article/'] img:not([src*='/emoji/']),`,
        `${ART_CARD} [data-testid='article-cover-image'] img:not([src*='/emoji/']),`,
        `${ART_CARD} [data-testid='articleCoverImage'] img:not([src*='/emoji/']) {`,
        '  max-height: var(--xtb-media-h) !important;',
        '  width: 100% !important;',
        `  height: ${fitMode ? 'auto' : 'var(--xtb-media-h)'} !important;`,
        `  object-fit: ${fit} !important;`,
        '}',
        `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])),`,
        `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) > div {`,
        '  aspect-ratio: unset !important;',
        '  max-height: var(--xtb-media-h) !important;',
        '  height: var(--xtb-media-h) !important;',
        '  overflow: hidden !important;',
        '}',
        `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) img:not([src*='/emoji/']) {`,
        '  max-height: var(--xtb-media-h) !important;',
        '  height: 100% !important;',
        '  width: 100% !important;',
        `  object-fit: ${fit} !important;`,
        '  object-position: center !important;',
        '}'
      ].join('\n')
    : '';

  const blocks = [
    `:root { --xtb-media-h: ${h}px; }`,
    'html.xtb-media-on :fullscreen, html.xtb-media-on :-webkit-full-screen { overflow: visible !important; }',
    'html.xtb-media-on :fullscreen video, html.xtb-media-on :-webkit-full-screen video { max-height: 100vh !important; height: 100% !important; width: 100% !important; object-fit: contain !important; }',
    "html.xtb-media-on :fullscreen [data-testid='videoPlayer'], html.xtb-media-on :fullscreen [data-testid='videoComponent'], html.xtb-media-on :-webkit-full-screen [data-testid='videoPlayer'], html.xtb-media-on :-webkit-full-screen [data-testid='videoComponent'] { max-height: 100vh !important; height: 100% !important; width: 100% !important; }",
    'html.xtb-media-on main article.xtb-media-fs, html.xtb-media-on main article:has(:fullscreen), html.xtb-media-on main article:has(:-webkit-full-screen) { max-height: none !important; overflow: visible !important; }',
    'html.xtb-media-on #layers [data-testid=\'videoPlayer\'], html.xtb-media-on #layers [data-testid=\'videoComponent\'], html.xtb-media-on #layers video, html.xtb-media-on [role="dialog"] [data-testid=\'videoPlayer\'], html.xtb-media-on [role="dialog"] [data-testid=\'videoComponent\'], html.xtb-media-on [role="dialog"] video, html.xtb-media-on [aria-modal="true"] [data-testid=\'videoPlayer\'], html.xtb-media-on [aria-modal="true"] [data-testid=\'videoComponent\'], html.xtb-media-on [aria-modal="true"] video { max-height: none !important; }',
    `${ART} [data-testid='videoPlayer'],`,
    `${ART} [data-testid='videoComponent'],`,
    `${ART} [data-testid='videoPlayer'] > div,`,
    `${ART} [data-testid='videoComponent'] > div {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  height: var(--xtb-media-h) !important;',
    '  width: 100% !important;',
    '  padding-bottom: 0 !important;',
    '  aspect-ratio: unset !important;',
    '}',
    `${ART} div[style*='aspect-ratio']:has(video):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
    '  height: var(--xtb-media-h) !important;',
    '  max-height: var(--xtb-media-h) !important;',
    '  max-width: 100% !important;',
    '  padding-bottom: 0 !important;',
    '}',
    `${ART} div:has(> video) {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  height: var(--xtb-media-h) !important;',
    '  width: 100% !important;',
    '  padding-bottom: 0 !important;',
    '  aspect-ratio: unset !important;',
    '  overflow: hidden !important;',
    '}',
    `${ART} video {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  height: 100% !important;',
    '  width: 100% !important;',
    '  object-fit: contain !important;',
    '  object-position: center !important;',
    '}',
    `${ART} div:has(> video) img {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  height: 100% !important;',
    '  width: 100% !important;',
    `  object-fit: ${fit} !important;`,
    '  object-position: center !important;',
    '}',
    `${ART} div[style*='aspect-ratio']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
    '  height: var(--xtb-media-h) !important;',
    '  max-height: var(--xtb-media-h) !important;',
    '  max-width: 100% !important;',
    '  overflow: hidden !important;',
    '}',
    `${ART} div:has(> a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div:has(> div > a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div:has(a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)):not(:has(a:not([href*='/photo/']))) {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  overflow: hidden !important;',
    '}',
    `${ART} a[href*='/photo/'],`,
    `${ART} [data-testid='tweetPhoto'] {`,
    '  max-height: var(--xtb-media-h) !important;',
    '  overflow: hidden !important;',
    '}',
    `${ART} div:has(> div[style*='padding-bottom'] a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div:has(> div[style*='padding-bottom'] video):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div:has(> div > div[style*='padding-bottom'] a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div:has(> div > div[style*='padding-bottom'] video):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
    '  align-self: stretch !important;',
    '  width: 100% !important;',
    '}',
    `${ART} div[style*='padding-bottom']:has([data-testid='ScrollSnap-List']):not(:has([role='group'])):not(:has([lang])),`,
    `${ART} div[style*='padding-bottom']:has([style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
    `${ART} div[style*='padding-bottom']:has(video):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
    `${ART} div[style*='padding-bottom']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
    '  padding-bottom: 0 !important;',
    '  align-self: stretch !important;',
    '  width: 100% !important;',
    '  height: var(--xtb-media-h) !important;',
    '  max-height: var(--xtb-media-h) !important;',
    '  overflow: hidden !important;',
    '}',
    `${ART} div:has(> [data-testid='ScrollSnap-List']):not([data-testid='tweetPhoto']):not(:has([role='group'])):not(:has([lang])),`,
    `${ART} div:has(> div[style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
    `${ART} div[style*='--x-carousel-bleed-limit'],`,
    `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']),`,
    `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']) > div {`,
    '  padding-bottom: 0 !important;',
    '  height: var(--xtb-media-h) !important;',
    '  max-height: var(--xtb-media-h) !important;',
    '  overflow-y: hidden !important;',
    '}',
    `${ART} [data-testid='ScrollSnap-List'],`,
    `${ART} [data-testid='ScrollSnap-List'] > [role='presentation'],`,
    `${ART} [data-testid='ScrollSnap-List'] [data-testid='tweetPhoto'] {`,
    '  height: var(--xtb-media-h) !important;',
    '  max-height: var(--xtb-media-h) !important;',
    '}',
    photoImgCss
  ];

  if (cardCss) blocks.push(cardCss);
  return blocks.join('\n');
}

function loadState(store) {
  const next = { ...BAKED };
  const saved = store.getJson(
    STORAGE_KEYS.MEDIA_STATE,
    null,
    (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
  );
  if (!saved) return next;

  if (typeof saved.height !== 'undefined') next.height = clampH(saved.height);
  for (const k of BOOL_KEYS) {
    if (typeof saved[k] === 'boolean') next[k] = saved[k];
  }
  if (typeof saved.enabled === 'boolean') next.enabled = saved.enabled;
  return next;
}

function isGifVideo(video) {
  if (!video) return false;
  if (video.loop || (typeof video.hasAttribute === 'function' && video.hasAttribute('loop'))) return true;
  const host = typeof video.closest === 'function' ? video.closest(VIDEO_PLAYER_SELECTOR) : null;
  if (host && typeof host.querySelector === 'function') {
    if (host.querySelector("[aria-label*='GIF'], [data-testid*='gif']")) return true;
    const spans = host.querySelectorAll('span');
    for (let i = 0; i < spans.length; i++) {
      if ((spans[i].textContent || '').trim() === 'GIF') return true;
    }
  }
  return false;
}

function isMainStatusArticle(art, currentId, index) {
  const times = art.querySelectorAll('time');
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (t.closest('article') !== art) continue;
    if (t.closest(QUOTE_SELECTOR)) continue;
    const anchor = t.closest('a');
    if (anchor && (anchor.getAttribute('href') || '').includes(`/status/${currentId}`)) {
      return true;
    }
  }

  const selfLinks = art.querySelectorAll(`a[href*='/status/${currentId}']`);
  for (let i = 0; i < selfLinks.length; i++) {
    const lk = selfLinks[i];
    if (lk.closest('article') !== art) continue;
    if (lk.closest(QUOTE_SELECTOR)) continue;
    return true;
  }

  if (index === 0) {
    const firstTime = art.querySelector('time');
    if (firstTime && firstTime.closest('article') === art && !firstTime.closest(QUOTE_SELECTOR)) {
      const anchor = firstTime.closest('a');
      if (anchor) return (anchor.getAttribute('href') || '').includes(currentId);
    }
    const anyStatus = art.querySelector("a[href*='/status/']");
    if (!anyStatus || (anyStatus.getAttribute('href') || '').includes(currentId)) return true;
  }

  return false;
}

function mutationHasMediaTarget(records) {
  for (let i = 0; i < records.length; i++) {
    const added = records[i].addedNodes;
    if (!added || added.length === 0) continue;
    for (let j = 0; j < added.length; j++) {
      const node = added[j];
      if (!node || node.nodeType !== 1) continue;
      if (node.matches?.('article, video') || node.querySelector?.('article, video')) {
        return true;
      }
    }
  }
  return false;
}

export function createShortMediaModule(deps = {}) {
  const store = deps.storage || defaultStorage;
  const pw = deps.pageWindow || defaultPageWindow;
  const route = deps.router || defaultRouter;
  const doc = deps.doc !== undefined ? deps.doc : (typeof document !== 'undefined' ? document : null);
  const win = deps.win !== undefined ? deps.win : (typeof window !== 'undefined' ? window : null);

  const state = loadState(store);
  const videoAllowedUntil = new WeakMap();
  const cleanupBoundVideos = new WeakSet();

  let earlyInited = false;
  let inited = false;
  let restorePlay = null;
  let unsubRouter = null;
  let observer = null;
  let observedMain = null;
  let rafId = 0;

  let previewBox = null;
  let previewImg = null;
  let hoverTimer = null;
  let hoverTarget = null;
  let hoverHost = null;
  let previewReqId = 0;
  let ownPaneNodes = [];

  function saveState() {
    store.setJson(STORAGE_KEYS.MEDIA_STATE, state);
  }

  function applyHeightVar(height) {
    const root = doc?.documentElement;
    if (root?.style?.setProperty) {
      root.style.setProperty('--xtb-media-h', `${clampH(height)}px`);
    }
  }

  function apply() {
    const root = doc?.documentElement;
    if (!root) return;
    injectStyle(STYLE_ID, state.enabled ? buildShortMediaCss(state) : '', doc);
    if (state.enabled) {
      applyHeightVar(state.height);
    } else {
      root.style?.removeProperty?.('--xtb-media-h');
    }
    root.classList?.toggle('xtb-media-on', !!state.enabled);
  }

  function bindVideoSourceReset(video) {
    if (!video || cleanupBoundVideos.has(video) || typeof video.addEventListener !== 'function') return;
    cleanupBoundVideos.add(video);
    const onReset = () => {
      videoAllowedUntil.delete(video);
      cleanupBoundVideos.delete(video);
      try { video.removeEventListener('emptied', onReset); } catch {}
      try { video.removeEventListener('loadstart', onReset); } catch {}
    };
    try {
      video.addEventListener('emptied', onReset);
      video.addEventListener('loadstart', onReset);
    } catch {
      cleanupBoundVideos.delete(video);
    }
  }

  function allowVideo(video, durationMs = PLAY_ALLOW_WINDOW_MS) {
    if (!video) return;
    const until = Date.now() + durationMs;
    const prev = videoAllowedUntil.get(video) || 0;
    if (until > prev) videoAllowedUntil.set(video, until);
    bindVideoSourceReset(video);
  }

  function isVideoAllowed(video) {
    if (!video) return false;
    return (videoAllowedUntil.get(video) || 0) >= Date.now();
  }

  function rejectAutoplay() {
    const PromiseCtor = pw?.Promise || Promise;
    return PromiseCtor.reject(createAutoplayBlockedError(pw));
  }

  function installPlayHook() {
    if (restorePlay) return;
    const mediaProto = pw?.HTMLMediaElement?.prototype || pw?.HTMLVideoElement?.prototype;
    if (!mediaProto || typeof mediaProto.play !== 'function') return;

    restorePlay = patchPageMethod(mediaProto, 'play', (origPlay) => function (...args) {
      if (!state.enabled || !state.noAutoplay) {
        return origPlay.apply(this, args);
      }
      const tag = typeof this?.tagName === 'string' ? this.tagName.toUpperCase() : '';
      if (tag && tag !== 'VIDEO') {
        return origPlay.apply(this, args);
      }

      const inModal = Boolean(typeof this?.closest === 'function' && this.closest(MODAL_SELECTOR));
      if (inModal) return origPlay.apply(this, args);

      const fsEl = doc?.fullscreenElement || doc?.webkitFullscreenElement;
      const isFs = Boolean(fsEl && (fsEl === this || fsEl.contains?.(this)));
      if (isFs || isGifVideo(this) || isVideoAllowed(this) || Number(this?.currentTime) > 0.3) {
        if (isFs || Number(this?.currentTime) > 0.3) allowVideo(this);
        return origPlay.apply(this, args);
      }

      return rejectAutoplay();
    });
  }

  function markUserInteraction(target) {
    if (!state.enabled || !state.noAutoplay) return;
    const host = target?.closest?.(VIDEO_PLAYER_SELECTOR);
    if (!host) return;
    if (host.tagName === 'VIDEO') allowVideo(host);
    const vids = host.querySelectorAll?.('video') || [];
    for (let i = 0; i < vids.length; i++) allowVideo(vids[i]);
  }

  function onUserInteract(e) {
    markUserInteraction(e?.target);
  }

  function syncFullscreenState() {
    if (!doc?.documentElement) return;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    const root = doc.documentElement;
    if (fsEl) {
      root.classList.add('xtb-media-fs-active');
      const art = fsEl.closest?.('article:not(article article)') || fsEl.closest?.('article');
      if (art) art.classList.add('xtb-media-fs');
      if (fsEl.tagName === 'VIDEO') allowVideo(fsEl);
      const vids = fsEl.querySelectorAll?.('video') || [];
      for (let i = 0; i < vids.length; i++) allowVideo(vids[i]);
    } else {
      root.classList.remove('xtb-media-fs-active');
      const hosts = doc.querySelectorAll?.('.xtb-media-fs') || [];
      for (let i = 0; i < hosts.length; i++) hosts[i].classList.remove('xtb-media-fs');
    }
  }

  function getPathname() {
    try {
      return win?.location?.pathname || pw?.location?.pathname || '';
    } catch {
      return '';
    }
  }

  function isPhotoPage() {
    return PHOTO_ROUTE_RE.test(getPathname());
  }

  function updateTweetStates() {
    if (!doc?.querySelectorAll) return;
    const articles = doc.querySelectorAll('main article:not(article article)');
    if (!state.enabled) {
      for (let i = 0; i < articles.length; i++) {
        articles[i].classList.remove('xtb-media-skip');
      }
      return;
    }

    const pathname = getPathname();
    const match = pathname.match(/\/status\/(\d+)/);
    const currentId = match ? match[1] : null;

    for (let i = 0; i < articles.length; i++) {
      const art = articles[i];
      if (art.closest?.(MODAL_SELECTOR)) {
        art.classList.remove('xtb-media-skip');
        continue;
      }
      if (!currentId) {
        art.classList.toggle('xtb-media-skip', !state.timeline);
        continue;
      }
      const isMain = isMainStatusArticle(art, currentId, i);
      const skip = isMain ? state.detailFull : !state.comments;
      art.classList.toggle('xtb-media-skip', skip);
    }
  }

  function decorate() {
    updateTweetStates();

    if (!state.enabled || !state.noAutoplay || !doc?.querySelectorAll) return;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    const videos = doc.querySelectorAll('main video');
    for (let i = 0; i < videos.length; i++) {
      const vid = videos[i];
      if (vid.closest?.(MODAL_SELECTOR)) continue;
      if (fsEl && (fsEl === vid || fsEl.contains?.(vid))) continue;
      if (isGifVideo(vid) || isVideoAllowed(vid) || Number(vid.currentTime) > 0.3) continue;

      vid.autoplay = false;
      try { vid.removeAttribute?.('autoplay'); } catch {}
      if (!vid.paused) {
        try { vid.pause(); } catch {}
      }
    }
  }

  function cancelScheduled() {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function schedule() {
    if (rafId) return;
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        decorate();
      });
    } else {
      decorate();
    }
  }

  function disconnectObserver() {
    if (observer) {
      try { observer.disconnect(); } catch {}
      observer = null;
    }
    observedMain = null;
  }

  function connectObserver() {
    if (!state.enabled || !doc || typeof MutationObserver !== 'function') {
      disconnectObserver();
      return;
    }
    const main = doc.querySelector?.('main');
    if (!main) {
      disconnectObserver();
      return;
    }
    if (observer && observedMain === main && observedMain.isConnected) return;

    disconnectObserver();
    observedMain = main;
    observer = new MutationObserver((records) => {
      if (!state.enabled) return;
      if (mutationHasMediaTarget(records)) schedule();
    });
    try {
      observer.observe(main, { childList: true, subtree: true });
    } catch {
      disconnectObserver();
      return;
    }
    schedule();
  }

  function hideHoverPreview() {
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
    previewReqId += 1;
    hoverTarget = null;
    hoverHost = null;
    if (previewBox) previewBox.style.opacity = '0';
  }

  function ensurePreviewBox() {
    if (!doc) return false;
    if (!previewBox) {
      previewBox = doc.createElement('div');
      previewBox.id = PREVIEW_ID;
      previewBox.style.cssText =
        `position:fixed;left:0;top:0;z-index:${Z_INDEX.SM_HOVER_PREVIEW};pointer-events:none;border-radius:12px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.18);background:#000;opacity:0;transition:opacity .14s ease;`;
      previewImg = doc.createElement('img');
      previewImg.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;';
      previewBox.appendChild(previewImg);
    }
    if (!previewBox.isConnected) {
      const mount = doc.body || doc.documentElement;
      if (!mount) return false;
      mount.appendChild(previewBox);
    }
    return true;
  }

  function showHoverPreview(img) {
    if (!state.enabled || !state.hoverPreview || isPhotoPage()) return;
    if (!img || !img.isConnected || !img.naturalWidth || !img.naturalHeight) return;
    if (!ensurePreviewBox()) return;

    const r = img.getBoundingClientRect();
    const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1280;
    const vh = win?.innerHeight || 800;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const maxW = Math.min(720, Math.round(vw * 0.56));
    const maxH = Math.round(vh * 0.84);
    const scale = Math.min(maxW / nw, maxH / nh, 1.4);
    const boxW = Math.round(nw * scale);
    const boxH = Math.round(nh * scale);

    const anchorEl = doc.querySelector?.('[data-testid="primaryColumn"]') || doc.querySelector?.('main') || img;
    const mr = anchorEl.getBoundingClientRect();
    let left;
    if (vw - mr.right >= boxW + 28) left = mr.right + 16;
    else if (mr.left >= boxW + 28) left = mr.left - boxW - 16;
    else if (vw - r.right >= boxW + 20) left = r.right + 14;
    else if (r.left >= boxW + 20) left = r.left - boxW - 14;
    else left = Math.max(12, Math.round((vw - boxW) / 2));

    const top = Math.max(12, Math.min(vh - boxH - 12, Math.round(r.top + r.height / 2 - boxH / 2)));

    previewBox.style.width = `${boxW}px`;
    previewBox.style.height = `${boxH}px`;
    previewBox.style.left = `${left}px`;
    previewBox.style.top = `${top}px`;

    const nextSrc = img.currentSrc || img.src;
    if (!nextSrc) return;
    const reqId = ++previewReqId;

    if (previewImg.src === nextSrc && previewImg.complete && previewImg.naturalWidth > 0) {
      previewImg.onload = null;
      previewBox.style.opacity = '1';
      return;
    }

    previewBox.style.opacity = '0';
    previewImg.onload = () => {
      if (reqId !== previewReqId || hoverTarget !== img || !state.enabled || !state.hoverPreview) return;
      if (previewBox?.isConnected) previewBox.style.opacity = '1';
    };
    previewImg.src = nextSrc;
  }

  function resolvePreviewTarget(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.closest?.(MODAL_SELECTOR)) return null;

    const host = el.closest?.(PREVIEW_HOST_SELECTOR);
    let img = el.tagName === 'IMG' ? el : host?.querySelector?.('img');
    if (!img) {
      const linkHost = el.closest?.("a[href*='/photo/'], a[href*='/article/'], a[href*='/i/article/']");
      if (linkHost) img = linkHost.querySelector?.('img');
    }
    if (!img || img.tagName !== 'IMG') return null;
    if (img.closest?.(MODAL_SELECTOR)) return null;

    const src = img.getAttribute?.('src') || img.src || '';
    if (src.includes('/emoji/')) return null;

    const art = img.closest?.('main article:not(article article)');
    if (!art || art.classList?.contains('xtb-media-skip')) return null;

    const inPhoto = Boolean(img.closest?.("[data-testid='tweetPhoto'], a[href*='/photo/']"));
    const inCardOrArticle = Boolean(
      img.closest?.(
        "[data-testid='card.wrapper'], [data-testid='card.layoutLarge.media'], [data-testid='article-cover-image'], [data-testid='articleCoverImage'], div[style*='--article-tone'], a[href*='/article/'], a[href*='/i/article/']"
      )
    );
    if (!inPhoto && (!state.cards || !inCardOrArticle)) return null;

    return { img, host: host || img };
  }

  function onPointerOver(e) {
    if (!state.enabled || !state.hoverPreview || isPhotoPage()) {
      if (hoverTarget) hideHoverPreview();
      return;
    }
    const resolved = resolvePreviewTarget(e?.target);
    if (!resolved) {
      if (hoverTarget && (!hoverHost?.isConnected || !hoverHost.contains?.(e?.target))) {
        hideHoverPreview();
      }
      return;
    }

    const { img, host } = resolved;
    const r = img.getBoundingClientRect();
    if (r.width < 40 || r.height < 36) return;
    if (hoverTarget === img) return;

    hideHoverPreview();
    hoverTarget = img;
    hoverHost = host;
    hoverTimer = setTimeout(() => {
      hoverTimer = null;
      if (hoverTarget === img) showHoverPreview(img);
    }, HOVER_DELAY_MS);
  }

  function onPointerOut(e) {
    if (!hoverTarget) return;
    const related = e?.relatedTarget;
    if (hoverHost && related && typeof hoverHost.contains === 'function' && hoverHost.contains(related)) {
      return;
    }
    if (hoverHost && typeof hoverHost.contains === 'function' && e?.target && hoverHost.contains(e.target)) {
      hideHoverPreview();
      return;
    }
    if (e?.target === hoverTarget || !related) {
      hideHoverPreview();
    }
  }

  function onRouteChange() {
    hideHoverPreview();
    apply();
    if (state.enabled) {
      connectObserver();
      schedule();
    }
  }

  function initEarly() {
    if (earlyInited) return;
    earlyInited = true;
    installPlayHook();
    apply();
  }

  function init() {
    initEarly();
    if (inited) return;
    inited = true;

    doc?.addEventListener?.('click', onUserInteract, true);
    doc?.addEventListener?.('pointerdown', onUserInteract, true);
    doc?.addEventListener?.('fullscreenchange', syncFullscreenState);
    doc?.addEventListener?.('webkitfullscreenchange', syncFullscreenState);
    doc?.addEventListener?.('pointerover', onPointerOver, true);
    doc?.addEventListener?.('pointerout', onPointerOut, true);
    doc?.addEventListener?.('pointerdown', hideHoverPreview, true);
    win?.addEventListener?.('scroll', hideHoverPreview, { capture: true, passive: true });
    win?.addEventListener?.('blur', hideHoverPreview);
    unsubRouter = route?.onChange?.(onRouteChange) || null;

    if (state.enabled) {
      connectObserver();
      schedule();
    }
  }

  function tick() {
    if (!state.enabled) {
      disconnectObserver();
      return;
    }
    if (!observedMain || !observedMain.isConnected) {
      connectObserver();
    }
  }

  function commitSetting() {
    saveState();
    apply();
    if (state.enabled) {
      connectObserver();
      schedule();
    }
  }

  function buildPane(paneBody) {
    if (!paneBody) return;
    for (let i = 0; i < ownPaneNodes.length; i += 1) {
      const node = ownPaneNodes[i];
      if (node.parentNode === paneBody) paneBody.removeChild(node);
    }
    ownPaneNodes = [];

    const sizeSec = buildSection(paneBody);
    ownPaneNodes.push(sizeSec);
    const heightSlider = buildSliderRow(sizeSec, {
      label: L('最大媒体高度', 'Max media height'),
      min: MIN_HEIGHT,
      max: MAX_HEIGHT,
      step: 4,
      value: state.height,
      formatValue: (v) => `${v} px`,
      onInput: (v) => {
        const h = clampH(v);
        state.height = h;
        applyHeightVar(h);
      },
      onChange: (v) => {
        state.height = clampH(v);
        saveState();
        apply();
      }
    });

    buildSegmentedRow(sizeSec, {
      label: L('图片填充模式', 'Image fit mode'),
      hint: L('完整适应保留全图，铺满裁切填满容器', 'Contain keeps the full image; cover fills the frame'),
      value: state.fitMode ? 'contain' : 'cover',
      options: [
        { label: L('完整适应', 'Contain'), value: 'contain' },
        { label: L('铺满裁切', 'Cover'), value: 'cover' }
      ],
      onChange: (v) => {
        state.fitMode = v === 'contain';
        commitSetting();
      }
    });

    const behaviorSec = buildSection(paneBody, L('行为与交互', 'Playback & preview'));
    ownPaneNodes.push(behaviorSec);
    buildSwitchRow(behaviorSec, {
      label: L('禁止视频自动播放', 'Disable video autoplay'),
      hint: L('视频需手动点击才开始播放', 'Play timeline videos only on click'),
      checked: !!state.noAutoplay,
      onChange: (v) => {
        state.noAutoplay = v;
        commitSetting();
      }
    });

    buildSwitchRow(behaviorSec, {
      label: L('悬停原图预览', 'Hover preview'),
      hint: L('鼠标停在缩略图上时在侧边浮出原图', 'Hover shortened images to preview full size'),
      checked: !!state.hoverPreview,
      onChange: (v) => {
        state.hoverPreview = v;
        if (!v) hideHoverPreview();
        commitSetting();
      }
    });

    const scopeSec = buildSection(paneBody, L('生效范围', 'Apply to'));
    ownPaneNodes.push(scopeSec);
    buildSwitchRow(scopeSec, {
      label: L('时间线', 'Timeline'),
      checked: !!state.timeline,
      onChange: (v) => {
        state.timeline = v;
        commitSetting();
      }
    });

    buildSwitchRow(scopeSec, {
      label: L('评论区', 'Replies'),
      checked: !!state.comments,
      onChange: (v) => {
        state.comments = v;
        commitSetting();
      }
    });

    buildSwitchRow(scopeSec, {
      label: L('压缩外链卡片与文章封面', 'Compact link cards and article covers'),
      checked: !!state.cards,
      onChange: (v) => {
        state.cards = v;
        commitSetting();
      }
    });

    buildSwitchRow(scopeSec, {
      label: L('压缩详情页主帖媒体', 'Compact main post on detail page'),
      hint: L('关闭时详情页主帖保持原始高度', 'Keep full height for the main post when off'),
      checked: !state.detailFull,
      onChange: (v) => {
        state.detailFull = !v;
        commitSetting();
      }
    });

    const paneDoc = paneBody.ownerDocument || doc;
    if (paneDoc) {
      const actions = paneDoc.createElement('div');
      actions.className = 'xtb-actions';

      const resetBtn = paneDoc.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'xtb-btn xtb-btn--ghost xtb-btn--sm';
      resetBtn.textContent = L('恢复默认高度', 'Reset default height');
      resetBtn.addEventListener('click', () => {
        state.height = DEFAULT_HEIGHT;
        heightSlider.setValue(DEFAULT_HEIGHT);
        saveState();
        apply();
      });

      actions.appendChild(resetBtn);
      paneBody.appendChild(actions);
      ownPaneNodes.push(actions);
    }
  }

  function onMenuToggle(open) {
    if (open) hideHoverPreview();
  }

  function setEnabled(v) {
    state.enabled = !!v;
    saveState();
    apply();
    if (!state.enabled) {
      hideHoverPreview();
      disconnectObserver();
      cancelScheduled();
      updateTweetStates();
      return;
    }
    connectObserver();
    schedule();
  }

  function destroy() {
    hideHoverPreview();
    cancelScheduled();
    disconnectObserver();
    if (unsubRouter) {
      try { unsubRouter(); } catch {}
      unsubRouter = null;
    }
    if (restorePlay) {
      try { restorePlay(); } catch {}
      restorePlay = null;
    }
    doc?.removeEventListener?.('click', onUserInteract, true);
    doc?.removeEventListener?.('pointerdown', onUserInteract, true);
    doc?.removeEventListener?.('fullscreenchange', syncFullscreenState);
    doc?.removeEventListener?.('webkitfullscreenchange', syncFullscreenState);
    doc?.removeEventListener?.('pointerover', onPointerOver, true);
    doc?.removeEventListener?.('pointerout', onPointerOut, true);
    doc?.removeEventListener?.('pointerdown', hideHoverPreview, true);
    win?.removeEventListener?.('scroll', hideHoverPreview, { capture: true });
    win?.removeEventListener?.('blur', hideHoverPreview);
    if (previewBox?.parentNode) {
      try { previewBox.parentNode.removeChild(previewBox); } catch {}
    }
    previewBox = null;
    previewImg = null;
    const tagged = doc?.querySelectorAll?.('.xtb-media-skip, .xtb-media-fs') || [];
    for (let i = 0; i < tagged.length; i++) {
      tagged[i].classList?.remove('xtb-media-skip', 'xtb-media-fs');
    }
    injectStyle(STYLE_ID, '', doc);
    doc?.documentElement?.style?.removeProperty?.('--xtb-media-h');
    doc?.documentElement?.classList?.remove('xtb-media-on', 'xtb-media-fs-active');
    ownPaneNodes = [];
    earlyInited = false;
    inited = false;
  }

  return {
    id: 'media',
    get name() {
      return L('媒体压缩', 'Compact Media');
    },
    get desc() {
      return L(
        '限制时间线图片、视频与文章封面高度，避免长图霸屏。',
        'Cap media height in timelines and block video autoplay.'
      );
    },
    icon: 'media',
    isEnabled: () => !!state.enabled,
    setEnabled,
    initEarly,
    init,
    tick,
    buildPane,
    onMenuToggle,
    destroy
  };
}
