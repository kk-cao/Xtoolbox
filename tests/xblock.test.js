import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { STORAGE_KEYS, createStorage, createGmStorage } from '../src/core/shared.js';
import { createMockStorage, createMockGmApi } from './helpers/mem-env.js';
import { XBLOCK_CSS } from '../src/modules/xblock/xblock.css.js';
import { createXBlockModule } from '../src/modules/xblock/index.js';
import {
  CURRENT_DEFAULT_VERSION,
  DEFAULT_RULES_VERSIONED,
  normalizeAndValidateRule,
  mergeRuleLists,
  applyRulePatch,
  compileRules,
  matchTweet,
  parseImportText,
  isShortDisplayName,
  resolveInitialEnabled,
  loadStoredRules,
  extractDisplayName,
  collectTweetTexts
} from '../src/modules/xblock/rules.js';
import {
  WEBDAV_FIXED_SUBPATH,
  buildFullWebdavUrl,
  stripUrlCredentials,
  loadWebdavConfig,
  saveWebdavConfig,
  webdavRequest,
  hashRules,
  backupRulesToWebdav,
  checkCloudRulesUpdate
} from '../src/modules/xblock/webdav.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('1. normalizeAndValidateRule: rejects empty/slashes/too-long/bad regex & strips g/y/d/v flags', () => {
  assert.equal(normalizeAndValidateRule('').ok, false);
  assert.equal(normalizeAndValidateRule('   ').ok, false);
  assert.equal(normalizeAndValidateRule('/').ok, false);
  assert.equal(normalizeAndValidateRule('//').ok, false);
  assert.equal(normalizeAndValidateRule('//gi').ok, false);
  assert.equal(normalizeAndValidateRule('a'.repeat(201)).ok, false);
  assert.equal(normalizeAndValidateRule('/' + 'a'.repeat(201) + '/').ok, false);
  assert.equal(normalizeAndValidateRule('/[unclosed/').ok, false);

  // 允许恰好 200 字符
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

  // 文本截断 <= 4000 字符防超长文本卡顿
  const compiled = compileRules([{ type: 'content', value: '/tail_marker/i' }]);
  const longText = 'x'.repeat(4005) + 'tail_marker';
  assert.equal(matchTweet(compiled, '', longText), false);
  assert.equal(matchTweet(compiled, '', 'x'.repeat(3900) + 'tail_marker'), true);
});

