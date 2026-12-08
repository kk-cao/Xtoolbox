import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRoute,
  normalizeTimelineWidth,
  loadMinimalSettings,
  resolveMinimalEnabled,
  buildMinimalCss,
  createMinimalModule
} from '../src/modules/minimal/index.js';
import { STORAGE_KEYS, createStorage, storage } from '../src/core/shared.js';
import { router } from '../src/core/router.js';
import { createMockStorage } from './helpers/mem-env.js';

function assertBalancedBraces(cssText, label) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < cssText.length; i++) {
    const ch = cssText[i];
    const prev = i > 0 ? cssText[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      assert.ok(depth >= 0, `${label}: unmatched closing brace at index ${i}`);
    }
  }
  assert.equal(inSingle, false, `${label}: unclosed single quote`);
  assert.equal(inDouble, false, `${label}: unclosed double quote`);
  assert.equal(depth, 0, `${label}: unbalanced braces (remaining depth=${depth})`);
}

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add(...cls) { cls.forEach((c) => set.add(c)); },
    remove(...cls) { cls.forEach((c) => set.delete(c)); },
    contains(c) { return set.has(c); },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) { set.add(c); return true; }
      set.delete(c); return false;
    },
    toArray() { return Array.from(set); }
  };
}

function createMiniDom(lang = 'zh-CN') {
  const styleNodes = new Map();

  function createEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      type: '',
      checked: false,
      disabled: false,
      parentNode: null,
      parentElement: null,
      ownerDocument: null,
      children,
      style: {},
      classList: makeClassList(),
      _text: '',
      get textContent() {
        if (children.length === 0) return this._text;
        return this._text + children.map((c) => c.textContent).join('');
      },
      set textContent(v) {
        this._text = String(v ?? '');
        children.length = 0;
      },
      appendChild(child) {
        child.parentNode = el;
        child.parentElement = el;
        children.push(child);
        if (el === head || el === root) {
          if (child.id) styleNodes.set(child.id, child);
        }
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      remove() {
        if (el.parentNode && typeof el.parentNode.removeChild === 'function') {
          el.parentNode.removeChild(el);
        }
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) {
        if (k === 'class') return el.className;
        return attrs.has(k) ? attrs.get(k) : null;
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      dispatch(type) {
        for (const fn of Array.from(listeners.get(type) || [])) {
          fn({ target: el, currentTarget: el });
        }
      },
      click() {
        el.dispatch('click');
      }
    };
    return el;
  }

  const head = createEl('head');
  const root = createEl('html');
  root.lang = lang;
  const body = createEl('body');

  const doc = {
    documentElement: root,
    head,
    body,
    styleNodes,
    getElementById(id) { return styleNodes.get(id) || null; },
    createElement(tag) {
      const el = createEl(tag);
      el.ownerDocument = doc;
      return el;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };

  head.ownerDocument = doc;
  root.ownerDocument = doc;
  body.ownerDocument = doc;

  function findAll(node, pred, out = []) {
    if (pred(node)) out.push(node);
    for (const c of node.children || []) findAll(c, pred, out);
    return out;
  }

  return { doc, head, root, body, styleNodes, findAll };
}

test('classifyRoute: strict boundary matching for grok, settings, chat, search and user lists', () => {
  assert.equal(classifyRoute('/grok').isGrok, false);
  assert.equal(classifyRoute('/grok_ai').isGrok, false);
  assert.equal(classifyRoute('/i/grok_beta').isGrok, false);
  assert.equal(classifyRoute('/i/grok').isGrok, true);
  assert.equal(classifyRoute('/i/grok/conversation/123').isGrok, true);

  assert.equal(classifyRoute('/settings_bot').isSettings, false);
  assert.equal(classifyRoute('/settings').isSettings, true);
  assert.equal(classifyRoute('/settings/account').isSettings, true);

  assert.equal(classifyRoute('/messages').isChatPath, true);
  assert.equal(classifyRoute('/messages/12345').isChatPath, true);
  assert.equal(classifyRoute('/messages_bot').isChatPath, false);
  assert.equal(classifyRoute('/i/chat').isChatPath, true);
  assert.equal(classifyRoute('/i/chat/room').isChatPath, true);

  const searchTop = classifyRoute('/search', '?q=ai&src=typed_query');
  assert.equal(searchTop.isSearch, true);
  assert.equal(searchTop.isUserList, false);

  const searchUsers = classifyRoute('/search', '?q=a&f=user');
  assert.equal(searchUsers.isSearch, true);
  assert.equal(searchUsers.isUserList, true);

  assert.equal(classifyRoute('/u/followers').isUserList, true);
  assert.equal(classifyRoute('/u/following').isUserList, true);
  assert.equal(classifyRoute('/u/verified_followers').isUserList, true);
  assert.equal(classifyRoute('/i/connect_people').isUserList, true);
  assert.equal(classifyRoute('/i/lists/42/members').isUserList, true);
  assert.equal(classifyRoute('/u/status/123').isUserList, false);
  assert.equal(classifyRoute('/home').isUserList, false);
});

test('normalizeTimelineWidth & loadMinimalSettings: buckets [600, 800, 1000] without legacy migration', () => {
  assert.equal(normalizeTimelineWidth(600), 600);
  assert.equal(normalizeTimelineWidth(800), 800);
  assert.equal(normalizeTimelineWidth(1000), 1000);
  assert.equal(normalizeTimelineWidth(400), 600);
  assert.equal(normalizeTimelineWidth(750), 800);
  assert.equal(normalizeTimelineWidth(1200), 1000);
  assert.equal(normalizeTimelineWidth(NaN), 600);
  assert.equal(normalizeTimelineWidth('invalid'), 600);

  // Clean v1 start: legacy limitTimelineWidth is ignored
  const noLegacy = loadMinimalSettings(JSON.stringify({ limitTimelineWidth: true, hideGrok: false }));
  assert.equal(noLegacy.timelineWidth, 600);
  assert.equal(noLegacy.hideGrok, false);
  assert.equal('limitTimelineWidth' in noLegacy, false);

  const explicit = loadMinimalSettings({ timelineWidth: 1000, hideRightSidebar: false });
  assert.equal(explicit.timelineWidth, 1000);
  assert.equal(explicit.hideRightSidebar, false);

  // Invalid JSON and non-boolean fields fall back safely to defaults
  const broken = loadMinimalSettings('{bad-json');
  assert.equal(broken.timelineWidth, 600);
  assert.equal(broken.hideGrok, true);
  assert.equal(broken.iconOnlyNav, true);

  const sanitized = loadMinimalSettings({ hideGrok: 'yes', timelineWidth: 950, extraKey: 123 });
  assert.equal(sanitized.hideGrok, true);
  assert.equal(sanitized.timelineWidth, 1000);
  assert.equal('extraKey' in sanitized, false);
});

test('resolveMinimalEnabled: clean default false, only MINIMAL_ENABLED === "1" enables', () => {
  const fresh = createStorage(createMockStorage({}));
  assert.equal(resolveMinimalEnabled(fresh), false);

  // Existing settings without explicit enabled flag still default to false
  const onlySettings = createStorage(createMockStorage({ [STORAGE_KEYS.MINIMAL_SETTINGS]: '{}' }));
  assert.equal(resolveMinimalEnabled(onlySettings), false);

  const explicitOff = createStorage(createMockStorage({
    [STORAGE_KEYS.MINIMAL_ENABLED]: '0',
    [STORAGE_KEYS.MINIMAL_SETTINGS]: '{}'
  }));
  assert.equal(resolveMinimalEnabled(explicitOff), false);

  const explicitOn = createStorage(createMockStorage({ [STORAGE_KEYS.MINIMAL_ENABLED]: '1' }));
  assert.equal(resolveMinimalEnabled(explicitOn), true);
});

test('buildMinimalCss: xtb-* namespace, responsive @media guards, safe selectors, .xtb-nav protection and balanced braces', () => {
  const defaultCss = buildMinimalCss();
  assertBalancedBraces(defaultCss, 'default settings');

  // Zero legacy xtk references and no undefined interpolations
  assert.equal(/xtk/i.test(defaultCss), false);
  assert.equal(defaultCss.includes('undefined'), false);

  // Responsive breakpoints protect narrow/split viewports
  assert.ok(defaultCss.includes('@media (min-width: 1020px)'));
  assert.ok(defaultCss.includes('@media (min-width: 700px)'));
  assert.ok(defaultCss.includes('@media (min-width: 900px)'));

  // iconOnlyNav supports vertical scroll without clipping badges, adapts .xtb-nav and reads data-xtb-theme
  assert.ok(defaultCss.includes('overflow-y: auto !important'));
  assert.ok(defaultCss.includes('scrollbar-width: none !important'));
  assert.ok(!defaultCss.includes('overflow-x: clip'));
  assert.ok(defaultCss.includes('html[data-xtb-theme="light"]:not(.xtb-chat-page) #sidebar-compose-post'));
  assert.ok(defaultCss.includes('nav[role="navigation"] > .xtb-nav'));
  assert.ok(defaultCss.includes('.xtb-nav__label'));
  assert.ok(defaultCss.includes('var(--xtb-line, rgba(113, 118, 123, .35))'));
  assert.ok(defaultCss.includes('[data-xtb-nav-hide]:not(.xtb-nav)'));

  // hideGrok: scoped to html:not(.xtb-grok-page), no parent nuke, excludes follow buttons
  assert.ok(defaultCss.includes('html:not(.xtb-grok-page) a[href="/i/grok"]'));
  assert.ok(defaultCss.includes('html:not(.xtb-grok-page) button[aria-label*="Grok"]'));
  assert.ok(!defaultCss.includes(':has(> button[aria-label*="Grok"])'));
  assert.ok(defaultCss.includes(':not([data-testid*="follow"])'));

  // hideViewCount: restricted to article [role="group"], no global bare a[href*="/analytics"]
  assert.ok(defaultCss.includes('article [role="group"] a[href*="/analytics"]'));
  assert.ok(!/^\s*a\[href\*="\/analytics"\]/m.test(defaultCss));

  // Action bar spread restricted to main tweet action bar
  assert.ok(defaultCss.includes('article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"])'));

  // Search filter preservation, userlist exclusion & closed .xtb-modal exclusion
  assert.ok(defaultCss.includes('html:not(.xtb-app-page):not(.xtb-chat-page):not(.xtb-search-page)'));
  assert.ok(defaultCss.includes('[data-testid^="typeahead"]'));
  assert.ok(defaultCss.includes('html:not(.xtb-userlist-page):not(.xtb-search-page)'));
  assert.ok(defaultCss.includes('html:has([role="dialog"][aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open)'));
  assert.equal(defaultCss.includes('html:has([role="dialog"][aria-modal="true"])'), false);
  assert.ok(defaultCss.includes('html:has([role="dialog"]:not(.xtb-modal) a[href^="/settings"])'));

  // Wide sidebar mode (iconOnlyNav: false, hideRightSidebar: false) uses dynamic leftReserve 310px for Grok
  const wideCss = buildMinimalCss({
    iconOnlyNav: false,
    hideRightSidebar: false,
    timelineWidth: 1000,
    hideGrok: false,
    hideViewCount: false,
    hideTopicsSuggestions: false,
    hidePremium: false,
    hideCalls: false,
    hideCreatorStudio: false,
    compactSettings: false
  });
  assertBalancedBraces(wideCss, 'wide sidebar & all optional hides disabled');
  assert.equal(/xtk/i.test(wideCss), false);
  assert.ok(wideCss.includes('@media (min-width: 1020px)'));
  assert.ok(wideCss.includes('calc(100vw - 310px)'));
  assert.ok(!wideCss.includes('a[href="/i/grok"]'));
  assert.ok(!wideCss.includes('a[href*="/analytics"]'));
  assert.ok(!wideCss.includes('.xtb-settings-row'));
});

test('createMinimalModule: exposes v1 contract without touching DOM and evaluates name/desc lazily', () => {
  const mod = createMinimalModule();
  assert.equal(mod.id, 'minimal');
  assert.equal(mod.icon, 'minimal');
  assert.equal('hasMenu' in mod, false);
  assert.equal('buildMenu' in mod, false);
  assert.equal(typeof mod.isEnabled, 'function');
  assert.equal(typeof mod.setEnabled, 'function');
  assert.equal(typeof mod.initEarly, 'function');
  assert.equal(typeof mod.init, 'function');
  assert.equal(typeof mod.tick, 'function');
  assert.equal(typeof mod.buildPane, 'function');
  assert.equal(typeof mod.destroy, 'function');
  assert.equal(mod.isEnabled(), false);
  assert.equal(mod.getTimelineWidth(), 600);

  const prevDocument = globalThis.document;
  try {
    const htmlEl = { lang: 'en' };
    globalThis.document = { documentElement: htmlEl };
    assert.equal(mod.name, 'Minimal Layout');
    assert.equal(mod.desc, 'Hide clutter and widen your timeline for calmer reading.');
    htmlEl.lang = 'zh-CN';
    assert.equal(mod.name, '极简布局');
    assert.equal(mod.desc, '收起推广和杂项入口，让时间线更宽更安静。');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});

test('buildPane: follows DESIGN.md 4.4 layout, no em-dash, and sub-switches never bypass master switch', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const env = createMiniDom('zh-CN');

  try {
    globalThis.document = env.doc;
    globalThis.window = {
      innerWidth: 1280,
      location: { pathname: '/home', search: '' },
      addEventListener() {},
      removeEventListener() {}
    };

    const mod = createMinimalModule();
    mod.setEnabled(false);

    const paneBody = env.doc.createElement('div');
    const preHead = env.doc.createElement('div');
    preHead.className = 'xtb-pane__head';
    preHead.textContent = '极简布局';
    const preBanner = env.doc.createElement('div');
    preBanner.className = 'xtb-banner';
    preBanner.textContent = '系统提示';
    paneBody.appendChild(preHead);
    paneBody.appendChild(preBanner);

    mod.buildPane(paneBody);
    // Re-invoking buildPane must replace only own sections while preserving shell-owned head & banner
    mod.buildPane(paneBody);

    assert.equal(paneBody.children[0], preHead);
    assert.equal(paneBody.children[1], preBanner);
    assert.equal(preHead.textContent, '极简布局');
    assert.equal(preBanner.textContent, '系统提示');

    const sections = paneBody.children.filter((el) => el.className === 'xtb-section');
    assert.equal(sections.length, 3);

    // Section 1: width segmented control (600 / 800 / 1000) without heading
    const sec1Headings = sections[0].children.filter((el) => el.className === 'xtb-section__title');
    assert.equal(sec1Headings.length, 0);
    const segOpts = env.findAll(sections[0], (el) => el.className === 'xtb-seg__opt');
    assert.deepEqual(segOpts.map((b) => b.textContent), ['600', '800', '1000']);
    const hints = env.findAll(sections[0], (el) => el.className === 'xtb-row__hint');
    assert.equal(hints[0].textContent, '单位 px，窄屏自动回落');

    // Section 2 & 3 headings
    assert.equal(sections[1].children[0].textContent, '布局与侧栏');
    assert.equal(sections[2].children[0].textContent, '隐藏内容');

    // Total switches: 4 layout + 7 clutter = 11
    const switches = env.findAll(paneBody, (el) => el.tagName === 'INPUT' && el.type === 'checkbox');
    assert.equal(switches.length, 11);

    // No em-dash in any rendered text
    assert.equal(paneBody.textContent.includes('—'), false);
    assert.equal(paneBody.textContent.includes('--'), false);

    // Master switch is OFF: clicking 800 width saves preference but MUST NOT inject active styles or html classes
    segOpts[1].click();
    assert.equal(mod.getTimelineWidth(), 800);
    const styleEl = env.styleNodes.get('xtb-minimal-styles');
    assert.equal(styleEl ? styleEl.textContent : '', '');
    assert.equal(env.root.classList.contains('xtb-sb-collapsed'), false);

    // Turning master switch ON applies saved 800 width CSS immediately
    mod.setEnabled(true);
    const activeCss = env.styleNodes.get('xtb-minimal-styles')?.textContent || '';
    assert.ok(activeCss.includes('min(800px,'));
    assert.equal(env.root.classList.contains('xtb-sb-collapsed'), true);

    mod.destroy();
  } finally {
    storage.remove(STORAGE_KEYS.MINIMAL_ENABLED);
    storage.remove(STORAGE_KEYS.MINIMAL_SETTINGS);
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('createMinimalModule: cleans stale xtb-hide-ad/xtb-hide-topic on virtual list reuse, preserves .xtb-nav and detects xchatEmbedRoot', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;

  try {
    const staleAdSlot = { classList: makeClassList(['xtb-hide-ad']), querySelector: () => null };
    const staleTopicSlot = { classList: makeClassList(['xtb-hide-topic']) };
    const activeAdSlot = { classList: makeClassList() };
    const activeTopicSlot = { classList: makeClassList() };

    const adLabel = {
      childElementCount: 0,
      textContent: 'Ad',
      closest(sel) { return sel === 'article' ? activeAdArticle : null; }
    };
    const activeAdArticle = {
      closest(sel) { return sel === '[data-testid="cellInnerDiv"]' ? activeAdSlot : null; },
      querySelector() { return null; },
      querySelectorAll(sel) { return sel === 'span, a, div' ? [adLabel] : []; },
      getElementsByTagName() { return [adLabel]; }
    };
    const activeTopicNode = {
      closest(sel) { return sel === '[data-testid="cellInnerDiv"]' ? activeTopicSlot : null; },
      parentElement: activeTopicSlot
    };

    function makeNavLink({ href = '', label = '', classes = [] }) {
      const attrs = new Map();
      if (href) attrs.set('href', href);
      if (label) attrs.set('aria-label', label);
      return {
        classList: makeClassList(classes),
        textContent: label,
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        removeAttribute(k) { attrs.delete(k); },
        closest(sel) {
          if (sel.includes('.xtb-nav') && classes.includes('xtb-nav')) return this;
          return null;
        }
      };
    }

    const premiumLink = makeNavLink({ href: '/i/premium_sign_up', label: 'Premium' });
    const xtbNavEntry = makeNavLink({ href: '/i/premium', label: 'Xtoolbox Premium', classes: ['xtb-nav'] });

    const styleNodes = new Map();
    const head = { appendChild(el) { el.parentNode = head; styleNodes.set(el.id, el); } };
    const root = { lang: 'zh-CN', classList: makeClassList(), appendChild(el) { el.parentNode = root; styleNodes.set(el.id, el); } };
    const body = {};

    let mockEmbed = null;

    globalThis.window = {
      innerWidth: 1280,
      location: { pathname: '/home', search: '' },
      addEventListener() {},
      removeEventListener() {}
    };
    globalThis.document = {
      documentElement: root,
      head,
      body,
      getElementById(id) { return styleNodes.get(id) || null; },
      createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null }; },
      querySelector(sel) {
        if (sel === 'main [data-testid="xchatEmbedRoot"]') return mockEmbed;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'article:not(article article)') return [activeAdArticle];
        if (sel === '.xtb-hide-ad') return [staleAdSlot, activeAdSlot].filter((el) => el.classList.contains('xtb-hide-ad'));
        if (sel === '[data-testid="TopicsModule"]') return [activeTopicNode];
        if (sel === '.xtb-hide-topic') return [staleTopicSlot, activeTopicSlot].filter((el) => el.classList.contains('xtb-hide-topic'));
        if (sel === 'nav a, header[role="banner"] a') return [premiumLink, xtbNavEntry];
        if (sel === '[data-xtb-nav-hide]' || sel === '[data-xtb-nav-hide="premium"]') {
          return [premiumLink, xtbNavEntry].filter((el) => el.getAttribute('data-xtb-nav-hide') !== null);
        }
        return [];
      }
    };

    const mod = createMinimalModule();
    mod.setEnabled(true);

    // Active ad & topic remain hidden, while recycled stale slots lose their hide classes
    assert.equal(activeAdSlot.classList.contains('xtb-hide-ad'), true);
    assert.equal(staleAdSlot.classList.contains('xtb-hide-ad'), false);
    assert.equal(activeTopicSlot.classList.contains('xtb-hide-topic'), true);
    assert.equal(staleTopicSlot.classList.contains('xtb-hide-topic'), false);

    // Premium nav link gets hidden while .xtb-nav is never touched
    assert.equal(premiumLink.getAttribute('data-xtb-nav-hide'), 'premium');
    assert.equal(xtbNavEntry.getAttribute('data-xtb-nav-hide'), null);

    // Ensure hide styles & minimal styles are injected under xtb-* IDs
    assert.ok(styleNodes.has('xtb-hide-css'));
    assert.ok(styleNodes.has('xtb-minimal-styles'));

    // xchatEmbedRoot detection flags xtb-chat-page even outside /messages
    mockEmbed = {
      closest() { return null; },
      getBoundingClientRect() { return { width: 800, height: 600 }; }
    };
    mod.tick();
    assert.equal(root.classList.contains('xtb-chat-page'), true);
    assert.equal(root.classList.contains('xtb-sb-collapsed'), false);

    // Disabling restores all classes, attributes and empties minimal style
    mod.setEnabled(false);
    assert.equal(activeAdSlot.classList.contains('xtb-hide-ad'), false);
    assert.equal(activeTopicSlot.classList.contains('xtb-hide-topic'), false);
    assert.equal(premiumLink.getAttribute('data-xtb-nav-hide'), null);
    assert.equal(root.classList.contains('xtb-chat-page'), false);
    assert.equal(styleNodes.get('xtb-minimal-styles').textContent, '');

    mod.destroy();
  } finally {
    storage.remove(STORAGE_KEYS.MINIMAL_ENABLED);
    storage.remove(STORAGE_KEYS.MINIMAL_SETTINGS);
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('createMinimalModule: MutationObserver skips fullscreen & video/UI noise mutations, scans normal timeline mutations, and avoids redundant clearTags scan', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const prevMutationObserver = globalThis.MutationObserver;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;

  let moCallback = null;
  const rafQueue = new Map();
  let nextRafId = 1;
  let rafScheduled = 0;
  let articleScans = 0;
  let tagClearScans = 0;

  try {
    globalThis.MutationObserver = class FakeMutationObserver {
      constructor(cb) { moCallback = cb; }
      observe() {}
      disconnect() { moCallback = null; }
    };
    globalThis.requestAnimationFrame = (fn) => {
      rafScheduled += 1;
      const id = nextRafId++;
      rafQueue.set(id, fn);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id); };

    const styleNodes = new Map();
    const head = { appendChild(el) { el.parentNode = head; styleNodes.set(el.id, el); } };
    const root = { lang: 'zh-CN', classList: makeClassList(), appendChild(el) { el.parentNode = root; styleNodes.set(el.id, el); } };
    const doc = {
      fullscreenElement: null,
      webkitFullscreenElement: null,
      documentElement: root,
      head,
      body: {},
      getElementById(id) { return styleNodes.get(id) || null; },
      createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null }; },
      querySelector() { return null; },
      querySelectorAll(sel) {
        if (sel === 'article:not(article article)') articleScans += 1;
        if (sel.includes('.xtb-settings-row')) tagClearScans += 1;
        return [];
      }
    };

    globalThis.window = {
      innerWidth: 1280,
      location: { pathname: '/home', search: '' },
      addEventListener() {},
      removeEventListener() {}
    };
    globalThis.document = doc;

    const mod = createMinimalModule();
    mod.setEnabled(true);
    assert.equal(typeof moCallback, 'function');
    assert.equal(tagClearScans, 0, 'non-settings page without applied tags must skip .xtb-settings-* scan');

    rafScheduled = 0;
    articleScans = 0;

    const makeTarget = (matchedToken) => ({
      nodeType: 1,
      closest(sel) {
        return matchedToken && sel.includes(matchedToken) ? {} : null;
      }
    });
    const makeTextTarget = (matchedToken) => ({
      nodeType: 3,
      parentElement: makeTarget(matchedToken)
    });

    // 1. Noise mutations inside videoPlayer, videoComponent, xds-context-menu-trigger, .xtb-ui, .xtb-viewerbar are skipped
    for (const token of ['videoPlayer', 'videoComponent', 'xds-context-menu-trigger', '.xtb-ui', '.xtb-viewerbar']) {
      moCallback([{ target: makeTarget(token) }, { target: makeTextTarget(token) }]);
    }
    assert.equal(rafScheduled, 0, 'video player and Xtoolbox UI noise must not schedule mutRaf');

    // 2. Mutations during fullscreen (standard or webkit) are skipped even for timeline targets
    const timelineTarget = makeTarget(null);
    doc.fullscreenElement = {};
    moCallback([{ target: timelineTarget }]);
    doc.fullscreenElement = null;
    doc.webkitFullscreenElement = {};
    moCallback([{ target: timelineTarget }]);
    doc.webkitFullscreenElement = null;
    assert.equal(rafScheduled, 0, 'mutations during fullscreen must not schedule mutRaf');

    // 3. Normal timeline mutations (including mixed with noise) still trigger mutRaf scan
    moCallback([{ target: makeTarget('videoPlayer') }, { target: timelineTarget }]);
    assert.equal(rafScheduled, 1, 'normal timeline mutation must schedule mutRaf');
    for (const [id, fn] of Array.from(rafQueue.entries())) {
      rafQueue.delete(id);
      fn();
    }
    assert.equal(articleScans, 1, 'scheduled mutRaf must run promoted scan on timeline');
    assert.equal(tagClearScans, 0, 'repeated syncPageType on non-settings page must not scan .xtb-settings-*');

    mod.destroy();
  } finally {
    storage.remove(STORAGE_KEYS.MINIMAL_ENABLED);
    storage.remove(STORAGE_KEYS.MINIMAL_SETTINGS);
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevMutationObserver === undefined) delete globalThis.MutationObserver;
    else globalThis.MutationObserver = prevMutationObserver;
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
    if (prevCaf === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = prevCaf;
  }
});

