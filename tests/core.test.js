import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Z_INDEX,
  STORAGE_KEYS,
  GM_STORAGE_KEYS,
  BRAND_MARK_SVG,
  createBrandMark,
  ICONS,
  createSvgEl,
  isTopFrame,
  patchPageMethod,
  injectStyle,
  ensureHideStyles,
  resolveTweetContainer,
  createStorage,
  createGmStorage,
  detectIsZh,
  normalizeLang,
  getLang,
  setLang,
  syncLangCache,
  isZh,
  L,
  el,
  createScope,
  buildSection,
  buildSwitch,
  buildSwitchRow,
  buildSegmented,
  buildSegmentedRow,
  buildSliderRow
} from '../src/core/shared.js';
import { createRouter } from '../src/core/router.js';
import { buildUserScriptBanner } from '../src/meta.js';
import { XTB_CSS } from '../src/ui/tokens.css.js';
import {
  createMockStorage,
  createMockGmApi,
  createMockHistoryEnv
} from './helpers/mem-env.js';

const flushMicrotasks = () => new Promise((resolve) => queueMicrotask(resolve));

function createMiniDom() {
  const byId = new Map();

  function makeEl(tagName) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const styleProps = new Map();
    let _id = '';
    let _innerHTML = '';

    const el = {
      tagName: tagName.toUpperCase(),
      ownerDocument: doc,
      parentNode: null,
      children,
      textContent: '',
      type: '',
      checked: false,
      disabled: false,
      min: '',
      max: '',
      step: '',
      value: '',
      style: {
        setProperty(k, v) { styleProps.set(k, v); },
        getPropertyValue(k) { return styleProps.get(k) || ''; }
      },
      get id() { return _id; },
      set id(v) {
        if (_id) byId.delete(_id);
        _id = String(v);
        if (_id) byId.set(_id, el);
      },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v)); },
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        _innerHTML = String(v);
        if (el.tagName === 'TEMPLATE') {
          const match = _innerHTML.match(/^<([a-zA-Z0-9-]+)([^>]*)>/);
          if (match) {
            const child = makeEl(match[1]);
            const classMatch = match[2].match(/\bclass="([^"]*)"/);
            if (classMatch) child.setAttribute('class', classMatch[1]);
            el.content = { firstElementChild: child };
          } else {
            el.content = { firstElementChild: null };
          }
        }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      appendChild(child) {
        if (child.parentNode) {
          const idx = child.parentNode.children.indexOf(child);
          if (idx >= 0) child.parentNode.children.splice(idx, 1);
        }
        child.parentNode = el;
        children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type) {
        for (const fn of Array.from(listeners.get(type) || [])) fn({ target: el });
      }
    };
    return el;
  }

  const doc = {
    head: null,
    body: null,
    documentElement: null,
    createElement: makeEl,
    getElementById(id) { return byId.get(id) || null; }
  };

  const head = makeEl('head');
  const body = makeEl('body');
  const documentElement = makeEl('html');
  documentElement.appendChild(head);
  documentElement.appendChild(body);
  doc.head = head;
  doc.body = body;
  doc.documentElement = documentElement;
  return doc;
}

test('createStorage: normal CRUD and JSON validation', () => {
  const backing = createMockStorage({ existing: '1', bad: '{not-json' });
  const st = createStorage(backing);

  assert.equal(st.get('existing'), '1');
  assert.equal(st.get('missing', 'fb'), 'fb');
  assert.equal(st.has('existing'), true);
  assert.equal(st.has('missing'), false);

  assert.equal(st.set('k', 'v'), true);
  assert.equal(backing.getItem('k'), 'v');
  assert.equal(st.setJson('obj', { a: 2 }), true);
  assert.deepEqual(st.getJson('obj', null), { a: 2 });
  assert.deepEqual(st.getJson('obj', { fallback: true }, (v) => v.a === 9), { fallback: true });
  assert.deepEqual(st.getJson('bad', { ok: false }), { ok: false });

  assert.equal(st.remove('k'), true);
  assert.equal(st.has('k'), false);
  assert.equal(backing.getItem('k'), null);
});

