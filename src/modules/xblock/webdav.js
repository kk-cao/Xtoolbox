/* global GM_xmlhttpRequest */
import { GM_STORAGE_KEYS, gmStorage as defGm, L } from '../../core/shared.js';
import { sanitizeRules as sanitize, ruleDedupKey as dedupKey } from './rules.js';

export const WEBDAV_FIXED_SUBPATH = 'Xtoolbox/rules.json';
export const CLOUD_CHECK_INTERVAL = 5 * 60 * 1000;
export const DEFAULT_WEBDAV_TIMEOUT = 15000;

const K_DAV = GM_STORAGE_KEYS.WEBDAV_CONFIG;
const errWith = (m, p) => Object.assign(new Error(m), p);
const lanOpt = (c) => ({ allowInsecureLan: Boolean(c?.allowInsecureLan) });
const parseArr = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : null; } catch { return null; } };
const basicAuth = (u, p) => 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(`${u || ''}:${p || ''}`)));
const str = (v) => String(v || '');

export const encodeWebdavSubpath = (p = WEBDAV_FIXED_SUBPATH) =>
  String(p).split('/').filter(Boolean).map(encodeURIComponent).join('/');

function stripCreds(raw) {
  if (!raw) return '';
  try { const u = new URL(String(raw)); u.username = u.password = ''; return u.href; }
  catch { return String(raw).replace(/\/\/[^/@\s]+@/g, '//***@'); }
}

function valUrl(raw, { allowInsecureLan: allowLan = false } = {}) {
  const thr = (m, code) => { throw errWith(m, { code }); };
  let u;
  try { u = new URL(str(raw).trim()); } catch { thr(L('地址错误', 'Invalid URL'), 'INVALID_URL'); }
  if (u.protocol === 'https:') return u;
  if (u.protocol !== 'http:') thr(L('仅支持 HTTP/HTTPS', 'HTTP/HTTPS only'), 'UNSUPPORTED_PROTOCOL');
  const h = str(u.hostname).toLowerCase().replace(/^\[|\]$/g, '');
  if (/^(localhost|127\.0\.0\.1|::1)$/.test(h)) return u;
  const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)?.slice(1).map(Number);
  const lan = h.endsWith('.local') || (ip?.every((x) => x <= 255) && (ip[0] === 10 || (ip[0] === 192 && ip[1] === 168) || (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31)));
  if (lan) { if (allowLan) return u; thr(L('局域网 HTTP 需确认', 'Confirm LAN HTTP'), 'INSECURE_LAN'); }
  thr(L('仅允许 HTTPS', 'HTTPS required'), 'INSECURE_HTTP');
}

