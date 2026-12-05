import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STORAGE_KEYS,
  GM_STORAGE_KEYS,
  storage,
  createStorage,
  createGmStorage
} from '../src/core/shared.js';
import { createMockStorage, createMockGmApi } from './helpers/mem-env.js';
import { createXBlockModule } from '../src/modules/xblock/index.js';
import * as rulesMod from '../src/modules/xblock/rules.js';
import {
  getRuleDisplayType,
  normalizeAndValidateRule,
  mergeRuleLists,
  applyRulePatch,
  compileRules,
  matchTweet,
  parseImportText,
  isShortDisplayName,
  loadStoredRules,
  extractDisplayName,
  collectTweetTexts
} from '../src/modules/xblock/rules.js';
import {
  WEBDAV_FIXED_SUBPATH,
  encodeWebdavSubpath,
  buildFullWebdavUrl,
  stripUrlCredentials,
  loadWebdavConfig,
  saveWebdavConfig,
  webdavRequest,
  testWebdavConnection,
  hashRules,
  backupRulesToWebdav,
  restoreRulesFromWebdav,
  checkCloudRulesUpdate
} from '../src/modules/xblock/webdav.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makeEl(tag, attrs = {}, children = []) {
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attrs: Object.assign({}, attrs),
    childNodes: [],
    children: [],
    parentElement: null,
    classList: {
      _set: new Set((attrs.class || '').split(/\s+/).filter(Boolean)),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    matches(sel) {
      if (sel === 'article') return this.tagName === 'ARTICLE';
      if (sel === 'a[href^="/"]') return this.tagName === 'A' && (this.attrs.href || '').startsWith('/');
      if (sel === '[data-testid="User-Name"]') return this.attrs['data-testid'] === 'User-Name';
      if (sel === '[data-testid="tweetText"]') return this.attrs['data-testid'] === 'tweetText';
      if (sel === 'time') return this.tagName === 'TIME';
      return false;
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches && cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const res = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (c.matches && c.matches(sel)) res.push(c);
          walk(c);
        }
      };
      walk(this);
      return res;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  };
  for (const c of children) {
    if (typeof c === 'string') {
      el.childNodes.push({ nodeType: 3, nodeValue: c, parentElement: el });
    } else {
      c.parentElement = el;
      el.childNodes.push(c);
      el.children.push(c);
    }
  }
  return el;
}

function createFakeDom() {
  const createNode = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      ownerDocument: doc,
      parentElement: null,
      parentNode: null,
      children: [],
      childNodes: [],
      style: {
        setProperty(k, v) { this[k] = v; }
      },
      hidden: false,
      disabled: false,
      checked: false,
      value: '',
      type: '',
      placeholder: '',
      title: '',
      _text: '',
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      get textContent() {
        if (this.children.length === 0) return this._text;
        return this.children.map((c) => c.textContent).join('');
      },
      set textContent(v) {
        this.children = [];
        this.childNodes = [];
        this._text = String(v ?? '');
      },
      get innerHTML() { return this._html || ''; },
      set innerHTML(v) {
        this._html = String(v || '');
        if (this.tagName === 'TEMPLATE') {
          const svgNode = createNode('svg');
          const m = this._html.match(/class="([^"]+)"/);
          if (m) svgNode.setAttribute('class', m[1]);
          this.content = { firstElementChild: svgNode };
        }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      appendChild(child) {
        child.parentElement = this;
        child.parentNode = this;
        this.children.push(child);
        this.childNodes.push(child);
        if (this.tagName === 'SELECT' && this.value === '' && child.tagName === 'OPTION') {
          this.value = child.value;
        }
        return child;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, evt = {}) {
        const list = listeners.get(type) || [];
        for (const fn of list) fn(evt);
      },
      click() {
        this.dispatch('click', { preventDefault() {}, stopPropagation() {} });
      },
      focus() {},
      findAll(predicate) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (predicate(c)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      }
    };
    return node;
  };

  const doc = {
    documentElement: { lang: 'zh-CN', appendChild() {} },
    head: { appendChild() {} },
    body: { isConnected: true, appendChild() {}, removeChild() {} },
    getElementById: () => null,
    createElement: (tag) => createNode(tag),
    querySelector: () => null,
    querySelectorAll: () => []
  };
  return doc;
}