test('createStorage: degrades to in-memory Map on SecurityError', () => {
  const secErr = Object.assign(new Error('denied'), { name: 'SecurityError' });
  const backing = createMockStorage({}, {
    throwOnGet: secErr,
    throwOnSet: secErr,
    throwOnRemove: secErr
  });
  const st = createStorage(backing);

  assert.equal(st.get('a', 'fb'), 'fb');
  assert.equal(st.has('a'), false);
  assert.equal(st.set('a', 'hello'), false);
  assert.equal(st.get('a'), 'hello');
  assert.equal(st.has('a'), true);

  assert.equal(st.setJson('cfg', { x: 1 }), false);
  assert.deepEqual(st.getJson('cfg', null), { x: 1 });

  assert.equal(st.remove('a'), false);
  assert.equal(st.has('a'), false);
  assert.equal(st.get('a', 'gone'), 'gone');
});

test('createStorage: degrades failed writes on QuotaExceededError while keeping readable keys', () => {
  const quotaErr = Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
  const backing = createMockStorage({ oldKey: 'persisted', target: 'old' }, {
    throwOnSet: quotaErr
  });
  const st = createStorage(backing);

  assert.equal(st.set('target', 'newInMem'), false);
  assert.equal(st.get('target'), 'newInMem');
  assert.equal(st.get('oldKey'), 'persisted');
  assert.equal(backing.getItem('target'), 'old');
});

test('createGmStorage: unavailable GM API degrades to memory without touching localStorage', () => {
  const gm = createGmStorage(null);
  assert.equal(gm.available, false);
  assert.equal(gm.getJson('cred', null), null);
  assert.equal(gm.setJson('cred', { user: 'u', pass: 'p' }), false);
  assert.deepEqual(gm.getJson('cred', null), { user: 'u', pass: 'p' });
  assert.equal(gm.remove('cred'), false);
  assert.equal(gm.getJson('cred', null), null);

  const partial = createGmStorage({ getValue: () => undefined });
  assert.equal(partial.available, false);
});

test('createGmStorage: available GM API reads, writes, removes and isolates errors', () => {
  const api = createMockGmApi();
  const gm = createGmStorage(api);

  assert.equal(gm.available, true);
  assert.equal(gm.setJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, { base: 'https://dav.example.com' }), true);
  assert.deepEqual(gm.getJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, null), { base: 'https://dav.example.com' });
  assert.equal(typeof api.dump()[GM_STORAGE_KEYS.WEBDAV_CONFIG], 'string');

  assert.equal(gm.remove(GM_STORAGE_KEYS.WEBDAV_CONFIG), true);
  assert.equal(gm.getJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, null), null);

  const failingApi = createMockGmApi({}, { throwOnSet: new Error('gm write failed') });
  const failingGm = createGmStorage(failingApi);
  assert.equal(failingGm.available, true);
  assert.equal(failingGm.setJson('k', { a: 1 }), false);
  assert.deepEqual(failingGm.getJson('k', null), { a: 1 });
});

test('createRouter: deduplicates same URL replaceState, isolates errors, handles popstate/hashchange', async () => {
  const env = createMockHistoryEnv('https://x.com/home');
  const origPush = env.history.pushState;
  const origReplace = env.history.replaceState;
  const r = createRouter(env.pageWindow, env.win);

  const events = [];
  const throwingEvents = [];

  const unsubThrow = r.onChange((next, prev) => {
    throwingEvents.push([next, prev]);
    throw new Error('boom inside listener');
  });
  const unsubOk = r.onChange((next, prev) => {
    events.push([next, prev]);
  });

  r.start();
  assert.equal(r.getHref(), 'https://x.com/home');

  env.history.replaceState({}, '', 'https://x.com/home');
  await flushMicrotasks();
  assert.equal(events.length, 0);

  const ret = env.history.pushState({}, '', '/explore');
  assert.equal(ret, 'pushed');
  assert.equal(events.length, 0, 'notifications must be async via queueMicrotask');
  await flushMicrotasks();
  assert.equal(throwingEvents.length, 1);
  assert.deepEqual(events, [['https://x.com/explore', 'https://x.com/home']]);

  env.history.pushState({}, '', '/explore');
  await flushMicrotasks();
  assert.equal(events.length, 1);

  env.setHref('https://x.com/notifications');
  env.win.dispatchEvent('popstate');
  await flushMicrotasks();
  assert.deepEqual(events[1], ['https://x.com/notifications', 'https://x.com/explore']);

  env.setHref('https://x.com/notifications#mentions');
  env.win.dispatchEvent('hashchange');
  await flushMicrotasks();
  assert.deepEqual(events[2], ['https://x.com/notifications#mentions', 'https://x.com/notifications']);

  unsubThrow();
  unsubOk();
  env.history.pushState({}, '', '/settings');
  await flushMicrotasks();
  assert.equal(events.length, 3);

  r.destroy();
  assert.equal(env.history.pushState, origPush);
  assert.equal(env.history.replaceState, origReplace);
  assert.equal(env.listenerCount('popstate'), 0);
  assert.equal(env.listenerCount('hashchange'), 0);
});

