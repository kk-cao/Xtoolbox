import {
  STORAGE_KEYS,
  ICONS,
  createSvgEl,
  injectStyle,
  ensureHideStyles,
  resolveTweetContainer,
  storage,
  gmStorage,
  isZh,
  L
} from '../../core/shared.js';
import { router } from '../../core/router.js';
import { XBLOCK_CSS } from './xblock.css.js';
import {
  CURRENT_DEFAULT_VERSION,
  normalizeAndValidateRule,
  isRegexRuleValue,
  sanitizeRules,
  applyRulePatch,
  compileRules,
  matchTweet,
  parseImportText,
  isShortDisplayName,
  resolveInitialEnabled,
  getDefaultRules,
  loadStoredRules,
  extractDisplayName,
  collectTweetTexts,
  isInsideQuotedTweet
} from './rules.js';
import {
  CLOUD_CHECK_INTERVAL,
  loadWebdavConfig,
  saveWebdavConfig,
  backupRulesToWebdav,
  restoreRulesFromWebdav,
  checkCloudRulesUpdate
} from './webdav.js';

const MAX_COUNTED_IDS = 3000;
const SCAN_THROTTLE_MS = 80;
const SCAN_MAX_WAIT_MS = 200;
const AUTO_BACKUP_DELAY_MS = 60000;