test('2. deduplication, default rules cleanup (v3), import defaultType & multi-tab patch', () => {
  assert.equal(CURRENT_DEFAULT_VERSION, 3);
  const values = DEFAULT_RULES_VERSIONED.map((r) => r.value);
  assert.equal(values.includes('线下资源入口'), false);
  assert.equal(values.includes('/刷了半天的X.*?主页能打/'), false);
  assert.equal(values.includes('/30\\+.*?太涩了.*?顶不住/'), false);
  assert.equal(values.includes('线下资源'), true);
  assert.equal(values.includes('/刷了半天.*?主页能打/'), true);
  assert.equal(values.includes('/太涩了.*?顶不住/'), true);

  // 普通词大小写不敏感去重，正则按规范化串去重
  const merged = mergeRuleLists(
    [{ type: 'name', value: 'SpamBot' }, { type: 'content', value: '/abc/i' }],
    [
      { type: 'name', value: 'spambot' },
      { type: 'name', value: 'SPAMBOT' },
      { type: 'content', value: '/abc/gi' }, // 剥离 g 后与 /abc/i 重复
      { type: 'content', value: '/[invalid/' },
      { type: 'name', value: 'NewWord' }
    ]
  );
  assert.equal(merged.added, 1);
  assert.equal(merged.skippedDup, 3);
  assert.equal(merged.skippedInvalid, 1);
  assert.deepEqual(merged.rules, [
    { type: 'name', value: 'SpamBot' },
    { type: 'content', value: '/abc/i' },
    { type: 'name', value: 'NewWord' }
  ]);

  // parseImportText 纯文本非正则行按 defaultType 归类
  const parsed = parseImportText('alpha\n/beta.*/gi\ngamma', 'content');
  assert.deepEqual(parsed, [
    { type: 'content', value: 'alpha' },
    { type: 'content', value: '/beta.*/gi' },
    { type: 'content', value: 'gamma' }
  ]);

  // 多 Tab 合并：保留其他 Tab 已写入规则同时应用本次增删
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

test('3. Emoji/CJK display name length & quote/time isolation', () => {
  assert.equal(isShortDisplayName(''), true);
  assert.equal(isShortDisplayName('猫'), true);
  assert.equal(isShortDisplayName('🔥'), true);
  assert.equal(isShortDisplayName('😀'), true);
  assert.equal(isShortDisplayName('  A  '), true);
  assert.equal(isShortDisplayName('🔥A'), false);
  assert.equal(isShortDisplayName('小明'), false);
  assert.equal(isShortDisplayName('🔥🔥'), false);

  // 轻量节点树验证 <img alt> Emoji 提取 + 排除 <time> 与引用推文
  const makeEl = (tag, attrs = {}, children = []) => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      attrs,
      childNodes: [],
      children: [],
      parentElement: null,
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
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
  };

  const mainLink = makeEl('a', { href: '/alice' }, [
    makeEl('span', {}, ['Alice']),
    makeEl('img', { alt: '🔥' }),
    makeEl('span', {}, ['猫'])
  ]);
  const timeLink = makeEl('a', { href: '/alice/status/123' }, [
    makeEl('time', {}, ['3月5日'])
  ]);
  const mainUserName = makeEl('div', { 'data-testid': 'User-Name' }, [mainLink, timeLink]);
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
  assert.equal(collected.contentText, '正常主推文内容');
  assert.equal(collected.contentText.includes('违禁引用正文'), false);

  // @ 开头昵称（非 handle）与含 @ 昵称不被误跳过或盲切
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

test('4. WebDAV: HTTPS enforcement, subpath encoding, GM migration/cleanup, 302 block & lastSyncedHash conflict', async () => {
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
  const full = buildFullWebdavUrl('https://dav.example.com/base/');
  assert.equal(
    full,
    'https://dav.example.com/base/' + WEBDAV_FIXED_SUBPATH.split('/').map(encodeURIComponent).join('/')
  );

  // 剥离 URL 凭据
  assert.equal(stripUrlCredentials('https://alice:secret@dav.example.com/a'), 'https://dav.example.com/a');

  // 拦截 302 降级（含公网 HTTP 以及即便 allowInsecureLan=true 时的 HTTPS -> HTTP 降级）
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

  // cfg.url -> cfg.base 迁移 + gmStorage 迁移成功才删旧键
  const legacyPayload = JSON.stringify({
    url: 'https://dav.example.com/dav/' + WEBDAV_FIXED_SUBPATH,
    username: 'u',
    password: 'p'
  });
  const backingOk = createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: legacyPayload });
  const stOk = createStorage(backingOk);
  const gmApiOk = createMockGmApi();
  const gmOk = createGmStorage(gmApiOk);

  const migrated = loadWebdavConfig({ storage: stOk, gmStorage: gmOk });
  assert.equal(migrated.base, 'https://dav.example.com/dav/');
  assert.equal(migrated.username, 'u');
  assert.equal(migrated.password, 'p');
  assert.equal(stOk.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), false, '迁移成功必须擦除旧键');
  assert.equal(gmOk.getJson(STORAGE_KEYS.XB_WEBDAV_GM, null).base, 'https://dav.example.com/dav/');

  // gmStorage 已有有效配置时，检测到残留旧键（如 twitter.com 切回）也立即擦除
  backingOk.setItem(STORAGE_KEYS.XB_WEBDAV_LEGACY, legacyPayload);
  assert.equal(stOk.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), true);
  loadWebdavConfig({ storage: stOk, gmStorage: gmOk });
  assert.equal(stOk.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), false, '已有有效 GM 配置必须立即擦除残留旧键');

  // gmStorage 可用时，损坏 JSON 或非普通对象（如数组）的旧键也应直接擦除
  const backingCorrupt = createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: '{corrupt-json' });
  const stCorrupt = createStorage(backingCorrupt);
  const gmEmpty = createGmStorage(createMockGmApi());
  loadWebdavConfig({ storage: stCorrupt, gmStorage: gmEmpty });
  assert.equal(stCorrupt.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), false, '损坏旧键必须直接擦除');

  const backingArr = createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: '["not-an-object"]' });
  const stArr = createStorage(backingArr);
  loadWebdavConfig({ storage: stArr, gmStorage: gmEmpty });
  assert.equal(stArr.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), false, '数组旧键必须直接擦除');

  // gmStorage 写入失败时绝不删除旧键
  const backingFail = createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: legacyPayload });
  const stFail = createStorage(backingFail);
  const gmFail = createGmStorage(createMockGmApi({}, { throwOnSet: new Error('gm-fail') }));
  loadWebdavConfig({ storage: stFail, gmStorage: gmFail });
  assert.equal(stFail.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), true, 'GM 写入失败时不可删旧键');

  // 无 GM API 时：仅内存态，绝不删旧键、绝不回写 localStorage
  const backingNoGm = createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: legacyPayload });
  const stNoGm = createStorage(backingNoGm);
  const gmUnavailable = createGmStorage(null);
  const memRead = loadWebdavConfig({ storage: stNoGm, gmStorage: gmUnavailable });
  assert.equal(memRead.base, 'https://dav.example.com/dav/');
  assert.equal(stNoGm.has(STORAGE_KEYS.XB_WEBDAV_LEGACY), true, '无 GM API 不可删除旧键');

  const saveRes = saveWebdavConfig(
    { base: 'https://new.example.com/', username: 'n', password: 's', autoBackup: true },
    { storage: stNoGm, gmStorage: gmUnavailable }
  );
  assert.equal(saveRes.ephemeral, true);
  assert.equal(backingNoGm.getItem(STORAGE_KEYS.XB_WEBDAV_LEGACY), legacyPayload, '无 GM API 不可回写 localStorage');
  assert.equal(loadWebdavConfig({ storage: stNoGm, gmStorage: gmUnavailable }).base, 'https://new.example.com/');

  // lastSyncedHash 冲突检测：区分本地删规则 vs 远端真冲突 + 空规则禁自动覆写
  const ruleA = { type: 'name', value: 'A' };
  const ruleB = { type: 'name', value: 'B' };
  const ruleC = { type: 'content', value: 'C' };
  const syncedAB = hashRules([ruleA, ruleB]);

  const stSync = createStorage(createMockStorage());
  const gmSync = createGmStorage(createMockGmApi());
  saveWebdavConfig(
    { base: 'https://dav.example.com/', username: 'u', password: 'p', lastSyncedHash: syncedAB },
    { storage: stSync, gmStorage: gmSync }
  );

  // 4a. 本地空规则禁静默覆写
  const emptyRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [], silent: true },
    { storage: stSync, gmStorage: gmSync, requestFn: () => { throw new Error('should not send request'); } }
  );
  assert.equal(emptyRes.status, 'skipped-empty');

  // 4b. 本地删掉 ruleB，但云端仍为 [ruleA, ruleB]（匹配 lastSyncedHash）-> 放行 PUT
  const methods1 = [];
  const delRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [ruleA], silent: true },
    {
      storage: stSync,
      gmStorage: gmSync,
      requestFn: (opts) => {
        methods1.push(opts.method);
        if (opts.method === 'GET') {
          opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleB]) });
        } else {
          opts.onload({ status: 201, responseText: '' });
        }
      }
    }
  );
  assert.equal(delRes.status, 'uploaded');
  assert.deepEqual(methods1, ['GET', 'MKCOL', 'PUT']);
  assert.equal(loadWebdavConfig({ storage: stSync, gmStorage: gmSync }).lastSyncedHash, hashRules([ruleA]));

  // 4c. 云端被另一设备新增了 ruleC（与 lastSyncedHash 不符且存在远端独有规则）-> 返回 conflict 阻止 PUT
  const methods2 = [];
  const conflictRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [ruleA], silent: true },
    {
      storage: stSync,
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

  // 4d. 云端 404 时直接 MKCOL + PUT
  const methods3 = [];
  const notFoundRes = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [ruleA] },
    {
      storage: stSync,
      gmStorage: gmSync,
      requestFn: (opts) => {
        methods3.push(opts.method);
        if (opts.method === 'GET') opts.onload({ status: 404, responseText: '' });
        else opts.onload({ status: 201, responseText: '' });
      }
    }
  );
  assert.equal(notFoundRes.status, 'uploaded');
  assert.deepEqual(methods3, ['GET', 'MKCOL', 'PUT']);

  // 4e. 云端更新检查按集合差集识别新增规则并支持 dismissedHash；合并推进 lastSyncedHash 后删规则不误报冲突
  const updateRes = await checkCloudRulesUpdate(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [ruleA, ruleB] },
    {
      requestFn: (opts) => {
        // 云端条数等于本地但包含本地没有的 ruleC
        opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleC]) });
      }
    }
  );
  assert.equal(updateRes.hasUpdate, true);
  assert.deepEqual(updateRes.remoteOnly, [ruleC]);
  assert.equal(updateRes.remoteHash, hashRules([ruleA, ruleC]));

  // 推进 lastSyncedHash 到 remoteHash 后，本地删除 ruleC 再备份不误报冲突
  const curCfg = loadWebdavConfig({ storage: stSync, gmStorage: gmSync });
  saveWebdavConfig(Object.assign({}, curCfg, { lastSyncedHash: updateRes.remoteHash }), { storage: stSync, gmStorage: gmSync });
  const afterMergeDel = await backupRulesToWebdav(
    { cfg: loadWebdavConfig({ storage: stSync, gmStorage: gmSync }), localRules: [ruleA] },
    {
      storage: stSync,
      gmStorage: gmSync,
      requestFn: (opts) => {
        if (opts.method === 'GET') opts.onload({ status: 200, responseText: JSON.stringify([ruleA, ruleC]) });
        else opts.onload({ status: 201, responseText: '' });
      }
    }
  );
  assert.equal(afterMergeDel.status, 'uploaded');
});