test('detectIsZh: checks html[lang], navigator.language, and navigator.languages in priority order', () => {
  assert.equal(detectIsZh({ language: 'en-US' }, { documentElement: { lang: 'zh-CN' } }), true);
  assert.equal(detectIsZh({ language: 'en-US' }, { documentElement: { lang: 'zh-Hant' } }), true);
  assert.equal(detectIsZh({ language: 'zh-CN' }, { documentElement: { lang: 'en' } }), false);
  assert.equal(detectIsZh({ language: 'zh-TW' }, { documentElement: { lang: '' } }), true);
  assert.equal(detectIsZh({ language: '', languages: ['zh-HK', 'en'] }, null), true);
  assert.equal(detectIsZh({ language: 'ja-JP', languages: ['ja-JP', 'en-US'] }, null), false);
  assert.equal(detectIsZh(null, null), false);
});

test('i18n lang override: normalizeLang, getLang, setLang, syncLangCache, isZh & L', () => {
  assert.equal(normalizeLang('zh'), 'zh');
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang('auto'), 'auto');
  assert.equal(normalizeLang('ZH'), 'auto');
  assert.equal(normalizeLang('ja'), 'auto');
  assert.equal(normalizeLang(null), 'auto');
  assert.equal(normalizeLang(undefined), 'auto');

  const zhDoc = { documentElement: { lang: 'zh-CN' } };
  const enDoc = { documentElement: { lang: 'en' } };
  const zhNav = { language: 'zh-CN' };
  const enNav = { language: 'en-US' };

  const store = createStorage(createMockStorage({
    [STORAGE_KEYS.UI_STATE]: JSON.stringify({ activeTab: 'media' })
  }));

  try {
    // 未设置 lang 时为 auto，不写盘且跟随页面语言
    assert.equal(getLang(store), 'auto');
    assert.equal(syncLangCache(store), 'auto');
    assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'media' });
    assert.equal(isZh(enNav, zhDoc), true);
    assert.equal(isZh(zhNav, enDoc), false);

    // 强制英文：覆盖页面中文检测并保留 activeTab
    assert.equal(setLang('en', store), 'en');
    assert.equal(getLang(store), 'en');
    assert.equal(getLang(), 'en');
    assert.equal(isZh(zhNav, zhDoc), false);
    assert.equal(L('中文', 'English'), 'English');
    assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'media', lang: 'en' });

    // 强制中文：覆盖页面英文检测并保留 activeTab
    assert.equal(setLang('zh', store), 'zh');
    assert.equal(getLang(store), 'zh');
    assert.equal(isZh(enNav, enDoc), true);
    assert.equal(L('中文', 'English'), '中文');
    assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'media', lang: 'zh' });

    // 切回 auto：同样持久化 'auto' 且恢复跟随 detectIsZh
    assert.equal(setLang('auto', store), 'auto');
    assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'media', lang: 'auto' });
    assert.equal(isZh(enNav, zhDoc), true);
    assert.equal(isZh(zhNav, enDoc), false);
  } finally {
    syncLangCache();
  }
});

