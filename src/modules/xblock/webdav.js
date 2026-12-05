/* global GM_xmlhttpRequest */
import {
  GM_STORAGE_KEYS,
  gmStorage as defaultGmStorage,
  L
} from '../../core/shared.js';
import { sanitizeRules, ruleDedupKey } from './rules.js';

export const WEBDAV_FIXED_SUBPATH = 'Xtoolbox/rules.json';
export const CLOUD_CHECK_INTERVAL = 5 * 60 * 1000;
export const DEFAULT_WEBDAV_TIMEOUT = 15000;

export function encodeWebdavSubpath(subpath = WEBDAV_FIXED_SUBPATH) {
  return String(subpath)
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function stripUrlCredentials(rawUrl) {
  if (!rawUrl) return '';
  try {
    const u = new URL(String(rawUrl));
    u.username = '';
    u.password = '';
    return u.href;
  } catch {
    return String(rawUrl).replace(/\/\/[^/@\s]+@/g, '//***@');
  }
}

function isLoopbackHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function isPrivateLanHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (h.endsWith('.local')) return true;
  const parts = h.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function validateWebdavUrl(rawUrl, { allowInsecureLan = false } = {}) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    const err = new Error(L('WebDAV 地址格式不正确。', 'Invalid WebDAV URL.'));
    err.code = 'INVALID_URL';
    throw err;
  }

  if (u.protocol === 'https:') {
    return u;
  }

  if (u.protocol === 'http:') {
    if (isLoopbackHost(u.hostname)) {
      return u;
    }
    if (isPrivateLanHost(u.hostname)) {
      if (allowInsecureLan) return u;
      const err = new Error(
        L(
          '检测到局域网 HTTP 地址（明文传输），需显式确认后才允许使用。',
          'Private network HTTP URL detected. Explicit confirmation is required.'
        )
      );
      err.code = 'INSECURE_LAN';
      throw err;
    }
    const err = new Error(
      L(
        '出于安全考虑，WebDAV 必须使用 HTTPS 地址（仅本机回环或已确认局域网允许 HTTP）。',
        'WebDAV requires HTTPS (HTTP is only allowed for localhost or confirmed LAN).'
      )
    );
    err.code = 'INSECURE_HTTP';
    throw err;
  }

  const err = new Error(L('仅支持 HTTPS/HTTP WebDAV 地址。', 'Only HTTPS/HTTP WebDAV URLs are supported.'));
  err.code = 'UNSUPPORTED_PROTOCOL';
  throw err;
}

export function buildFullWebdavUrl(base, opts = {}) {
  const trimmed = String(base || '').trim();
  if (!trimmed) return '';
  const u = validateWebdavUrl(trimmed, opts);
  const basePath = u.pathname.replace(/\/+$/, '');
  const encodedSubpath = encodeWebdavSubpath(WEBDAV_FIXED_SUBPATH);
  return `${u.origin}${basePath}/${encodedSubpath}`;
}

export function normalizeWebdavConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    base: String(src.base || '').trim(),
    username: String(src.username || ''),
    password: String(src.password || ''),
    autoBackup: Boolean(src.autoBackup),
    allowInsecureLan: Boolean(src.allowInsecureLan),
    lastSyncedHash: typeof src.lastSyncedHash === 'string' ? src.lastSyncedHash : ''
  };
}

function isPlainObject(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

/**
 * 仅从 GM 隔离存储读取 WebDAV 配置，绝不回退或写入 localStorage。
 */
export function loadWebdavConfig({ gmStorage = defaultGmStorage } = {}) {
  const stored = gmStorage.getJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, null);
  return isPlainObject(stored) ? normalizeWebdavConfig(stored) : normalizeWebdavConfig(null);
}

/**
 * 仅保存 WebDAV 配置到 GM 隔离存储；当 gmStorage 不可用时仅暂存内存并标记 ephemeral: true。
 */
