import test from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS, createStorage } from '../src/core/shared.js';
import { createMockStorage } from './helpers/mem-env.js';
import {
  normalizeLocationKey,
  isoToFlagEmoji,
  emojiToTwemojiUrl,
  resolveLocationMeta,
  formatLocationTooltip
} from '../src/modules/location/countries.js';
import {
  loadLocationSettings,
  extractAboutQueryId,
  parseAboutResponse,
  resolveAuthorTarget,
  createLocationModule
} from '../src/modules/location/index.js';
import { collectTweetTexts } from '../src/modules/xblock/rules.js';

function createNode(doc, tag, attrs = {}, children = []) {
  const map = new Map(Object.entries(attrs));
  const listeners = new Map();
  const node = {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    ownerDocument: doc,
    parentElement: null,
    parentNode: null,
    children: [],
    childNodes: [],
    isConnected: true,
    hidden: false,
    disabled: false,
    checked: false,
    value: '',
    type: '',
    title: '',
    _text: '',
    style: { setProperty(k, v) { this[k] = v; } },
    classList: {
      add(c) {
        const s = new Set((map.get('class') || '').split(/\s+/).filter(Boolean));
        s.add(c); map.set('class', [...s].join(' '));
      },
      remove(c) {
        const s = new Set((map.get('class') || '').split(/\s+/).filter(Boolean));
        s.delete(c); map.set('class', [...s].join(' '));
      },
      contains(c) { return (map.get('class') || '').split(/\s+/).includes(c); }
    },
    get className() { return map.get('class') || ''; },
    set className(v) { map.set('class', String(v || '')); },
    get textContent() {
      if (!this.childNodes.length) return this._text;
      return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
    },
    set textContent(v) {
      this.children = []; this.childNodes = []; this._text = String(v ?? '');
    },
    getAttribute(k) { return map.has(k) ? map.get(k) : null; },
    setAttribute(k, v) { map.set(k, String(v)); },
    hasAttribute(k) { return map.has(k); },
    removeAttribute(k) { map.delete(k); },
    appendChild(child) {
      if (child.parentElement) child.remove?.();
      child.parentElement = this;
      child.parentNode = this;
      this.childNodes.push(child);
      if (child.nodeType === 1) this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.remove?.();
      child.parentElement = this;
      child.parentNode = this;
      const ci = this.children.indexOf(ref);
      const ni = this.childNodes.indexOf(ref);
      if (ci >= 0) this.children.splice(ci, 0, child); else this.children.push(child);
      if (ni >= 0) this.childNodes.splice(ni, 0, child); else this.childNodes.push(child);
      return child;
    },
    insertAdjacentElement(pos, child) {
      if (pos === 'afterend' && this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        const next = idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
        this.parentElement.insertBefore(child, next);
      }
      return child;
    },
    remove() {
      if (!this.parentElement) return;
      const p = this.parentElement;
      p.children = p.children.filter((c) => c !== this);
      p.childNodes = p.childNodes.filter((c) => c !== this);
      this.parentElement = null;
      this.parentNode = null;
    },
    replaceWith(next) {
      if (!this.parentElement) return;
      this.parentElement.insertBefore(next, this);
      this.remove();
    },
    contains(other) {
      for (let c = other; c; c = c.parentElement) if (c === this) return true;
      return false;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (list) listeners.set(type, list.filter((f) => f !== fn));
    },
    click() {
      for (const fn of listeners.get('click') || []) fn({ preventDefault() {}, stopPropagation() {} });
    },
    matches(sel) {
      return sel.split(',').map((s) => s.trim()).some((part) => {
        if (part === 'article') return this.tagName === 'ARTICLE';
        if (part === 'main' || part === 'main[role="main"]') return this.tagName === 'MAIN';
        if (part === 'span') return this.tagName === 'SPAN';
        if (part === 'span[dir="ltr"]') return this.tagName === 'SPAN' && this.getAttribute('dir') === 'ltr';
        if (part === 'div[dir="auto"][lang]') return this.tagName === 'DIV' && this.getAttribute('dir') === 'auto' && this.hasAttribute('lang');
        if (part === '[role="group"]') return this.getAttribute('role') === 'group';
        if (part === 'a[href^="/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').startsWith('/');
        if (part === 'a[href*="/status/"]') return this.tagName === 'A' && (this.getAttribute('href') || '').includes('/status/');
        if (part === '[data-testid="User-Name"]') return this.getAttribute('data-testid') === 'User-Name';
        if (part === '[data-testid="tweetText"]') return this.getAttribute('data-testid') === 'tweetText';
        if (part === '[data-anchor-to-hovered-child]') return this.hasAttribute('data-anchor-to-hovered-child');
        if (part === '[id$="-author"]') return (this.getAttribute('id') || '').endsWith('-author');
        if (part.startsWith('.')) return this.classList.contains(part.slice(1));
        return false;
      });
    },
    closest(sel) {
      for (let c = this; c; c = c.parentElement) if (c.matches?.(sel)) return c;
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (c.matches?.(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  };
  for (const c of children) {
    if (typeof c === 'string') {
      node.childNodes.push({ nodeType: 3, nodeValue: c, parentElement: node });
    } else {
      node.appendChild(c);
    }
  }
  return node;
}

function createFakeDoc(cookie = 'ct0=test_csrf_token; auth_token=x') {
  const doc = {
    cookie,
    hidden: false,
    documentElement: { lang: 'zh-CN' },
    createElement(tag) { return createNode(doc, tag); },
    createTextNode(txt) { return { nodeType: 3, nodeValue: String(txt) }; },
    addEventListener() {},
    removeEventListener() {},
    querySelector(sel) { return doc.body.querySelector(sel); },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); }
  };
  doc.body = createNode(doc, 'body');
  return doc;
}

test('1. countries: ISO resolution, diacritics/aliases, regions, Twemoji URL & tooltip', () => {
  assert.equal(normalizeLocationKey('  Türkiye  '), 'turkiye');
  assert.equal(normalizeLocationKey('Côte d’Ivoire'), "cote d'ivoire");
  assert.equal(isoToFlagEmoji('US'), '🇺🇸');
  assert.equal(emojiToTwemojiUrl('🇺🇸'), 'https://abs-0.twimg.com/emoji/v2/svg/1f1fa-1f1f8.svg');

  const usZh = resolveLocationMeta('United States', true);
  assert.equal(usZh.code, 'US');
  assert.equal(usZh.emoji, '🇺🇸');
  assert.equal(usZh.iconUrl, 'https://abs-0.twimg.com/emoji/v2/svg/1f1fa-1f1f8.svg');
  assert.equal(usZh.label, '美国');

  const usEn = resolveLocationMeta('United States', false);
  assert.equal(usEn.label, 'US');

  assert.equal(resolveLocationMeta('Türkiye', true).code, 'TR');
  assert.equal(resolveLocationMeta('Myanmar (Burma)', true).code, 'MM');
  assert.equal(resolveLocationMeta('Hong Kong', true).code, 'HK');
  assert.equal(resolveLocationMeta('East Asia & Pacific', true).label, '东亚与太平洋');
  assert.equal(resolveLocationMeta('Unknown Planet', true).emoji, '🌐');
  assert.equal(resolveLocationMeta('', true), null);

  const tip = formatLocationTooltip({ country: 'United States', source: 'United States App Store', accurate: false }, true);
  assert.ok(tip.includes('美国'));
  assert.ok(tip.includes('United States App Store'));
  assert.ok(tip.includes('VPN'));
});

test('2. API helpers: extractAboutQueryId & parseAboutResponse', () => {
  assert.equal(
    extractAboutQueryId('https://x.com/i/api/graphql/zs_jFPFT78rBpXv9Z3U2YQ/AboutAccountQuery?variables={}'),
    'zs_jFPFT78rBpXv9Z3U2YQ'
  );
  assert.equal(
    extractAboutQueryId('https://api.x.com/graphql/AbCdEfGhIj12345/AboutAccountQuery'),
    'AbCdEfGhIj12345'
  );
  assert.equal(extractAboutQueryId('https://x.com/i/api/graphql/abc/HomeTimeline'), '');

  const ok = parseAboutResponse({
    data: {
      user_result_by_screen_name: {
        result: {
          __typename: 'User',
          core: { screen_name: 'AliceDev' },
          about_profile: {
            account_based_in: 'Japan',
            source: 'Japan App Store',
            location_accurate: false
          }
        }
      }
    }
  }, 'alicedev');
  assert.deepEqual(ok, { found: true, entry: { country: 'Japan', source: 'Japan App Store', accurate: false } });

  // 防止串号
  const mismatch = parseAboutResponse({
    data: { user_result_by_screen_name: { result: { core: { screen_name: 'Bob' }, about_profile: { account_based_in: 'US' } } } }
  }, 'Alice');
  assert.equal(mismatch.found, false);

  const unavail = parseAboutResponse({
    data: { user_result_by_screen_name: { result: { __typename: 'UserUnavailable' } } }
  }, 'Ghost');
  assert.deepEqual(unavail, { found: false, empty: true });
});

test('3. resolveAuthorTarget: new x-web DOM, quoted tweet, post-text mention isolation & classic DOM', () => {
  const doc = createFakeDoc();

  // 新版 x-web 推文：正文里也有一个带 hovercard 的 @mentionedUser，不能误匹配
  const authorHover = createNode(doc, 'div', { 'data-anchor-to-hovered-child': '' }, [
    createNode(doc, 'div', { id: 'r1-author' }, [
      createNode(doc, 'a', { href: '/real_author' }, ['Real Name']),
      createNode(doc, 'span', { dir: 'ltr' }, ['@real_author'])
    ])
  ]);
  const headerRow = createNode(doc, 'div', {}, [authorHover, createNode(doc, 'span', {}, ['2小时'])]);
  const bodyMention = createNode(doc, 'div', { dir: 'auto', lang: 'en' }, [
    createNode(doc, 'div', { 'data-anchor-to-hovered-child': '' }, [
      createNode(doc, 'span', { dir: 'ltr' }, ['@mentioned_other'])
    ])
  ]);
  const quoteHover = createNode(doc, 'div', { 'data-anchor-to-hovered-child': '' }, [
    createNode(doc, 'span', { dir: 'ltr' }, ['@quoted_author'])
  ]);
  const quoteRow = createNode(doc, 'div', {}, [quoteHover, createNode(doc, 'span', {}, ['12月20日'])]);
  const quoteArt = createNode(doc, 'article', {}, [quoteRow]);
  const mainArt = createNode(doc, 'article', {}, [headerRow, bodyMention, quoteArt]);

  const t1 = resolveAuthorTarget(mainArt);
  assert.equal(t1.screenName, 'real_author');
  assert.equal(t1.container, headerRow);
  assert.equal(t1.insertMode, 'after');
  assert.equal(t1.anchor, authorHover);

  const t2 = resolveAuthorTarget(quoteArt);
  assert.equal(t2.screenName, 'quoted_author');
  assert.equal(t2.container, quoteRow);

  // 经典版 DOM
  const legacyUserName = createNode(doc, 'div', { 'data-testid': 'User-Name' }, [
    createNode(doc, 'a', { href: '/classic_user' }, ['Classic']),
    createNode(doc, 'div', {}, [createNode(doc, 'a', { href: '/classic_user/status/999' }, ['1h'])])
  ]);
  const legacyArt = createNode(doc, 'article', {}, [legacyUserName]);
  const t3 = resolveAuthorTarget(legacyArt);
  assert.equal(t3.screenName, 'classic_user');
  assert.equal(t3.container, legacyUserName);
  assert.equal(t3.insertMode, 'before');
});

test('4. Module lifecycle: fetch, badge injection, cache reuse, 429 backoff, xblock isolation & cleanup', async () => {
  const doc = createFakeDoc();
  const main = createNode(doc, 'main');
  doc.body.appendChild(main);

  const makePost = (handle) => {
    const hover = createNode(doc, 'div', { 'data-anchor-to-hovered-child': '' }, [
      createNode(doc, 'div', { id: `${handle}-author` }, [createNode(doc, 'span', { dir: 'ltr' }, [`@${handle}`])])
    ]);
    const row = createNode(doc, 'div', {}, [hover, createNode(doc, 'span', {}, ['1h'])]);
    const text = createNode(doc, 'div', { 'data-testid': 'tweetText' }, ['hello world']);
    return { art: createNode(doc, 'article', {}, [row, text]), row };
  };

  const p1 = makePost('AliceJP');
  const p2 = makePost('RateLimitedUser');
  main.appendChild(p1.art);

  const store = createStorage(createMockStorage());
  let now = 1_700_000_000_000;
  const calls = [];

  const mockFetch = async (url, init) => {
    calls.push({ url, method: init.method, csrf: init.headers['x-csrf-token'] });
    if (url.includes('AliceJP')) {
      return {
        ok: true,
        status: 200,
        headers: { get: (k) => (k === 'x-rate-limit-remaining' ? '48' : null) },
        json: async () => ({
          data: {
            user_result_by_screen_name: {
              result: {
                __typename: 'User',
                core: { screen_name: 'AliceJP' },
                about_profile: { account_based_in: 'Japan', source: 'Japan App Store', location_accurate: false }
              }
            }
          }
        })
      };
    }
    return {
      ok: false,
      status: 429,
      headers: { get: (k) => (k === 'x-rate-limit-reset' ? String(Math.floor((now + 120_000) / 1000)) : '0') },
      json: async () => ({})
    };
  };

  const mod = createLocationModule({ storage: store, doc, fetch: mockFetch, now: () => now, router: { onChange: () => () => {} } });
  assert.equal(mod.id, 'location');
  assert.equal(mod.isEnabled(), true);
  assert.deepEqual(loadLocationSettings(null), { displayMode: 'full', showVpnWarn: true, showInQuotes: true });

  mod.init({ showToast() {} });
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].csrf, 'test_csrf_token');
  const badge = p1.row.querySelector('.xtb-loc-badge');
  assert.ok(badge, '应注入作者归属地徽章');
  assert.ok(badge.textContent.includes('日本'));
  assert.ok(badge.classList.contains('xtb-loc-badge--warn'), 'location_accurate=false 应带警告样式');

  // xblock 提取文本必须忽略 .xtb-loc-badge
  const legacyWithBadge = createNode(doc, 'article', {}, [
    createNode(doc, 'div', { 'data-testid': 'User-Name' }, [
      createNode(doc, 'a', { href: '/AliceJP' }, ['Alice']),
      badge
    ])
  ]);
  assert.equal(collectTweetTexts(legacyWithBadge).nameText.includes('日本'), false);

  // 同一用户新推文命中本地缓存，不再请求接口
  const p1Dup = makePost('alicejp');
  main.appendChild(p1Dup.art);
  mod.tick();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls.length, 1, '已缓存账号不应重复请求');
  assert.ok(p1Dup.row.querySelector('.xtb-loc-badge'));

  // 触发 429 限流并持久化退避时间
  now += 500;
  main.appendChild(p2.art);
  mod.tick();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(calls.length, 2);
  mod.destroy();

  const savedCache = store.getJson(STORAGE_KEYS.LOCATION_CACHE, null);
  assert.ok(savedCache?.entries?.alicejp?.c === 'Japan', 'destroy 应持久化缓存');
  assert.ok(savedCache.backoffUntil > now, '429 后应持久化冷却截止时间');
  assert.equal(doc.querySelectorAll('.xtb-loc-badge').length, 0, 'destroy 应清除所有注入徽章');

  // 多标签页写盘前合并：保留另一标签页写入的条目与更长的退避截止时间
  const multiStore = createStorage(createMockStorage());
  multiStore.setJson(STORAGE_KEYS.LOCATION_CACHE, {
    v: 1, queryId: 'zs_jFPFT78rBpXv9Z3U2YQ', backoffUntil: now + 300_000,
    entries: { tab_a_user: { c: 'Germany', s: '', a: true, t: now } }
  });
  const modB = createLocationModule({ storage: multiStore, doc, fetch: null, now: () => now, router: { onChange: () => () => {} } });
  // 模拟 Tab A 在 modB 初始化后又写入新条目
  multiStore.setJson(STORAGE_KEYS.LOCATION_CACHE, {
    v: 1, queryId: 'zs_jFPFT78rBpXv9Z3U2YQ', backoffUntil: now + 600_000,
    entries: {
      tab_a_user: { c: 'Germany', s: '', a: true, t: now },
      tab_a_new: { c: 'France', s: '', a: true, t: now }
    }
  });
  modB.destroy();
  const mergedDisk = multiStore.getJson(STORAGE_KEYS.LOCATION_CACHE, null);
  assert.equal(mergedDisk.entries.tab_a_new?.c, 'France', '多 Tab 写盘不可覆盖另一 Tab 新条目');
  assert.equal(mergedDisk.backoffUntil, now + 600_000, '多 Tab 写盘应保留更长的退避截止时间');
});