test('5. XB legacy user enabled truth table & lazy default rules persistence', () => {
  const emptyGm = createGmStorage(createMockGmApi());

  // 仅有 XB_RULES 绝不能误判启用
  const stOnlyRules = createStorage(createMockStorage({ [STORAGE_KEYS.XB_RULES]: '[]' }));
  assert.equal(resolveInitialEnabled(stOnlyRules, emptyGm), false);

  // 存在 XB_TOTAL / XB_WEBDAV_LEGACY / HUB / GM WebDAV 任一 -> true
  assert.equal(resolveInitialEnabled(createStorage(createMockStorage({ [STORAGE_KEYS.XB_TOTAL]: '5' })), emptyGm), true);
  assert.equal(resolveInitialEnabled(createStorage(createMockStorage({ [STORAGE_KEYS.XB_WEBDAV_LEGACY]: '{}' })), emptyGm), true);
  assert.equal(resolveInitialEnabled(createStorage(createMockStorage({ [STORAGE_KEYS.HUB]: '{}' })), emptyGm), true);

  const gmWithCfg = createGmStorage(createMockGmApi({ [STORAGE_KEYS.XB_WEBDAV_GM]: '{"base":"https://dav.example.com"}' }));
  assert.equal(resolveInitialEnabled(createStorage(createMockStorage()), gmWithCfg), true);

  // 显式设置 XB_ENABLED 覆盖回退逻辑
  assert.equal(
    resolveInitialEnabled(
      createStorage(createMockStorage({ [STORAGE_KEYS.XB_ENABLED]: '0', [STORAGE_KEYS.HUB]: '{}' })),
      gmWithCfg
    ),
    false
  );
  assert.equal(
    resolveInitialEnabled(createStorage(createMockStorage({ [STORAGE_KEYS.XB_ENABLED]: '1' })), emptyGm),
    true
  );

  // 禁用态懒落盘：persistDefaults=false 绝不写入默认词库或版本号
  const backingLazy = createMockStorage();
  const stLazy = createStorage(backingLazy);
  const rulesWhenDisabled = loadStoredRules(stLazy, { isZhLocale: true, persistDefaults: false });
  assert.deepEqual(rulesWhenDisabled, []);
  assert.equal(stLazy.has(STORAGE_KEYS.XB_RULES), false);
  assert.equal(stLazy.has(STORAGE_KEYS.XB_DEFAULT_VER), false);

  // 启用后落盘默认词库
  const rulesWhenEnabled = loadStoredRules(stLazy, { isZhLocale: true, persistDefaults: true });
  assert.equal(rulesWhenEnabled.length, DEFAULT_RULES_VERSIONED.length);
  assert.equal(stLazy.get(STORAGE_KEYS.XB_DEFAULT_VER), String(CURRENT_DEFAULT_VERSION));
  assert.equal(stLazy.has(STORAGE_KEYS.XB_RULES), true);
});