export function saveWebdavConfig(cfg, { gmStorage = defaultGmStorage } = {}) {
  const config = normalizeWebdavConfig(cfg);
  const saved = gmStorage.setJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, config);
  return {
    config,
    saved,
    ephemeral: !gmStorage.available
  };
}

function encodeBasicAuth(user, pass) {
  const raw = `${user || ''}:${pass || ''}`;
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'Basic ' + btoa(binary);
}

export function webdavRequest(
  { method, url, user = '', pass = '', data, headers, timeout = DEFAULT_WEBDAV_TIMEOUT, allowInsecureLan = false },
  deps = {}
) {
  const reqFn = deps.requestFn || (typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null);

  return new Promise((resolve, reject) => {
    if (typeof reqFn !== 'function') {
      reject(new Error(L('当前环境不支持跨域请求。', 'Cross-origin requests are not supported here.')));
      return;
    }

    let reqUrl;
    try {
      reqUrl = validateWebdavUrl(url, { allowInsecureLan });
    } catch (err) {
      reject(err);
      return;
    }

    const finalHeaders = Object.assign({}, headers || {});
    if (user || pass) {
      finalHeaders.Authorization = encodeBasicAuth(user, pass);
    }

    reqFn({
      method,
      url,
      headers: finalHeaders,
      data,
      timeout,
      anonymous: true,
      onload: (res) => {
        if (res && res.finalUrl) {
          try {
            const finalParsed = validateWebdavUrl(res.finalUrl, { allowInsecureLan });
            if (reqUrl.protocol === 'https:' && finalParsed.protocol !== 'https:') {
              throw new Error('protocol-downgrade');
            }
          } catch {
            const err = new Error(
              L(
                `拦截到不安全的重定向目标：${stripUrlCredentials(res.finalUrl)}`,
                `Blocked insecure redirect target: ${stripUrlCredentials(res.finalUrl)}`
              )
            );
            err.code = 'INSECURE_REDIRECT';
            reject(err);
            return;
          }
        }

        if (res && res.status >= 200 && res.status < 300) {
          resolve(res);
          return;
        }
        const status = res?.status ?? 0;
        const snippet = String(res?.responseText || '').trim().slice(0, 200);
        const err = new Error(
          L(`请求失败，状态码 ${status}`, `Request failed (HTTP ${status})`) +
          (snippet ? `: ${snippet}` : '')
        );
        err.status = status;
        err.url = stripUrlCredentials(url);
        reject(err);
      },
      onerror: () => {
        const err = new Error(
          L(
            `请求失败，请检查网络或服务器配置（${stripUrlCredentials(url)}）。`,
            `Network error (${stripUrlCredentials(url)}).`
          )
        );
        err.code = 'NETWORK_ERROR';
        reject(err);
      },
      ontimeout: () => {
        const err = new Error(L('请求超时。', 'Request timed out.'));
        err.code = 'TIMEOUT';
        reject(err);
      },
      onabort: () => {
        const err = new Error(L('请求已中止。', 'Request aborted.'));
        err.code = 'ABORTED';
        reject(err);
      }
    });
  });
}

/**
 * 仅对固定子路径中的目录段发 MKCOL，遇到 401/403 或不安全重定向直接报错不吞。
 */
export function ensureRemoteDirectories(fileUrl, user, pass, opts = {}, deps = {}) {
  const subpathParts = WEBDAV_FIXED_SUBPATH.split('/').filter(Boolean);
  subpathParts.pop(); // 去掉文件名 rules.json
  if (subpathParts.length === 0) return Promise.resolve();

  let dirUrls;
  try {
    const u = validateWebdavUrl(fileUrl, opts);
    const fullSegments = u.pathname.split('/').filter(Boolean);
    fullSegments.pop(); // 去掉文件名
    const baseSegments = fullSegments.slice(0, Math.max(0, fullSegments.length - subpathParts.length));
    let acc = baseSegments.length ? '/' + baseSegments.join('/') : '';
    dirUrls = subpathParts.map((seg) => {
      acc += '/' + encodeURIComponent(seg);
      return `${u.origin}${acc}/`;
    });
  } catch (err) {
    return Promise.reject(err);
  }

  let chain = Promise.resolve();
  for (const dirUrl of dirUrls) {
    chain = chain.then(() =>
      webdavRequest(
        { method: 'MKCOL', url: dirUrl, user, pass, allowInsecureLan: opts.allowInsecureLan },
        deps
      ).catch((err) => {
        if (err && (err.status === 401 || err.status === 403 || err.code === 'INSECURE_REDIRECT')) {
          throw err;
        }
      })
    );
  }
  return chain;
}

