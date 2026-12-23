import {
  STORAGE_KEYS, isMediaModalPath, storage as defStore, isZh, L, el, createScope,
  buildSection, buildSegmentedRow, buildSwitchRow
} from '../../core/shared.js';
import { router as defRouter } from '../../core/router.js';
import { resolveLocationMeta, formatLocationTooltip } from './countries.js';

const { LOCATION_ENABLED: K_EN, LOCATION_SETTINGS: K_SET, LOCATION_CACHE: K_CACHE } = STORAGE_KEYS;
const MOD_ID = 'location';
const BADGE_CLS = 'xtb-loc-badge';
const ATTR_USER = 'data-xtb-loc-user';
const DEFAULT_QUERY_ID = 'zs_jFPFT78rBpXv9Z3U2YQ';
const PUBLIC_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

const DAY_MS = 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 30 * DAY_MS;
const EMPTY_TTL_MS = 1 * DAY_MS;
const MAX_CACHE_ENTRIES = 1500;
const REQUEST_GAP_MS = 380;
const SCAN_MS = 120;
const SCAN_MAX_MS = 300;
const SAVE_DEBOUNCE_MS = 1500;
const QUERY_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;
const HANDLE_RE = /^@([A-Za-z0-9_]{1,15})$/;
const PROFILE_HREF_RE = /^\/([A-Za-z0-9_]{1,15})\/?$/;
const RESERVED = new Set([
  'home', 'explore', 'search', 'notifications', 'messages', 'compose', 'settings',
  'i', 'intent', 'hashtag', 'login', 'logout', 'tos', 'privacy', 'jobs', 'lists',
  'bookmarks', 'communities', 'premium', 'grok', 'articles'
]);

const DEFAULT_SETTINGS = Object.freeze({ displayMode: 'full', showVpnWarn: true, showInQuotes: true });

const curDoc = (d) => d || (typeof document !== 'undefined' ? document : null);
const qAll = (s, r) => (r?.querySelectorAll ? [...r.querySelectorAll(s)] : []);
const isOwnBadgeNode = (n) => Boolean(n?.nodeType === 1 && (n.classList?.contains?.(BADGE_CLS) || n.closest?.(`.${BADGE_CLS}`)));
const isOwnBadgeMut = (m) => isOwnBadgeNode(m.target) || (
  Boolean(m.addedNodes?.length || m.removedNodes?.length) &&
  [...(m.addedNodes || []), ...(m.removedNodes || [])].every(isOwnBadgeNode)
);

export function loadLocationSettings(raw) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    displayMode: s.displayMode === 'flag' ? 'flag' : DEFAULT_SETTINGS.displayMode,
    showVpnWarn: typeof s.showVpnWarn === 'boolean' ? s.showVpnWarn : DEFAULT_SETTINGS.showVpnWarn,
    showInQuotes: typeof s.showInQuotes === 'boolean' ? s.showInQuotes : DEFAULT_SETTINGS.showInQuotes
  };
}

export function extractAboutQueryId(url) {
  if (typeof url !== 'string' || !url.includes('AboutAccountQuery')) return '';
  const m = url.match(/\/(?:i\/api\/)?graphql\/([A-Za-z0-9_-]{10,64})\/AboutAccountQuery\b/);
  return m && QUERY_ID_RE.test(m[1]) ? m[1] : '';
}

export function parseAboutResponse(json, requestedScreenName = '') {
  const user = json?.data?.user_result_by_screen_name?.result;
  if (!user || user.__typename === 'UserUnavailable') return { found: false, empty: true };
  const returned = user?.core?.screen_name;
  if (requestedScreenName && typeof returned === 'string' && returned.toLowerCase() !== requestedScreenName.toLowerCase()) {
    return { found: false, empty: false };
  }
  const p = user.about_profile;
  const country = typeof p?.account_based_in === 'string' ? p.account_based_in.trim() : '';
  const source = typeof p?.source === 'string' ? p.source.trim().slice(0, 80) : '';
  const accurate = p?.location_accurate !== false;
  if (!country && !source) return { found: false, empty: true };
  return { found: true, entry: { country, source, accurate } };
}

