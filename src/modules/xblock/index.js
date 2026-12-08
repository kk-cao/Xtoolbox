import {
  STORAGE_KEYS, createSvgEl, ensureHideStyles, resolveTweetContainer, isMediaModalPath,
  storage, gmStorage, L, el, createScope, buildSection, buildSegmented, buildSwitchRow
} from '../../core/shared.js';
import { router } from '../../core/router.js';
import * as R from './rules.js';
import * as D from './webdav.js';

const { FILTER_ENABLED: K_EN, FILTER_RULES: K_RULES, FILTER_STATS: K_STATS } = STORAGE_KEYS;
const { loadWebdavConfig: getDav, saveWebdavConfig: setDav } = D;
const MOD_ID = 'block', HIDE_CLS = 'xtb-hide-filter', QB_CLS = 'xtb-qb-btn';
const BN_UPD = 'block-cloud-update', BN_CNF = 'block-cloud-conflict';
const MAX_IDS = 3000, SCAN_MS = 80, SCAN_MAX_MS = 200, AUTO_BAK_MS = 60000;
const TYPES = [['text', '关键词', 'Keyword'], ['regex', '正则', 'Regex'], ['user', '用户', 'User']];

const doc = () => (typeof document !== 'undefined' ? document : null);
const qAll = (s, r = doc()) => (r?.querySelectorAll ? [...r.querySelectorAll(s)] : []);
const getMain = () => doc()?.querySelector('main, main[role="main"]') || null;
const isQbNode = (n) => Boolean(n?.nodeType === 1 && (n.classList?.contains(QB_CLS) || n.closest?.(`.${QB_CLS}`)));
const isOwnQbMut = (m) => isQbNode(m.target) || [...(m.addedNodes || []), ...(m.removedNodes || [])].every(isQbNode);
const posNum = (v, int) => ((int ? Number.isInteger(v) : Number.isFinite(v)) && v >= 0 ? v : 0);
const fmtErr = (c) => c === 'empty' || c === 'empty-regex'
  ? L('规则不能为空', 'Empty rule')
  : c === 'too-long' ? L('最多 200 字', 'Max 200 chars') : L(`正则有误：${c}`, `Bad regex: ${c}`);

function tweetIdOf(art) {
  const s = 'a[href*="/status/"]', own = (n) => n?.closest?.('article') === art && !R.isInsideQuotedTweet(n, art);
  const idOf = (a) => own(a) && (a.getAttribute('href') || '').match(/\/status\/(\d+)/)?.[1];
  for (const a of [...qAll('time', art).map((t) => own(t) && t.closest?.(s)), ...qAll(s, art)]) { const id = idOf(a); if (id) return id; }
  return null;
}