test('1. Clean slate: zero built-in default rules & empty initial loadStoredRules', () => {
  assert.equal('DEFAULT_RULES_VERSIONED' in rulesMod, false, '原版内置默认词库必须彻底删除');
  assert.equal('CURRENT_DEFAULT_VERSION' in rulesMod, false);
  assert.equal('getDefaultRules' in rulesMod, false);

  const st = createStorage(createMockStorage());
  const loaded = loadStoredRules(st);
  assert.deepEqual(loaded, []);
  assert.equal(st.has(STORAGE_KEYS.FILTER_RULES), false, '首次加载不可写入任何默认规则');

  const mod = createXBlockModule();
  assert.equal(mod.isEnabled(), false, '新用户默认关闭关键词屏蔽');
  mod.destroy();
});

test('2. Rule validation, regex flag stripping, UI type mapping & 4000-char clamp', () => {
  assert.equal(normalizeAndValidateRule('').ok, false);
  assert.equal(normalizeAndValidateRule('   ').ok, false);
  assert.equal(normalizeAndValidateRule('/').ok, false);
  assert.equal(normalizeAndValidateRule('//').ok, false);
  assert.equal(normalizeAndValidateRule('//gi').ok, false);
  assert.equal(normalizeAndValidateRule('a'.repeat(201)).ok, false);
  assert.equal(normalizeAndValidateRule('/' + 'a'.repeat(201) + '/').ok, false);
  assert.equal(normalizeAndValidateRule('/[unclosed/').ok, false);

  assert.equal(normalizeAndValidateRule('a'.repeat(200)).ok, true);
  assert.equal(normalizeAndValidateRule('/' + 'a'.repeat(200) + '/').ok, true);

  // 自动剥离 g/y/d/v，仅保留 i/m/s/u
  const reRes = normalizeAndValidateRule({ type: 'content', value: '/hello.*world/gyimsuvd' });
  assert.equal(reRes.ok, true);
  assert.equal(reRes.isRegex, true);
  assert.equal(reRes.flags, 'imsu');
  assert.equal(reRes.value, '/hello.*world/imsu');

  const reStripOnly = normalizeAndValidateRule('/spam/gy');
  assert.equal(reStripOnly.ok, true);
  assert.equal(reStripOnly.flags, '');
  assert.equal(reStripOnly.value, '/spam/');

  // UI 类型别名映射：text -> content, user -> name, regex -> content (自动包斜杠)
  const textRule = normalizeAndValidateRule({ type: 'text', value: '加密空投' });
  assert.equal(textRule.ok, true);
  assert.equal(textRule.type, 'content');
  assert.equal(getRuleDisplayType(textRule), 'text');

  const userRule = normalizeAndValidateRule({ type: 'user', value: '@spam_bot' });
  assert.equal(userRule.ok, true);
  assert.equal(userRule.type, 'name');
  assert.equal(getRuleDisplayType(userRule), 'user');

  const regexAutoWrap = normalizeAndValidateRule({ type: 'regex', value: '(免费|限时)' });
  assert.equal(regexAutoWrap.ok, true);
  assert.equal(regexAutoWrap.type, 'content');
  assert.equal(regexAutoWrap.value, '/(免费|限时)/i');
  assert.equal(getRuleDisplayType(regexAutoWrap), 'regex');

  // 显式区分大小写正则（如 /AD/）不可被静默注入 i 标志；自动包裹无斜杠正则默认带 i
  const caseSensitiveCompiled = compileRules([{ type: 'content', value: '/AD/' }]);
  assert.equal(matchTweet(caseSensitiveCompiled, '', 'Check this AD now'), true);
  assert.equal(matchTweet(caseSensitiveCompiled, '', 'bad idea he said'), false, '/AD/ 不应误杀小写 bad/said');

  const autoCaseInsensitive = compileRules([normalizeAndValidateRule({ type: 'regex', value: 'promo' })]);
  assert.equal(matchTweet(autoCaseInsensitive, '', 'LIMITED PROMO'), true);

  // 用户名正则归类必须保留为 'user'，避免在「用户」筛选下消失
  const userRegex = normalizeAndValidateRule({ type: 'name', value: '/bot\\d+/i' });
  assert.equal(userRegex.ok, true);
  assert.equal(getRuleDisplayType(userRegex), 'user');
  assert.equal(getRuleDisplayType({ type: 'user', value: '/bot\\d+/' }), 'user');

  // 文本截断 <= 4000 字符防超长文本卡顿
  const compiled = compileRules([{ type: 'content', value: '/tail_marker/i' }]);
  const longText = 'x'.repeat(4005) + 'tail_marker';
  assert.equal(matchTweet(compiled, '', longText), false);
  assert.equal(matchTweet(compiled, '', 'x'.repeat(3900) + 'tail_marker'), true);
});

