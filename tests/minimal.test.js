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
import { STORAGE_KEYS, createStorage } from '../src/core/shared.js';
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

test('classifyRoute: strict boundary matching for grok, settings, chat, search and user lists', () => {
  // Grok boundaries: /grok and /grok_ai are user profiles, only /i/grok matches
  assert.equal(classifyRoute('/grok').isGrok, false);
  assert.equal(classifyRoute('/grok_ai').isGrok, false);
  assert.equal(classifyRoute('/i/grok_beta').isGrok, false);
  assert.equal(classifyRoute('/i/grok').isGrok, true);
  assert.equal(classifyRoute('/i/grok/conversation/123').isGrok, true);

  // Settings boundaries: /settings_bot must not match
  assert.equal(classifyRoute('/settings_bot').isSettings, false);
  assert.equal(classifyRoute('/settings').isSettings, true);
  assert.equal(classifyRoute('/settings/account').isSettings, true);

  // Chat boundaries
  assert.equal(classifyRoute('/messages').isChatPath, true);
  assert.equal(classifyRoute('/messages/12345').isChatPath, true);
  assert.equal(classifyRoute('/messages_bot').isChatPath, false);
  assert.equal(classifyRoute('/i/chat').isChatPath, true);
  assert.equal(classifyRoute('/i/chat/room').isChatPath, true);

  // Search & UserList boundaries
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

test('normalizeTimelineWidth & loadMinimalSettings: buckets [600, 800, 1000] and legacy migration', () => {
  assert.equal(normalizeTimelineWidth(600), 600);
  assert.equal(normalizeTimelineWidth(800), 800);
  assert.equal(normalizeTimelineWidth(1000), 1000);
  assert.equal(normalizeTimelineWidth(400), 600);
  assert.equal(normalizeTimelineWidth(750), 800);
  assert.equal(normalizeTimelineWidth(1200), 1000);
  assert.equal(normalizeTimelineWidth(NaN), 600);
  assert.equal(normalizeTimelineWidth('invalid'), 600);

  // Legacy limitTimelineWidth: true without numeric timelineWidth migrates to 800
  const migrated = loadMinimalSettings(JSON.stringify({ limitTimelineWidth: true, hideGrok: false }));
  assert.equal(migrated.timelineWidth, 800);
  assert.equal(migrated.hideGrok, false);
  assert.equal('limitTimelineWidth' in migrated, false);

  // Explicit numeric timelineWidth wins over legacy limitTimelineWidth
  const explicit = loadMinimalSettings({ limitTimelineWidth: true, timelineWidth: 1000 });
  assert.equal(explicit.timelineWidth, 1000);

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

test('resolveMinimalEnabled: truth table for fresh users, legacy users and explicit flags', () => {
  const fresh = createStorage(createMockStorage({}));
  assert.equal(resolveMinimalEnabled(fresh), false);

  const legacyBySettings = createStorage(createMockStorage({ [STORAGE_KEYS.MN_SETTINGS]: '{}' }));
  assert.equal(resolveMinimalEnabled(legacyBySettings), true);

  const legacyByHub = createStorage(createMockStorage({ [STORAGE_KEYS.HUB]: '{}' }));
  assert.equal(resolveMinimalEnabled(legacyByHub), true);

  const explicitOff = createStorage(createMockStorage({
    [STORAGE_KEYS.MN_ENABLED]: '0',
    [STORAGE_KEYS.MN_SETTINGS]: '{}'
  }));
  assert.equal(resolveMinimalEnabled(explicitOff), false);

  const explicitOn = createStorage(createMockStorage({ [STORAGE_KEYS.MN_ENABLED]: '1' }));
  assert.equal(resolveMinimalEnabled(explicitOn), true);
});

test('buildMinimalCss: responsive @media guards, safe hideGrok/hideViewCount selectors, theme vars and balanced braces', () => {
  const defaultCss = buildMinimalCss();
  assertBalancedBraces(defaultCss, 'default settings');

  // Responsive breakpoints protect narrow/split viewports
  assert.ok(defaultCss.includes('@media (min-width: 1020px)'));
  assert.ok(defaultCss.includes('@media (min-width: 700px)'));
  assert.ok(defaultCss.includes('@media (min-width: 900px)'));

  // iconOnlyNav supports vertical scroll without clipping badges and reads data-xtk-theme
  assert.ok(defaultCss.includes('overflow-y: auto !important'));
  assert.ok(defaultCss.includes('scrollbar-width: none !important'));
  assert.ok(!defaultCss.includes('overflow-x: clip'));
  assert.ok(defaultCss.includes('html[data-xtk-theme="light"]:not(.xtk-chat-page) #sidebar-compose-post'));
  assert.ok(!defaultCss.includes('html:has(#xtk-root[data-theme="light"])'));
  assert.ok(defaultCss.includes('var(--xtk-border, rgba(113, 118, 123, .35))'));

  // hideGrok: scoped to html:not(.xtk-grok-page), no parent nuke, excludes follow buttons
  assert.ok(defaultCss.includes('html:not(.xtk-grok-page) a[href="/i/grok"]'));
  assert.ok(defaultCss.includes('html:not(.xtk-grok-page) button[aria-label*="Grok"]'));
  assert.ok(!defaultCss.includes(':has(> button[aria-label*="Grok"])'));
  assert.ok(defaultCss.includes(':not([data-testid*="follow"])'));

  // hideViewCount: restricted to article [role="group"], no global bare a[href*="/analytics"]
  assert.ok(defaultCss.includes('article [role="group"] a[href*="/analytics"]'));
  assert.ok(!/^\s*a\[href\*="\/analytics"\]/m.test(defaultCss));

  // Action bar spread restricted to main tweet action bar
  assert.ok(defaultCss.includes('article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"])'));

  // Search filter preservation & userlist exclusion
  assert.ok(defaultCss.includes('html:not(.xtk-app-page):not(.xtk-chat-page):not(.xtk-search-page)'));
  assert.ok(defaultCss.includes('[data-testid^="typeahead"]'));
  assert.ok(defaultCss.includes('html:not(.xtk-userlist-page):not(.xtk-search-page)'));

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
  assert.ok(wideCss.includes('@media (min-width: 1020px)'));
  assert.ok(wideCss.includes('calc(100vw - 310px)'));
  assert.ok(!wideCss.includes('a[href="/i/grok"]'));
  assert.ok(!wideCss.includes('a[href*="/analytics"]'));
  assert.ok(!wideCss.includes('.xtk-settings-row'));
});

test('createMinimalModule: exposes frozen module contract without touching DOM and evaluates name lazily', () => {
  const mod = createMinimalModule();
  assert.equal(mod.id, 'minimal');
  assert.equal('subtitle' in mod, false);
  assert.equal(mod.hasMenu, true);
  assert.equal(typeof mod.isEnabled, 'function');
  assert.equal(typeof mod.setEnabled, 'function');
  assert.equal(typeof mod.initEarly, 'function');
  assert.equal(typeof mod.init, 'function');
  assert.equal(typeof mod.tick, 'function');
  assert.equal(typeof mod.buildMenu, 'function');
  assert.equal(typeof mod.destroy, 'function');
  assert.equal(mod.getTimelineWidth(), 600);

  // name must be a lazy getter reflecting runtime html[lang] changes after document-start hydration
  const prevDocument = globalThis.document;
  try {
    const htmlEl = { lang: 'en' };
    globalThis.document = { documentElement: htmlEl };
    assert.equal(mod.name, 'Minimal Mode');
    htmlEl.lang = 'zh-CN';
    assert.equal(mod.name, '极简模式');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});

test('createMinimalModule: cleans stale xtk-hide-mn-ad and xtk-hide-mn-topic classes on virtual list reuse', () => {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;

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
      }
    };
  }

  try {
    const staleAdSlot = { classList: makeClassList(['xtk-hide-mn-ad']), querySelector: () => null };
    const staleTopicSlot = { classList: makeClassList(['xtk-hide-mn-topic']) };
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

    const styleNodes = new Map();
    const head = { appendChild(el) { el.parentNode = head; styleNodes.set(el.id, el); } };
    const root = { lang: 'zh-CN', classList: makeClassList(), appendChild(el) { el.parentNode = root; styleNodes.set(el.id, el); } };
    const body = {};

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
      querySelector() { return null; },
      querySelectorAll(sel) {
        if (sel === 'article:not(article article)') return [activeAdArticle];
        if (sel === '.xtk-hide-mn-ad') return [staleAdSlot, activeAdSlot].filter((el) => el.classList.contains('xtk-hide-mn-ad'));
        if (sel === '[data-testid="TopicsModule"]') return [activeTopicNode];
        if (sel === '.xtk-hide-mn-topic') return [staleTopicSlot, activeTopicSlot].filter((el) => el.classList.contains('xtk-hide-mn-topic'));
        return [];
      }
    };

    const mod = createMinimalModule();
    mod.setEnabled(true);

    // Active ad & topic remain hidden, while recycled stale slots lose their hide classes
    assert.equal(activeAdSlot.classList.contains('xtk-hide-mn-ad'), true);
    assert.equal(staleAdSlot.classList.contains('xtk-hide-mn-ad'), false);
    assert.equal(activeTopicSlot.classList.contains('xtk-hide-mn-topic'), true);
    assert.equal(staleTopicSlot.classList.contains('xtk-hide-mn-topic'), false);

    mod.destroy();
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});