test('constants, brand mark, icons, style injection & meta banner contract', () => {
  // Z_INDEX monotonic layering aligned with DESIGN.md
  assert.equal(Z_INDEX.FLOAT, 2147483600);
  assert.equal(Z_INDEX.SM_HOVER_PREVIEW, 2147483635);
  assert.equal(Z_INDEX.VIEWER_BAR, 2147483640);
  assert.equal(Z_INDEX.MODAL, 2147483645);
  assert.equal(Z_INDEX.TOAST, 2147483646);
  assert.ok(Z_INDEX.FLOAT < Z_INDEX.SM_HOVER_PREVIEW);
  assert.ok(Z_INDEX.SM_HOVER_PREVIEW < Z_INDEX.VIEWER_BAR);
  assert.ok(Z_INDEX.VIEWER_BAR < Z_INDEX.MODAL);
  assert.ok(Z_INDEX.MODAL < Z_INDEX.TOAST);
  assert.ok(Object.isFrozen(Z_INDEX));

  // Storage keys all use clean xtb_* namespace
  assert.ok(Object.isFrozen(STORAGE_KEYS));
  assert.ok(Object.isFrozen(GM_STORAGE_KEYS));
  for (const val of Object.values(STORAGE_KEYS)) {
    assert.ok(val.startsWith('xtb_'), `expected xtb_ prefix: ${val}`);
  }
  assert.equal(GM_STORAGE_KEYS.WEBDAV_CONFIG, 'xtb_webdav_v1');

  // Brand mark & icons
  assert.ok(BRAND_MARK_SVG.includes('class="xtb-mark"'));
  assert.ok(BRAND_MARK_SVG.includes('class="xtb-mark__dot"'));
  assert.ok(Object.isFrozen(ICONS));
  for (const k of [
    'minimal', 'media', 'viewer', 'block', 'close', 'scrollTop',
    'zoomOut', 'zoomIn', 'rotLeft', 'rotRight', 'reset', 'trash', 'quickBlock'
  ]) {
    assert.ok(typeof ICONS[k] === 'string' && ICONS[k].startsWith('<svg '), `missing icon ${k}`);
  }

  const doc = createMiniDom();
  const markOff = createBrandMark(false, doc);
  assert.equal(markOff.getAttribute('class'), 'xtb-mark');
  const markOn = createBrandMark(true, doc);
  assert.equal(markOn.getAttribute('class'), 'xtb-mark xtb-mark--on');

  const navIcon = createSvgEl(ICONS.minimal, 'xtb-sidenav__icon', doc);
  assert.equal(navIcon.getAttribute('class'), 'xtb-sidenav__icon');

  // ensureHideStyles & injectStyle
  const hideStyle = ensureHideStyles(doc);
  assert.equal(hideStyle.id, 'xtb-hide-css');
  assert.ok(hideStyle.textContent.includes('.xtb-hide-filter, .xtb-hide-ad'));
  assert.ok(hideStyle.textContent.includes('.xtb-hide-topic'));
  assert.equal(doc.getElementById('xtb-hide-css'), hideStyle);
  injectStyle('xtb-test', '.a{}', doc);
  assert.equal(doc.getElementById('xtb-test').textContent, '.a{}');

  // patchPageMethod, isTopFrame, resolveTweetContainer
  const target = { fn(x) { return x + 1; } };
  const orig = target.fn;
  const restore = patchPageMethod(target, 'fn', (o) => function (x) { return o.call(this, x) * 10; });
  assert.equal(target.fn(2), 30);
  restore();
  assert.equal(target.fn, orig);

  const selfWin = {};
  selfWin.top = selfWin;
  selfWin.self = selfWin;
  assert.equal(isTopFrame(selfWin), true);
  assert.equal(isTopFrame({ top: {}, self: {} }), false);
  assert.equal(isTopFrame({ get top() { throw new Error('cross-origin'); }, self: {} }), false);

  const li = { tag: 'li' };
  const liChild = { tag: 'div', parentElement: li };
  assert.equal(resolveTweetContainer({ parentElement: liChild, closest: (s) => (s === 'li' ? li : null) }), liChild);
  const cell = { tag: 'cell' };
  assert.equal(resolveTweetContainer({ closest: (s) => (s === '[data-testid="cellInnerDiv"]' ? cell : null) }), cell);

  // UserScript banner contract
  const banner = buildUserScriptBanner('1.0.0');
  assert.ok(banner.startsWith('// ==UserScript==\n'));
  assert.ok(banner.endsWith('// ==/UserScript=='));
  assert.ok(/@name\s+Xtoolbox\b/.test(banner));
  assert.ok(/@name:zh-CN\s+Xtoolbox · X 阅读与效率工具箱/.test(banner));
  assert.ok(/@namespace\s+https:\/\/github\.com\/kk-cao\/Xtoolbox/.test(banner));
  assert.ok(/@version\s+1\.0\.0/.test(banner));
  assert.ok(/@author\s+kk-cao\b/.test(banner));
  assert.ok(/@license\s+MIT\b/.test(banner));
  assert.ok(/@match\s+https:\/\/x\.com\/\*/.test(banner));
  assert.ok(/@match\s+https:\/\/twitter\.com\/\*/.test(banner));
  assert.ok(/@run-at\s+document-start/.test(banner));
  assert.ok(/@noframes/.test(banner));
  assert.ok(/@connect\s+\*/.test(banner));
  assert.ok(/@grant\s+GM_xmlhttpRequest/.test(banner));
  assert.ok(/@grant\s+GM_getValue/.test(banner));
  assert.ok(/@grant\s+GM_setValue/.test(banner));
  assert.ok(/@grant\s+GM_deleteValue/.test(banner));
  assert.ok(/@grant\s+unsafeWindow/.test(banner));
  assert.ok(/^\/\/ @homepageURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox$/m.test(banner));
  assert.ok(/^\/\/ @supportURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/issues$/m.test(banner));
  assert.ok(
    /^\/\/ @downloadURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/releases\/latest\/download\/xtoolbox\.user\.js$/m.test(
      banner
    )
  );
  assert.ok(
    /^\/\/ @updateURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/releases\/latest\/download\/xtoolbox\.meta\.js$/m.test(
      banner
    )
  );
  assert.ok(!/piliplan|greasyfork|轻净|x-neat/i.test(banner));
});