test('3. Deduplication, import parsing & multi-tab applyRulePatch', () => {
  const merged = mergeRuleLists(
    [{ type: 'name', value: 'SpamBot' }, { type: 'content', value: '/abc/i' }],
    [
      { type: 'name', value: 'spambot' },
      { type: 'user', value: 'SPAMBOT' },
      { type: 'content', value: '/abc/gi' },
      { type: 'content', value: '/[invalid/' },
      { type: 'text', value: 'NewWord' }
    ]
  );
  assert.equal(merged.added, 1);
  assert.equal(merged.skippedDup, 3);
  assert.equal(merged.skippedInvalid, 1);
  assert.deepEqual(merged.rules, [
    { type: 'name', value: 'SpamBot' },
    { type: 'content', value: '/abc/i' },
    { type: 'content', value: 'NewWord' }
  ]);

  // parseImportText 纯文本与 JSON 兼容
  const parsedLines = parseImportText('alpha\n/beta.*/gi\ngamma', 'content');
  assert.deepEqual(parsedLines, [
    { type: 'content', value: 'alpha' },
    { type: 'content', value: '/beta.*/gi' },
    { type: 'content', value: 'gamma' }
  ]);

  const parsedJson = parseImportText(JSON.stringify([
    { type: 'user', value: '@bot1' },
    { type: 'content', value: 'promo' }
  ]));
  assert.deepEqual(parsedJson, [
    { type: 'user', value: '@bot1' },
    { type: 'content', value: 'promo' }
  ]);

  // 多 Tab 写前合并
  const disk = [
    { type: 'name', value: 'TabA' },
    { type: 'name', value: 'TabB_Added' }
  ];
  const patched = applyRulePatch(disk, {
    remove: [{ type: 'name', value: 'taba' }],
    add: [{ type: 'content', value: 'TabC_New' }]
  });
  assert.deepEqual(patched.rules, [
    { type: 'name', value: 'TabB_Added' },
    { type: 'content', value: 'TabC_New' }
  ]);
});

test('4. Emoji/CJK display name length, @ handle extraction & quote/time isolation', () => {
  assert.equal(isShortDisplayName(''), true);
  assert.equal(isShortDisplayName('猫'), true);
  assert.equal(isShortDisplayName('🔥'), true);
  assert.equal(isShortDisplayName('😀'), true);
  assert.equal(isShortDisplayName('  A  '), true);
  assert.equal(isShortDisplayName('🔥A'), false);
  assert.equal(isShortDisplayName('小明'), false);
  assert.equal(isShortDisplayName('🔥🔥'), false);

  const mainLink = makeEl('a', { href: '/alice' }, [
    makeEl('span', {}, ['Alice']),
    makeEl('img', { alt: '🔥' }),
    makeEl('span', {}, ['猫'])
  ]);
  const timeLink = makeEl('a', { href: '/alice/status/123' }, [
    makeEl('time', {}, ['3月5日'])
  ]);
  const qbBtn = makeEl('button', { class: 'xtb-qb-btn' }, ['X']);
  const mainUserName = makeEl('div', { 'data-testid': 'User-Name' }, [mainLink, timeLink, qbBtn]);
  const mainTweetText = makeEl('div', { 'data-testid': 'tweetText' }, ['正常主推文内容']);

  // 引用推文（div[role="link"] 包裹）含敏感词与昵称，不应被收集
  const quotedCard = makeEl('div', { role: 'link' }, [
    makeEl('div', { 'data-testid': 'User-Name' }, [
      makeEl('a', { href: '/baduser' }, ['违禁昵称'])
    ]),
    makeEl('div', { 'data-testid': 'tweetText' }, ['违禁引用正文'])
  ]);

  const article = makeEl('article', {}, [mainUserName, mainTweetText, quotedCard]);

  const dn = extractDisplayName(article);
  assert.equal(dn.name, 'Alice🔥猫');
  assert.equal(isShortDisplayName(dn.name), false);

  const collected = collectTweetTexts(article);
  assert.ok(collected.nameText.includes('Alice🔥猫'));
  assert.equal(collected.nameText.includes('3月5日'), false);
  assert.equal(collected.nameText.includes('违禁昵称'), false);
  assert.equal(collected.nameText.includes('X'), false, '必须忽略 .xtb-qb-btn 内部文本');
  assert.equal(collected.contentText, '正常主推文内容');
  assert.equal(collected.contentText.includes('违禁引用正文'), false);

  // @ 开头昵称（非 handle）与含 @ 昵称精准提取
  const atDisplayArticle = makeEl('article', {}, [
    makeEl('div', { 'data-testid': 'User-Name' }, [
      makeEl('a', { href: '/bot99' }, ['@某资源号']),
      makeEl('a', { href: '/bot99' }, ['@bot99'])
    ])
  ]);
  assert.equal(extractDisplayName(atDisplayArticle).name, '@某资源号');

  const containsAtArticle = makeEl('article', {}, [
    makeEl('div', { 'data-testid': 'User-Name' }, [
      makeEl('a', { href: '/alice_web3' }, ['@alice_web3']),
      makeEl('a', { href: '/alice_web3' }, ['Alice@Web3'])
    ])
  ]);
  assert.equal(extractDisplayName(containsAtArticle).name, 'Alice@Web3');

  const onlyHandleArticle = makeEl('article', {}, [
    makeEl('div', { 'data-testid': 'User-Name' }, [
      makeEl('a', { href: '/solo_user' }, ['@solo_user'])
    ])
  ]);
  assert.equal(extractDisplayName(onlyHandleArticle).name, '@solo_user');
});