test('5. buildPane: preserves pane head, switches mode & clears cache', () => {
  const doc = createFakeDoc();
  const store = createStorage(createMockStorage());
  store.setJson(STORAGE_KEYS.LOCATION_CACHE, {
    v: 1, queryId: 'zs_jFPFT78rBpXv9Z3U2YQ', backoffUntil: 0,
    entries: { alice: { c: 'United States', s: '', a: true, t: Date.now() } }
  });
  const mod = createLocationModule({ storage: store, doc, fetch: null, router: { onChange: () => () => {} } });

  const pane = doc.createElement('div');
  const head = doc.createElement('div');
  head.className = 'xtb-pane__head';
  pane.appendChild(head);

  let toasted = '';
  mod.init({ showToast(m) { toasted = m; } });
  mod.buildPane(pane);

  assert.equal(pane.children[0], head, 'buildPane 不可清空 .xtb-pane__head');
  assert.ok(pane.textContent.includes('已缓存 1 个账号'));

  const clearBtn = pane.querySelectorAll('.xtb-btn').find((b) => b.textContent.includes('清空缓存'));
  assert.ok(clearBtn);
  clearBtn.click();
  assert.ok(pane.textContent.includes('已缓存 0 个账号'));
  assert.ok(toasted.includes('清空'));
  mod.destroy();
});