/**
 * 测试 WebDAV 连接与凭据有效性（优先 PROPFIND Depth:0，不支持时回退 GET）。
 */
export async function testWebdavConnection({ cfg }, deps = {}) {
  const allowInsecureLan = Boolean(cfg?.allowInsecureLan);
  const baseStr = String(cfg?.base || '').trim();
  if (!baseStr) {
    const err = new Error(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'));
    err.code = 'MISSING_BASE';
    throw err;
  }
  const parsed = validateWebdavUrl(baseStr, { allowInsecureLan });
  const basePath = parsed.pathname.replace(/\/+$/, '');
  const probeUrl = `${parsed.origin}${basePath}/`;

  try {
    const res = await webdavRequest(
      {
        method: 'PROPFIND',
        url: probeUrl,
        user: cfg.username,
        pass: cfg.password,
        headers: { Depth: '0' },
        allowInsecureLan
      },
      deps
    );
    return { ok: true, status: res.status };
  } catch (err) {
    if (err && err.status === 405) {
      const fullUrl = buildFullWebdavUrl(baseStr, { allowInsecureLan });
      try {
        const getRes = await webdavRequest(
          {
            method: 'GET',
            url: fullUrl,
            user: cfg.username,
            pass: cfg.password,
            allowInsecureLan
          },
          deps
        );
        return { ok: true, status: getRes.status };
      } catch (getErr) {
        if (getErr && getErr.status === 404) {
          return { ok: true, status: 404 };
        }
        throw getErr;
      }
    }
    throw err;
  }
}

/**
 * 基于规范化与排序后的规则集合计算稳定确定性指纹（双 32-bit FNV-1a）。
 */
export function hashRules(rules) {
  const normalized = sanitizeRules(rules);
  const keys = normalized.map(ruleDedupKey).sort();
  const payload = keys.join('\n');

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i += 1) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function diffRuleSets(localRules, remoteRules) {
  const localClean = sanitizeRules(localRules);
  const remoteClean = sanitizeRules(remoteRules);
  const localKeys = new Set(localClean.map(ruleDedupKey));
  const remoteKeys = new Set(remoteClean.map(ruleDedupKey));

  const remoteOnly = remoteClean.filter((r) => !localKeys.has(ruleDedupKey(r)));
  const localOnly = localClean.filter((r) => !remoteKeys.has(ruleDedupKey(r)));
  return { localClean, remoteClean, remoteOnly, localOnly };
}

/**
 * 带 lastSyncedHash 冲突检测的安全上传：
 * - 本地空规则禁止自动静默覆盖（需 force: true 才允许）
 * - PUT 前先 GET：404 / 云端未变（匹配 lastSyncedHash）/ 无远端新增 -> 直接 PUT
 * - 云端已变且存在远端独有规则 -> 返回 { status: 'conflict', ... } 阻止覆盖
 */
export async function backupRulesToWebdav(
  { cfg, localRules, silent = false, force = false },
  deps = {}
) {
  const cleanLocal = sanitizeRules(localRules);
  if (cleanLocal.length === 0 && !force) {
    return { status: 'skipped-empty', hash: hashRules(cleanLocal) };
  }

  const allowInsecureLan = Boolean(cfg.allowInsecureLan);
  const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
  if (!fullUrl) {
    const err = new Error(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'));
    err.code = 'MISSING_BASE';
    throw err;
  }

  if (!force) {
    let remoteRes = null;
    try {
      remoteRes = await webdavRequest(
        { method: 'GET', url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
        deps
      );
    } catch (err) {
      if (!err || err.status !== 404) {
        throw err;
      }
    }

    if (remoteRes) {
      let parsed = null;
      try {
        const raw = JSON.parse(remoteRes.responseText);
        if (Array.isArray(raw)) parsed = raw;
      } catch {
        // 云端非有效数组 JSON，视为可覆盖
      }

      if (parsed) {
        const { remoteClean, remoteOnly } = diffRuleSets(cleanLocal, parsed);
        const remoteHash = hashRules(remoteClean);
        const cloudChanged = !cfg.lastSyncedHash || remoteHash !== cfg.lastSyncedHash;
        if (cloudChanged && remoteOnly.length > 0) {
          return {
            status: 'conflict',
            remoteRules: remoteClean,
            remoteOnly,
            remoteHash,
            silent
          };
        }
      }
    }
  }

  await ensureRemoteDirectories(fullUrl, cfg.username, cfg.password, { allowInsecureLan }, deps);
  await webdavRequest(
    {
      method: 'PUT',
      url: fullUrl,
      user: cfg.username,
      pass: cfg.password,
      data: JSON.stringify(cleanLocal),
      headers: { 'Content-Type': 'application/json' },
      allowInsecureLan
    },
    deps
  );

  const syncedHash = hashRules(cleanLocal);
  const latestCfg = loadWebdavConfig(deps);
  if (latestCfg.base === cfg.base) {
    saveWebdavConfig(Object.assign({}, latestCfg, { lastSyncedHash: syncedHash }), deps);
  }

  return { status: 'uploaded', hash: syncedHash };
}

export async function restoreRulesFromWebdav({ cfg }, deps = {}) {
  const allowInsecureLan = Boolean(cfg.allowInsecureLan);
  const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
  if (!fullUrl) {
    const err = new Error(L('请先填写 WebDAV 根地址。', 'Please enter your WebDAV base URL first.'));
    err.code = 'MISSING_BASE';
    throw err;
  }

  const res = await webdavRequest(
    { method: 'GET', url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
    deps
  );

  let parsed;
  try {
    parsed = JSON.parse(res.responseText);
  } catch {
    throw new Error(L('云端文件格式不正确。', 'Invalid cloud file format.'));
  }
  if (!Array.isArray(parsed)) {
    throw new Error(L('云端文件格式不正确。', 'Invalid cloud file format.'));
  }

  const clean = sanitizeRules(parsed);
  const syncedHash = hashRules(clean);
  const latestCfg = loadWebdavConfig(deps);
  if (latestCfg.base === cfg.base) {
    saveWebdavConfig(Object.assign({}, latestCfg, { lastSyncedHash: syncedHash }), deps);
  }
  return { rules: clean, hash: syncedHash };
}

export async function checkCloudRulesUpdate(
  { cfg, localRules, dismissedHash = '' },
  deps = {}
) {
  const allowInsecureLan = Boolean(cfg.allowInsecureLan);
  const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
  if (!fullUrl) return { hasUpdate: false };

  const res = await webdavRequest(
    { method: 'GET', url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
    deps
  );

  let parsed;
  try {
    parsed = JSON.parse(res.responseText);
  } catch {
    return { hasUpdate: false };
  }
  if (!Array.isArray(parsed)) return { hasUpdate: false };

  const { remoteClean, remoteOnly } = diffRuleSets(localRules, parsed);
  const remoteHash = hashRules(remoteClean);

  if (remoteOnly.length === 0 || (dismissedHash && remoteHash === dismissedHash)) {
    return { hasUpdate: false, remoteHash };
  }

  return {
    hasUpdate: true,
    remoteRules: remoteClean,
    remoteOnly,
    remoteHash
  };
}