function readCsrfCookie(doc) {
  try {
    const m = String(doc?.cookie || '').match(/(?:^|;\s*)ct0=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  } catch { return ''; }
}

function extractProfileHandle(href) {
  const m = PROFILE_HREF_RE.exec(String(href || ''));
  return m && !RESERVED.has(m[1].toLowerCase()) ? m[1] : '';
}

function isInQuote(node, art) {
  for (let p = node?.parentElement; p && p !== art; p = p.parentElement) {
    if (String(p.tagName || '').toUpperCase() === 'ARTICLE') return true;
    if (p.getAttribute?.('role') === 'link' && (p.getAttribute?.('data-href') || p.querySelector?.('[data-testid="User-Name"]'))) return true;
  }
  return false;
}

function isInPostText(node, art) {
  const txt = node?.closest?.('div[dir="auto"][lang]');
  return Boolean(txt && (!art.contains || art.contains(txt)));
}

function belongsToArticle(node, art) {
  if (!node || !art) return false;
  const owner = node.closest?.('article');
  return (!owner || owner === art) && !isInQuote(node, art);
}

function handleInside(scope) {
  for (const sp of qAll('span[dir="ltr"]', scope)) {
    if (isOwnBadgeNode(sp)) continue;
    const m = HANDLE_RE.exec((sp.textContent || '').trim());
    if (m) return m[1];
  }
  for (const a of qAll('a[href^="/"]', scope)) {
    const h = extractProfileHandle(a.getAttribute('href'));
    if (h) return h;
  }
  return '';
}

// 同时兼容 X 经典版（data-testid="User-Name"）与新版 x-web（无 testid）
export function resolveAuthorTarget(art) {
  if (!art?.querySelector) return null;

  // 1. 经典版 X DOM
  const legacy = art.querySelector('[data-testid="User-Name"]');
  if (legacy && belongsToArticle(legacy, art)) {
    let screenName = '';
    for (const a of qAll('a[href^="/"]', legacy)) {
      const h = extractProfileHandle(a.getAttribute('href'));
      if (h) { screenName = h; break; }
    }
    if (!screenName) {
      for (const sp of qAll('span', legacy)) {
        const m = HANDLE_RE.exec((sp.textContent || '').trim());
        if (m) { screenName = m[1]; break; }
      }
    }
    if (!screenName) return null;
    const anchor = legacy.querySelector('a[href*="/status/"]')?.parentElement || null;
    return { screenName, container: legacy, insertMode: anchor && anchor.parentElement === legacy ? 'before' : 'append', anchor };
  }

  // 2. 新版重构 X DOM (abs.twimg.com/x-web)：优先取非正文区的作者悬停容器，徽章插在其外侧避免误触资料浮窗
  const hovers = qAll('[data-anchor-to-hovered-child]', art).filter(
    (n) => belongsToArticle(n, art) && !isInPostText(n, art) && n.parentElement
  );
  const picked = hovers.find((n) => n.querySelector?.('[id$="-author"]')) || hovers.find((n) => Boolean(handleInside(n)));
  if (picked) {
    const screenName = handleInside(picked);
    if (screenName) return { screenName, container: picked.parentElement, insertMode: 'after', anchor: picked };
  }

  // 3. 新版移动端 / 无 hover 容器回退
  const authorLine = qAll('[id$="-author"]', art).find((n) => belongsToArticle(n, art) && !isInPostText(n, art));
  if (authorLine?.parentElement) {
    const screenName = handleInside(authorLine);
    if (screenName) return { screenName, container: authorLine.parentElement, insertMode: 'after', anchor: authorLine };
  }

  for (const a of qAll('a[href^="/"]', art)) {
    if (!belongsToArticle(a, art) || a.closest?.('div[dir="auto"][lang], [role="group"]')) continue;
    const h = extractProfileHandle(a.getAttribute('href'));
    if (h && (a.textContent || '').trim().toLowerCase() === `@${h.toLowerCase()}`) {
      return { screenName: h, container: a.parentElement, insertMode: 'after', anchor: a };
    }
  }
  return null;
}

export function createLocationModule(deps = {}) {
  const store = deps.storage || defStore;
  const routeBus = deps.router || defRouter;
  const fetchFn = deps.fetch || (typeof fetch === 'function' ? (...a) => fetch(...a) : null);
  const getDoc = () => curDoc(deps.doc);
  const nowFn = deps.now || (() => Date.now());

  let enabled = store.get(K_EN) !== '0';
  let settings = loadLocationSettings(store.getJson(K_SET, null));
  let started = false, dead = false, host = null, pane = null, ownNodes = [];
  let statusEl = null, cacheCountEl = null;
  let obs = null, obsMain = null, io = null, perfObs = null;
  let offScan = null, offMax = null, offSave = null, offQueue = null;
  let processing = false, lastReqAt = 0, preferredMethod = 'GET', authFailed = false;

  const rtScope = createScope();
  const actScope = createScope();
  const cache = new Map(); // lowerHandle -> { c, s, a, t, e? }
  const targetsByUser = new Map(); // lowerHandle -> Set<Element(article)>
  const observedArts = new WeakMap(); // article -> lowerHandle
  const queue = [];
  const queuedSet = new Set();
  const inFlight = new Set();
  const rejectedQids = new Set();

  let queryId = DEFAULT_QUERY_ID;
  let backoffUntil = 0;

  function loadCacheFromStorage() {
    const raw = store.getJson(K_CACHE, null);
    if (!raw || typeof raw !== 'object') return;
    if (QUERY_ID_RE.test(raw.queryId || '')) queryId = raw.queryId;
    if (Number.isFinite(raw.backoffUntil) && raw.backoffUntil > nowFn()) backoffUntil = raw.backoffUntil;
    const entries = raw.entries;
    if (!entries || typeof entries !== 'object') return;
    const now = nowFn();
    for (const [k, v] of Object.entries(entries)) {
      if (!v || typeof v !== 'object' || !Number.isFinite(v.t)) continue;
      const ttl = v.e ? EMPTY_TTL_MS : CACHE_TTL_MS;
      if (now - v.t > ttl) continue;
      cache.set(k.toLowerCase(), {
        c: typeof v.c === 'string' ? v.c : '',
        s: typeof v.s === 'string' ? v.s : '',
        a: v.a !== false,
        t: v.t,
        ...(v.e ? { e: 1 } : {})
      });
    }
    trimCache();
  }

  function trimCache() {
    while (cache.size > MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
  }

  function flushCache(replaceAll = false) {
    if (offSave) { offSave(); offSave = null; }
    const now = nowFn();
    const merged = new Map();
    let mergedBackoff = backoffUntil;
    if (!replaceAll) {
      const disk = store.getJson(K_CACHE, null);
      if (disk && typeof disk === 'object') {
        if (Number.isFinite(disk.backoffUntil) && disk.backoffUntil > mergedBackoff) {
          mergedBackoff = disk.backoffUntil;
          backoffUntil = mergedBackoff;
        }
        if (disk.entries && typeof disk.entries === 'object') {
          for (const [k, v] of Object.entries(disk.entries)) {
            if (!v || typeof v !== 'object' || !Number.isFinite(v.t)) continue;
            if (now - v.t > (v.e ? EMPTY_TTL_MS : CACHE_TTL_MS)) continue;
            merged.set(k.toLowerCase(), v);
          }
        }
      }
    }
    for (const [k, v] of cache) merged.set(k, v);
    while (merged.size > MAX_CACHE_ENTRIES) merged.delete(merged.keys().next().value);
    cache.clear();
    const entries = {};
    for (const [k, v] of merged) { cache.set(k, v); entries[k] = v; }
    store.setJson(K_CACHE, { v: 1, queryId, backoffUntil: mergedBackoff, entries });
  }

  function schedSave() {
    if (offSave) return;
    offSave = rtScope.timer(() => { offSave = null; flushCache(); }, SAVE_DEBOUNCE_MS);
  }

  function getCached(key) {
    const rec = cache.get(key);
    if (!rec) return null;
    const ttl = rec.e ? EMPTY_TTL_MS : CACHE_TTL_MS;
    if (nowFn() - rec.t > ttl) { cache.delete(key); return null; }
    cache.delete(key); cache.set(key, rec);
    return rec;
  }

  function putCache(key, rec) {
    cache.delete(key);
    cache.set(key, rec);
    trimCache();
    schedSave();
    updatePaneStats();
  }

  function updatePaneStats() {
    if (cacheCountEl) {
      let valid = 0;
      for (const v of cache.values()) if (!v.e && (v.c || v.s)) valid += 1;
      cacheCountEl.textContent = L(`已缓存 ${valid} 个账号`, `${valid} cached accounts`);
    }
    if (statusEl) {
      const waitSec = Math.ceil((backoffUntil - nowFn()) / 1000);
      if (authFailed) {
        statusEl.textContent = L('未检测到 X 登录态，登录后刷新页面生效', 'Sign in to X to load author origins');
      } else if (waitSec > 0) {
        const mins = Math.ceil(waitSec / 60);
        statusEl.textContent = L(
          `已触发 X 接口频率限制，约 ${mins > 1 ? `${mins} 分钟` : `${waitSec} 秒`}后自动恢复（已缓存账号仍即时显示）`,
          `X rate limit reached; auto-resuming in ~${mins > 1 ? `${mins}m` : `${waitSec}s`} (cached accounts still show)`
        );
      } else {
        statusEl.textContent = L('正常 · 仅查询视口内账号并本地缓存 30 天', 'Ready · viewport lazy-load with 30-day local cache');
      }
    }
  }

  function rememberQueryId(candidate) {
    const qid = QUERY_ID_RE.test(candidate || '') ? candidate : extractAboutQueryId(candidate);
    if (!qid || rejectedQids.has(qid) || qid === queryId) return false;
    queryId = qid;
    schedSave();
    return true;
  }

  function discoverQueryId() {
    try {
      const entries = globalThis.performance?.getEntriesByType?.('resource') || [];
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        if (rememberQueryId(entries[i]?.name)) return true;
      }
    } catch {}
    return false;
  }

  function buildBadgeEl(doc, key, rec) {
    const zh = isZh(undefined, doc);
    const entry = { country: rec.c, source: rec.s, accurate: rec.a };
    const meta = resolveLocationMeta(rec.c || rec.s, zh);
    if (!meta) return null;

    const warn = Boolean(settings.showVpnWarn && rec.a === false);
    const flagOnly = settings.displayMode === 'flag';
    const cls = `${BADGE_CLS}${flagOnly ? ` ${BADGE_CLS}--flag` : ''}${warn ? ` ${BADGE_CLS}--warn` : ''}`;
    const tip = formatLocationTooltip(entry, zh);

    const children = [];
    if (meta.iconUrl) {
      const img = el('img', {
        $doc: doc,
        class: `${BADGE_CLS}__flag`,
        src: meta.iconUrl,
        alt: meta.emoji,
        draggable: 'false',
        loading: 'lazy',
        decoding: 'async',
        referrerpolicy: 'no-referrer'
      });
      img.addEventListener?.('error', () => {
        if (img.parentNode) img.replaceWith(el('span', { $doc: doc, class: `${BADGE_CLS}__emoji`, text: meta.emoji }));
      }, { once: true });
      children.push(img);
    } else {
      children.push(el('span', { $doc: doc, class: `${BADGE_CLS}__emoji`, text: meta.emoji }));
    }

    if (!flagOnly) {
      children.push(el('span', { $doc: doc, class: `${BADGE_CLS}__label`, text: meta.label }));
    }
    if (warn) {
      children.push(el('span', { $doc: doc, class: `${BADGE_CLS}__warn`, text: '!', 'aria-hidden': 'true' }));
    }

    const stop = (e) => e.stopPropagation();
    return el('span', {
      $doc: doc,
      class: cls,
      title: tip,
      'aria-label': tip,
      [ATTR_USER]: key,
      onClick: stop
    }, ...children);
  }

  function findOwnBadge(container) {
    if (!container) return null;
    for (const c of container.children || []) {
      if (c.classList?.contains?.(BADGE_CLS)) return c;
    }
    return container.querySelector?.(`.${BADGE_CLS}`) || null;
  }

  function renderArticle(art, rec) {
    if (!art || art.isConnected === false) return;
    const target = resolveAuthorTarget(art);
    if (!target?.container) return;
    const key = target.screenName.toLowerCase();
    const existing = findOwnBadge(target.container);

    if (!rec || rec.e || (!rec.c && !rec.s)) {
      if (existing) existing.remove();
      return;
    }
    const d = art.ownerDocument || getDoc();
    if (!d) return;
    const badge = buildBadgeEl(d, key, rec);
    if (!badge) return;

    if (existing) {
      if (existing.getAttribute?.(ATTR_USER) === key && existing.title === badge.title && existing.className === badge.className && existing.textContent === badge.textContent) {
        return;
      }
      existing.remove();
    }

    if (target.insertMode === 'after' && target.anchor?.parentElement === target.container && target.anchor.insertAdjacentElement) {
      target.anchor.insertAdjacentElement('afterend', badge);
    } else if (target.insertMode === 'before' && target.anchor?.parentElement === target.container && target.container.insertBefore) {
      target.container.insertBefore(badge, target.anchor);
    } else {
      target.container.appendChild(badge);
    }
  }

  function removeAllBadges() {
    const d = getDoc();
    if (!d) return;
    qAll(`.${BADGE_CLS}`, d).forEach((n) => n.remove());
  }

  function registerTarget(key, art) {
    let set = targetsByUser.get(key);
    if (!set) targetsByUser.set(key, (set = new Set()));
    set.add(art);
  }

  function enqueueUser(screenName) {
    if (!enabled || dead || authFailed) return;
    const key = screenName.toLowerCase();
    if (getCached(key) || queuedSet.has(key) || inFlight.has(key)) return;
    queuedSet.add(key);
    queue.push(screenName);
    schedQueue();
  }

  function schedQueue(delayMs = 0) {
    if (!enabled || dead || processing || !queue.length) return;
    if (getDoc()?.hidden) return;
    const now = nowFn();
    const wait = Math.max(delayMs, backoffUntil - now, REQUEST_GAP_MS - (now - lastReqAt), 0);
    if (offQueue) { offQueue(); offQueue = null; }
    offQueue = actScope.timer(() => { offQueue = null; void pumpQueue(); }, wait);
  }

  async function fetchAbout(screenName, method = preferredMethod, retriedQid = false) {
    if (!fetchFn) return { retryable: false };
    const d = getDoc();
    const csrf = readCsrfCookie(d);
    if (!csrf) { authFailed = true; updatePaneStats(); return { retryable: false, auth: true }; }
    const reqQid = queryId;
    const url = `https://x.com/i/api/graphql/${reqQid}/AboutAccountQuery?variables=${encodeURIComponent(JSON.stringify({ screenName }))}`;

    let res;
    try {
      res = await fetchFn(url, {
        method,
        credentials: 'include',
        headers: {
          authorization: PUBLIC_BEARER,
          'x-csrf-token': csrf,
          'x-twitter-active-user': 'yes',
          'x-twitter-auth-type': 'OAuth2Session',
          'content-type': 'application/json',
          'accept-language': 'en-US,en;q=0.9'
        }
      });
    } catch {
      return { retryable: true, delayMs: 3000 };
    }

    const remRaw = res.headers?.get?.('x-rate-limit-remaining');
    const rstRaw = res.headers?.get?.('x-rate-limit-reset');
    const rem = remRaw != null && remRaw !== '' ? Number(remRaw) : NaN;
    const resetAt = rstRaw ? Number(rstRaw) * 1000 : 0;

    if (res.status === 429 || rem === 0) {
      const until = Number.isFinite(resetAt) && resetAt > nowFn() ? resetAt + 1500 : nowFn() + 60000;
      if (until > backoffUntil) {
        backoffUntil = until;
        schedSave();
        updatePaneStats();
      }
      if (res.status === 429) return { retryable: true, rateLimited: true, delayMs: Math.max(backoffUntil - nowFn(), 5000) };
    }

    if (!res.ok) {
      if ((res.status === 405 || res.status === 422) && method === 'GET') {
        preferredMethod = 'POST';
        return fetchAbout(screenName, 'POST', retriedQid);
      }
      if (!retriedQid && (res.status === 400 || res.status === 404)) {
        rejectedQids.add(reqQid);
        if (discoverQueryId() || (queryId !== DEFAULT_QUERY_ID && !rejectedQids.has(DEFAULT_QUERY_ID) && rememberQueryId(DEFAULT_QUERY_ID))) {
          return fetchAbout(screenName, method, true);
        }
      }
      if (res.status === 401 || res.status === 403) {
        authFailed = true;
        updatePaneStats();
        return { retryable: false, auth: true };
      }
      return { retryable: res.status >= 500, delayMs: 5000 };
    }

    let json = null;
    try { json = await res.json(); } catch { return { retryable: false }; }
    const parsed = parseAboutResponse(json, screenName);
    if (parsed.found) {
      return { ok: true, rec: { c: parsed.entry.country, s: parsed.entry.source, a: parsed.entry.accurate, t: nowFn() } };
    }
    if (parsed.empty) {
      return { ok: true, rec: { c: '', s: '', a: true, t: nowFn(), e: 1 } };
    }
    return { retryable: false };
  }

  async function pumpQueue() {
    if (processing || !enabled || dead) return;
    processing = true;
    try {
      while (queue.length && enabled && !dead && !authFailed) {
        if (getDoc()?.hidden) break;
        const wait = backoffUntil - nowFn();
        if (wait > 0) {
          schedQueue(wait);
          break;
        }
        const screenName = queue.shift();
        const key = screenName.toLowerCase();
        queuedSet.delete(key);

        const hit = getCached(key);
        const arts = targetsByUser.get(key);
        if (hit) {
          if (arts) for (const a of arts) renderArticle(a, hit);
          continue;
        }
        if (arts) {
          for (const a of [...arts]) if (a.isConnected === false) arts.delete(a);
          if (!arts.size) { targetsByUser.delete(key); continue; }
        }

        const gap = REQUEST_GAP_MS - (nowFn() - lastReqAt);
        if (gap > 0) {
          queue.unshift(screenName);
          queuedSet.add(key);
          schedQueue(gap);
          break;
        }

        inFlight.add(key);
        lastReqAt = nowFn();
        const res = await fetchAbout(screenName);
        inFlight.delete(key);

        if (!enabled || dead) break;
        if (res.ok && res.rec) {
          putCache(key, res.rec);
          const list = targetsByUser.get(key);
          if (list) for (const a of list) renderArticle(a, res.rec);
        } else if (res.rateLimited) {
          queue.unshift(screenName);
          queuedSet.add(key);
          schedQueue(res.delayMs || 60000);
          break;
        }
      }
    } finally {
      processing = false;
      updatePaneStats();
      if (enabled && !dead && !authFailed && queue.length && !getDoc()?.hidden && backoffUntil <= nowFn()) {
        schedQueue();
      }
    }
  }

  function processArticle(art, visibleNow = false) {
    if (!enabled || dead || !art) return;
    const isNested = Boolean(art.parentElement?.closest?.('article'));
    if (isNested && !settings.showInQuotes) {
      const t = resolveAuthorTarget(art);
      if (t?.container) findOwnBadge(t.container)?.remove();
      return;
    }

    const target = resolveAuthorTarget(art);
    if (!target) return;
    const key = target.screenName.toLowerCase();

    const prev = findOwnBadge(target.container);
    if (prev && prev.getAttribute?.(ATTR_USER) !== key) prev.remove();

    registerTarget(key, art);
    const cached = getCached(key);
    if (cached) {
      renderArticle(art, cached);
      return;
    }

    if (visibleNow || !io) {
      enqueueUser(target.screenName);
    } else if (observedArts.get(art) !== key) {
      observedArts.set(art, key);
      try { io.observe(art); } catch { enqueueUser(target.screenName); }
    }
  }

  function scan() {
    if (!enabled || dead) return;
    const d = getDoc();
    if (!d) return;
    const root = d.querySelector?.('main, main[role="main"]') || d;
    for (const art of qAll('article', root)) processArticle(art, false);
  }

  function rerenderAll() {
    if (!enabled || dead) return;
    const d = getDoc();
    if (!d) return;
    const root = d.querySelector?.('main, main[role="main"]') || d;
    for (const art of qAll('article', root)) {
      const isNested = Boolean(art.parentElement?.closest?.('article'));
      const target = resolveAuthorTarget(art);
      if (!target) continue;
      if (isNested && !settings.showInQuotes) {
        findOwnBadge(target.container)?.remove();
        continue;
      }
      const rec = getCached(target.screenName.toLowerCase());
      if (rec) renderArticle(art, rec);
      else processArticle(art, false);
    }
  }

  function schedScan() {
    if (!enabled || dead) return;
    offScan?.();
    const run = () => { offScan?.(); offMax?.(); offScan = offMax = null; scan(); };
    offScan = actScope.timer(run, SCAN_MS);
    offMax ||= actScope.timer(run, SCAN_MAX_MS);
  }

  function ensureObservers(rescan = false) {
    if (!enabled || dead) return;
    const d = getDoc();
    if (!d) return;
    const t = d.querySelector?.('main, main[role="main"]') || d.body;
    if (!t) return;

    if (!io && typeof globalThis.IntersectionObserver === 'function') {
      try {
        io = new globalThis.IntersectionObserver((entries) => {
          if (!enabled || dead) return;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const art = entry.target;
            try { io?.unobserve(art); } catch {}
            processArticle(art, true);
          }
        }, { rootMargin: '200px 0px' });
      } catch { io = null; }
    }

    if (!obs && typeof globalThis.MutationObserver === 'function') {
      obs = new globalThis.MutationObserver((ms) => {
        if (enabled && ms.some((m) => !isOwnBadgeMut(m))) schedScan();
      });
    }
    if (!obs) return scan();
    if (obsMain === t && t.isConnected) { if (rescan) schedScan(); return; }
    obs.disconnect();
    obs.observe(t, { childList: true, subtree: true });
    obsMain = t;
    scan();
  }

  function activate() {
    if (dead) return;
    authFailed = false;
    discoverQueryId();
    if (!perfObs && typeof globalThis.PerformanceObserver === 'function') {
      try {
        perfObs = new globalThis.PerformanceObserver((list) => {
          for (const e of list.getEntries()) rememberQueryId(e?.name);
        });
        perfObs.observe({ type: 'resource', buffered: true });
      } catch { perfObs = null; }
    }
    const d = getDoc();
    if (d) {
      actScope.on(d, 'visibilitychange', () => {
        if (!d.hidden && enabled && queue.length) schedQueue();
      });
    }
    ensureObservers(true);
    updatePaneStats();
  }

  function deactivate() {
    actScope.dispose();
    offScan = offMax = offQueue = null;
    if (obs) try { obs.disconnect(); } catch {}
    if (io) try { io.disconnect(); } catch {}
    if (perfObs) try { perfObs.disconnect(); } catch {}
    obs = obsMain = io = perfObs = null;
    queue.length = 0;
    queuedSet.clear();
    targetsByUser.clear();
    removeAllBadges();
  }

  function saveSettings(patch) {
    settings = loadLocationSettings({ ...settings, ...patch });
    store.setJson(K_SET, settings);
    if (enabled) rerenderAll();
  }

  function buildPane(body) {
    ownNodes.forEach((n) => n.parentNode === body && body.removeChild(n));
    ownNodes = []; pane = body;
    const d = body?.ownerDocument || getDoc();
    const track = (n) => (ownNodes.push(n), n);

    const dispSec = track(buildSection(body, L('展示样式', 'Display')));
    buildSegmentedRow(dispSec, {
      label: L('显示格式', 'Badge format'),
      hint: L('悬停标签可查看完整归属地与连接来源', 'Hover badge for full origin & connection source'),
      value: settings.displayMode,
      options: [
        { value: 'full', label: L('国旗 + 名称', 'Flag + Name') },
        { value: 'flag', label: L('仅国旗', 'Flag only') }
      ],
      onChange: (v) => saveSettings({ displayMode: v })
    });
    buildSwitchRow(dispSec, {
      label: L('标记代理 / VPN 警告', 'Highlight proxy / VPN warning'),
      hint: L('当 X 提示账号位置可能不准确时显示提醒标记', 'Show a subtle marker when X flags inaccurate location'),
      checked: settings.showVpnWarn,
      onChange: (v) => saveSettings({ showVpnWarn: v })
    });
    buildSwitchRow(dispSec, {
      label: L('引用推文也显示', 'Show on quoted posts'),
      hint: L('关闭可进一步减少接口配额消耗', 'Turn off to save X API rate limit quota'),
      checked: settings.showInQuotes,
      onChange: (v) => saveSettings({ showInQuotes: v })
    });

    const stSec = track(buildSection(body, L('缓存与状态', 'Cache & Status')));
    cacheCountEl = el('span', { $doc: d, class: 'xtb-row__label' });
    statusEl = el('span', { $doc: d, class: 'xtb-row__hint' });
    stSec.appendChild(el('div', { $doc: d, class: 'xtb-row' },
      el('div', { $doc: d, class: 'xtb-row__text' }, cacheCountEl, statusEl)
    ));

    const clearBtn = el('button', {
      $doc: d,
      type: 'button',
      class: 'xtb-btn xtb-btn--secondary xtb-btn--sm',
      text: L('清空缓存并重试', 'Clear cache'),
      onClick: () => {
        cache.clear();
        backoffUntil = 0;
        authFailed = false;
        flushCache(true);
        removeAllBadges();
        updatePaneStats();
        if (enabled) scan();
        host?.showToast?.(L('归属地缓存已清空', 'Origin cache cleared'), 'ok');
      }
    });
    body.appendChild(track(el('div', { $doc: d, class: 'xtb-actions' }, clearBtn)));
    updatePaneStats();
  }

  loadCacheFromStorage();

  return {
    id: MOD_ID,
    get name() { return L('作者归属地', 'Author Origin'); },
    get desc() { return L('在时间线推文作者旁显示 X「关于此账号」中的国家/地区与代理提示。', 'Show each author’s "Account based in" country/region and proxy notice inline on timelines.'); },
    icon: 'location',
    isEnabled: () => enabled,
    setEnabled(v) {
      enabled = Boolean(v);
      store.set(K_EN, enabled ? '1' : '0');
      if (enabled) { if (started) activate(); } else deactivate();
    },
    init(hApi) {
      host = hApi || null;
      if (started || dead) return;
      started = true;
      rtScope.add(routeBus.onChange(() => {
        if (!enabled || dead) return;
        if (obsMain?.isConnected && isMediaModalPath(globalThis.location?.pathname)) return;
        ensureObservers(true);
      }));
      if (enabled) activate();
    },
    tick() {
      if (!started || !enabled || dead) return;
      ensureObservers(false);
      updatePaneStats();
      if (queue.length && backoffUntil <= nowFn() && !processing && !offQueue) schedQueue();
    },
    buildPane,
    onLangChange() {
      updatePaneStats();
      if (enabled) rerenderAll();
    },
    destroy() {
      if (dead) return;
      dead = true;
      started = false;
      flushCache();
      rtScope.dispose();
      deactivate();
    }
  };
}