test('DESIGN.md 4.4 form builders produce exact DOM structure, aria attributes & state updates', () => {
  const doc = createMiniDom();
  const root = doc.body;

  // buildSection
  const sec = buildSection(root, '常规设置');
  assert.equal(sec.className, 'xtb-section');
  assert.equal(sec.children[0].className, 'xtb-section__title');
  assert.equal(sec.children[0].textContent, '常规设置');

  // buildSwitch & buildSwitchRow
  const swEvents = [];
  const swRow = buildSwitchRow(sec, {
    label: '隐藏侧栏',
    hint: '仅保留主时间线',
    checked: true,
    onChange: (v) => swEvents.push(v)
  });
  assert.equal(swRow.el.className, 'xtb-row');
  assert.equal(swRow.input.getAttribute('role'), 'switch');
  assert.equal(swRow.input.getAttribute('aria-label'), '隐藏侧栏');
  assert.equal(swRow.input.checked, true);
  swRow.input.checked = false;
  swRow.input.dispatch('change');
  assert.deepEqual(swEvents, [false]);
  swRow.setChecked(true);
  assert.equal(swRow.input.checked, true);

  const smSw = buildSwitch({ checked: false, ariaLabel: '小开关', small: true, doc });
  assert.equal(smSw.el.className, 'xtb-switch xtb-switch--sm');

  // buildSegmented & buildSegmentedRow
  const segEvents = [];
  const segRow = buildSegmentedRow(sec, {
    label: '对齐方式',
    value: 'center',
    options: [
      { label: '居中', value: 'center' },
      { label: '居左', value: 'left' }
    ],
    onChange: (v) => segEvents.push(v)
  });
  assert.equal(segRow.el.className, 'xtb-row');
  const segEl = segRow.el.children[1];
  assert.equal(segEl.className, 'xtb-seg');
  assert.equal(segEl.getAttribute('role'), 'radiogroup');
  assert.equal(segEl.children[0].getAttribute('aria-checked'), 'true');
  assert.equal(segEl.children[1].getAttribute('aria-checked'), 'false');
  segEl.children[1].dispatch('click');
  assert.deepEqual(segEvents, ['left']);
  assert.equal(segEl.children[0].getAttribute('aria-checked'), 'false');
  assert.equal(segEl.children[1].getAttribute('aria-checked'), 'true');
  segRow.setValue('center');
  assert.equal(segEl.children[0].getAttribute('aria-checked'), 'true');

  const blockSeg = buildSegmented(sec, {
    ariaLabel: '筛选',
    value: 'all',
    block: true,
    options: [{ label: '全部', value: 'all' }]
  });
  assert.equal(blockSeg.el.className, 'xtb-seg xtb-seg--block');

  // buildSliderRow
  const sliderInputs = [];
  const sliderChanges = [];
  const sl = buildSliderRow(sec, {
    label: '栏宽',
    min: 600,
    max: 1000,
    step: 20,
    value: 700,
    formatValue: (v) => `${v}px`,
    onInput: (v) => sliderInputs.push(v),
    onChange: (v) => sliderChanges.push(v)
  });
  assert.equal(sl.el.className, 'xtb-slider');
  const head = sl.el.children[0];
  assert.equal(head.className, 'xtb-slider__head');
  assert.equal(head.children[1].className, 'xtb-slider__value');
  assert.equal(head.children[1].textContent, '700px');
  assert.equal(sl.input.className, 'xtb-range');
  assert.equal(sl.input.style.getPropertyValue('--xtb-fill'), '25%');

  sl.input.value = '800';
  sl.input.dispatch('input');
  assert.equal(head.children[1].textContent, '800px');
  assert.equal(sl.input.style.getPropertyValue('--xtb-fill'), '50%');
  assert.deepEqual(sliderInputs, [800]);

  sl.input.value = '900';
  sl.input.dispatch('change');
  assert.equal(sl.input.style.getPropertyValue('--xtb-fill'), '75%');
  assert.deepEqual(sliderChanges, [900]);

  sl.setValue(1000);
  assert.equal(sl.input.style.getPropertyValue('--xtb-fill'), '100%');
  assert.equal(head.children[1].textContent, '1000px');
});