test('6. XBLOCK_CSS brace balance & zero bare localStorage in src/modules/xblock', () => {
  let depth = 0;
  for (const ch of XBLOCK_CSS) {
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      assert.ok(depth >= 0, 'XBLOCK_CSS has unmatched closing brace');
    }
  }
  assert.equal(depth, 0, 'XBLOCK_CSS braces must be balanced');

  const xblockDir = path.resolve(__dirname, '../src/modules/xblock');
  for (const file of ['rules.js', 'webdav.js', 'xblock.css.js', 'index.js']) {
    const src = fs.readFileSync(path.join(xblockDir, file), 'utf8');
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/\blocalStorage\b/.test(stripped), false, `${file} must not access localStorage directly`);
  }

  // 验证 createXBlockModule 导出契约完整（含懒求值 name getter、无死字段 subtitle）
  const mod = createXBlockModule();
  assert.equal(mod.id, 'xblock');
  assert.equal(typeof Object.getOwnPropertyDescriptor(mod, 'name')?.get, 'function');
  assert.equal(typeof mod.name, 'string');
  assert.equal('subtitle' in mod, false);
  assert.equal(typeof mod.icon, 'string');
  assert.equal(mod.hasMenu, true);
  assert.equal(typeof mod.isEnabled, 'function');
  assert.equal(typeof mod.setEnabled, 'function');
  assert.equal(typeof mod.initEarly, 'function');
  assert.equal(typeof mod.init, 'function');
  assert.equal(typeof mod.tick, 'function');
  assert.equal(typeof mod.buildMenu, 'function');
  assert.equal(typeof mod.destroy, 'function');
  mod.initEarly();
  mod.destroy();
});