test('5. WebDAV: pure gmStorage, HTTPS enforcement, subpath encoding, 302 block, test connection & lastSyncedHash conflict', async () => {
  // 拒绝公网 HTTP，放行 localhost / 127.0.0.1 / [::1]，私有网段需显式确认
  assert.throws(() => buildFullWebdavUrl('http://dav.example.com/root'), (e) => e.code === 'INSECURE_HTTP');
  assert.throws(() => buildFullWebdavUrl('ftp://dav.example.com/root'), (e) => e.code === 'UNSUPPORTED_PROTOCOL');
  assert.throws(() => buildFullWebdavUrl('http://192.168.1.10/dav'), (e) => e.code === 'INSECURE_LAN');
  assert.throws(() => buildFullWebdavUrl('http://10.0.0.5/dav'), (e) => e.code === 'INSECURE_LAN');

  assert.ok(buildFullWebdavUrl('http://192.168.1.10/dav', { allowInsecureLan: true }).startsWith('http://192.168.1.10/dav/'));
  assert.ok(buildFullWebdavUrl('http://localhost:8080/dav').startsWith('http://localhost:8080/dav/'));
  assert.ok(buildFullWebdavUrl('http://127.0.0.1:8080/dav').startsWith('http://127.0.0.1:8080/dav/'));
  assert.ok(buildFullWebdavUrl('http://[::1]:8080/dav').startsWith('http://[::1]:8080/dav/'));

  // 子路径逐段 encodeURIComponent
  assert.equal(encodeWebdavSubpath('目录 名称/rules.json'), `${encodeURIComponent('目录 名称')}/rules.json`);
  const full = buildFullWebdavUrl('https://dav.example.com/base/');
  assert.equal(
    full,
    'https://dav.example.com/base/' + WEBDAV_FIXED_SUBPATH.split('/').map(encodeURIComponent).join('/')
  );

  // URL 凭据脱敏
  assert.equal(stripUrlCredentials('https://alice:secret@dav.example.com/a'), 'https://dav.example.com/a');

  // 拦截 302 降级（公网 HTTP 以及 allowInsecureLan=true 时的 HTTPS -> HTTP 降级）
  await assert.rejects(
    () =>
      webdavRequest(
        { method: 'GET', url: 'https://dav.example.com/file.json' },
        {
          requestFn: (opts) => {
            opts.onload({ status: 200, finalUrl: 'http://evil.example.com/file.json', responseText: '[]' });
          }
        }
      ),
    (e) => e.code === 'INSECURE_REDIRECT'
  );
  await assert.rejects(
    () =>
      webdavRequest(
        { method: 'GET', url: 'https://192.168.1.10/file.json', allowInsecureLan: true },
        {
          requestFn: (opts) => {
            opts.onload({ status: 200, finalUrl: 'http://192.168.1.10/file.json', responseText: '[]' });
          }
        }
      ),
    (e) => e.code === 'INSECURE_REDIRECT'
  );

  // 超时处理
  await assert.rejects(
    () =>
      webdavRequest(
        { method: 'GET', url: 'https://dav.example.com/file.json' },
        { requestFn: (opts) => { opts.ontimeout(); } }
      ),
    (e) => e.code === 'TIMEOUT'
  );

  // 纯 gmStorage 存储 xtb_webdav_v1；gmStorage 不可用时仅内存暂存且标记 ephemeral: true
  const gmApiOk = createMockGmApi();
  const gmOk = createGmStorage(gmApiOk);
  const saveOk = saveWebdavConfig(
    { base: 'https://dav.example.com/dav/', username: 'u', password: 'p', autoBackup: true },
    { gmStorage: gmOk }
  );
  assert.equal(saveOk.saved, true);
  assert.equal(saveOk.ephemeral, false);
  assert.equal(gmOk.getJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, null).base, 'https://dav.example.com/dav/');
  assert.equal(loadWebdavConfig({ gmStorage: gmOk }).username, 'u');

  const gmUnavailable = createGmStorage(null);
  const saveEphemeral = saveWebdavConfig(
    { base: 'https://mem.example.com/', username: 'n', password: 's' },
    { gmStorage: gmUnavailable }
  );
  assert.equal(saveEphemeral.saved, false);
  assert.equal(saveEphemeral.ephemeral, true);
  assert.equal(loadWebdavConfig({ gmStorage: gmUnavailable }).base, 'https://mem.example.com/');

  // testWebdavConnection: PROPFIND 207 与 405 回退 GET 404
  const probeMethods = [];
  const probeOk = await testWebdavConnection(
    { cfg: { base: 'https://dav.example.com/dav', username: 'u', password: 'p' } },
    {
      requestFn: (opts) => {
        probeMethods.push(opts.method);
        opts.onload({ status: 207, responseText: '' });
      }
    }
  );
  assert.equal(probeOk.ok, true);
  assert.deepEqual(probeMethods, ['PROPFIND']);

  const fallbackMethods = [];
  const fallbackOk = await testWebdavConnection(
    { cfg: { base: 'https://dav.example.com/dav', username: 'u', password: 'p' } },
    {
      requestFn: (opts) => {
        fallbackMethods.push(opts.method);
        if (opts.method === 'PROPFIND') opts.onload({ status: 405, responseText: '' });
        else opts.onload({ status: 404, responseText: '' });
      }
    }
  );
  assert.equal(fallbackOk.ok, true);
  assert.deepEqual(fallbackMethods, ['PROPFIND', 'GET']);

  // lastSyncedHash 冲突保护
  const ruleA = { type: 'name', value: 'A' };
  const ruleB = { type: 'name', value: 'B' };
  const ruleC = { type: 'content', value: 'C' };
  const syncedAB = hashRules([ruleA, ruleB]);

  const gmSync = createGmStorage(createMockGmApi());
  saveWebdavConfig(
    { base: 'https://dav.example.com/', username: 'u', password: 'p', lastSyncedHash: syncedAB },
    { gmStorage: gmSync }
  );

  // 本地空规则禁止静默覆盖
  const emptyRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ gmStorage: gmSync }), localRules: [], silent: true },
    { gmStorage: gmSync, requestFn: () => { throw new Error('should not send request'); } }
  );
  assert.equal(emptyRes.status, 'skipped-empty');

  // 本地删 ruleB 且云端仍匹配 lastSyncedHash -> 放行 PUT
  const methods1 = [];
  const delRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ gmStorage: gmSync }), localRules: [ruleA], silent: true },
    {
      gmStorage: gmSync,
      requestFn: (opts) => {
        methods1.push(opts.method);
        if (opts.method === 'GET') opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleB]) });
        else opts.onload({ status: 201, responseText: '' });
      }
    }
  );
  assert.equal(delRes.status, 'uploaded');
  assert.deepEqual(methods1, ['GET', 'MKCOL', 'PUT']);
  assert.equal(loadWebdavConfig({ gmStorage: gmSync }).lastSyncedHash, hashRules([ruleA]));

  // 云端被另一设备新增 ruleC -> 返回 conflict 阻止 PUT
  const methods2 = [];
  const conflictRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ gmStorage: gmSync }), localRules: [ruleA], silent: true },
    {
      gmStorage: gmSync,
      requestFn: (opts) => {
        methods2.push(opts.method);
        opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleC]) });
      }
    }
  );
  assert.equal(conflictRes.status, 'conflict');
  assert.deepEqual(conflictRes.remoteOnly, [ruleC]);
  assert.deepEqual(methods2, ['GET']);

  // 恢复并推进 lastSyncedHash
  const restored = await restoreRulesFromWebdav(
    { cfg: loadWebdavConfig({ gmStorage: gmSync }) },
    {
      gmStorage: gmSync,
      requestFn: (opts) => {
        opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleC]) });
      }
    }
  );
  assert.deepEqual(restored.rules, [ruleA, ruleC]);
  assert.equal(loadWebdavConfig({ gmStorage: gmSync }).lastSyncedHash, hashRules([ruleA, ruleC]));

  // 云端更新检查按集合差集识别新增规则
  const updateRes = await checkCloudRulesUpdate(
    { cfg: loadWebdavConfig({ gmStorage: gmSync }), localRules: [ruleA, ruleB] },
    {
      requestFn: (opts) => {
        opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleC]) });
      }
    }
  );
  assert.equal(updateRes.hasUpdate, true);
  assert.deepEqual(updateRes.remoteOnly, [ruleC]);
  assert.equal(updateRes.remoteHash, hashRules([ruleA, ruleC]));
});

