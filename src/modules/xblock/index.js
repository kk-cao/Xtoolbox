import {
  STORAGE_KEYS,
  createSvgEl,
  ensureHideStyles,
  resolveTweetContainer,
  storage,
  gmStorage,
  isZh,
  L,
  buildSection,
  buildSegmented,
  buildSwitchRow
} from '../../core/shared.js';
import { router } from '../../core/router.js';
import {
  getRuleDisplayType,
  normalizeAndValidateRule,
  sanitizeRules,
  applyRulePatch,
  compileRules,
  matchTweet,
  parseImportText,
  isShortDisplayName,
  loadStoredRules,
  extractDisplayName,
  collectTweetTexts,
  isInsideQuotedTweet
} from './rules.js';
import {
  CLOUD_CHECK_INTERVAL,
  loadWebdavConfig,
  saveWebdavConfig,
  testWebdavConnection,
  backupRulesToWebdav,
  restoreRulesFromWebdav,
  checkCloudRulesUpdate
} from './webdav.js';

const MODULE_ID = 'block';
const HIDE_CLASS = 'xtb-hide-filter';
const QB_CLASS = 'xtb-qb-btn';
const BANNER_UPDATE_ID = 'block-cloud-update';
const BANNER_CONFLICT_ID = 'block-cloud-conflict';

const MAX_COUNTED_IDS = 3000;
const SCAN_THROTTLE_MS = 80;
const SCAN_MAX_WAIT_MS = 200;
const AUTO_BACKUP_DELAY_MS = 60000;

function readStats() {
  const raw = storage.getJson(STORAGE_KEYS.FILTER_STATS, null);
  const total = Number.isInteger(raw?.total) && raw.total >= 0 ? raw.total : 0;
  const lastCloudCheck = Number.isFinite(raw?.lastCloudCheck) && raw.lastCloudCheck >= 0
    ? raw.lastCloudCheck
    : 0;
  const countedIds = Array.isArray(raw?.countedIds)
    ? raw.countedIds.filter((id) => typeof id === 'string' && id).slice(-MAX_COUNTED_IDS)
    : [];
  return { total, countedIds, lastCloudCheck };
}

