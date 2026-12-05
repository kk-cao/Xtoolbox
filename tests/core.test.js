import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Z_INDEX,
  STORAGE_KEYS,
  GM_STORAGE_KEYS,
  ICONS,
  isTopFrame,
  patchPageMethod,
  resolveTweetContainer,
  createStorage,
  createGmStorage,
  detectIsZh
} from '../src/core/shared.js';
import { createRouter } from '../src/core/router.js';
import { buildUserScriptBanner } from '../src/meta.js';
import {
  createMockStorage,
  createMockGmApi,
  createMockHistoryEnv
} from './helpers/mem-env.js';

const flushMicrotasks = () => new Promise((resolve) => queueMicrotask(resolve));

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

  // Incomplete API (missing setValue) must also report available === false
  const partial = createGmStorage({ getValue: () => undefined });
  assert.equal(partial.available, false);
});

test('createGmStorage: available GM API reads, writes, removes and isolates errors', () => {
  const api = createMockGmApi();
  const gm = createGmStorage(api);

  assert.equal(gm.available, true);
  assert.equal(gm.setJson(GM_STORAGE_KEYS.XB_WEBDAV, { base: 'https://dav.example.com' }), true);
  assert.deepEqual(gm.getJson(GM_STORAGE_KEYS.XB_WEBDAV, null), { base: 'https://dav.example.com' });
  assert.equal(typeof api.dump()[GM_STORAGE_KEYS.XB_WEBDAV], 'string');

  assert.equal(gm.remove(GM_STORAGE_KEYS.XB_WEBDAV), true);
  assert.equal(gm.getJson(GM_STORAGE_KEYS.XB_WEBDAV, null), null);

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

  // Same URL replaceState must be deduplicated
  env.history.replaceState({}, '', 'https://x.com/home');
  await flushMicrotasks();
  assert.equal(events.length, 0);

  // pushState returns original value even if a listener throws, and other listeners still run
  const ret = env.history.pushState({}, '', '/explore');
  assert.equal(ret, 'pushed');
  assert.equal(events.length, 0, 'notifications must be async via queueMicrotask');
  await flushMicrotasks();
  assert.equal(throwingEvents.length, 1);
  assert.deepEqual(events, [['https://x.com/explore', 'https://x.com/home']]);

  // Same URL pushState deduplicated
  env.history.pushState({}, '', '/explore');
  await flushMicrotasks();
  assert.equal(events.length, 1);

  // popstate triggers when href changes
  env.setHref('https://x.com/notifications');
  env.win.dispatchEvent('popstate');
  await flushMicrotasks();
  assert.deepEqual(events[1], ['https://x.com/notifications', 'https://x.com/explore']);

  // hashchange triggers when href changes
  env.setHref('https://x.com/notifications#mentions');
  env.win.dispatchEvent('hashchange');
  await flushMicrotasks();
  assert.deepEqual(events[2], ['https://x.com/notifications#mentions', 'https://x.com/notifications']);

  // Unsubscribe stops future callbacks
  unsubThrow();
  unsubOk();
  env.history.pushState({}, '', '/settings');
  await flushMicrotasks();
  assert.equal(events.length, 3);

  // destroy restores history methods and removes listeners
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

test('patchPageMethod, isTopFrame, resolveTweetContainer, constants & meta banner', () => {
  // patchPageMethod & restore
  const target = { fn(x) { return x + 1; } };
  const orig = target.fn;
  const restore = patchPageMethod(target, 'fn', (o) => function (x) { return o.call(this, x) * 10; });
  assert.equal(target.fn(2), 30);
  restore();
  assert.equal(target.fn, orig);
  assert.equal(target.fn(2), 3);

  // isTopFrame
  const selfWin = {};
  selfWin.top = selfWin;
  selfWin.self = selfWin;
  assert.equal(isTopFrame(selfWin), true);
  assert.equal(isTopFrame({ top: {}, self: {} }), false);
  assert.equal(isTopFrame({ get top() { throw new Error('cross-origin'); }, self: {} }), false);

  // resolveTweetContainer
  const li = { tag: 'li' };
  const liChild = { tag: 'div', parentElement: li };
  const articleInLi = {
    parentElement: liChild,
    closest(sel) { return sel === 'li' ? li : null; }
  };
  assert.equal(resolveTweetContainer(articleInLi), liChild);

  const cell = { tag: 'cell' };
  const articleInCell = {
    closest(sel) { return sel === '[data-testid="cellInnerDiv"]' ? cell : null; }
  };
  assert.equal(resolveTweetContainer(articleInCell), cell);

  // Z_INDEX monotonic layering & frozen constants
  assert.ok(Z_INDEX.MN_FIXED_NAV < Z_INDEX.VW_ACTIVE_MEDIA);
  assert.ok(Z_INDEX.VW_ACTIVE_MEDIA < Z_INDEX.VW_MODAL_SIDEBAR);
  assert.ok(Z_INDEX.VW_MODAL_SIDEBAR < Z_INDEX.VW_MODAL_CONTROLS);
  assert.ok(Z_INDEX.VW_MODAL_CONTROLS < Z_INDEX.SM_HOVER_PREVIEW);
  assert.ok(Z_INDEX.SM_HOVER_PREVIEW < Z_INDEX.VW_TOOLBAR);
  assert.ok(Z_INDEX.VW_TOOLBAR < Z_INDEX.HUB_ROOT);
  assert.ok(Object.isFrozen(STORAGE_KEYS));
  assert.ok(Object.isFrozen(ICONS));

  // UserScript banner contract
  const banner = buildUserScriptBanner('4.6.0-beta.2');
  assert.ok(banner.startsWith('// ==UserScript==\n'));
  assert.ok(banner.endsWith('// ==/UserScript=='));
  assert.ok(banner.includes('@match        https://x.com/*'));
  assert.ok(banner.includes('@match        https://twitter.com/*'));
  assert.ok(banner.includes('@run-at       document-start'));
  assert.ok(banner.includes('@noframes'));
  assert.ok(banner.includes('@grant        GM_xmlhttpRequest'));
  assert.ok(banner.includes('@grant        GM_getValue'));
  assert.ok(banner.includes('@grant        GM_setValue'));
  assert.ok(banner.includes('@grant        GM_deleteValue'));
  assert.ok(banner.includes('@grant        unsafeWindow'));
  assert.ok(!banner.includes('560078'));
  assert.ok(!banner.includes('@downloadURL'));
  assert.ok(!banner.includes('@updateURL'));
});