export function createXBlockModule() {
  let on = storage.get(K_EN) === '1', rules = [], ver = 0, comp = R.compileRules([]), filter = 'all';
  let pane = null, ownNodes = [], cntEl = null, ulEl = null, empEl = null, seg = null, davBtns = [];
  let host = null, started = false, bound = false, obsMain = null, obs = null;
  let stTimer = null, offScan = null, offMax = null, offBak = null;
  let davBusy = false, dimHash = '', warnEph = false, cache = new WeakMap();

  const rtScope = createScope(), actScope = createScope(), seenEls = new WeakSet();
  const rawSt = storage.getJson(K_STATS, null) || {};
  let hidden = posNum(rawSt.total, true), lastCheck = posNum(rawSt.lastCloudCheck, false);
  const seenIds = new Set(rawSt.countedIds?.filter?.((s) => typeof s === 'string' && s).slice(-MAX_IDS));

  const curDoc = () => pane?.ownerDocument || doc();
  const h = (t, p, ...c) => el(t, typeof p === 'string' ? { $doc: curDoc(), class: p } : { $doc: curDoc(), ...p }, ...c);
  const addTo = (p, ...ns) => ns.forEach((n) => p.appendChild(n));
  const toast = (m, t = 'info') => host?.showToast?.(m, t);
  const clrBn = (id) => host?.clearBanner?.(MOD_ID, id);
  const clrAllBn = () => { clrBn(BN_UPD); clrBn(BN_CNF); };
  const showBn = (id, tone, text, primaryLabel, ghostLabel, onPrimary, onGhost) =>
    host?.showBanner?.(MOD_ID, { id, tone, text, primaryLabel, ghostLabel, onPrimary, onGhost });
  const setDavDis = (d) => davBtns.forEach((b) => { b.disabled = Boolean(d); });
  const saveSt = () => storage.setJson(K_STATS, { total: hidden, countedIds: [...seenIds].slice(-MAX_IDS), lastCloudCheck: lastCheck });
  const schedSt = () => (stTimer ||= setTimeout(() => { stTimer = null; saveSt(); }, 1000));
  const flushSt = () => { if (stTimer) { clearTimeout(stTimer); stTimer = null; saveSt(); } };
  const setRules = (next) => { rules = next; ver += 1; comp = R.compileRules(next); };
  const sync = () => setRules(R.loadStoredRules(storage));
  const mutate = (patch) => { const r = R.applyRulePatch(R.loadStoredRules(storage), patch); storage.setJson(K_RULES, r.rules); setRules(r.rules); return r; };
  const unhide = () => qAll(`.${HIDE_CLS}`).forEach((n) => n.classList.remove(HIDE_CLS));
  const refresh = (clr = false) => { if (pane) render(); if (on) { if (clr) unhide(); scan(); } };
  const updCount = () => { if (cntEl) cntEl.textContent = L(`共 ${rules.length} 条 · 已屏蔽 ${hidden}`, `${rules.length} rules · ${hidden} hidden`); };

  function countOnce(art) {
    const id = tweetIdOf(art), key = id || art, set = id ? seenIds : seenEls;
    if (set.has(key)) return;
    set.add(key);
    if (id) while (seenIds.size > MAX_IDS) seenIds.delete(seenIds.values().next().value);
    hidden += 1; schedSt(); updCount();
  }

  function addRule(type, rawVal, syncFilter, okMsg) {
    const v = R.normalizeAndValidateRule({ type, value: rawVal });
    if (!v.ok) return toast(fmtErr(v.error), 'err'), false;
    if (v.type === 'name' && R.isShortDisplayName(v.value) && !confirm(L(`「${v.value}」仅 1 字，添加？`, `Add 1-char "${v.value}"?`))) return false;
    const rule = { type: v.type, value: v.value }, { added } = mutate({ add: [rule] });
    if (added) {
      const dt = R.getRuleDisplayType(rule);
      if (syncFilter && filter !== 'all' && filter !== dt) { filter = dt; seg?.setValue(dt); }
      if (pane) render();
      schedBak();
    }
    scan();
    toast(added ? (okMsg ? okMsg(v.value) : L('已添加', 'Added')) : L(`「${v.value}」已存在`, `"${v.value}" exists`), added ? 'ok' : 'info');
    return true;
  }

  function schedBak() {
    offBak?.(); offBak = null;
    const cfg = getDav();
    if (!cfg.autoBackup || !cfg.base) return;
    offBak = actScope.timer(() => {
      offBak = null; sync();
      const c = getDav();
      if (on && c.autoBackup && c.base && rules.length) runBackup({ silent: true });
    }, AUTO_BAK_MS);
  }

  async function runDav(task, opts = {}) {
    const { silent = false, fail = '', prepare } = opts;
    if (davBusy) return !silent && toast(L('同步中…', 'Syncing...'));
    const cfg = getDav();
    if (!cfg.base) return !silent && toast(L('请填 WebDAV 地址', 'Enter URL'), 'err');
    if (prepare && prepare(cfg) === false) return;
    let retry = false;
    davBusy = true; setDavDis(true);
    try { await task(cfg); } catch (err) {
      if (err?.code === 'INSECURE_LAN' && !silent && confirm(L('允许局域网 HTTP？', 'Allow LAN HTTP?'))) {
        setDav({ ...cfg, allowInsecureLan: true }); retry = true;
      } else toast(silent ? L('自动备份失败', 'Auto-sync failed') : fail + (err?.message || String(err)), 'err');
    } finally { davBusy = false; setDavDis(false); }
    if (retry) return runDav(task, opts);
  }

  const newMsg = (n) => L(`云端有 ${n} 条新规则`, `Cloud has ${n} new`);
  const mergeCloud = (id, remoteRules, hash, base, msg) => {
    clrBn(id);
    const m = mutate({ add: remoteRules });
    if (hash) { const cur = getDav(); if (cur.base === base) setDav({ ...cur, lastSyncedHash: hash }); }
    refresh(); toast(msg(m.added), hash ? 'ok' : 'info');
  };

  function runBackup({ silent = false, force = false } = {}) {
    return runDav(async (cfg) => {
      const res = await D.backupRulesToWebdav({ cfg, localRules: rules, silent, force });
      if (res.status === 'skipped-empty') return;
      if (res.status === 'conflict') {
        const msg = newMsg(res.remoteOnly.length), forceUp = () => runBackup({ force: true });
        if (host?.showBanner) {
          const b = showBn(BN_CNF, 'warn', msg, L('合并后上传', 'Merge & Upload'), L('覆盖云端', 'Overwrite'),
            () => { mergeCloud(BN_CNF, res.remoteRules, '', '', (a) => L(`合并 ${a} 条，上传中…`, `Merged ${a}...`)); forceUp(); },
            () => { clrBn(BN_CNF); forceUp(); }
          );
          if (!silent) { b?.scrollIntoView?.({ block: 'nearest' }); toast(msg + L('，请顶部确认', '; confirm at top'), 'warn'); }
        } else if (!silent) toast(msg, 'warn');
        return;
      }
      clrBn(BN_CNF); toast(silent ? L('已自动备份', 'Auto-synced') : L('已备份', 'Backed up'), 'ok');
    }, {
      silent, fail: L('备份失败：', 'Failed: '),
      // 备份前同步磁盘规则，防止旧闭包击穿跨 Tab lastSyncedHash
      prepare: () => (sync(), Boolean(rules.length || force || (!silent && confirm(L('本地为空，覆盖云端？', 'Overwrite cloud with empty?')) && (force = true))))
    });
  }

  function checkCloud() {
    const cfg = getDav();
    if (!on || !cfg.base || Date.now() - lastCheck < D.CLOUD_CHECK_INTERVAL) return;
    const mark = () => { lastCheck = Date.now(); schedSt(); };
    D.checkCloudRulesUpdate({ cfg, localRules: rules, dismissedHash: dimHash }).then((res) => {
      mark();
      if (!on || !res.hasUpdate) return;
      showBn(BN_UPD, 'info', newMsg(res.remoteOnly.length),
        L('合并到本地', 'Merge'), L('忽略', 'Ignore'),
        () => mergeCloud(BN_UPD, res.remoteRules, res.remoteHash, cfg.base, (a) => L(`已合并 ${a} 条`, `Merged ${a}`)),
        () => { dimHash = res.remoteHash || ''; clrBn(BN_UPD); }
      );
    }).catch(mark);
  }

  function attachQb(art, dn) {
    if (!dn?.host || dn.host.querySelector(`.${QB_CLS}`)) return;
    const d = dn.host.ownerDocument || doc(), label = L('屏蔽此用户', 'Filter user');
    const stop = (e) => (e.preventDefault(), e.stopPropagation());
    dn.host.appendChild(el('button', {
      $doc: d, type: 'button', class: QB_CLS, title: label, 'aria-label': label,
      onPointerdown: stop, onMousedown: stop,
      onClick: (e) => {
        stop(e);
        // 实时提取，防止虚拟列表复用读到旧昵称
        const name = R.extractDisplayName(art)?.name?.trim() || '';
        if (!name) return toast(L('未提取到用户名', 'No name'), 'err');
        addRule('name', name, false, (v) => L(`已屏蔽「${v}」`, `Filtered "${v}"`));
      }
    }, createSvgEl('quickBlock', d)));
  }

  function scan() {
    if (!on || !doc()) return;
    // 双向清理：移除虚拟列表复用为非推文槽位的残留隐藏类
    for (const n of qAll(`.${HIDE_CLS}`)) if (!n.matches?.('article') && !n.querySelector?.('article')) n.classList.remove(HIDE_CLS);
    for (const art of qAll('article:not(article article)', getMain() || doc())) {
      const box = resolveTweetContainer(art);
      if (!box) continue;
      const dn = R.extractDisplayName(art);
      if (dn) attachQb(art, dn);
      if (!rules.length) { box.classList.remove(HIDE_CLS); cache.set(art, { ver, sig: '' }); continue; }
      const { nameText, contentText } = R.collectTweetTexts(art), sig = nameText + '\u0000' + contentText, hit = cache.get(art);
      if (hit?.ver === ver && hit.sig === sig) continue;
      const hide = R.matchTweet(comp, nameText, contentText);
      cache.set(art, { ver, sig });
      if (hide) { if (!box.classList.contains(HIDE_CLS)) { box.classList.add(HIDE_CLS); countOnce(art); } }
      else box.classList.remove(HIDE_CLS);
    }
  }

  function schedScan() {
    if (!on) return;
    offScan?.();
    const run = () => { offScan?.(); offMax?.(); offScan = offMax = null; scan(); };
    offScan = actScope.timer(run, SCAN_MS);
    offMax ||= actScope.timer(run, SCAN_MAX_MS);
  }

  function ensureObs(rescan = false) {
    if (!on || !doc()) return;
    const t = getMain() || doc().body;
    if (!t) return;
    if (!obs && typeof MutationObserver === 'function') obs = new MutationObserver((ms) => { if (on && ms.some((m) => !isOwnQbMut(m))) schedScan(); });
    if (!obs) return scan();
    if (obsMain === t && t.isConnected) { if (rescan) schedScan(); return; }
    obs.disconnect(); obs.observe(t, { childList: true, subtree: true }); obsMain = t;
    scan();
  }

  function deactivate() {
    actScope.dispose(); offScan = offMax = offBak = null;
    if (obs) try { obs.disconnect(); } catch {}
    obsMain = null; flushSt();
    qAll(`.${QB_CLS}`).forEach((b) => b.remove());
    clrAllBn(); unhide(); cache = new WeakMap();
  }

  function render() {
    if (!ulEl || !empEl) return;
    const lbl = { regex: L('正则', 'Regex'), user: L('用户', 'User'), text: L('词', 'Word') };
    updCount();
    const list = filter === 'all' ? rules : rules.filter((r) => R.getRuleDisplayType(r) === filter);
    ulEl.textContent = ''; ulEl.hidden = !list.length; empEl.hidden = Boolean(list.length);
    if (!list.length) { empEl.textContent = rules.length ? L('当前分类暂无规则', 'No rules here') : L('暂无屏蔽规则，在上方添加或导入规则', 'No rules yet'); return; }
    for (const r of list) {
      const dt = R.getRuleDisplayType(r);
      ulEl.appendChild(h('li', 'xtb-rule',
        h('span', { class: 'xtb-rule__type', 'data-type': dt, text: lbl[dt] || lbl.text }),
        h('span', { class: 'xtb-rule__text', text: r.value, title: r.value }),
        h('button', {
          type: 'button', class: 'xtb-iconbtn xtb-rule__del', 'aria-label': L(`删除 ${r.value}`, `Remove ${r.value}`),
          onClick: () => { mutate({ remove: [r] }); refresh(true); schedBak(); }
        }, createSvgEl('close', curDoc()))
      ));
    }
  }

  function importText(text) {
    const items = R.parseImportText(text, { user: 'name', regex: 'regex' }[filter] || 'content');
    if (!items.length) return toast(L('无有效规则', 'No valid rules'), 'err'), false;
    const { added, skippedDup: d, skippedInvalid: inv } = mutate({ add: items });
    if (on) scan();
    if (added) schedBak();
    const p = [L(`新增 ${added}`, `Added ${added}`), d && L(`重复 ${d}`, `${d} dup`), inv && L(`无效 ${inv}`, `${inv} invalid`)].filter(Boolean);
    toast(p.join(L('，', ', ')), added ? 'ok' : inv ? 'err' : 'info');
    return added > 0 || d > 0;
  }

  function buildPane(body) {
    ownNodes.forEach((n) => n.parentNode === body && body.removeChild(n));
    ownNodes = []; pane = body;
    const btn = (v, text, onClick, ex) => h('button', { type: 'button', class: `xtb-btn xtb-btn--${v}`, text, onClick, ...ex });
    const smBtn = (v, text, onClick, ex) => btn(`${v} xtb-btn--sm`, text, onClick, ex);
    const subActs = (...c) => h('div', { class: 'xtb-actions', style: { borderTop: '0', paddingTop: '12px' } }, ...c);
    const track = (n) => (ownNodes.push(n), n);
    const mkSec = (title) => { const s = track(buildSection(body, title)); s.hidden = true; return s; };
    const setFold = (trig, sec, open, f) => { sec.hidden = !open; trig.setAttribute('aria-expanded', String(open)); if (open) f?.focus(); };

    // 1. 主规则区（保留 shell 的 .xtb-pane__head）
    const rulesSec = track(buildSection(body));
    const ph = { text: L('屏蔽关键词', 'Keyword'), regex: L('正则，如 广告|推广', 'Regex'), user: L('用户名或 @handle', 'User') };
    const sel = h('select', { class: 'xtb-select', 'aria-label': L('类型', 'Type'), onChange: () => { inp.placeholder = ph[sel.value] || ph.text; } },
      TYPES.map(([v, z, e]) => h('option', { value: v, text: L(z, e) }))
    );
    const onAdd = () => { if (inp.value.trim() && addRule(sel.value, inp.value, true)) inp.value = ''; };
    const inp = h('input', {
      class: 'xtb-input', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: ph.text, 'aria-label': L('规则', 'Rule'),
      onKeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onAdd(); } }
    });
    const meta = h('div', 'xtb-rules__meta');
    seg = buildSegmented(meta, {
      ariaLabel: L('筛选', 'Filter'), value: filter, doc: curDoc(),
      options: [['all', '全部', 'All'], ...TYPES].map(([value, z, e]) => ({ value, label: L(z, e) })),
      onChange: (next) => { filter = next; render(); }
    });
    cntEl = meta.appendChild(h('span', 'xtb-rules__count'));
    ulEl = h('ul', 'xtb-rules'); empEl = h('div', 'xtb-empty');
    addTo(rulesSec, h('div', 'xtb-field', h('div', 'xtb-field__group', sel, inp), btn('primary', L('添加', 'Add'), onAdd)), meta, ulEl, empEl);

    // 2. 底部操作行
    const impTrig = smBtn('secondary', L('导入规则', 'Import'), () => setFold(impTrig, impSec, impSec.hidden, impTa), { 'aria-expanded': 'false' });
    const davTrig = smBtn('secondary', L('WebDAV 同步', 'WebDAV'), () => setFold(davTrig, davSec, davSec.hidden, dav.base), { 'aria-expanded': 'false' });
    body.appendChild(track(h('div', 'xtb-actions',
      smBtn('ghost xtb-actions__lead', L('导出规则', 'Export'), () => {
        sync(); render();
        const t = JSON.stringify(rules);
        (globalThis.navigator?.clipboard?.writeText ? globalThis.navigator.clipboard.writeText(t) : Promise.reject())
          .then(() => toast(L('已复制', 'Copied'), 'ok')).catch(() => prompt(L('复制：', 'Copy:'), t));
      }),
      impTrig, davTrig,
      smBtn('danger', L('清空规则', 'Clear'), () => {
        if (!rules.length) return toast(L('暂无规则', 'No rules'));
        if (!confirm(L('清空全部规则？', 'Clear all?'))) return;
        // 清空不触发自动备份
        storage.setJson(K_RULES, []); setRules([]); filter = 'all'; seg?.setValue('all');
        refresh(true); toast(L('已清空', 'Cleared'), 'ok');
      })
    )));

    // 3. 批量导入
    const impSec = mkSec(L('批量导入', 'Import'));
    const impTa = h('textarea', {
      class: 'xtb-input', rows: '4', style: 'width:100%;height:auto;min-height:88px;padding:8px 12px;resize:vertical;font:inherit',
      placeholder: L('每行一条关键词或 /正则/，或 JSON', 'One rule/line or JSON'), 'aria-label': L('导入', 'Import')
    });
    const closeImp = () => { setFold(impTrig, impSec, false); impTa.value = ''; };
    addTo(impSec, impTa, subActs(
      smBtn('ghost', L('取消', 'Cancel'), closeImp),
      smBtn('secondary', L('确认导入', 'Import'), () => { if (importText(impTa.value)) { closeImp(); render(); } })
    ));

    // 4. WebDAV 同步
    const davSec = mkSec(L('WebDAV 同步', 'WebDAV Sync'));
    const cfg = getDav(), dav = {};
    const saveCfg = () => {
      const prev = getDav(), base = dav.base.value.trim(), same = base === prev.base;
      const res = setDav({
        base, username: dav.user.value.trim(), password: dav.pass.value, autoBackup: autoRow.input.checked,
        allowInsecureLan: same && prev.allowInsecureLan, lastSyncedHash: same ? prev.lastSyncedHash : ''
      });
      if (res.ephemeral && !warnEph) { warnEph = true; toast(L('无 GM 存储，凭据仅本次有效', 'Session only'), 'warn'); }
    };
    for (const [k, type, value, placeholder] of [
      ['base', 'url', cfg.base, 'https://dav.example.com/'],
      ['user', 'text', cfg.username, L('用户名', 'Username')],
      ['pass', 'password', cfg.password, L('密码或授权码', 'Password')]
    ]) dav[k] = h('input', {
      class: 'xtb-input', type, autocomplete: k === 'pass' ? 'new-password' : 'off',
      value, placeholder, 'aria-label': placeholder, style: { flex: '1' }, onChange: saveCfg
    });
    addTo(davSec, h('div', 'xtb-field', dav.base), h('div', { class: 'xtb-field', style: { marginTop: '8px' } }, dav.user, dav.pass));
    const autoRow = buildSwitchRow(davSec, {
      label: L('自动备份', 'Auto-backup'), hint: L('编辑后 1 分钟同步', 'Sync 1m after edit'),
      checked: Boolean(cfg.autoBackup), onChange: saveCfg
    });
    if (!gmStorage.available) davSec.appendChild(h('span', { class: 'xtb-row__hint', text: L('无 GM 存储，仅本次有效。', 'Session only.') }));
    davBtns = [
      ['ghost xtb-actions__lead', L('测试连接', 'Test'), () => runDav(async (c) => { await D.testWebdavConnection({ cfg: c }); toast(L('连接正常', 'Connected'), 'ok'); }, { fail: L('连接失败：', 'Failed: ') })],
      ['secondary', L('从云端恢复', 'Restore'), () => runDav(async (c) => {
        const { rules: clean } = await D.restoreRulesFromWebdav({ cfg: c });
        storage.setJson(K_RULES, clean); setRules(clean); refresh(true); clrAllBn(); toast(L('已恢复', 'Restored'), 'ok');
      }, { fail: L('恢复失败：', 'Failed: '), prepare: () => confirm(L('用云端覆盖本地？', 'Overwrite local?')) })],
      ['secondary', L('备份到云端', 'Backup'), () => runBackup()]
    ].map(([v, txt, fn]) => smBtn(v, txt, () => { saveCfg(); fn(); }));
    davSec.appendChild(subActs(davBtns));
    setDavDis(davBusy); render();
  }

  return {
    id: MOD_ID,
    get name() { return L('关键词屏蔽', 'Keyword Filter'); },
    get desc() { return L('命中关键词、正则或用户名的帖子将被自动折叠。', 'Collapse posts matching your keywords, regex rules, or usernames.'); },
    icon: 'block',
    isEnabled: () => on,
    setEnabled(v) {
      on = Boolean(v); storage.set(K_EN, on ? '1' : '0');
      if (on) { if (started) { ensureObs(); checkCloud(); } } else deactivate();
    },
    initEarly: () => ensureHideStyles(),
    init(hApi) {
      host = hApi || null; ensureHideStyles(); sync();
      if (pane) render();
      started = true;
      if (!bound) {
        bound = true;
        if (typeof window !== 'undefined') rtScope.on(window, 'storage', (e) => {
          if (e && (e.key === K_RULES || e.key === null)) { sync(); refresh(true); }
        });
        rtScope.add(router.onChange(() => {
          if (obsMain?.isConnected && isMediaModalPath(globalThis.location?.pathname)) return;
          ensureObs(true);
        }));
      }
      if (on) { ensureObs(); checkCloud(); }
    },
    tick: () => { if (started) ensureObs(false); },
    buildPane,
    onLangChange() {
      const label = L('屏蔽此用户', 'Filter user');
      const seen = new Set(qAll(`.${QB_CLS}`, curDoc()));
      for (const b of qAll(`.${QB_CLS}`, doc())) seen.add(b);
      for (const b of seen) { b.title = label; b.setAttribute('aria-label', label); }
    },
    destroy() { started = bound = false; rtScope.dispose(); deactivate(); }
  };
}
