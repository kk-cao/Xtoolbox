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

  // Zero legacy xtk references, zero :has() selectors, and no undefined interpolations
  assert.equal(/xtk/i.test(defaultCss), false);
  assert.equal(defaultCss.includes('undefined'), false);
  assert.equal(defaultCss.includes(':has('), false, 'defaultCss must contain zero :has() selectors');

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
  assert.ok(defaultCss.includes('.xtb-lcol'));
  assert.ok(defaultCss.includes('.xtb-lstk'));
  assert.ok(defaultCss.includes('.xtb-nt-wrap'));
  assert.ok(defaultCss.includes('.xtb-no-svg'));
  assert.ok(defaultCss.includes('.xtb-acct-btn'));
  assert.ok(defaultCss.includes('.xtb-main-host'));
  assert.ok(defaultCss.includes('.xtb-main-wrap'));
  assert.ok(defaultCss.includes('main.xtb-has-sb'));
  assert.ok(defaultCss.includes('.xtb-wide'));
  assert.ok(defaultCss.includes('var(--xtb-line, rgba(113, 118, 123, .35))'));
  assert.ok(defaultCss.includes('[data-xtb-nav-hide]:not(.xtb-nav)'));

  // hideGrok: scoped to html:not(.xtb-grok-page), no parent nuke, excludes follow buttons
  assert.ok(defaultCss.includes('html:not(.xtb-grok-page) a[href="/i/grok"]'));
  assert.ok(defaultCss.includes('html:not(.xtb-grok-page) button[aria-label*="Grok"]'));
  assert.ok(defaultCss.includes(':not([data-testid*="follow"])'));

  // hideViewCount: restricted to article [role="group"] outside dialogs + JS-marked .xtb-hide-views, no global bare a[href*="/analytics"]
  assert.ok(defaultCss.includes('article [role="group"] a[href*="/analytics"]:not([role="dialog"] *):not([aria-modal="true"] *)'));
  assert.ok(defaultCss.includes('.xtb-hide-views'));
  assert.ok(!/^\s*a\[href\*="\/analytics"\]/m.test(defaultCss));

  // Action bar spread uses JS-marked .xtb-act-bar
  assert.ok(defaultCss.includes('.xtb-act-bar{width:100% !important;max-width:100% !important;justify-content:space-between !important;}'));
  assert.ok(defaultCss.includes('.xtb-act-bar > div{max-width:none !important;}'));

  // Right sidebar search-only rules use JS-marked .xtb-sb-box / .xtb-sb-path / [data-xtb-sb-hide="1"] / .xtb-modal-mask
  assert.ok(defaultCss.includes('html:not(.xtb-app-page):not(.xtb-chat-page):not(.xtb-search-page)'));
  assert.ok(defaultCss.includes('[data-xtb-sb-hide="1"]'));
  assert.ok(defaultCss.includes('.xtb-sb-box'));
  assert.ok(defaultCss.includes('.xtb-sb-path'));
  assert.ok(defaultCss.includes('.xtb-sb-box:focus-within'));
  assert.ok(defaultCss.includes('.xtb-sb-box.xtb-sb-filled'));
  assert.ok(defaultCss.includes('html.xtb-modal-mask .xtb-sb-box'));
  assert.ok(defaultCss.includes('html.xtb-modal-mask:not(.xtb-chat-page) .xtb-lstk,html.xtb-modal-mask:not(.xtb-chat-page) header[role="banner"] > div > div{opacity:0 !important;visibility:hidden !important;pointer-events:none !important;z-index:auto !important;}'));
  assert.ok(defaultCss.includes('[data-testid^="typeahead"]'));
  assert.ok(defaultCss.includes('html:not(.xtb-userlist-page):not(.xtb-search-page)'));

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
  assert.equal(wideCss.includes(':has('), false, 'wideCss must contain zero :has() selectors');
  assert.ok(wideCss.includes('@media (min-width: 1020px)'));
  assert.ok(wideCss.includes('calc(100vw - 310px)'));
  assert.ok(wideCss.includes('.xtb-nav-main'));
  assert.ok(!wideCss.includes('.xtb-sb-box'));
  assert.ok(!wideCss.includes('html.xtb-modal-mask:not(.xtb-chat-page)'));
  assert.ok(!wideCss.includes('a[href="/i/grok"]'));
  assert.ok(!wideCss.includes('a[href*="/analytics"]'));
  assert.ok(!wideCss.includes('.xtb-hide-views'));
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
  assert.equal(typeof mod.onMenuToggle, 'function');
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
    const docListeners = new Map();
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
      },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
      dispatch(type) { for (const fn of Array.from(docListeners.get(type) || [])) fn({ type, target: doc }); }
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
    doc.dispatch('fullscreenchange'); // entering fullscreen must not trigger catch-up
    doc.fullscreenElement = null;
    doc.webkitFullscreenElement = {};
    moCallback([{ target: timelineTarget }]);
    doc.dispatch('webkitfullscreenchange'); // entering webkit fullscreen must not trigger catch-up
    doc.webkitFullscreenElement = null;
    assert.equal(rafScheduled, 0, 'mutations during fullscreen must not schedule mutRaf');

    // 2b. Exiting fullscreen triggers mutRaf catch-up scan
    doc.dispatch('fullscreenchange');
    assert.equal(rafScheduled, 1, 'exiting fullscreen must schedule mutRaf catch-up');
    for (const [id, fn] of Array.from(rafQueue.entries())) { rafQueue.delete(id); fn(); }
    doc.dispatch('webkitfullscreenchange');
    assert.equal(rafScheduled, 2, 'exiting webkit fullscreen must schedule mutRaf catch-up');
    for (const [id, fn] of Array.from(rafQueue.entries())) { rafQueue.delete(id); fn(); }
    rafScheduled = 0;
    articleScans = 0;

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

    let hasPhotoModal = false;
    globalThis.window = win;
    globalThis.document = {
      documentElement: root,
      head,
      body: {},
      getElementById(id) { return styleNodes.get(id) || null; },
      createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null }; },
      querySelector(sel) { return hasPhotoModal && sel.includes('twimg.com') ? {} : null; },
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

    // Entering /photo/1 and switching to /photo/2 must sync xtb-modal-mask without rescanning background page or dropping xtb-search-page
    hasPhotoModal = true;
    win.location.pathname = '/u/status/12345/photo/1';
    win.location.search = '';
    routeCb();
    assert.equal(root.classList.contains('xtb-modal-mask'), true, 'entering photo modal must immediately set xtb-modal-mask');
    win.location.pathname = '/u/status/12345/photo/2';
    routeCb();

    assert.equal(fullScans, 0, 'photo modal route switches must skip minimal full-page rescan');
    assert.equal(root.classList.contains('xtb-search-page'), true, 'background search-page class must be preserved while viewing photos');

    // Leaving photo modal to /home resumes normal sync, clears xtb-modal-mask & xtb-search-page
    hasPhotoModal = false;
    win.location.pathname = '/home';
    routeCb();
    assert.ok(fullScans > 0, 'leaving photo modal to /home must resume normal rescan');
    assert.equal(root.classList.contains('xtb-modal-mask'), false);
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