test('6. Module contract, zero bare localStorage & buildPane DESIGN.md 4.4 DOM structure', async () => {
  const xblockDir = path.resolve(__dirname, '../src/modules/xblock');
  for (const file of ['rules.js', 'webdav.js', 'index.js']) {
    const src = fs.readFileSync(path.join(xblockDir, file), 'utf8');
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/\blocalStorage\b/.test(stripped), false, `${file} must not access localStorage directly`);
  }

  const fakeDoc = createFakeDom();
  const prevDoc = globalThis.document;
  globalThis.document = fakeDoc;

  try {
    const mod = createXBlockModule();
    assert.equal(mod.id, 'block');
    assert.equal(mod.icon, 'block');
    assert.equal(typeof Object.getOwnPropertyDescriptor(mod, 'name')?.get, 'function');
    assert.equal(typeof Object.getOwnPropertyDescriptor(mod, 'desc')?.get, 'function');
    assert.equal(mod.name, '关键词屏蔽');
    assert.equal(mod.desc, '命中关键词、正则或用户名的帖子将被自动折叠。');
    assert.equal(typeof mod.buildPane, 'function');
    assert.equal('buildMenu' in mod, false);

    fakeDoc.documentElement.lang = 'en';
    assert.equal(mod.name, 'Keyword Filter');
    assert.equal(mod.desc, 'Collapse posts matching your keywords, regex rules, or usernames.');
    fakeDoc.documentElement.lang = 'zh-CN';

    const paneBody = fakeDoc.createElement('div');
    const paneHead = fakeDoc.createElement('div');
    paneHead.className = 'xtb-pane__head';
    paneBody.appendChild(paneHead);
    mod.buildPane(paneBody);
    assert.equal(paneBody.children[0], paneHead, 'buildPane 不可清空 shell 预置的 .xtb-pane__head');

    // 校验每区 ≤1 主按钮（全面板仅 1 个 .xtb-btn--primary）
    const primaryBtns = paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-btn--primary'));
    assert.equal(primaryBtns.length, 1, '全面板只允许 1 个 .xtb-btn--primary');

    // 校验组合输入、分段筛选、计数与规则列表空态
    assert.equal(paneBody.findAll((el) => el.className.includes('xtb-field__group')).length, 1);
    assert.equal(paneBody.findAll((el) => el.getAttribute('role') === 'radiogroup').length, 1);
    const segOpts = paneBody.findAll((el) => el.className.includes('xtb-seg__opt'));
    assert.equal(segOpts.length, 4);

    const countEl = paneBody.findAll((el) => el.className.includes('xtb-rules__count'))[0];
    assert.ok(countEl && countEl.textContent.includes('共 0 条 · 已屏蔽 0'));

    const emptyEl = paneBody.findAll((el) => el.className.includes('xtb-empty'))[0];
    assert.equal(emptyEl.hidden, false);
    assert.ok(emptyEl.textContent.includes('暂无屏蔽规则'));

    // 添加一条关键词与一条正则规则，验证 DOM 渲染与 data-type 着色属性
    const selectEl = paneBody.findAll((el) => el.tagName === 'SELECT')[0];
    const inputEl = paneBody.findAll((el) => el.tagName === 'INPUT' && el.type === 'text')[0];
    selectEl.value = 'text';
    inputEl.value = '加密空投';
    primaryBtns[0].click();

    selectEl.value = 'regex';
    inputEl.value = '(免费|限时)';
    primaryBtns[0].click();

    const ruleItems = paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule'));
    assert.equal(ruleItems.length, 2);
    const typeBadges = paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule__type'));
    assert.equal(typeBadges[0].getAttribute('data-type'), 'text');
    assert.equal(typeBadges[0].textContent, '词');
    assert.equal(typeBadges[1].getAttribute('data-type'), 'regex');
    assert.equal(typeBadges[1].textContent, '正则');

    // 切换到「正则」筛选分段，仅展示 1 条
    segOpts[2].click();
    assert.equal(paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule')).length, 1);

    // 清理测试写入的全局内存存储规则，避免污染后续用例
    segOpts[0].click();
    for (const delBtn of paneBody.findAll((el) => el.className.includes('xtb-rule__del'))) {
      delBtn.click();
    }
    assert.equal(paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule')).length, 0);

    // 外部清空 FILTER_RULES 后，导出/storage 同步必须将内存规则归零
    selectEl.value = 'text';
    inputEl.value = '待清空词';
    primaryBtns[0].click();
    assert.equal(paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule')).length, 1);

    storage.remove(STORAGE_KEYS.FILTER_RULES);
    const exportBtn = paneBody.findAll((el) => el.tagName === 'BUTTON' && el.textContent === '导出规则')[0];
    const prevPrompt = globalThis.prompt;
    let exportedText = null;
    globalThis.prompt = (_msg, text) => { exportedText = text; };
    try {
      exportBtn.click();
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(paneBody.findAll((el) => el.className.split(/\s+/).includes('xtb-rule')).length, 0, '外部清空存储键后 syncRulesFromStorage 必须归零内存规则');
      assert.equal(emptyEl.hidden, false);
      assert.equal(exportedText, '[]');
    } finally {
      if (prevPrompt === undefined) delete globalThis.prompt;
      else globalThis.prompt = prevPrompt;
    }

    mod.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('7. Runtime regressions: storage listener lifecycle, stale .xtb-hide-filter cleanup & init refresh', () => {
  const listeners = new Map();
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;

  const nonTweetSlotClasses = new Set(['xtb-hide-filter']);
  const nonTweetSlot = {
    matches: () => false,
    querySelector: () => null,
    classList: {
      remove(c) { nonTweetSlotClasses.delete(c); },
      contains(c) { return nonTweetSlotClasses.has(c); }
    }
  };
  const articleSelfClasses = new Set(['xtb-hide-filter']);
  const articleSelf = {
    matches: (sel) => sel === 'article',
    querySelector: () => null,
    classList: {
      remove(c) { articleSelfClasses.delete(c); },
      contains(c) { return articleSelfClasses.has(c); }
    }
  };

  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    }
  };
  globalThis.document = {
    head: { appendChild() {} },
    documentElement: { lang: 'zh-CN', appendChild() {} },
    body: { isConnected: true },
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', parentNode: null }),
    querySelector: () => null,
    querySelectorAll(sel) {
      if (sel === '.xtb-hide-filter') return [nonTweetSlot, articleSelf];
      return [];
    }
  };

  try {
    const mod = createXBlockModule();
    mod.setEnabled(true);
    mod.init({ showToast() {}, showBanner() {}, clearBanner() {} });

    assert.equal(listeners.get('storage')?.size, 1, 'init 必须绑定 storage 监听');
    assert.equal(nonTweetSlotClasses.has('xtb-hide-filter'), false, '非推文复用槽位必须清除 .xtb-hide-filter');
    assert.equal(articleSelfClasses.has('xtb-hide-filter'), true, 'article 自身承载隐藏类不可被误清');

    // 触发外部 Tab storage 事件，验证不抛错且正常同步
    for (const fn of listeners.get('storage')) {
      fn({ key: STORAGE_KEYS.FILTER_RULES });
    }

    mod.setEnabled(false);
    mod.destroy();
    assert.equal(listeners.get('storage')?.size, 0, 'destroy 必须解绑 storage 监听');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