test('createMinimalModule: media modal route switches (/photo/1 -> /photo/2) skip rescan and preserve background page classes', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const origOnChange = router.onChange;

  let routeCb = null;
  let fullScans = 0;

  try {
    router.onChange = (fn) => {
      routeCb = fn;
      return () => { if (routeCb === fn) routeCb = null; };
    };

    const styleNodes = new Map();
    const head = { appendChild(el) { el.parentNode = head; styleNodes.set(el.id, el); } };
    const root = { lang: 'zh-CN', classList: makeClassList(), appendChild(el) { el.parentNode = root; styleNodes.set(el.id, el); } };
    const win = {
      innerWidth: 1280,
      location: { pathname: '/search', search: '?q=xtoolbox' },
      addEventListener() {},
      removeEventListener() {}
    };

    globalThis.window = win;
    globalThis.document = {
      documentElement: root,
      head,
      body: {},
      getElementById(id) { return styleNodes.get(id) || null; },
      createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null }; },
      querySelector() { return null; },
      querySelectorAll(sel) {
        if (sel === 'article:not(article article)' || sel === 'nav a, header[role="banner"] a') fullScans += 1;
        return [];
      }
    };

    const mod = createMinimalModule();
    mod.setEnabled(true);
    mod.init();
    assert.equal(typeof routeCb, 'function');
    assert.equal(root.classList.contains('xtb-search-page'), true);

    fullScans = 0;

    // Entering /photo/1 and switching to /photo/2 must not rescan background page or drop xtb-search-page
    win.location.pathname = '/u/status/12345/photo/1';
    win.location.search = '';
    routeCb();
    win.location.pathname = '/u/status/12345/photo/2';
    routeCb();

    assert.equal(fullScans, 0, 'photo modal route switches must skip minimal full-page rescan');
    assert.equal(root.classList.contains('xtb-search-page'), true, 'background search-page class must be preserved while viewing photos');

    // Leaving photo modal to /home resumes normal sync & clears xtb-search-page
    win.location.pathname = '/home';
    routeCb();
    assert.ok(fullScans > 0, 'leaving photo modal to /home must resume normal rescan');
    assert.equal(root.classList.contains('xtb-search-page'), false);

    mod.destroy();
  } finally {
    router.onChange = origOnChange;
    storage.remove(STORAGE_KEYS.MINIMAL_ENABLED);
    storage.remove(STORAGE_KEYS.MINIMAL_SETTINGS);
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