export function createXBlockModule() {
  let enabled = resolveInitialEnabled(storage, gmStorage);
  let defaultsPersisted = false;
  let rulesList = [];
  let rulesVersion = 0;
  let compiledRules = compileRules([]);
  let hiddenCountSession = 0;
  let activeTab = 'name';
  let searchQuery = '';
  let menuBody = null;
  let counterEl = null;
  let hostApi = null;
  let started = false;
  let observedMain = null;
  let observer = null;
  let unsubRouter = null;
  let storageListenerBound = false;

  let scanTimer = null;
  let maxWaitTimer = null;
  let autoBackupTimer = null;
  let persistCountedTimer = null;

  let webdavBusy = false;
  let dismissedCloudHash = '';
  let warnedEphemeral = false;

  let articleCache = new WeakMap();
  const countedEls = new WeakSet();
  const countedIds = new Set();

  // 初始化已计数推文 ID 集合并强制限容
  const initialCounted = storage.getJson(STORAGE_KEYS.XB_COUNTED, [], Array.isArray);
  for (let i = Math.max(0, initialCounted.length - MAX_COUNTED_IDS); i < initialCounted.length; i += 1) {
    if (typeof initialCounted[i] === 'string' && initialCounted[i]) {
      countedIds.add(initialCounted[i]);
    }
  }

  function toast(msg, isError = false, duration = 2200) {
    hostApi?.showToast?.(msg, isError, duration);
  }

  function getCumulativeCount() {
    const parsed = Number.parseInt(storage.get(STORAGE_KEYS.XB_TOTAL, '0'), 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  function addCumulativeCount() {
    const next = getCumulativeCount() + 1;
    storage.set(STORAGE_KEYS.XB_TOTAL, String(next));
    return next;
  }

  function persistCounted() {
    if (persistCountedTimer) return;
    persistCountedTimer = setTimeout(() => {
      persistCountedTimer = null;
      storage.setJson(STORAGE_KEYS.XB_COUNTED, Array.from(countedIds).slice(-MAX_COUNTED_IDS));
    }, 1500);
  }

  function addCountedId(id) {
    if (countedIds.has(id)) return false;
    countedIds.add(id);
    while (countedIds.size > MAX_COUNTED_IDS) {
      const oldest = countedIds.values().next().value;
      if (oldest === undefined) break;
      countedIds.delete(oldest);
    }
    persistCounted();
    return true;
  }

  function tweetIdOf(article) {
    if (!article || typeof article.querySelector !== 'function') return null;

    // 优先锚定主推文 <time> 所在状态链接，隔离引用推文链接
    const times = article.querySelectorAll('time');
    for (let i = 0; i < times.length; i += 1) {
      const t = times[i];
      if (t.closest?.('article') !== article || isInsideQuotedTweet(t, article)) continue;
      const anchor = t.closest?.('a[href*="/status/"]');
      if (anchor && anchor.closest?.('article') === article && !isInsideQuotedTweet(anchor, article)) {
        const m = (anchor.getAttribute('href') || '').match(/\/status\/(\d+)/);
        if (m) return m[1];
      }
    }

    const links = article.querySelectorAll('a[href*="/status/"]');
    for (let i = 0; i < links.length; i += 1) {
      const a = links[i];
      if (a.closest?.('article') !== article || isInsideQuotedTweet(a, article)) continue;
      const m = (a.getAttribute('href') || '').match(/\/status\/(\d+)/);
      if (m) return m[1];
    }
    return null;
  }

  function countOnce(article) {
    const id = tweetIdOf(article);
    if (id) {
      if (!addCountedId(id)) return;
    } else {
      if (countedEls.has(article)) return;
      countedEls.add(article);
    }
    hiddenCountSession += 1;
    addCumulativeCount();
    updateCounterUI();
  }

  function setRulesInMemory(nextRules) {
    rulesList = nextRules;
    rulesVersion += 1;
    compiledRules = compileRules(rulesList);
  }

  function ensureRulesLoaded(persistDefaults) {
    const loaded = loadStoredRules(storage, {
      isZhLocale: isZh(),
      persistDefaults: Boolean(persistDefaults)
    });
    if (persistDefaults) defaultsPersisted = true;
    setRulesInMemory(loaded);
  }

  function syncRulesFromStorage() {
    if (!storage.has(STORAGE_KEYS.XB_RULES)) return;
    const diskRules = loadStoredRules(storage, {
      isZhLocale: isZh(),
      persistDefaults: false
    });
    setRulesInMemory(diskRules);
  }

  function onStorageEvent(e) {
    if (!e || (e.key !== STORAGE_KEYS.XB_RULES && e.key !== null)) return;
    const diskRules = loadStoredRules(storage, {
      isZhLocale: isZh(),
      persistDefaults: false
    });
    setRulesInMemory(diskRules);
    if (menuBody) renderRuleTabsAndList();
    if (enabled) {
      unhideAll();
      scanAndHideTweets();
    }
  }

  /**
   * 写入前重读最新 storage 并应用本次增删，防止多 Tab 互覆。
   */
  function mutateRules(patch) {
    if (!defaultsPersisted) {
      ensureRulesLoaded(true);
    }
    const diskRules = loadStoredRules(storage, {
      isZhLocale: isZh(),
      persistDefaults: true
    });
    const result = applyRulePatch(diskRules, patch);
    storage.setJson(STORAGE_KEYS.XB_RULES, result.rules);
    setRulesInMemory(result.rules);
    return result;
  }

  function resetToDefaults() {
    const defaults = getDefaultRules(isZh());
    storage.setJson(STORAGE_KEYS.XB_RULES, defaults);
    if (isZh()) {
      storage.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
    }
    defaultsPersisted = true;
    setRulesInMemory(defaults);
    return defaults;
  }

  function replaceRulesFromCloud(cloudRules) {
    const clean = sanitizeRules(cloudRules);
    storage.setJson(STORAGE_KEYS.XB_RULES, clean);
    if (isZh()) {
      storage.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
    }
    defaultsPersisted = true;
    setRulesInMemory(clean);
  }

  function copyToClipboard(str) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(str);
    }
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = str;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('copy-failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function unhideAll() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.xtk-hide-xb').forEach((el) => {
      el.classList.remove('xtk-hide-xb');
    });
  }

  function removeQuickBlockButtons() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.xtk-qb-btn').forEach((btn) => btn.remove());
  }

  function clearScanTimers() {
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    if (maxWaitTimer) {
      clearTimeout(maxWaitTimer);
      maxWaitTimer = null;
    }
  }

  function formatRuleError(code) {
    if (code === 'empty' || code === 'empty-regex') {
      return L('规则不能为空或仅包含斜杠。', 'Rule cannot be empty or bare slashes.');
    }
    if (code === 'too-long') {
      return L('规则长度不能超过 200 个字符。', 'Rule length cannot exceed 200 characters.');
    }
    return L(`正则表达式格式有误：${code}`, `Invalid regex: ${code}`);
  }

  function setWebdavButtonsDisabled(disabled) {
    if (!menuBody) return;
    const b1 = menuBody.querySelector('[data-r="webdav-backup"]');
    const b2 = menuBody.querySelector('[data-r="webdav-restore"]');
    if (b1) b1.disabled = disabled;
    if (b2) b2.disabled = disabled;
  }

  function scheduleAutoBackup() {
    if (autoBackupTimer) {
      clearTimeout(autoBackupTimer);
      autoBackupTimer = null;
    }
    const cfg = loadWebdavConfig({ storage, gmStorage });
    if (!cfg.autoBackup || !cfg.base) return;
    autoBackupTimer = setTimeout(() => {
      autoBackupTimer = null;
      syncRulesFromStorage();
      const latestCfg = loadWebdavConfig({ storage, gmStorage });
      if (!enabled || !latestCfg.autoBackup || !latestCfg.base || rulesList.length === 0) return;
      runBackup({ silent: true });
    }, AUTO_BACKUP_DELAY_MS);
  }

  async function runBackup({ silent = false, force = false } = {}) {
    if (webdavBusy) {
      if (!silent) toast(L('WebDAV 正在同步中，请稍候…', 'WebDAV sync in progress...'), false);
      return;
    }

    // 备份前先同步磁盘最新规则，防止陈旧闭包击穿跨 Tab 共享的 lastSyncedHash
    syncRulesFromStorage();
    let cfg = loadWebdavConfig({ storage, gmStorage });
    if (!cfg.base) {
      if (!silent) toast(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'), true);
      return;
    }
    if (rulesList.length === 0 && !force) {
      if (silent) return;
      const ok = confirm(
        L(
          '当前本地规则为空，确定要用空列表覆盖云端备份吗？',
          'Local rules are empty. Overwrite cloud backup with an empty list?'
        )
      );
      if (!ok) return;
      force = true;
    }

    webdavBusy = true;
    setWebdavButtonsDisabled(true);
    try {
      const result = await backupRulesToWebdav(
        { cfg, localRules: rulesList, silent, force },
        { storage, gmStorage }
      );

      if (result.status === 'skipped-empty') return;

      if (result.status === 'conflict') {
        const addedCount = result.remoteOnly.length;
        if (hostApi?.showBanner) {
          hostApi.showBanner({
            id: 'xb-cloud-conflict',
            text: L(
              `云端备份已变更，包含 ${addedCount} 条本地没有的新规则。为防误覆写，请选择处理方式：`,
              `Cloud backup changed with ${addedCount} rule(s) missing locally. Choose how to sync:`
            ),
            primaryLabel: L('合并后上传', 'Merge & Upload'),
            secondaryLabel: L('强制覆盖云端', 'Force Overwrite'),
            onPrimary: () => {
              const merged = mutateRules({ add: result.remoteRules });
              if (menuBody) renderRuleTabsAndList();
              scanAndHideTweets();
              toast(L(`已合并 ${merged.added} 条规则，正在上传…`, `Merged ${merged.added} rules, uploading...`), false);
              runBackup({ silent: false, force: true });
            },
            onSecondary: () => {
              runBackup({ silent: false, force: true });
            }
          });
        } else if (!silent) {
          toast(
            L(`云端存在 ${addedCount} 条新增规则，已中止覆盖。`, `Cloud has ${addedCount} new rules; overwrite aborted.`),
            true
          );
        }
        return;
      }

      hostApi?.clearBanner?.('xb-cloud-conflict');
      toast(
        silent ? L('☁ 已自动备份', '☁ Synced to WebDAV') : L('已备份到 WebDAV。', 'Backed up to WebDAV.'),
        false
      );
    } catch (err) {
      if (err && err.code === 'INSECURE_LAN' && !silent) {
        const allow = confirm(
          L(
            '检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续备份吗？',
            'Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?'
          )
        );
        if (allow) {
          saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { storage, gmStorage });
          webdavBusy = false;
          setWebdavButtonsDisabled(false);
          return await runBackup({ silent, force });
        }
      }
      toast(
        silent
          ? L('自动备份失败', 'Auto-sync failed')
          : L('备份失败：', 'Backup failed: ') + (err?.message || String(err)),
        true,
        3200
      );
    } finally {
      webdavBusy = false;
      setWebdavButtonsDisabled(false);
    }
  }

  async function runRestore() {
    if (webdavBusy) {
      toast(L('WebDAV 正在同步中，请稍候…', 'WebDAV sync in progress...'), false);
      return;
    }

    const cfg = loadWebdavConfig({ storage, gmStorage });
    if (!cfg.base) {
      toast(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'), true);
      return;
    }
    const ok = confirm(
      L(
        '将用云端备份覆盖当前规则清单，本地未备份过的改动会丢失，确定要继续吗？',
        'Overwrite local rules with cloud backup? Unsaved local changes will be lost.'
      )
    );
    if (!ok) return;

    webdavBusy = true;
    setWebdavButtonsDisabled(true);
    try {
      const { rules } = await restoreRulesFromWebdav({ cfg }, { storage, gmStorage });
      replaceRulesFromCloud(rules);
      if (menuBody) renderRuleTabsAndList();
      unhideAll();
      scanAndHideTweets();
      toast(L('已从 WebDAV 恢复。', 'Restored from WebDAV.'), false);
    } catch (err) {
      if (err && err.code === 'INSECURE_LAN') {
        const allow = confirm(
          L(
            '检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续恢复吗？',
            'Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?'
          )
        );
        if (allow) {
          saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { storage, gmStorage });
          webdavBusy = false;
          setWebdavButtonsDisabled(false);
          return await runRestore();
        }
      }
      toast(L('恢复失败：', 'Restore failed: ') + (err?.message || String(err)), true, 3200);
    } finally {
      webdavBusy = false;
      setWebdavButtonsDisabled(false);
    }
  }

  function checkCloudForUpdates() {
    if (!enabled) return;
    const cfg = loadWebdavConfig({ storage, gmStorage });
    if (!cfg.base) return;

    const parsedLast = Number.parseInt(storage.get(STORAGE_KEYS.XB_WEBDAV_CHECK, '0'), 10);
    const last = Number.isFinite(parsedLast) ? parsedLast : 0;
    if (Date.now() - last < CLOUD_CHECK_INTERVAL) return;

    checkCloudRulesUpdate(
      { cfg, localRules: rulesList, dismissedHash: dismissedCloudHash },
      { storage, gmStorage }
    )
      .then((res) => {
        storage.set(STORAGE_KEYS.XB_WEBDAV_CHECK, String(Date.now()));
        if (!enabled || !res.hasUpdate) return;
        hostApi?.showBanner?.({
          id: 'xb-cloud-update',
          text: L(
            `云端备份有 ${res.remoteOnly.length} 条本地未包含的新规则（云端共 ${res.remoteRules.length} 条 / 本地 ${rulesList.length} 条）。`,
            `Cloud backup has ${res.remoteOnly.length} new rule(s) (cloud: ${res.remoteRules.length}, local: ${rulesList.length}).`
          ),
          primaryLabel: L('合并到本地', 'Merge'),
          secondaryLabel: L('忽略', 'Ignore'),
          onPrimary: () => {
            const merged = mutateRules({ add: res.remoteRules });
            if (res.remoteHash) {
              const latestCfg = loadWebdavConfig({ storage, gmStorage });
              if (latestCfg.base === cfg.base) {
                saveWebdavConfig(
                  Object.assign({}, latestCfg, { lastSyncedHash: res.remoteHash }),
                  { storage, gmStorage }
                );
              }
            }
            if (menuBody) renderRuleTabsAndList();
            scanAndHideTweets();
            toast(L(`已合并 ${merged.added} 条新规则`, `Merged ${merged.added} new rules`), false);
          },
          onSecondary: () => {
            dismissedCloudHash = res.remoteHash || '';
          }
        });
      })
      .catch(() => {
        storage.set(STORAGE_KEYS.XB_WEBDAV_CHECK, String(Date.now()));
      });
  }

  function attachQuickBlockButton(article, dnInfo) {
    if (!dnInfo || !dnInfo.host || dnInfo.host.querySelector('.xtk-qb-btn')) return;
    const qb = document.createElement('span');
    qb.className = 'xtk-qb-btn';
    qb.title = L('一键屏蔽此昵称关键词', 'Filter this display name');
    const svg = createSvgEl('block', document);
    if (svg) qb.appendChild(svg);

    const stop = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    qb.addEventListener('pointerdown', stop);
    qb.addEventListener('mousedown', stop);
    qb.addEventListener('click', (e) => {
      stop(e);
      // 仅信任实时提取结果，避免虚拟列表复用节点读到旧闭包昵称
      const latest = extractDisplayName(article);
      const displayName = latest?.name?.trim() || '';
      if (!displayName) {
        toast(L('未能提取到有效昵称', 'Could not extract display name'), true);
        return;
      }

      const validated = normalizeAndValidateRule({ type: 'name', value: displayName });
      if (!validated.ok) {
        toast(formatRuleError(validated.error), true);
        return;
      }

      if (isShortDisplayName(validated.value)) {
        const confirmed = confirm(
          L(
            `昵称「${validated.value}」仅有 1 个字符，屏蔽后可能误伤大量无关推文，确定要添加吗？`,
            `Display name "${validated.value}" is only 1 character and may hide many unrelated posts. Add anyway?`
          )
        );
        if (!confirmed) return;
      }

      const res = mutateRules({ add: [{ type: 'name', value: validated.value }] });
      if (res.added > 0) {
        if (menuBody) renderRuleTabsAndList();
        scheduleAutoBackup();
      }
      scanAndHideTweets();
      toast(
        res.added === 0
          ? L(`「${validated.value}」已在屏蔽列表中`, `"${validated.value}" is already filtered`)
          : L(`已屏蔽昵称含「${validated.value}」的内容`, `Filtered "${validated.value}"`),
        false
      );
    });
    dnInfo.host.appendChild(qb);
  }

  function scanAndHideTweets() {
    if (!enabled || typeof document === 'undefined') return;

    // 清理被虚拟列表复用为非推文槽位的外层残留 .xtk-hide-xb
    const hiddenEls = document.querySelectorAll('.xtk-hide-xb');
    for (let i = 0; i < hiddenEls.length; i += 1) {
      const el = hiddenEls[i];
      if (!el.matches?.('article') && !el.querySelector?.('article')) {
        el.classList.remove('xtk-hide-xb');
      }
    }

    const scope = document.querySelector('main, main[role="main"]') || document;
    const articles = scope.querySelectorAll('article:not(article article)');

    for (let i = 0; i < articles.length; i += 1) {
      const article = articles[i];
      const container = resolveTweetContainer(article);
      if (!container) continue;

      const dnInfo = extractDisplayName(article);
      if (dnInfo) {
        attachQuickBlockButton(article, dnInfo);
      }

      if (rulesList.length === 0) {
        container.classList.remove('xtk-hide-xb');
        articleCache.set(article, { ver: rulesVersion, sig: '' });
        continue;
      }

      const { nameText, contentText } = collectTweetTexts(article);
      const sig = nameText + '\u0000' + contentText;
      const cached = articleCache.get(article);
      if (cached && cached.ver === rulesVersion && cached.sig === sig) {
        continue;
      }

      const shouldHide = matchTweet(compiledRules, nameText, contentText);
      articleCache.set(article, { ver: rulesVersion, sig });

      if (shouldHide) {
        if (!container.classList.contains('xtk-hide-xb')) {
          container.classList.add('xtk-hide-xb');
          countOnce(article);
        }
      } else {
        container.classList.remove('xtk-hide-xb');
      }
    }
  }

  function isQbMutationNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return Boolean(node.classList?.contains('xtk-qb-btn') || node.closest?.('.xtk-qb-btn'));
  }

  function isOnlyOwnQbMutation(m) {
    if (isQbMutationNode(m.target)) return true;
    const added = m.addedNodes || [];
    const removed = m.removedNodes || [];
    if (added.length === 0 && removed.length === 0) return true;
    for (let i = 0; i < added.length; i += 1) {
      if (!isQbMutationNode(added[i])) return false;
    }
    for (let i = 0; i < removed.length; i += 1) {
      if (!isQbMutationNode(removed[i])) return false;
    }
    return true;
  }

  function scheduleScan() {
    if (!enabled) return;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      clearScanTimers();
      scanAndHideTweets();
    }, SCAN_THROTTLE_MS);

    if (!maxWaitTimer) {
      maxWaitTimer = setTimeout(() => {
        clearScanTimers();
        scanAndHideTweets();
      }, SCAN_MAX_WAIT_MS);
    }
  }

  function ensureObserver() {
    if (observer || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver((mutations) => {
      if (!enabled) return;
      for (let i = 0; i < mutations.length; i += 1) {
        if (!isOnlyOwnQbMutation(mutations[i])) {
          scheduleScan();
          return;
        }
      }
    });
  }

  function startObserver() {
    if (!enabled || typeof document === 'undefined') return;
    const target = document.querySelector('main, main[role="main"]') || document.body;
    if (!target) return;
    ensureObserver();
    if (!observer) {
      scanAndHideTweets();
      return;
    }
    if (observedMain === target && target.isConnected) return;
    observer.disconnect();
    observer.observe(target, { childList: true, subtree: true });
    observedMain = target;
    scanAndHideTweets();
  }

  function stopObserver() {
    clearScanTimers();
    if (observer) {
      try { observer.disconnect(); } catch {}
    }
    observedMain = null;
  }

  function tick() {
    if (!started || !enabled || typeof document === 'undefined') return;
    const main = document.querySelector('main, main[role="main"]');
    if (!observedMain || !observedMain.isConnected || (main && observedMain !== main)) {
      startObserver();
    }
  }

  function updateCounterUI() {
    if (!counterEl) return;
    counterEl.textContent = '';
    const total = getCumulativeCount();
    if (isZh()) {
      counterEl.append(
        document.createTextNode('本次已拦截: '),
        createBoldText(hiddenCountSession),
        document.createTextNode(' 条 \u00A0|\u00A0 累计总拦截: '),
        createBoldText(total),
        document.createTextNode(' 条')
      );
    } else {
      counterEl.append(
        document.createTextNode('Session: '),
        createBoldText(hiddenCountSession),
        document.createTextNode(' \u00A0|\u00A0 Total hidden: '),
        createBoldText(total)
      );
    }
  }

  function createBoldText(val) {
    const b = document.createElement('b');
    b.textContent = String(val);
    return b;
  }

  function renderRuleTabsAndList() {
    if (!menuBody) return;
    const q = (r) => menuBody.querySelector(`[data-r="${r}"]`);
    const listContainer = q('list');
    const tabNameEl = q('tab-name');
    const tabContentEl = q('tab-content');
    if (!listContainer || !tabNameEl || !tabContentEl) return;

    const nameCount = rulesList.filter((r) => r.type === 'name').length;
    const contentCount = rulesList.filter((r) => r.type === 'content').length;
    tabNameEl.textContent = `${L('昵称规则', 'Names')} (${nameCount})`;
    tabContentEl.textContent = `${L('正文规则', 'Posts')} (${contentCount})`;
    tabNameEl.classList.toggle('active', activeTab === 'name');
    tabContentEl.classList.toggle('active', activeTab === 'content');

    listContainer.textContent = '';
    const lowerQuery = searchQuery.toLowerCase();
    const filteredRules = rulesList.filter(
      (r) => r.type === activeTab && r.value.toLowerCase().includes(lowerQuery)
    );
    if (filteredRules.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'xtk-empty';
      emptyEl.textContent = L('暂无匹配的规则', 'No matching rules');
      listContainer.appendChild(emptyEl);
      return;
    }

    filteredRules.forEach((rule) => {
      const item = document.createElement('div');
      item.className = 'xtk-li';

      const textContainer = document.createElement('div');
      textContainer.className = 'xtk-li-t';
      if (isRegexRuleValue(rule.value)) {
        const tag = document.createElement('span');
        tag.className = 'xtk-tag-re';
        tag.textContent = L('正则', 'Regex');
        textContainer.appendChild(tag);
      }
      textContainer.appendChild(document.createTextNode(rule.value));

      const delBtn = document.createElement('span');
      delBtn.className = 'xtk-li-del';
      delBtn.textContent = L('删除', 'Remove');
      delBtn.onclick = () => {
        mutateRules({ remove: [rule] });
        renderRuleTabsAndList();
        scanAndHideTweets();
        scheduleAutoBackup();
      };

      item.appendChild(textContainer);
      item.appendChild(delBtn);
      listContainer.appendChild(item);
    });
  }

  function importRulesFromText(text) {
    const incoming = parseImportText(text, activeTab);
    if (incoming.length === 0) {
      toast(L('没有识别到有效的规则，请检查粘贴的内容格式。', 'No valid rules found. Please check the format.'), true, 3000);
      return false;
    }
    const result = mutateRules({ add: incoming });
    scanAndHideTweets();
    if (result.added > 0) scheduleAutoBackup();

    let msg = L(`导入完成：新增 ${result.added} 条`, `Imported: ${result.added} added`);
    if (result.skippedDup) msg += L(`，跳过重复 ${result.skippedDup} 条`, `, ${result.skippedDup} duplicates skipped`);
    if (result.skippedInvalid) msg += L(`，跳过无效规则 ${result.skippedInvalid} 条`, `, ${result.skippedInvalid} invalid skipped`);
    toast(msg + (isZh() ? '。' : '.'), result.added === 0 && result.skippedInvalid > 0, 3200);
    return result.added > 0 || result.skippedDup > 0;
  }

  function buildMenu(body) {
    menuBody = body;
    const exportLabel = L('↓ 导出规则', '↓ Export');
    body.innerHTML = `
      <div class="xtk-xb-add">
        <div class="xtk-addgroup">
          <select class="xtk-select" data-r="type" title="${L('要屏蔽的内容类型', 'Target field')}">
            <option value="name">${L('昵称', 'Name')}</option>
            <option value="content">${L('正文', 'Post')}</option>
          </select>
          <input class="xtk-input" data-r="input" type="text" placeholder="${L('拦截词，支持 /正则/', 'Keyword or /regex/')}" autocomplete="off" spellcheck="false" />
        </div>
        <button class="xtk-btn xtk-btn-primary xtk-addbtn" data-r="add" type="button">${L('添加', 'Add')}</button>
      </div>
      <div class="xtk-counter" data-r="counter"></div>
      <div class="xtk-box">
        <div class="xtk-tabs">
          <div class="xtk-tab" data-r="tab-name">${L('昵称规则', 'Names')}</div>
          <div class="xtk-tab" data-r="tab-content">${L('正文规则', 'Posts')}</div>
        </div>
        <div class="xtk-search"><input class="xtk-input xtk-input-sm" data-r="search" type="text" placeholder="${L('搜索当前列表中的规则...', 'Filter rules...')}" autocomplete="off" spellcheck="false" /></div>
        <div class="xtk-list" data-r="list"></div>
      </div>
      <div class="xtk-links">
        <span class="xtk-link" data-r="export">${exportLabel}</span>
        <span class="xtk-link" data-r="import-toggle">${L('↑ 导入规则', '↑ Import')}</span>
        <span class="xtk-link xtk-link-danger" data-r="reset">${L('↺ 恢复默认', '↺ Reset')}</span>
      </div>
      <div data-r="import-box" style="display:none; margin-top:8px;">
        <textarea class="xtk-input xtk-textarea" data-r="import-text" placeholder="${L('粘贴规则，每行一个词；也支持粘贴导出的 JSON', 'One keyword or /regex/ per line, or JSON')}"></textarea>
        <div class="xtk-btnrow">
          <button class="xtk-btn xtk-btn-primary xtk-btn-flex" data-r="import-confirm" type="button">${L('确认导入', 'Import')}</button>
          <button class="xtk-btn xtk-btn-ghost xtk-btn-flex" data-r="import-cancel" type="button">${L('取消', 'Cancel')}</button>
        </div>
      </div>
      <div class="xtk-links">
        <span class="xtk-link" data-r="webdav-toggle">${L('☁ WebDAV 备份', '☁ WebDAV Sync')}</span>
        <span class="xtk-link xtk-link-primary" data-r="feedback">${L('💬 反馈问题', '💬 Feedback')}</span>
      </div>
      <div data-r="webdav-box" style="display:none; margin-top:8px;">
        <input class="xtk-input xtk-input-sm" data-r="webdav-base" type="text" placeholder="${L('WebDAV 根地址，如 https://dav.example.com/', 'WebDAV URL, e.g. https://dav.example.com/')}" autocomplete="off" />
        <div class="xtk-btnrow" style="margin:6px 0;">
          <input class="xtk-input xtk-input-sm" data-r="webdav-user" type="text" placeholder="${L('用户名', 'Username')}" autocomplete="off" />
          <input class="xtk-input xtk-input-sm" data-r="webdav-pass" type="password" placeholder="${L('密码', 'Password')}" autocomplete="new-password" />
        </div>
        <div class="xtk-btnrow">
          <button class="xtk-btn xtk-btn-primary xtk-btn-flex" data-r="webdav-backup" type="button">${L('备份到云端', 'Backup')}</button>
          <button class="xtk-btn xtk-btn-ghost xtk-btn-flex" data-r="webdav-restore" type="button">${L('从云端恢复', 'Restore')}</button>
        </div>
        <label class="xtk-check"><input data-r="webdav-auto" type="checkbox" /> ${L('停止编辑 1 分钟后自动备份到云端', 'Auto-sync 1 min after editing')}</label>
      </div>
    `;

    const q = (r) => body.querySelector(`[data-r="${r}"]`);
    counterEl = q('counter');
    q('search').value = searchQuery;
    renderRuleTabsAndList();
    updateCounterUI();

    q('tab-name').onclick = () => {
      activeTab = 'name';
      renderRuleTabsAndList();
    };
    q('tab-content').onclick = () => {
      activeTab = 'content';
      renderRuleTabsAndList();
    };
    q('search').addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      renderRuleTabsAndList();
    });

    q('add').onclick = () => {
      const input = q('input');
      const typeSelect = q('type');
      const raw = input.value;
      const type = typeSelect.value;
      if (!raw.trim()) return;

      const validated = normalizeAndValidateRule({ type, value: raw });
      if (!validated.ok) {
        toast(formatRuleError(validated.error), true, 3000);
        return;
      }

      const res = mutateRules({ add: [{ type, value: validated.value }] });
      if (res.added > 0) {
        if (activeTab !== type) activeTab = type;
        q('search').value = '';
        searchQuery = '';
        renderRuleTabsAndList();
        scanAndHideTweets();
        scheduleAutoBackup();
      } else {
        toast(L(`「${validated.value}」已在屏蔽列表中`, `"${validated.value}" is already filtered`), false);
      }
      input.value = '';
    };

    q('input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        q('add').click();
      }
    });

    q('reset').onclick = () => {
      const ok = confirm(
        L(
          '将恢复为脚本自带的默认规则清单，确定继续吗？',
          'Reset and clear all filter rules? This will remove every custom rule.'
        )
      );
      if (!ok) return;
      // 恢复默认绝不触发 scheduleAutoBackup，防止误清云端备份
      resetToDefaults();
      if (activeTab !== 'name') activeTab = 'name';
      searchQuery = '';
      q('search').value = '';
      renderRuleTabsAndList();
      scanAndHideTweets();
      toast(L('已恢复默认规则', 'Rules reset'), false);
    };

    const exportLink = q('export');
    exportLink.onclick = () => {
      syncRulesFromStorage();
      if (menuBody) renderRuleTabsAndList();
      const text = JSON.stringify(rulesList);
      copyToClipboard(text)
        .then(() => {
          exportLink.textContent = L('已复制 ✓', 'Copied ✓');
          setTimeout(() => {
            exportLink.textContent = exportLabel;
          }, 1500);
        })
        .catch(() => {
          prompt(L('自动复制失败，请手动复制：', 'Copy manually:'), text);
        });
    };

    const importBox = q('import-box');
    const importTextarea = q('import-text');
    q('import-toggle').onclick = () => {
      const showing = importBox.style.display !== 'none';
      importBox.style.display = showing ? 'none' : 'block';
      if (!showing) importTextarea.focus();
    };
    q('import-cancel').onclick = () => {
      importBox.style.display = 'none';
      importTextarea.value = '';
    };
    q('import-confirm').onclick = () => {
      const ok = importRulesFromText(importTextarea.value);
      if (ok) {
        importTextarea.value = '';
        importBox.style.display = 'none';
        renderRuleTabsAndList();
      }
    };

    q('feedback').onclick = () => {
      const url = isZh()
        ? 'https://greasyfork.org/zh-CN/scripts/587384'
        : 'https://greasyfork.org/en/scripts/587384';
      window.open(url, '_blank', 'noopener,noreferrer');
    };

    const webdavBox = q('webdav-box');
    const webdavBaseInput = q('webdav-base');
    const webdavUserInput = q('webdav-user');
    const webdavPassInput = q('webdav-pass');
    const webdavAutoCheckbox = q('webdav-auto');

    const savedWebdavCfg = loadWebdavConfig({ storage, gmStorage });
    webdavBaseInput.value = savedWebdavCfg.base || '';
    webdavUserInput.value = savedWebdavCfg.username || '';
    webdavPassInput.value = savedWebdavCfg.password || '';
    webdavAutoCheckbox.checked = Boolean(savedWebdavCfg.autoBackup);

    function persistWebdavCfg() {
      const prev = loadWebdavConfig({ storage, gmStorage });
      const nextBase = webdavBaseInput.value.trim();
      const baseChanged = nextBase !== prev.base;
      const res = saveWebdavConfig(
        {
          base: nextBase,
          username: webdavUserInput.value.trim(),
          password: webdavPassInput.value,
          autoBackup: webdavAutoCheckbox.checked,
          allowInsecureLan: baseChanged ? false : prev.allowInsecureLan,
          lastSyncedHash: baseChanged ? '' : prev.lastSyncedHash
        },
        { storage, gmStorage }
      );
      if (res.ephemeral && !warnedEphemeral) {
        warnedEphemeral = true;
        toast(
          L(
            '当前环境无安全 GM 存储，WebDAV 凭据仅暂存本次页面内存，刷新后需重填。',
            'GM storage unavailable: WebDAV credentials are kept in memory only for this session.'
          ),
          true,
          4000
        );
      }
    }

    webdavBaseInput.addEventListener('change', persistWebdavCfg);
    webdavUserInput.addEventListener('change', persistWebdavCfg);
    webdavPassInput.addEventListener('change', persistWebdavCfg);
    webdavAutoCheckbox.addEventListener('change', persistWebdavCfg);

    q('webdav-toggle').onclick = () => {
      const showing = webdavBox.style.display !== 'none';
      webdavBox.style.display = showing ? 'none' : 'block';
    };
    q('webdav-backup').onclick = () => {
      persistWebdavCfg();
      runBackup({ silent: false });
    };
    q('webdav-restore').onclick = () => {
      persistWebdavCfg();
      runRestore();
    };
    setWebdavButtonsDisabled(webdavBusy);
  }

  function setEnabled(v) {
    const next = Boolean(v);
    enabled = next;
    storage.set(STORAGE_KEYS.XB_ENABLED, enabled ? '1' : '0');

    if (enabled) {
      if (!defaultsPersisted) {
        ensureRulesLoaded(true);
        if (menuBody) renderRuleTabsAndList();
      }
      if (started) {
        startObserver();
        checkCloudForUpdates();
      }
    } else {
      stopObserver();
      if (autoBackupTimer) {
        clearTimeout(autoBackupTimer);
        autoBackupTimer = null;
      }
      if (persistCountedTimer) {
        clearTimeout(persistCountedTimer);
        persistCountedTimer = null;
      }
      removeQuickBlockButtons();
      hostApi?.clearBanner?.('xb-cloud-update');
      hostApi?.clearBanner?.('xb-cloud-conflict');
      unhideAll();
      articleCache = new WeakMap();
    }
  }

  function initEarly() {
    injectStyle('xtk-xblock-style', XBLOCK_CSS);
    // 在 document-start 无条件执行 WebDAV 凭据迁移与明文擦除（覆盖关闭态和 twitter.com 早期跳转）
    loadWebdavConfig({ storage, gmStorage });
  }

  function init(host) {
    hostApi = host || null;
    injectStyle('xtk-xblock-style', XBLOCK_CSS);
    ensureHideStyles();

    // 禁用态初始化绝不落盘默认词库（懒落盘）
    ensureRulesLoaded(enabled);
    if (menuBody) renderRuleTabsAndList();

    started = true;
    if (!storageListenerBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('storage', onStorageEvent);
      storageListenerBound = true;
    }
    if (!unsubRouter) {
      unsubRouter = router.onChange(() => {
        if (!enabled) return;
        const main = typeof document !== 'undefined' ? document.querySelector('main, main[role="main"]') : null;
        if (!observedMain || !observedMain.isConnected || (main && observedMain !== main)) {
          startObserver();
        } else {
          scheduleScan();
        }
      });
    }

    if (enabled) {
      startObserver();
      checkCloudForUpdates();
    }
  }

  function destroy() {
    started = false;
    stopObserver();
    if (storageListenerBound && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('storage', onStorageEvent);
      storageListenerBound = false;
    }
    if (unsubRouter) {
      unsubRouter();
      unsubRouter = null;
    }
    if (autoBackupTimer) {
      clearTimeout(autoBackupTimer);
      autoBackupTimer = null;
    }
    if (persistCountedTimer) {
      clearTimeout(persistCountedTimer);
      persistCountedTimer = null;
    }
    removeQuickBlockButtons();
    hostApi?.clearBanner?.('xb-cloud-update');
    hostApi?.clearBanner?.('xb-cloud-conflict');
    unhideAll();
    articleCache = new WeakMap();
  }

  return {
    id: 'xblock',
    get name() {
      return L('关键词屏蔽', 'Word Filter');
    },
    icon: ICONS.block,
    hasMenu: true,
    isEnabled: () => enabled,
    setEnabled,
    initEarly,
    init,
    tick,
    buildMenu,
    destroy
  };
}