export function createXBlockModule() {
  let enabled = storage.get(STORAGE_KEYS.FILTER_ENABLED) === '1';
  let rulesList = [];
  let rulesVersion = 0;
  let compiledRules = compileRules([]);
  let activeFilter = 'all';

  let paneRoot = null;
  let ownPaneNodes = [];
  let countEl = null;
  let listEl = null;
  let emptyEl = null;
  let segControl = null;
  let webdavActionButtons = [];

  let hostApi = null;
  let started = false;
  let observedMain = null;
  let observer = null;
  let unsubRouter = null;
  let storageListenerBound = false;

  let scanTimer = null;
  let maxWaitTimer = null;
  let autoBackupTimer = null;
  let persistStatsTimer = null;

  let webdavBusy = false;
  let dismissedCloudHash = '';
  let warnedEphemeral = false;

  let articleCache = new WeakMap();
  const countedEls = new WeakSet();

  const initialStats = readStats();
  let totalHiddenCount = initialStats.total;
  let lastCloudCheckAt = initialStats.lastCloudCheck;
  const countedIds = new Set(initialStats.countedIds);

  function toast(msg, tone = 'info') {
    hostApi?.showToast?.(msg, tone);
  }

  function writeStatsNow() {
    storage.setJson(STORAGE_KEYS.FILTER_STATS, {
      total: totalHiddenCount,
      countedIds: Array.from(countedIds).slice(-MAX_COUNTED_IDS),
      lastCloudCheck: lastCloudCheckAt
    });
  }

  function schedulePersistStats() {
    if (persistStatsTimer) return;
    persistStatsTimer = setTimeout(() => {
      persistStatsTimer = null;
      writeStatsNow();
    }, 1000);
  }

  function flushStats() {
    if (persistStatsTimer) {
      clearTimeout(persistStatsTimer);
      persistStatsTimer = null;
      writeStatsNow();
    }
  }

  function addCountedId(id) {
    if (countedIds.has(id)) return false;
    countedIds.add(id);
    while (countedIds.size > MAX_COUNTED_IDS) {
      const oldest = countedIds.values().next().value;
      if (oldest === undefined) break;
      countedIds.delete(oldest);
    }
    return true;
  }

  function tweetIdOf(article) {
    if (!article || typeof article.querySelectorAll !== 'function') return null;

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
    totalHiddenCount += 1;
    schedulePersistStats();
    updateCountLabel();
  }

  function setRulesInMemory(nextRules) {
    rulesList = nextRules;
    rulesVersion += 1;
    compiledRules = compileRules(rulesList);
  }

  function ensureRulesLoaded() {
    setRulesInMemory(loadStoredRules(storage));
  }

  function syncRulesFromStorage() {
    setRulesInMemory(loadStoredRules(storage));
  }

  function onStorageEvent(e) {
    if (!e || (e.key !== STORAGE_KEYS.FILTER_RULES && e.key !== null)) return;
    setRulesInMemory(loadStoredRules(storage));
    if (paneRoot) renderRuleList();
    if (enabled) {
      unhideAll();
      scanAndHideTweets();
    }
  }

  /**
   * 写入前重读最新 storage 并应用本次增删，防止多 Tab 互覆。
   */
  function mutateRules(patch) {
    const diskRules = loadStoredRules(storage);
    const result = applyRulePatch(diskRules, patch);
    storage.setJson(STORAGE_KEYS.FILTER_RULES, result.rules);
    setRulesInMemory(result.rules);
    return result;
  }

  function clearAllRules() {
    storage.setJson(STORAGE_KEYS.FILTER_RULES, []);
    setRulesInMemory([]);
  }

  function replaceRulesFromCloud(cloudRules) {
    const clean = sanitizeRules(cloudRules);
    storage.setJson(STORAGE_KEYS.FILTER_RULES, clean);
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
    document.querySelectorAll(`.${HIDE_CLASS}`).forEach((el) => {
      el.classList.remove(HIDE_CLASS);
    });
  }

  function removeQuickBlockButtons() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll(`.${QB_CLASS}`).forEach((btn) => btn.remove());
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
    for (let i = 0; i < webdavActionButtons.length; i += 1) {
      webdavActionButtons[i].disabled = Boolean(disabled);
    }
  }

  function scheduleAutoBackup() {
    if (autoBackupTimer) {
      clearTimeout(autoBackupTimer);
      autoBackupTimer = null;
    }
    const cfg = loadWebdavConfig({ gmStorage });
    if (!cfg.autoBackup || !cfg.base) return;
    autoBackupTimer = setTimeout(() => {
      autoBackupTimer = null;
      syncRulesFromStorage();
      const latestCfg = loadWebdavConfig({ gmStorage });
      if (!enabled || !latestCfg.autoBackup || !latestCfg.base || rulesList.length === 0) return;
      runBackup({ silent: true });
    }, AUTO_BACKUP_DELAY_MS);
  }

  async function runTestConnection() {
    if (webdavBusy) {
      toast(L('WebDAV 正在同步中，请稍候…', 'WebDAV sync in progress...'), 'info');
      return;
    }
    const cfg = loadWebdavConfig({ gmStorage });
    if (!cfg.base) {
      toast(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'), 'err');
      return;
    }

    webdavBusy = true;
    setWebdavButtonsDisabled(true);
    try {
      await testWebdavConnection({ cfg }, { gmStorage });
      toast(L('WebDAV 连接正常。', 'WebDAV connection succeeded.'), 'ok');
    } catch (err) {
      if (err && err.code === 'INSECURE_LAN') {
        const allow = confirm(
          L(
            '检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续测试吗？',
            'Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?'
          )
        );
        if (allow) {
          saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { gmStorage });
          webdavBusy = false;
          setWebdavButtonsDisabled(false);
          return await runTestConnection();
        }
      }
      toast(L('连接失败：', 'Connection failed: ') + (err?.message || String(err)), 'err');
    } finally {
      webdavBusy = false;
      setWebdavButtonsDisabled(false);
    }
  }

  async function runBackup({ silent = false, force = false } = {}) {
    if (webdavBusy) {
      if (!silent) toast(L('WebDAV 正在同步中，请稍候…', 'WebDAV sync in progress...'), 'info');
      return;
    }

    // 备份前先同步磁盘最新规则，防止陈旧闭包击穿跨 Tab 共享的 lastSyncedHash
    syncRulesFromStorage();
    const cfg = loadWebdavConfig({ gmStorage });
    if (!cfg.base) {
      if (!silent) toast(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'), 'err');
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
        { gmStorage }
      );

      if (result.status === 'skipped-empty') return;

      if (result.status === 'conflict') {
        const addedCount = result.remoteOnly.length;
        if (hostApi?.showBanner) {
          const bannerEl = hostApi.showBanner(MODULE_ID, {
            id: BANNER_CONFLICT_ID,
            tone: 'warn',
            text: L(
              `云端备份包含 ${addedCount} 条本地没有的新规则，为防误覆盖请选择处理方式。`,
              `Cloud backup contains ${addedCount} rule(s) missing locally. Choose how to sync.`
            ),
            primaryLabel: L('合并后上传', 'Merge & Upload'),
            ghostLabel: L('覆盖云端', 'Overwrite'),
            onPrimary: () => {
              hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
              const merged = mutateRules({ add: result.remoteRules });
              if (paneRoot) renderRuleList();
              scanAndHideTweets();
              toast(L(`已合并 ${merged.added} 条规则，正在上传…`, `Merged ${merged.added} rules, uploading...`), 'info');
              runBackup({ silent: false, force: true });
            },
            onGhost: () => {
              hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
              runBackup({ silent: false, force: true });
            }
          });
          if (!silent) {
            bannerEl?.scrollIntoView?.({ block: 'nearest' });
            toast(
              L(
                `云端有 ${addedCount} 条新规则，请在面板顶部确认同步方式。`,
                `Cloud has ${addedCount} new rule(s). Review sync options at the top.`
              ),
              'warn'
            );
          }
        } else if (!silent) {
          toast(
            L(`云端存在 ${addedCount} 条新增规则，已中止覆盖。`, `Cloud has ${addedCount} new rules; overwrite aborted.`),
            'warn'
          );
        }
        return;
      }

      hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
      toast(
        silent ? L('已自动备份到 WebDAV。', 'Auto-synced to WebDAV.') : L('已备份到 WebDAV。', 'Backed up to WebDAV.'),
        'ok'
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
          saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { gmStorage });
          webdavBusy = false;
          setWebdavButtonsDisabled(false);
          return await runBackup({ silent, force });
        }
      }
      toast(
        silent
          ? L('自动备份失败。', 'Auto-sync failed.')
          : L('备份失败：', 'Backup failed: ') + (err?.message || String(err)),
        'err'
      );
    } finally {
      webdavBusy = false;
      setWebdavButtonsDisabled(false);
    }
  }

  async function runRestore() {
    if (webdavBusy) {
      toast(L('WebDAV 正在同步中，请稍候…', 'WebDAV sync in progress...'), 'info');
      return;
    }

    const cfg = loadWebdavConfig({ gmStorage });
    if (!cfg.base) {
      toast(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'), 'err');
      return;
    }
    const ok = confirm(
      L(
        '将用云端备份覆盖当前规则清单，本地未备份的改动会丢失，确定继续吗？',
        'Overwrite local rules with cloud backup? Unsaved local changes will be lost.'
      )
    );
    if (!ok) return;

    webdavBusy = true;
    setWebdavButtonsDisabled(true);
    try {
      const { rules } = await restoreRulesFromWebdav({ cfg }, { gmStorage });
      replaceRulesFromCloud(rules);
      if (paneRoot) renderRuleList();
      unhideAll();
      scanAndHideTweets();
      hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
      hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
      toast(L('已从 WebDAV 恢复规则。', 'Restored rules from WebDAV.'), 'ok');
    } catch (err) {
      if (err && err.code === 'INSECURE_LAN') {
        const allow = confirm(
          L(
            '检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续恢复吗？',
            'Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?'
          )
        );
        if (allow) {
          saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { gmStorage });
          webdavBusy = false;
          setWebdavButtonsDisabled(false);
          return await runRestore();
        }
      }
      toast(L('恢复失败：', 'Restore failed: ') + (err?.message || String(err)), 'err');
    } finally {
      webdavBusy = false;
      setWebdavButtonsDisabled(false);
    }
  }

  function checkCloudForUpdates() {
    if (!enabled) return;
    const cfg = loadWebdavConfig({ gmStorage });
    if (!cfg.base) return;
    if (Date.now() - lastCloudCheckAt < CLOUD_CHECK_INTERVAL) return;

    checkCloudRulesUpdate(
      { cfg, localRules: rulesList, dismissedHash: dismissedCloudHash },
      { gmStorage }
    )
      .then((res) => {
        lastCloudCheckAt = Date.now();
        schedulePersistStats();
        if (!enabled || !res.hasUpdate) return;
        hostApi?.showBanner?.(MODULE_ID, {
          id: BANNER_UPDATE_ID,
          tone: 'info',
          text: L(
            `云端有 ${res.remoteOnly.length} 条新规则（云端共 ${res.remoteRules.length} 条 / 本地 ${rulesList.length} 条）。`,
            `Cloud backup has ${res.remoteOnly.length} new rule(s) (cloud: ${res.remoteRules.length}, local: ${rulesList.length}).`
          ),
          primaryLabel: L('合并到本地', 'Merge'),
          ghostLabel: L('忽略', 'Ignore'),
          onPrimary: () => {
            hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
            const merged = mutateRules({ add: res.remoteRules });
            if (res.remoteHash) {
              const latestCfg = loadWebdavConfig({ gmStorage });
              if (latestCfg.base === cfg.base) {
                saveWebdavConfig(
                  Object.assign({}, latestCfg, { lastSyncedHash: res.remoteHash }),
                  { gmStorage }
                );
              }
            }
            if (paneRoot) renderRuleList();
            scanAndHideTweets();
            toast(L(`已合并 ${merged.added} 条新规则。`, `Merged ${merged.added} new rules.`), 'ok');
          },
          onGhost: () => {
            dismissedCloudHash = res.remoteHash || '';
            hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
          }
        });
      })
      .catch(() => {
        lastCloudCheckAt = Date.now();
        schedulePersistStats();
      });
  }

  function attachQuickBlockButton(article, dnInfo) {
    if (!dnInfo || !dnInfo.host || dnInfo.host.querySelector(`.${QB_CLASS}`)) return;
    const doc = dnInfo.host.ownerDocument || document;
    const qb = doc.createElement('button');
    qb.type = 'button';
    qb.className = QB_CLASS;
    const label = L('一键屏蔽此用户名', 'Filter this display name');
    qb.title = label;
    qb.setAttribute('aria-label', label);
    const svg = createSvgEl('quickBlock', doc);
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
        toast(L('未能提取到有效用户名。', 'Could not extract display name.'), 'err');
        return;
      }

      const validated = normalizeAndValidateRule({ type: 'name', value: displayName });
      if (!validated.ok) {
        toast(formatRuleError(validated.error), 'err');
        return;
      }

      if (isShortDisplayName(validated.value)) {
        const confirmed = confirm(
          L(
            `用户名「${validated.value}」仅有 1 个字符，屏蔽后可能误伤大量无关帖子，确定要添加吗？`,
            `Display name "${validated.value}" is only 1 character and may hide many unrelated posts. Add anyway?`
          )
        );
        if (!confirmed) return;
      }

      const res = mutateRules({ add: [{ type: 'name', value: validated.value }] });
      if (res.added > 0) {
        if (paneRoot) renderRuleList();
        scheduleAutoBackup();
      }
      scanAndHideTweets();
      toast(
        res.added === 0
          ? L(`「${validated.value}」已在屏蔽列表中。`, `"${validated.value}" is already filtered.`)
          : L(`已屏蔽用户「${validated.value}」。`, `Filtered "${validated.value}".`),
        res.added === 0 ? 'info' : 'ok'
      );
    });
    dnInfo.host.appendChild(qb);
  }

  function scanAndHideTweets() {
    if (!enabled || typeof document === 'undefined') return;

    // 双向清理：移除被虚拟列表复用为非推文槽位的外层残留 .xtb-hide-filter
    const hiddenEls = document.querySelectorAll(`.${HIDE_CLASS}`);
    for (let i = 0; i < hiddenEls.length; i += 1) {
      const el = hiddenEls[i];
      if (!el.matches?.('article') && !el.querySelector?.('article')) {
        el.classList.remove(HIDE_CLASS);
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
        container.classList.remove(HIDE_CLASS);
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
        if (!container.classList.contains(HIDE_CLASS)) {
          container.classList.add(HIDE_CLASS);
          countOnce(article);
        }
      } else {
        container.classList.remove(HIDE_CLASS);
      }
    }
  }

  function isQbMutationNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return Boolean(node.classList?.contains(QB_CLASS) || node.closest?.(`.${QB_CLASS}`));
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

  function updateCountLabel() {
    if (!countEl) return;
    countEl.textContent = L(
      `共 ${rulesList.length} 条 · 已屏蔽 ${totalHiddenCount}`,
      `${rulesList.length} rules · ${totalHiddenCount} hidden`
    );
  }

  function ruleTypeLabel(displayType) {
    if (displayType === 'regex') return L('正则', 'Regex');
    if (displayType === 'user') return L('用户', 'User');
    return L('词', 'Word');
  }

  function renderRuleList() {
    if (!listEl || !emptyEl) return;
    const doc = paneRoot?.ownerDocument || document;
    updateCountLabel();

    const filtered = activeFilter === 'all'
      ? rulesList
      : rulesList.filter((rule) => getRuleDisplayType(rule) === activeFilter);

    listEl.textContent = '';

    if (filtered.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.textContent = rulesList.length === 0
        ? L('暂无屏蔽规则，在上方添加或导入规则', 'No filter rules yet. Add or import rules above.')
        : L('当前分类下暂无规则', 'No rules in this category.');
      return;
    }

    listEl.hidden = false;
    emptyEl.hidden = true;

    for (let i = 0; i < filtered.length; i += 1) {
      const rule = filtered[i];
      const displayType = getRuleDisplayType(rule);

      const li = doc.createElement('li');
      li.className = 'xtb-rule';

      const typeSpan = doc.createElement('span');
      typeSpan.className = 'xtb-rule__type';
      typeSpan.setAttribute('data-type', displayType);
      typeSpan.textContent = ruleTypeLabel(displayType);

      const textSpan = doc.createElement('span');
      textSpan.className = 'xtb-rule__text';
      textSpan.textContent = rule.value;
      textSpan.title = rule.value;

      const delBtn = doc.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'xtb-iconbtn xtb-rule__del';
      delBtn.setAttribute('aria-label', L(`删除规则 ${rule.value}`, `Remove rule ${rule.value}`));
      const closeIcon = createSvgEl('close', doc);
      if (closeIcon) delBtn.appendChild(closeIcon);
      delBtn.addEventListener('click', () => {
        mutateRules({ remove: [rule] });
        renderRuleList();
        if (enabled) {
          unhideAll();
          scanAndHideTweets();
        }
        scheduleAutoBackup();
      });

      li.appendChild(typeSpan);
      li.appendChild(textSpan);
      li.appendChild(delBtn);
      listEl.appendChild(li);
    }
  }

  function importRulesFromText(text) {
    const defaultType = activeFilter === 'user'
      ? 'name'
      : (activeFilter === 'regex' ? 'regex' : 'content');
    const incoming = parseImportText(text, defaultType);
    if (incoming.length === 0) {
      toast(L('未识别到有效规则，请检查格式。', 'No valid rules found. Please check the format.'), 'err');
      return false;
    }
    const result = mutateRules({ add: incoming });
    if (enabled) scanAndHideTweets();
    if (result.added > 0) scheduleAutoBackup();

    let msg = L(`导入完成：新增 ${result.added} 条`, `Imported: ${result.added} added`);
    if (result.skippedDup) msg += L(`，跳过重复 ${result.skippedDup} 条`, `, ${result.skippedDup} duplicates skipped`);
    if (result.skippedInvalid) msg += L(`，跳过无效 ${result.skippedInvalid} 条`, `, ${result.skippedInvalid} invalid skipped`);
    const tone = result.added > 0 ? 'ok' : (result.skippedInvalid > 0 ? 'err' : 'info');
    toast(msg + (isZh() ? '。' : '.'), tone);
    return result.added > 0 || result.skippedDup > 0;
  }

  function buildPane(paneBody) {
    for (let i = 0; i < ownPaneNodes.length; i += 1) {
      const node = ownPaneNodes[i];
      if (node.parentNode === paneBody) paneBody.removeChild(node);
    }
    ownPaneNodes = [];
    paneRoot = paneBody;
    webdavActionButtons = [];
    const doc = paneBody.ownerDocument || document;

    // 1. 主规则区：组合添加 + 筛选与计数 + 规则列表（严禁清空 paneBody，以免删掉 shell 的 .xtb-pane__head）
    const rulesSection = buildSection(paneBody);
    ownPaneNodes.push(rulesSection);

    const fieldEl = doc.createElement('div');
    fieldEl.className = 'xtb-field';

    const groupEl = doc.createElement('div');
    groupEl.className = 'xtb-field__group';

    const typeSelect = doc.createElement('select');
    typeSelect.className = 'xtb-select';
    typeSelect.setAttribute('aria-label', L('规则类型', 'Rule type'));
    const selectOpts = [
      { value: 'text', label: L('关键词', 'Keyword') },
      { value: 'regex', label: L('正则', 'Regex') },
      { value: 'user', label: L('用户名', 'Username') }
    ];
    for (const opt of selectOpts) {
      const o = doc.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      typeSelect.appendChild(o);
    }

    const ruleInput = doc.createElement('input');
    ruleInput.className = 'xtb-input';
    ruleInput.type = 'text';
    ruleInput.autocomplete = 'off';
    ruleInput.spellcheck = false;
    ruleInput.setAttribute('aria-label', L('规则内容', 'Rule value'));

    function syncInputPlaceholder() {
      if (typeSelect.value === 'regex') {
        ruleInput.placeholder = L('输入正则表达式，如 广告|推广', 'Enter regex pattern, e.g. spam|promo');
      } else if (typeSelect.value === 'user') {
        ruleInput.placeholder = L('输入用户名或 @handle', 'Enter username or @handle');
      } else {
        ruleInput.placeholder = L('输入要屏蔽的关键词', 'Enter keyword to filter');
      }
    }
    syncInputPlaceholder();
    typeSelect.addEventListener('change', syncInputPlaceholder);

    const addBtn = doc.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'xtb-btn xtb-btn--primary';
    addBtn.textContent = L('添加', 'Add');

    groupEl.appendChild(typeSelect);
    groupEl.appendChild(ruleInput);
    fieldEl.appendChild(groupEl);
    fieldEl.appendChild(addBtn);
    rulesSection.appendChild(fieldEl);

    const metaEl = doc.createElement('div');
    metaEl.className = 'xtb-rules__meta';

    segControl = buildSegmented(metaEl, {
      ariaLabel: L('按类型筛选规则', 'Filter rules by type'),
      value: activeFilter,
      options: [
        { label: L('全部', 'All'), value: 'all' },
        { label: L('关键词', 'Keyword'), value: 'text' },
        { label: L('正则', 'Regex'), value: 'regex' },
        { label: L('用户', 'User'), value: 'user' }
      ],
      onChange: (next) => {
        activeFilter = next;
        renderRuleList();
      },
      doc
    });

    countEl = doc.createElement('span');
    countEl.className = 'xtb-rules__count';
    metaEl.appendChild(countEl);
    rulesSection.appendChild(metaEl);

    listEl = doc.createElement('ul');
    listEl.className = 'xtb-rules';
    rulesSection.appendChild(listEl);

    emptyEl = doc.createElement('div');
    emptyEl.className = 'xtb-empty';
    rulesSection.appendChild(emptyEl);

    function handleAdd() {
      const raw = ruleInput.value;
      if (!raw.trim()) return;

      const selectedKind = typeSelect.value;
      const validated = normalizeAndValidateRule({ type: selectedKind, value: raw });
      if (!validated.ok) {
        toast(formatRuleError(validated.error), 'err');
        return;
      }

      if (validated.type === 'name' && !validated.isRegex && isShortDisplayName(validated.value)) {
        const confirmed = confirm(
          L(
            `用户名「${validated.value}」仅有 1 个字符，屏蔽后可能误伤大量无关帖子，确定要添加吗？`,
            `Display name "${validated.value}" is only 1 character and may hide many unrelated posts. Add anyway?`
          )
        );
        if (!confirmed) return;
      }

      const nextRule = { type: validated.type, value: validated.value };
      const res = mutateRules({ add: [nextRule] });
      if (res.added > 0) {
        const displayType = getRuleDisplayType(nextRule);
        if (activeFilter !== 'all' && activeFilter !== displayType) {
          activeFilter = displayType;
          segControl?.setValue(activeFilter);
        }
        renderRuleList();
        if (enabled) scanAndHideTweets();
        scheduleAutoBackup();
        toast(L('已添加规则。', 'Rule added.'), 'ok');
      } else {
        toast(L(`「${validated.value}」已在屏蔽列表中。`, `"${validated.value}" is already filtered.`), 'info');
      }
      ruleInput.value = '';
    }

    addBtn.addEventListener('click', handleAdd);
    ruleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        handleAdd();
      }
    });

    // 2. 底部操作行（无第二个 --primary）
    const actionsRow = doc.createElement('div');
    actionsRow.className = 'xtb-actions';

    const exportBtn = doc.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'xtb-btn xtb-btn--ghost xtb-btn--sm xtb-actions__lead';
    exportBtn.textContent = L('导出规则', 'Export');

    const importToggleBtn = doc.createElement('button');
    importToggleBtn.type = 'button';
    importToggleBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
    importToggleBtn.textContent = L('导入规则', 'Import');
    importToggleBtn.setAttribute('aria-expanded', 'false');

    const webdavToggleBtn = doc.createElement('button');
    webdavToggleBtn.type = 'button';
    webdavToggleBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
    webdavToggleBtn.textContent = L('WebDAV 同步', 'WebDAV');
    webdavToggleBtn.setAttribute('aria-expanded', 'false');

    const clearBtn = doc.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'xtb-btn xtb-btn--danger xtb-btn--sm';
    clearBtn.textContent = L('清空规则', 'Clear');

    actionsRow.appendChild(exportBtn);
    actionsRow.appendChild(importToggleBtn);
    actionsRow.appendChild(webdavToggleBtn);
    actionsRow.appendChild(clearBtn);
    paneBody.appendChild(actionsRow);
    ownPaneNodes.push(actionsRow);

    // 3. 折叠式批量导入分区
    const importSection = buildSection(paneBody, L('批量导入规则', 'Import Rules'));
    importSection.hidden = true;
    ownPaneNodes.push(importSection);

    const importTextarea = doc.createElement('textarea');
    importTextarea.className = 'xtb-input';
    importTextarea.rows = 4;
    importTextarea.style.cssText = 'width:100%;height:auto;min-height:88px;padding:8px 12px;resize:vertical;font:inherit;';
    importTextarea.placeholder = L(
      '每行输入一条关键词或 /正则/，也支持粘贴导出的 JSON 数组',
      'One keyword or /regex/ per line, or paste an exported JSON array'
    );
    importTextarea.setAttribute('aria-label', L('导入规则内容', 'Rules to import'));
    importSection.appendChild(importTextarea);

    const importActions = doc.createElement('div');
    importActions.className = 'xtb-actions';
    importActions.style.borderTop = '0';
    importActions.style.paddingTop = '12px';

    const importCancelBtn = doc.createElement('button');
    importCancelBtn.type = 'button';
    importCancelBtn.className = 'xtb-btn xtb-btn--ghost xtb-btn--sm';
    importCancelBtn.textContent = L('取消', 'Cancel');

    const importConfirmBtn = doc.createElement('button');
    importConfirmBtn.type = 'button';
    importConfirmBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
    importConfirmBtn.textContent = L('确认导入', 'Import');

    importActions.appendChild(importCancelBtn);
    importActions.appendChild(importConfirmBtn);
    importSection.appendChild(importActions);

    // 4. 折叠式 WebDAV 云同步分区
    const webdavSection = buildSection(paneBody, L('WebDAV 云同步', 'WebDAV Sync'));
    webdavSection.hidden = true;
    ownPaneNodes.push(webdavSection);

    const urlField = doc.createElement('div');
    urlField.className = 'xtb-field';
    const webdavBaseInput = doc.createElement('input');
    webdavBaseInput.className = 'xtb-input';
    webdavBaseInput.type = 'url';
    webdavBaseInput.autocomplete = 'off';
    webdavBaseInput.style.flex = '1';
    webdavBaseInput.placeholder = L('WebDAV 根地址，如 https://dav.example.com/', 'WebDAV URL, e.g. https://dav.example.com/');
    webdavBaseInput.setAttribute('aria-label', L('WebDAV 根地址', 'WebDAV Base URL'));
    urlField.appendChild(webdavBaseInput);
    webdavSection.appendChild(urlField);

    const credField = doc.createElement('div');
    credField.className = 'xtb-field';
    credField.style.marginTop = '8px';

    const webdavUserInput = doc.createElement('input');
    webdavUserInput.className = 'xtb-input';
    webdavUserInput.type = 'text';
    webdavUserInput.autocomplete = 'off';
    webdavUserInput.style.flex = '1';
    webdavUserInput.placeholder = L('用户名', 'Username');
    webdavUserInput.setAttribute('aria-label', L('WebDAV 用户名', 'WebDAV Username'));

    const webdavPassInput = doc.createElement('input');
    webdavPassInput.className = 'xtb-input';
    webdavPassInput.type = 'password';
    webdavPassInput.autocomplete = 'new-password';
    webdavPassInput.style.flex = '1';
    webdavPassInput.placeholder = L('密码或应用授权码', 'Password or app token');
    webdavPassInput.setAttribute('aria-label', L('WebDAV 密码', 'WebDAV Password'));

    credField.appendChild(webdavUserInput);
    credField.appendChild(webdavPassInput);
    webdavSection.appendChild(credField);

    const savedCfg = loadWebdavConfig({ gmStorage });
    webdavBaseInput.value = savedCfg.base || '';
    webdavUserInput.value = savedCfg.username || '';
    webdavPassInput.value = savedCfg.password || '';

    const autoBackupRow = buildSwitchRow(webdavSection, {
      label: L('自动备份到云端', 'Auto-backup to cloud'),
      hint: L('停止编辑 1 分钟后自动同步', 'Sync 1 minute after editing stops'),
      checked: Boolean(savedCfg.autoBackup),
      onChange: () => {
        persistWebdavCfg();
      }
    });

    if (!gmStorage.available) {
      const warnHint = doc.createElement('span');
      warnHint.className = 'xtb-row__hint';
      warnHint.textContent = L(
        '当前环境不支持 GM 安全存储，WebDAV 配置无法持久保存，仅在本次页面有效。',
        'GM storage unavailable: WebDAV settings cannot be persisted and apply to this session only.'
      );
      webdavSection.appendChild(warnHint);
    }

    const webdavActions = doc.createElement('div');
    webdavActions.className = 'xtb-actions';
    webdavActions.style.borderTop = '0';
    webdavActions.style.paddingTop = '12px';

    const testBtn = doc.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'xtb-btn xtb-btn--ghost xtb-btn--sm xtb-actions__lead';
    testBtn.textContent = L('测试连接', 'Test');

    const restoreBtn = doc.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
    restoreBtn.textContent = L('从云端恢复', 'Restore');

    const backupBtn = doc.createElement('button');
    backupBtn.type = 'button';
    backupBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
    backupBtn.textContent = L('备份到云端', 'Backup');

    webdavActions.appendChild(testBtn);
    webdavActions.appendChild(restoreBtn);
    webdavActions.appendChild(backupBtn);
    webdavSection.appendChild(webdavActions);
    webdavActionButtons = [testBtn, restoreBtn, backupBtn];

    function persistWebdavCfg() {
      const prev = loadWebdavConfig({ gmStorage });
      const nextBase = webdavBaseInput.value.trim();
      const baseChanged = nextBase !== prev.base;
      const res = saveWebdavConfig(
        {
          base: nextBase,
          username: webdavUserInput.value.trim(),
          password: webdavPassInput.value,
          autoBackup: autoBackupRow.input.checked,
          allowInsecureLan: baseChanged ? false : prev.allowInsecureLan,
          lastSyncedHash: baseChanged ? '' : prev.lastSyncedHash
        },
        { gmStorage }
      );
      if (res.ephemeral && !warnedEphemeral) {
        warnedEphemeral = true;
        toast(
          L(
            '当前环境无 GM 安全存储，WebDAV 凭据无法持久保存，刷新后需重填。',
            'GM storage unavailable: WebDAV credentials cannot be persisted across reloads.'
          ),
          'warn'
        );
      }
    }

    webdavBaseInput.addEventListener('change', persistWebdavCfg);
    webdavUserInput.addEventListener('change', persistWebdavCfg);
    webdavPassInput.addEventListener('change', persistWebdavCfg);

    exportBtn.addEventListener('click', () => {
      syncRulesFromStorage();
      renderRuleList();
      const text = JSON.stringify(rulesList);
      copyToClipboard(text)
        .then(() => {
          toast(L('已复制规则 JSON 到剪贴板。', 'Rules JSON copied to clipboard.'), 'ok');
        })
        .catch(() => {
          prompt(L('自动复制失败，请手动复制：', 'Copy manually:'), text);
        });
    });

    importToggleBtn.addEventListener('click', () => {
      const nextOpen = importSection.hidden;
      importSection.hidden = !nextOpen;
      importToggleBtn.setAttribute('aria-expanded', String(nextOpen));
      if (nextOpen) importTextarea.focus();
    });

    importCancelBtn.addEventListener('click', () => {
      importSection.hidden = true;
      importToggleBtn.setAttribute('aria-expanded', 'false');
      importTextarea.value = '';
    });

    importConfirmBtn.addEventListener('click', () => {
      const ok = importRulesFromText(importTextarea.value);
      if (ok) {
        importTextarea.value = '';
        importSection.hidden = true;
        importToggleBtn.setAttribute('aria-expanded', 'false');
        renderRuleList();
      }
    });

    webdavToggleBtn.addEventListener('click', () => {
      const nextOpen = webdavSection.hidden;
      webdavSection.hidden = !nextOpen;
      webdavToggleBtn.setAttribute('aria-expanded', String(nextOpen));
      if (nextOpen) webdavBaseInput.focus();
    });

    clearBtn.addEventListener('click', () => {
      if (rulesList.length === 0) {
        toast(L('当前没有可清空的规则。', 'No rules to clear.'), 'info');
        return;
      }
      const ok = confirm(
        L(
          '将清空全部本地屏蔽规则，确定继续吗？',
          'Clear all local filter rules? This cannot be undone.'
        )
      );
      if (!ok) return;
      // 清空规则绝不触发 scheduleAutoBackup，防止误清云端备份
      clearAllRules();
      activeFilter = 'all';
      segControl?.setValue('all');
      renderRuleList();
      unhideAll();
      if (enabled) scanAndHideTweets();
      toast(L('已清空全部规则。', 'All rules cleared.'), 'ok');
    });

    testBtn.addEventListener('click', () => {
      persistWebdavCfg();
      runTestConnection();
    });

    backupBtn.addEventListener('click', () => {
      persistWebdavCfg();
      runBackup({ silent: false });
    });

    restoreBtn.addEventListener('click', () => {
      persistWebdavCfg();
      runRestore();
    });

    setWebdavButtonsDisabled(webdavBusy);
    renderRuleList();
  }

  function setEnabled(v) {
    const next = Boolean(v);
    enabled = next;
    storage.set(STORAGE_KEYS.FILTER_ENABLED, enabled ? '1' : '0');

    if (enabled) {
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
      flushStats();
      removeQuickBlockButtons();
      hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
      hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
      unhideAll();
      articleCache = new WeakMap();
    }
  }

  function initEarly() {
    ensureHideStyles();
  }

  function init(host) {
    hostApi = host || null;
    ensureHideStyles();

    ensureRulesLoaded();
    if (paneRoot) renderRuleList();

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
    flushStats();
    removeQuickBlockButtons();
    hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
    hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
    unhideAll();
    articleCache = new WeakMap();
  }

  return {
    id: MODULE_ID,
    get name() {
      return L('关键词屏蔽', 'Keyword Filter');
    },
    get desc() {
      return L(
        '命中关键词、正则或用户名的帖子将被自动折叠。',
        'Collapse posts matching your keywords, regex rules, or usernames.'
      );
    },
    icon: 'block',
    isEnabled: () => enabled,
    setEnabled,
    initEarly,
    init,
    tick,
    buildPane,
    destroy
  };
}