test('tokens.css.js: balanced braces, no transition:all, includes xtb-qb-btn', () => {
  let depth = 0;
  for (const ch of XTB_CSS) {
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      assert.ok(depth >= 0, 'unmatched closing brace in XTB_CSS');
    }
  }
  assert.equal(depth, 0, 'unclosed brace in XTB_CSS');
  assert.ok(!/transition\s*:\s*all\b/i.test(XTB_CSS), 'transition: all is forbidden');
  assert.ok(XTB_CSS.includes('.xtb-qb-btn'));
  assert.ok(XTB_CSS.includes('--xtb-z-modal:2147483645'));
});

test('el() and createScope() primitives cover props, children, events, timers & dispose', async () => {
  const doc = createMiniDom();
  let clicks = 0;
  const child = el('span', { $doc: doc, class: 'c', text: 'hi' });
  const box = el(
    'div',
    {
      $doc: doc.body,
      id: 'demo',
      class: 'wrap',
      style: { color: 'red', '--xtb-x': '10px' },
      role: 'region',
      'data-k': '1',
      attrs: { 'aria-label': 'demo-box', hidden: false },
      hidden: true,
      onClick: () => { clicks += 1; }
    },
    null,
    undefined,
    false,
    [child, el('em', { $doc: doc, html: '<svg></svg>' })]
  );
  assert.equal(box.id, 'demo');
  assert.equal(box.className, 'wrap');
  assert.equal(box.hidden, true);
  assert.equal(box.style.color, 'red');
  assert.equal(box.style.getPropertyValue('--xtb-x'), '10px');
  assert.equal(box.getAttribute('role'), 'region');
  assert.equal(box.getAttribute('data-k'), '1');
  assert.equal(box.getAttribute('aria-label'), 'demo-box');
  assert.equal(box.getAttribute('hidden'), null);
  assert.equal(box.children.length, 2);
  assert.equal(box.children[0].textContent, 'hi');
  assert.equal(box.children[1].innerHTML, '<svg></svg>');
  box.dispatch('click');
  assert.equal(clicks, 1);

  const scope = createScope();
  let scopedClicks = 0;
  let cleaned = 0;
  let timerFired = 0;
  let rafFired = 0;
  const offClick = scope.on(box, 'click', () => { scopedClicks += 1; });
  box.dispatch('click');
  assert.equal(scopedClicks, 1);
  offClick();
  box.dispatch('click');
  assert.equal(scopedClicks, 1);

  scope.on(box, 'click', () => { scopedClicks += 10; });
  scope.timer(() => { timerFired += 1; }, 40);
  scope.raf(() => { rafFired += 1; });
  scope.add(() => { cleaned += 1; });
  scope.add(() => { throw new Error('isolated'); });
  scope.dispose();
  scope.dispose();

  box.dispatch('click');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(scopedClicks, 1);
  assert.equal(cleaned, 1);
  assert.equal(timerFired, 0);
  assert.equal(rafFired, 0);
});