test('7. runtime regressions: storage listener lifecycle, stale .xtk-hide-xb cleanup & initEarly migration', () => {
  const listeners = new Map();
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;

  const nonTweetSlotClasses = new Set(['xtk-hide-xb']);
  const nonTweetSlot = {
    matches: () => false,
    querySelector: () => null,
    classList: {
      remove(c) { nonTweetSlotClasses.delete(c); },
      contains(c) { return nonTweetSlotClasses.has(c); }
    }
  };
  const articleSelfClasses = new Set(['xtk-hide-xb']);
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
      if (sel === '.xtk-hide-xb') return [nonTweetSlot, articleSelf];
      return [];
    }
  };

  try {
    const mod = createXBlockModule();
    assert.equal(mod.name, '关键词屏蔽');
    globalThis.document.documentElement.lang = 'en';
    assert.equal(mod.name, 'Word Filter');

    mod.setEnabled(true);
    mod.init({ showToast() {}, showBanner() {}, clearBanner() {}, repositionHub() {} });
    assert.equal(listeners.get('storage')?.size, 1, 'init 必须绑定 storage 监听');
    assert.equal(nonTweetSlotClasses.has('xtk-hide-xb'), false, '非推文复用槽位必须清除 .xtk-hide-xb');
    assert.equal(articleSelfClasses.has('xtk-hide-xb'), true, 'article 自身承载隐藏类不可被误清');

    // 触发外部 Tab storage 事件，验证不抛错且正常同步
    for (const fn of listeners.get('storage')) {
      fn({ key: STORAGE_KEYS.XB_RULES });
    }

    mod.destroy();
    assert.equal(listeners.get('storage')?.size, 0, 'destroy 必须解绑 storage 监听');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