function fullUrl(base, opts = {}) {
  const s = str(base).trim();
  if (!s) return '';
  const u = valUrl(s, opts);
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}/${encodeWebdavSubpath()}`;
}

export function normalizeWebdavConfig(raw) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    base: str(s.base).trim(), username: str(s.username), password: str(s.password),
    autoBackup: Boolean(s.autoBackup), allowInsecureLan: Boolean(s.allowInsecureLan),
    lastSyncedHash: typeof s.lastSyncedHash === 'string' ? s.lastSyncedHash : ''
  };
}

// 仅使用 GM 隔离存储，绝不回退普通站点存储
export const loadWebdavConfig = ({ gmStorage = defGm } = {}) => normalizeWebdavConfig(gmStorage.getJson(K_DAV, null));
export const saveWebdavConfig = (cfg, { gmStorage = defGm } = {}) => {
  const config = normalizeWebdavConfig(cfg);
  return { config, saved: gmStorage.setJson(K_DAV, config), ephemeral: !gmStorage.available };
};

function req({ method, url, user = '', pass = '', data, headers, timeout = DEFAULT_WEBDAV_TIMEOUT, allowInsecureLan: allowLan = false }, deps = {}) {
  const fn = deps.requestFn || (typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null);
  return new Promise((resolve, reject) => {
    const fail = (m, p) => reject(errWith(m, p));
    if (typeof fn !== 'function') return fail(L('不支持跨域', 'No CORS'));
    let u0;
    try { u0 = valUrl(url, { allowInsecureLan: allowLan }); } catch (e) { return reject(e); }

    const safe = stripCreds(url);
    fn({
      method, url, data, timeout, anonymous: true,
      headers: { ...headers, ...((user || pass) && { Authorization: basicAuth(user, pass) }) },
      onload: (r) => {
        if (r?.finalUrl) {
          try { const d = valUrl(r.finalUrl, { allowInsecureLan: allowLan }); if (u0.protocol === 'https:' && d.protocol !== 'https:') throw 0; }
          catch { return fail(L(`拦截重定向：${stripCreds(r.finalUrl)}`, 'Blocked redirect'), { code: 'INSECURE_REDIRECT' }); }
        }
        if (r?.status >= 200 && r.status < 300) return resolve(r);
        const status = r?.status ?? 0, tip = str(r?.responseText).trim().slice(0, 200);
        fail(tip ? `HTTP ${status}: ${tip}` : `HTTP ${status}`, { status, url: safe });
      },
      onerror: () => fail(L(`网络错误（${safe}）`, `Network (${safe})`), { code: 'NETWORK_ERROR' }),
      ontimeout: () => fail(L('超时', 'Timeout'), { code: 'TIMEOUT' }),
      onabort: () => fail(L('中止', 'Aborted'), { code: 'ABORTED' })
    });
  });
}

const dav = (cfg, deps) => (method, url, extra) => req({ method, url, user: cfg.username, pass: cfg.password, ...lanOpt(cfg), ...extra }, deps);
const needUrl = (cfg) => { const u = fullUrl(cfg?.base, lanOpt(cfg)); if (!u) throw errWith(L('请填 WebDAV 地址', 'Enter URL'), { code: 'MISSING_BASE' }); return u; };
const saveHash = (cfg, rules, deps) => { const h = hashRules(rules), cur = loadWebdavConfig(deps); if (cur.base === cfg.base) saveWebdavConfig({ ...cur, lastSyncedHash: h }, deps); return h; };

export async function ensureRemoteDirectories(fileUrl, user, pass, opts = {}, deps = {}) {
  const dirs = WEBDAV_FIXED_SUBPATH.split('/').filter(Boolean).slice(0, -1);
  if (!dirs.length) return;
  const u = valUrl(fileUrl, opts), segs = u.pathname.split('/').filter(Boolean).slice(0, -1);
  let acc = segs.length > dirs.length ? '/' + segs.slice(0, segs.length - dirs.length).join('/') : '';
  for (const seg of dirs) {
    acc += '/' + encodeURIComponent(seg);
    try { await req({ method: 'MKCOL', url: `${u.origin}${acc}/`, user, pass, ...lanOpt(opts) }, deps); }
    catch (e) { if (e?.status === 401 || e?.status === 403 || e?.code === 'INSECURE_REDIRECT') throw e; }
  }
}

export async function testWebdavConnection({ cfg }, deps = {}) {
  const url = needUrl(cfg), send = dav(cfg, deps), u = new URL(cfg.base.trim());
  try { return { ok: true, status: (await send('PROPFIND', `${u.origin}${u.pathname.replace(/\/+$/, '')}/`, { headers: { Depth: '0' } })).status }; }
  catch (e) {
    if (e?.status !== 405) throw e;
    try { return { ok: true, status: (await send('GET', url)).status }; }
    catch (ge) { if (ge?.status === 404) return { ok: true, status: 404 }; throw ge; }
  }
}

export function hashRules(rules) {
  const s = sanitize(rules).map(dedupKey).sort().join('\n');
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i += 1) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ ((c + i) & 0xff), 0x85ebca6b) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function diffRuleSets(local, remote) {
  const localClean = sanitize(local), remoteClean = sanitize(remote);
  const ks = (a) => new Set(a.map(dedupKey)), lk = ks(localClean), rk = ks(remoteClean);
  return { localClean, remoteClean, remoteOnly: remoteClean.filter((r) => !lk.has(dedupKey(r))), localOnly: localClean.filter((r) => !rk.has(dedupKey(r))) };
}

function cloudDiff(local, text) {
  const p = parseArr(text);
  if (!p) return null;
  const { remoteClean: remoteRules, remoteOnly } = diffRuleSets(local, p);
  return { remoteRules, remoteOnly, remoteHash: hashRules(remoteRules) };
}

export async function backupRulesToWebdav({ cfg, localRules, silent = false, force = false }, deps = {}) {
  const clean = sanitize(localRules);
  if (!clean.length && !force) return { status: 'skipped-empty', hash: hashRules(clean) };
  const url = needUrl(cfg), send = dav(cfg, deps);
  if (!force) {
    let res = null;
    try { res = await send('GET', url); } catch (e) { if (e?.status !== 404) throw e; }
    const diff = res && cloudDiff(clean, res.responseText);
    if (diff && (!cfg.lastSyncedHash || diff.remoteHash !== cfg.lastSyncedHash) && diff.remoteOnly.length) return { status: 'conflict', ...diff, silent };
  }
  await ensureRemoteDirectories(url, cfg.username, cfg.password, lanOpt(cfg), deps);
  await send('PUT', url, { data: JSON.stringify(clean), headers: { 'Content-Type': 'application/json' } });
  return { status: 'uploaded', hash: saveHash(cfg, clean, deps) };
}

export async function restoreRulesFromWebdav({ cfg }, deps = {}) {
  const parsed = parseArr((await dav(cfg, deps)('GET', needUrl(cfg))).responseText);
  if (!parsed) throw new Error(L('云端文件格式错误', 'Invalid cloud file'));
  const rules = sanitize(parsed);
  return { rules, hash: saveHash(cfg, rules, deps) };
}

export async function checkCloudRulesUpdate({ cfg, localRules, dismissedHash = '' }, deps = {}) {
  const url = fullUrl(cfg.base, lanOpt(cfg));
  if (!url) return { hasUpdate: false };
  const diff = cloudDiff(localRules, (await dav(cfg, deps)('GET', url)).responseText);
  if (!diff) return { hasUpdate: false };
  return !diff.remoteOnly.length || (dismissedHash && diff.remoteHash === dismissedHash)
    ? { hasUpdate: false, remoteHash: diff.remoteHash }
    : { hasUpdate: true, ...diff };
}

export { stripCreds as stripUrlCredentials, valUrl as validateWebdavUrl, fullUrl as buildFullWebdavUrl, req as webdavRequest };