function createQueryableDom() {
  const styleNodes = new Map();
  const docListeners = new Map();

  function matchesSimple(el, sel) {
    let s = sel.trim();
    if (!s || !el) return false;
    // Handle :not(...) clauses
    const nots = [];
    s = s.replace(/:not\(([^()]+)\)/g, (_, inner) => { nots.push(inner.trim()); return ''; });
    for (const neg of nots) if (matchesSelector(el, neg)) return false;

    // Extract attributes [...]
    const attrs = [];
    s = s.replace(/\[([^\]]+)\]/g, (_, inner) => { attrs.push(inner.trim()); return ''; });
    for (const a of attrs) {
      const m = a.match(/^([\w-]+)(?:([*^$]?=)["']?([^"']*)["']?)?$/);
      if (!m) return false;
      const [, name, op, val] = m;
      const actual = el.getAttribute(name);
      if (actual === null) return false;
      if (op === '=' && actual !== val) return false;
      if (op === '^=' && !actual.startsWith(val)) return false;
      if (op === '*=' && !actual.includes(val)) return false;
      if (op === '$=' && !actual.endsWith(val)) return false;
    }

    // Extract #id and .class
    const ids = [], classes = [];
    s = s.replace(/#([\w-]+)/g, (_, id) => { ids.push(id); return ''; });
    s = s.replace(/\.([\w-]+)/g, (_, cls) => { classes.push(cls); return ''; });
    for (const id of ids) if (el.id !== id) return false;
    for (const cls of classes) if (!el.classList.contains(cls)) return false;

    const tag = s.trim();
    if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
    return true;
  }

  function matchesComplex(el, sel) {
    const tokens = sel.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/);
    let idx = tokens.length - 1;
    if (!matchesSimple(el, tokens[idx])) return false;
    let cur = el;
    idx -= 1;
    while (idx >= 0) {
      if (tokens[idx] === '>') {
        idx -= 1;
        cur = cur.parentElement;
        if (!cur || !matchesSimple(cur, tokens[idx])) return false;
        idx -= 1;
      } else {
        const want = tokens[idx];
        let found = null;
        for (let p = cur.parentElement; p; p = p.parentElement) {
          if (matchesSimple(p, want)) { found = p; break; }
        }
        if (!found) return false;
        cur = found;
        idx -= 1;
      }
    }
    return true;
  }

  function matchesSelector(el, selectorList) {
    return selectorList.split(',').some((part) => matchesComplex(el, part));
  }

  function collect(rootNode, sel, out = []) {
    for (const c of rootNode.children || []) {
      if (matchesSelector(c, sel)) out.push(c);
      collect(c, sel, out);
    }
    return out;
  }

  function makeEl(tag, attrs = {}, cls = []) {
    const attrMap = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      value: '',
      parentNode: null,
      parentElement: null,
      children,
      classList: makeClassList(cls),
      textContent: '',
      get childElementCount() { return children.length; },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        child.parentElement = el;
        children.push(child);
        if ((el === head || el === root) && child.id) styleNodes.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const i = children.indexOf(child);
        if (i >= 0) children.splice(i, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      setAttribute(k, v) {
        attrMap.set(k, String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
      removeAttribute(k) { attrMap.delete(k); if (k === 'id') el.id = ''; },
      matches(sel) { return matchesSelector(el, sel); },
      closest(sel) {
        for (let cur = el; cur; cur = cur.parentElement) if (matchesSelector(cur, sel)) return cur;
        return null;
      },
      querySelector(sel) { return collect(el, sel)[0] || null; },
      querySelectorAll(sel) { return collect(el, sel); },
      getElementsByTagName(t) { return collect(el, t); }
    };
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }

  const root = makeEl('html');
  root.lang = 'zh-CN';
  const head = makeEl('head');
  const body = makeEl('body');
  root.appendChild(head);
  root.appendChild(body);

  const doc = {
    documentElement: root,
    head,
    body,
    getElementById(id) { return styleNodes.get(id) || null; },
    createElement(tag) { return makeEl(tag); },
    querySelector(sel) { return collect(root, sel)[0] || null; },
    querySelectorAll(sel) { return collect(root, sel); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatch(type, event) {
      for (const fn of Array.from(docListeners.get(type) || [])) fn(event);
    }
  };

  return { doc, root, head, body, makeEl, docListeners };
}

test('search: let the XDS timeline shrink beside the filters at every configured width', () => {
  for (const timelineWidth of [600, 800, 1000]) {
    for (const iconOnlyNav of [true, false]) {
      for (const hideRightSidebar of [true, false]) {
        const css = buildMinimalCss({ timelineWidth, iconOnlyNav, hideRightSidebar });
        const rules = css.split('\n').filter(line => line.includes('.xtb-main-wrap.xtb-has-sb'));
        const wrap = rules.find(line => line.includes('.xtb-has-sb{'));
        const main = rules.find(line => line.includes('> main{'));
        const aside = rules.find(line => line.includes('> aside{'));
        assert.ok(wrap && main && aside);
        for (const rule of rules) assert.equal(rule.includes('.xtb-search-page'), hideRightSidebar);
        assert.match(wrap, /display:flex !important;justify-content:center !important/);
        assert.equal(wrap.includes('calc(100vw - 208px)'), iconOnlyNav);
        assert.ok(main.includes(`flex:0 1 ${timelineWidth}px !important`));
        assert.match(main, /min-width:0 !important/);
        assert.match(aside, /flex:0 0 clamp\(/);
        assert.ok(!aside.includes('display:'), 'respect native hidden aside on narrow screens');
      }
    }
  }
});

test('search: distinguish sibling filters from a nested aside, and clear the wrapper mark on removal', () => {
  const prevDocument = globalThis.document, prevWindow = globalThis.window;
  const { doc, root, body, makeEl } = createQueryableDom();
  const wrap = makeEl('div'), main = makeEl('main'), filters = makeEl('aside');
  main.appendChild(makeEl('aside'));
  wrap.appendChild(main);
  body.appendChild(wrap);
  try {
    globalThis.document = doc;
    globalThis.window = { innerWidth: 1920, location: { pathname: '/search', search: '?q=test' } };
    const mod = createMinimalModule();
    mod.setEnabled(true);
    assert.equal(wrap.classList.contains('xtb-has-sb'), false);
    wrap.appendChild(filters);
    mod.onMenuToggle();
    assert.equal(wrap.classList.contains('xtb-has-sb'), true);
    assert.equal(main.classList.contains('xtb-has-sb'), false);
    assert.equal(filters.getAttribute('data-xtb-sb-hide'), null);
    globalThis.window.location.pathname = '/u/status/123/photo/1';
    mod.tick();
    assert.equal(root.classList.contains('xtb-search-page'), true);
    assert.equal(wrap.classList.contains('xtb-has-sb'), true);
    globalThis.window.location.pathname = '/search';
    wrap.removeChild(filters);
    mod.onMenuToggle();
    assert.equal(wrap.classList.contains('xtb-has-sb'), false);
    wrap.appendChild(filters);
    const banner = makeEl('header', { role: 'banner' });
    wrap.appendChild(banner);
    mod.onMenuToggle();
    assert.equal(wrap.classList.contains('xtb-has-sb'), false, 'do not reflow legacy navigation');
    wrap.removeChild(banner);
    wrap.setAttribute('role', 'dialog');
    mod.onMenuToggle();
    assert.equal(wrap.classList.contains('xtb-has-sb'), false, 'do not reflow dialogs');
    wrap.removeAttribute('role');
    mod.onMenuToggle();
    assert.equal(wrap.classList.contains('xtb-has-sb'), true);
    mod.setEnabled(false);
    assert.equal(wrap.classList.contains('xtb-has-sb'), false);
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test('createMinimalModule: JS structural marks (search-only sidebar, modal-mask, wide, act-bar, hide-views, UserCell topics) and full cleanup', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;

  try {
    const { doc, root, body, makeEl } = createQueryableDom();
    const win = {
      innerWidth: 1280,
      location: { pathname: '/home', search: '' },
      addEventListener() {},
      removeEventListener() {}
    };
    globalThis.document = doc;
    globalThis.window = win;

    // Build realistic X.com-like DOM tree
    const reactRoot = makeEl('div', { id: 'react-root' });
    const appWrap = makeEl('div');
    const header = makeEl('header', { role: 'banner' });
    const bannerNav = makeEl('nav', { role: 'navigation' });
    const ntWrap = makeEl('div');
    const ntBtn = makeEl('a', { 'data-testid': 'SideNav_NewTweet_Button' }); // no svg -> .xtb-no-svg
    ntWrap.appendChild(ntBtn);
    header.appendChild(bannerNav);
    header.appendChild(ntWrap);

    const main = makeEl('main');
    const md1 = makeEl('div');
    const md2 = makeEl('div');
    const md3 = makeEl('div');
    const pc = makeEl('div', { 'data-testid': 'primaryColumn' });
    const pcD1 = makeEl('div');
    const pcD2 = makeEl('div');
    const section = makeEl('section');
    const secDiv = makeEl('div');
    const listUl = makeEl('ul');

    // Normal tweet with action bar, analytics view count, and an inner carousel ul (must NOT get .xtb-wide)
    const normalTweet = makeEl('article');
    normalTweet.appendChild(makeEl('div', { 'data-testid': 'tweetText' }));
    const carouselWrap = makeEl('div');
    carouselWrap.appendChild(makeEl('ul'));
    normalTweet.appendChild(carouselWrap);
    const actGroup = makeEl('div', { role: 'group' });
    actGroup.appendChild(makeEl('button', { 'data-testid': 'reply' }));
    const viewWrap = makeEl('div');
    viewWrap.appendChild(makeEl('a', { href: '/u/status/1/analytics' }));
    actGroup.appendChild(viewWrap);
    normalTweet.appendChild(actGroup);

    // Non-action group inside article (no reply/like/unlike -> must NOT get .xtb-act-bar)
    const nonActGroup = makeEl('div', { role: 'group' });
    normalTweet.appendChild(nonActGroup);

    // Suggested UserCell article without tweetText/time -> must get .xtb-hide-topic
    const suggestUserArt = makeEl('article');
    suggestUserArt.appendChild(makeEl('div', { 'data-testid': 'UserCell' }));

    // Tweet containing UserCell AND tweetText -> must NOT get .xtb-hide-topic
    const quoteUserArt = makeEl('article');
    quoteUserArt.appendChild(makeEl('div', { 'data-testid': 'UserCell' }));
    quoteUserArt.appendChild(makeEl('div', { 'data-testid': 'tweetText' }));

    section.appendChild(secDiv);
    secDiv.appendChild(listUl);
    section.appendChild(normalTweet);
    section.appendChild(suggestUserArt);
    section.appendChild(quoteUserArt);
    pcD2.appendChild(section);
    pcD1.appendChild(pcD2);
    pc.appendChild(pcD1);

    // Right sidebarColumn with search form (including a filled hidden input) + typeahead listbox + trends section + footer nav + UserCell article
    const sb = makeEl('div', { 'data-testid': 'sidebarColumn' });
    const sbInner = makeEl('div');
    const sbSearchWrap = makeEl('div');
    const searchForm = makeEl('form', { role: 'search' });
    const hiddenInput = makeEl('input', { type: 'hidden' });
    hiddenInput.type = 'hidden';
    hiddenInput.value = 'csrf-token';
    const searchInput = makeEl('input', { role: 'combobox' });
    searchInput.type = 'text';
    searchForm.appendChild(hiddenInput);
    searchForm.appendChild(searchInput);
    sbSearchWrap.appendChild(searchForm);
    const typeaheadBox = makeEl('div');
    typeaheadBox.appendChild(makeEl('div', { role: 'listbox' }));
    const trendsWrap = makeEl('div');
    trendsWrap.appendChild(makeEl('section'));
    const sbFooterNav = makeEl('nav');
    const sbUserArt = makeEl('article');
    sbUserArt.appendChild(makeEl('div', { 'data-testid': 'UserCell' }));
    sbInner.appendChild(sbSearchWrap);
    sbInner.appendChild(typeaheadBox);
    sbInner.appendChild(trendsWrap);
    sbInner.appendChild(sbUserArt);
    sb.appendChild(sbInner);
    sb.appendChild(sbFooterNav);

    // Hydrating aside without search form yet, but containing a section child -> hide child, keep shell unlocked
    const hydratingAside = makeEl('aside');
    const hydratingTrends = makeEl('section');
    hydratingAside.appendChild(hydratingTrends);

    // Top-level empty aside without search form or section/aside/nav -> must get data-xtb-sb-hide="1"
    const emptyAside = makeEl('aside');

    // Closed .xtb-modal (must NOT trigger xtb-modal-mask) and Xtoolbox overlay for onMenuToggle
    const xtbModal = makeEl('div', { role: 'dialog', 'aria-modal': 'true' }, ['xtb-modal']);
    const xtbOverlay = makeEl('div', {}, ['xtb-overlay']);

    // Analytics & action bar inside dialog must NOT get .xtb-hide-views or .xtb-act-bar
    const dlg = makeEl('div', { role: 'dialog' });
    const dlgArt = makeEl('article');
    const dlgGroup = makeEl('div', { role: 'group' });
    dlgGroup.appendChild(makeEl('button', { 'data-testid': 'reply' }));
    const dlgViewWrap = makeEl('div');
    dlgViewWrap.appendChild(makeEl('a', { href: '/u/status/2/analytics' }));
    dlgGroup.appendChild(dlgViewWrap);
    dlgArt.appendChild(dlgGroup);
    dlg.appendChild(dlgArt);

    md3.appendChild(pc);
    md3.appendChild(sb);
    md2.appendChild(md3);
    md1.appendChild(md2);
    main.appendChild(md1);
    appWrap.appendChild(header);
    appWrap.appendChild(main);
    reactRoot.appendChild(appWrap);
    body.appendChild(reactRoot);
    body.appendChild(hydratingAside);
    body.appendChild(emptyAside);
    body.appendChild(xtbModal);
    body.appendChild(xtbOverlay);
    body.appendChild(dlg);

    // Instrument querySelectorAll to verify diff-based cleanup (no 15x full-doc class scans) & zero idle tick scans
    const origQsa = doc.querySelectorAll;
    const seenQsa = [];
    doc.querySelectorAll = (sel) => { seenQsa.push(sel); return origQsa(sel); };

    const mod = createMinimalModule();
    mod.setEnabled(true);

    // Diff-based prevMarks must never run per-class full-document reverse scans during syncLayoutMarks
    assert.equal(seenQsa.includes('.xtb-sb-box'), false, 'syncLayoutMarks must use prevMarks diff instead of scanning .xtb-sb-box');
    assert.equal(seenQsa.includes('.xtb-wide'), false, 'syncLayoutMarks must use prevMarks diff instead of scanning .xtb-wide');
    assert.equal(seenQsa.includes('[data-xtb-sb-hide]'), false, 'syncLayoutMarks must use prevMarks diff instead of scanning [data-xtb-sb-hide]');

    // Idle tick() with unchanged html state classes must skip syncLayoutMarks entirely
    seenQsa.length = 0;
    mod.tick();
    assert.equal(seenQsa.length, 0, 'steady-state tick() must not rescan layout marks');

    // Structural host/wrap/wide/header marks
    assert.equal(reactRoot.classList.contains('xtb-main-host'), true);
    assert.equal(appWrap.classList.contains('xtb-main-wrap'), true);
    assert.equal(appWrap.classList.contains('xtb-nav-main'), true);
    assert.equal(main.classList.contains('xtb-has-sb'), true);
    assert.equal(md3.classList.contains('xtb-wide'), true);
    assert.equal(pcD2.classList.contains('xtb-wide'), true);
    assert.equal(secDiv.classList.contains('xtb-wide'), true);
    assert.equal(carouselWrap.classList.contains('xtb-wide'), false, 'article carousel ul wrapper must not get .xtb-wide');
    assert.equal(ntWrap.classList.contains('xtb-nt-wrap'), true);
    assert.equal(ntBtn.classList.contains('xtb-no-svg'), true);

    // Action bar mark skips dialog groups
    assert.equal(actGroup.classList.contains('xtb-act-bar'), true);
    assert.equal(nonActGroup.classList.contains('xtb-act-bar'), false);
    assert.equal(dlgGroup.classList.contains('xtb-act-bar'), false, 'dialog action bar must not get .xtb-act-bar');

    // Right sidebar search-only marks: keep search path & typeahead, hide trends/nav/empty aside; hydrating shell stays unlocked
    assert.equal(sb.classList.contains('xtb-sb-box'), true);
    assert.equal(sbInner.classList.contains('xtb-sb-path'), true);
    assert.equal(sbSearchWrap.classList.contains('xtb-sb-path'), true);
    assert.equal(trendsWrap.getAttribute('data-xtb-sb-hide'), '1');
    assert.equal(sbFooterNav.getAttribute('data-xtb-sb-hide'), '1');
    assert.equal(typeaheadBox.getAttribute('data-xtb-sb-hide'), null, 'typeahead listbox sibling must stay visible');
    assert.equal(hydratingAside.getAttribute('data-xtb-sb-hide'), null, 'hydrating aside shell must not be locked with data-xtb-sb-hide');
    assert.equal(hydratingTrends.getAttribute('data-xtb-sb-hide'), '1', 'child section inside hydrating aside must be hidden');
    assert.equal(emptyAside.getAttribute('data-xtb-sb-hide'), '1');
    assert.equal(sb.classList.contains('xtb-sb-filled'), false, 'hidden input value must not mark .xtb-sb-filled');

    // Delegated input / change / focusout / reset events toggle .xtb-sb-filled
    searchInput.value = 'xtoolbox';
    doc.dispatch('input', { type: 'input', target: searchInput });
    assert.equal(sb.classList.contains('xtb-sb-filled'), true);
    searchInput.value = '';
    doc.dispatch('focusout', { type: 'focusout', target: searchInput });
    assert.equal(sb.classList.contains('xtb-sb-filled'), false);
    searchInput.value = 'query';
    doc.dispatch('change', { type: 'change', target: searchInput });
    assert.equal(sb.classList.contains('xtb-sb-filled'), true);
    searchInput.value = '';
    doc.dispatch('reset', { type: 'reset', target: searchForm });
    assert.equal(sb.classList.contains('xtb-sb-filled'), false);

    // onMenuToggle immediately syncs html.xtb-modal-mask when Xtoolbox overlay opens/closes
    assert.equal(root.classList.contains('xtb-modal-mask'), false);
    xtbOverlay.classList.add('is-open');
    mod.onMenuToggle();
    assert.equal(root.classList.contains('xtb-modal-mask'), true);
    xtbOverlay.classList.remove('is-open');
    mod.onMenuToggle();
    assert.equal(root.classList.contains('xtb-modal-mask'), false);

    // Native aria-modal dialog also toggles .xtb-modal-mask
    dlg.setAttribute('aria-modal', 'true');
    mod.tick();
    assert.equal(root.classList.contains('xtb-modal-mask'), true);
    dlg.removeAttribute('aria-modal');
    mod.tick();
    assert.equal(root.classList.contains('xtb-modal-mask'), false);

    // hideViewCount marks timeline group wrapper, skips dialog analytics
    assert.equal(viewWrap.classList.contains('xtb-hide-views'), true);
    assert.equal(dlgViewWrap.classList.contains('xtb-hide-views'), false);

    // hideTopicsSuggestions folds UserCell-only articles (primary & sidebar) without touching real tweets
    assert.equal(suggestUserArt.classList.contains('xtb-hide-topic'), true);
    assert.equal(sbUserArt.classList.contains('xtb-hide-topic'), true);
    assert.equal(quoteUserArt.classList.contains('xtb-hide-topic'), false);

    // Switching to /search clears right sidebar collapse marks via prevMarks diff so search filters stay visible
    win.location.pathname = '/search';
    win.location.search = '?q=test';
    mod.tick();
    assert.equal(root.classList.contains('xtb-search-page'), true);
    assert.equal(root.classList.contains('xtb-sb-collapsed'), false);
    assert.equal(sb.classList.contains('xtb-sb-box'), false);
    assert.equal(trendsWrap.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(hydratingTrends.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(emptyAside.getAttribute('data-xtb-sb-hide'), null);

    // Opening a photo modal over /search: tick() & onMenuToggle() only update xtb-modal-mask, preserving search page state
    win.location.pathname = '/u/status/12345/photo/1';
    win.location.search = '';
    xtbOverlay.classList.add('is-open');
    mod.tick();
    assert.equal(root.classList.contains('xtb-modal-mask'), true);
    assert.equal(root.classList.contains('xtb-search-page'), true, 'photo modal must preserve background xtb-search-page');
    assert.equal(root.classList.contains('xtb-sb-collapsed'), false, 'photo modal must not collapse search sidebar');
    assert.equal(trendsWrap.getAttribute('data-xtb-sb-hide'), null);
    xtbOverlay.classList.remove('is-open');
    mod.onMenuToggle();
    assert.equal(root.classList.contains('xtb-modal-mask'), false);
    assert.equal(root.classList.contains('xtb-search-page'), true);

    // Back to /home then disable -> 100% cleanup of every class and attribute
    win.location.pathname = '/home';
    win.location.search = '';
    dlg.setAttribute('aria-modal', 'true');
    mod.tick();
    assert.equal(sb.classList.contains('xtb-sb-box'), true);
    assert.equal(root.classList.contains('xtb-modal-mask'), true);

    mod.setEnabled(false);
    assert.equal(root.classList.contains('xtb-modal-mask'), false);
    assert.equal(reactRoot.classList.contains('xtb-main-host'), false);
    assert.equal(appWrap.classList.contains('xtb-main-wrap'), false);
    assert.equal(appWrap.classList.contains('xtb-nav-main'), false);
    assert.equal(main.classList.contains('xtb-has-sb'), false);
    assert.equal(md3.classList.contains('xtb-wide'), false);
    assert.equal(pcD2.classList.contains('xtb-wide'), false);
    assert.equal(secDiv.classList.contains('xtb-wide'), false);
    assert.equal(ntWrap.classList.contains('xtb-nt-wrap'), false);
    assert.equal(ntBtn.classList.contains('xtb-no-svg'), false);
    assert.equal(actGroup.classList.contains('xtb-act-bar'), false);
    assert.equal(sb.classList.contains('xtb-sb-box'), false);
    assert.equal(sbInner.classList.contains('xtb-sb-path'), false);
    assert.equal(trendsWrap.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(hydratingTrends.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(sbFooterNav.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(emptyAside.getAttribute('data-xtb-sb-hide'), null);
    assert.equal(viewWrap.classList.contains('xtb-hide-views'), false);
    assert.equal(suggestUserArt.classList.contains('xtb-hide-topic'), false);

    // Input listener is detached after setEnabled(false)
    searchInput.value = 'still-typing';
    doc.dispatch('input', { type: 'input', target: searchInput });
    assert.equal(sb.classList.contains('xtb-sb-filled'), false);

    // Fallback left sidebar (no header[role="banner"] nav) marks .xtb-lcol/.xtb-lstk/.xtb-acct-btn (excluding nav buttons) and destroy() cleans them
    appWrap.removeChild(header);
    const lcol = makeEl('div'), l3 = makeEl('div'), lstk = makeEl('div'), l1 = makeEl('div');
    const fallbackNav = makeEl('nav');
    const navImgBtn = makeEl('button');
    navImgBtn.appendChild(makeEl('img'));
    fallbackNav.appendChild(navImgBtn);
    const acctBtn = makeEl('button');
    acctBtn.appendChild(makeEl('img'));
    l1.appendChild(fallbackNav);
    lstk.appendChild(l1);
    lstk.appendChild(acctBtn);
    l3.appendChild(lstk);
    lcol.appendChild(l3);
    appWrap.appendChild(lcol);

    mod.setEnabled(true);
    assert.equal(lcol.classList.contains('xtb-lcol'), true);
    assert.equal(lstk.classList.contains('xtb-lstk'), true);
    assert.equal(acctBtn.classList.contains('xtb-acct-btn'), true);
    assert.equal(navImgBtn.classList.contains('xtb-acct-btn'), false, 'button inside nav must not get .xtb-acct-btn');

    mod.destroy();
    assert.equal(lcol.classList.contains('xtb-lcol'), false);
    assert.equal(lstk.classList.contains('xtb-lstk'), false);
    assert.equal(acctBtn.classList.contains('xtb-acct-btn'), false);
    assert.equal(sb.classList.contains('xtb-sb-box'), false);
    assert.equal(trendsWrap.getAttribute('data-xtb-sb-hide'), null);
  } finally {
    storage.remove(STORAGE_KEYS.MINIMAL_ENABLED);
    storage.remove(STORAGE_KEYS.MINIMAL_SETTINGS);
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
