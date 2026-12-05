import { STORAGE_KEYS, storage as defaultStorage, gmStorage as defaultGmStorage } from '../../core/shared.js';

export const CURRENT_DEFAULT_VERSION = 3;
export const MAX_RULE_LENGTH = 200;
export const MAX_MATCH_TEXT_LENGTH = 4000;

const ALLOWED_REGEX_FLAGS = ['i', 'm', 's', 'u'];
const REGEX_LITERAL_RE = /^\/(.+)\/([dgimsuvy]*)$/;
const EMPTY_REGEX_RE = /^\/+\s*([dgimsuvy]*)$/;

export const DEFAULT_RULES_VERSIONED = Object.freeze([
  { type: 'name', value: '破处', v: 1 },
  { type: 'name', value: '外围', v: 1 },
  { type: 'name', value: '处男', v: 1 },
  { type: 'name', value: '炮友', v: 1 },
  { type: 'name', value: '一夜情', v: 1 },
  { type: 'name', value: '约炮', v: 1 },
  { type: 'name', value: '固炮', v: 1 },
  { type: 'name', value: '约p', v: 2 },
  { type: 'name', value: '寻欢必备', v: 2 },
  { type: 'name', value: '主人任务', v: 2 },
  { type: 'name', value: '线下资源', v: 2 },
  { type: 'name', value: '真实约见', v: 2 },
  { type: 'name', value: 'chu男', v: 2 },
  { type: 'name', value: '涩播', v: 2 },
  { type: 'name', value: '专业牵线', v: 2 },
  { type: 'name', value: '无偿线下', v: 2 },
  { type: 'content', value: '/比她好看的.*?没她骚/', v: 2 },
  { type: 'content', value: '/30\\+的.*?体制内老师/', v: 2 },
  { type: 'content', value: '/体制内老师.*?sao的很/', v: 2 },
  { type: 'content', value: '/sao货.*?没人比她sao/', v: 2 },
  { type: 'content', value: '/推特.*?第一骚/', v: 2 },
  { type: 'content', value: '/刷了半天.*?主页能打/', v: 3 },
  { type: 'content', value: '/太涩了.*?顶不住/', v: 3 }
]);

export function isRegexRuleValue(value) {
  return typeof value === 'string' && REGEX_LITERAL_RE.test(value);
}

/**
 * 规范化并校验单条规则（支持直接传字符串或 { type, value }）。
 * - 拒绝空串、`/`、`//`、超长（>200）与语法错误正则
 * - 正则自动剥离 g/y/d/v，仅保留 i/m/s/u
 */
export function normalizeAndValidateRule(raw) {
  let type;
  let rawValue;

  if (typeof raw === 'string') {
    rawValue = raw;
  } else if (raw && typeof raw === 'object') {
    if (raw.type !== 'name' && raw.type !== 'content') {
      return { ok: false, error: 'invalid-type' };
    }
    if (typeof raw.value !== 'string') {
      return { ok: false, error: 'invalid-value' };
    }
    type = raw.type;
    rawValue = raw.value;
  } else {
    return { ok: false, error: 'invalid-input' };
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, error: 'empty' };
  }
  if (trimmed === '/' || trimmed === '//' || EMPTY_REGEX_RE.test(trimmed)) {
    return { ok: false, error: 'empty-regex' };
  }

  const match = trimmed.match(REGEX_LITERAL_RE);
  if (match) {
    const pattern = match[1];
    const rawFlags = match[2] || '';
    if (pattern.length > MAX_RULE_LENGTH) {
      return { ok: false, error: 'too-long' };
    }
    const safeFlags = ALLOWED_REGEX_FLAGS.filter((f) => rawFlags.includes(f)).join('');
    try {
      new RegExp(pattern, safeFlags || 'i');
    } catch (err) {
      return { ok: false, error: err?.message || 'invalid-regex' };
    }
    const value = `/${pattern}/${safeFlags}`;
    const res = { ok: true, value, isRegex: true, pattern, flags: safeFlags };
    if (type) res.type = type;
    return res;
  }

  if (trimmed.length > MAX_RULE_LENGTH) {
    return { ok: false, error: 'too-long' };
  }

  const res = { ok: true, value: trimmed, isRegex: false };
  if (type) res.type = type;
  return res;
}

export function ruleDedupKey(rule) {
  const isRe = isRegexRuleValue(rule.value);
  return `${rule.type}::${isRe ? rule.value : rule.value.toLowerCase()}`;
}

export function sanitizeRules(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const res = normalizeAndValidateRule(item);
    if (!res.ok || !res.type) continue;
    const rule = { type: res.type, value: res.value };
    const key = ruleDedupKey(rule);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(rule);
  }
  return out;
}

export function mergeRuleLists(baseRules, incomingRules) {
  const rules = sanitizeRules(baseRules);
  const existingKeys = new Set(rules.map(ruleDedupKey));
  let added = 0;
  let skippedDup = 0;
  let skippedInvalid = 0;

  if (!Array.isArray(incomingRules) || incomingRules.length === 0) {
    return { rules, added, skippedDup, skippedInvalid };
  }

  for (const item of incomingRules) {
    const res = normalizeAndValidateRule(item);
    if (!res.ok || !res.type) {
      skippedInvalid += 1;
      continue;
    }
    const rule = { type: res.type, value: res.value };
    const key = ruleDedupKey(rule);
    if (existingKeys.has(key)) {
      skippedDup += 1;
      continue;
    }
    existingKeys.add(key);
    rules.push(rule);
    added += 1;
  }

  return { rules, added, skippedDup, skippedInvalid };
}

/**
 * 基于磁盘最新规则应用本次增删，防止多 Tab 互覆。
 */
export function applyRulePatch(diskRules, patch = {}) {
  let rules = sanitizeRules(diskRules);
  if (Array.isArray(patch.remove) && patch.remove.length > 0) {
    const removeKeys = new Set();
    for (const item of patch.remove) {
      const res = normalizeAndValidateRule(item);
      if (res.ok && res.type) {
        removeKeys.add(ruleDedupKey({ type: res.type, value: res.value }));
      } else if (item && (item.type === 'name' || item.type === 'content') && typeof item.value === 'string') {
        removeKeys.add(ruleDedupKey(item));
      }
    }
    rules = rules.filter((r) => !removeKeys.has(ruleDedupKey(r)));
  }

  if (Array.isArray(patch.add) && patch.add.length > 0) {
    return mergeRuleLists(rules, patch.add);
  }
  return { rules, added: 0, skippedDup: 0, skippedInvalid: 0 };
}

export function compileRules(rules) {
  const nameMatchers = [];
  const contentMatchers = [];

  for (const item of Array.isArray(rules) ? rules : []) {
    const res = normalizeAndValidateRule(item);
    if (!res.ok || !res.type) continue;
    const target = res.type === 'name' ? nameMatchers : contentMatchers;
    if (res.isRegex) {
      try {
        const re = new RegExp(res.pattern, res.flags || 'i');
        target.push({ isRegex: true, re });
      } catch {
        // Skip uncompilable pattern defensively
      }
    } else {
      target.push({ isRegex: false, kw: res.value.toLowerCase() });
    }
  }

  return { nameMatchers, contentMatchers };
}

function matchAgainstList(matchers, rawText) {
  if (!rawText || matchers.length === 0) return false;
  const text = rawText.length > MAX_MATCH_TEXT_LENGTH ? rawText.slice(0, MAX_MATCH_TEXT_LENGTH) : rawText;
  let lower = null;

  for (let i = 0; i < matchers.length; i += 1) {
    const m = matchers[i];
    if (m.isRegex) {
      try {
        if (m.re.test(text)) return true;
      } catch {
        // Swallow unexpected regex runtime errors
      }
    } else {
      if (lower === null) lower = text.toLowerCase();
      if (lower.includes(m.kw)) return true;
    }
  }
  return false;
}

export function matchTweet(compiled, nameText, contentText) {
  if (!compiled) return false;
  if (matchAgainstList(compiled.nameMatchers, nameText)) return true;
  return matchAgainstList(compiled.contentMatchers, contentText);
}

export function parseImportText(text, defaultType = 'name') {
  const fallbackType = defaultType === 'content' ? 'content' : 'name';
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((r) => r && typeof r.value === 'string' && (r.type === 'name' || r.type === 'content'))
        .map((r) => ({ type: r.type, value: r.value.trim() }))
        .filter((r) => r.value.length > 0);
    }
  } catch {
    // Not JSON: fall through to line-by-line parsing
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const looksRegex = /^\/.*\/[dgimsuvy]*$/.test(line);
      return { type: looksRegex ? 'content' : fallbackType, value: line };
    });
}

export function isShortDisplayName(name) {
  return Array.from(String(name ?? '').trim()).length <= 1;
}

/**
 * 老用户启用态真值表（禁止仅凭 XB_RULES 判开启）。
 */
export function resolveInitialEnabled(st = defaultStorage, gmSt = defaultGmStorage) {
  if (st.has(STORAGE_KEYS.XB_ENABLED)) {
    return st.get(STORAGE_KEYS.XB_ENABLED) !== '0';
  }
  const hasGmWebdav = Boolean(gmSt && gmSt.getJson(STORAGE_KEYS.XB_WEBDAV_GM, null));
  return Boolean(
    st.has(STORAGE_KEYS.XB_TOTAL) ||
    st.has(STORAGE_KEYS.XB_WEBDAV_LEGACY) ||
    hasGmWebdav ||
    st.has(STORAGE_KEYS.HUB)
  );
}

export function getDefaultRules(isZhLocale) {
  return isZhLocale ? DEFAULT_RULES_VERSIONED.map((r) => ({ type: r.type, value: r.value })) : [];
}

/**
 * 读取本地规则并按需懒落盘默认词库（禁用态 persistDefaults=false 绝不写入 storage）。
 */
export function loadStoredRules(
  st = defaultStorage,
  { isZhLocale = false, persistDefaults = true } = {}
) {
  const stored = st.getJson(STORAGE_KEYS.XB_RULES, [], Array.isArray);
  let rules = sanitizeRules(stored);

  if (isZhLocale && persistDefaults) {
    const parsedVer = Number.parseInt(st.get(STORAGE_KEYS.XB_DEFAULT_VER, '0'), 10);
    const appliedVersion = Number.isFinite(parsedVer) && parsedVer >= 0 ? parsedVer : 0;
    if (appliedVersion < CURRENT_DEFAULT_VERSION) {
      const incoming = DEFAULT_RULES_VERSIONED
        .filter((dr) => dr.v > appliedVersion)
        .map((dr) => ({ type: dr.type, value: dr.value }));
      rules = mergeRuleLists(rules, incoming).rules;
      st.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
      st.setJson(STORAGE_KEYS.XB_RULES, rules);
    }
  }

  return rules;
}

/* =====================================================================
 *  DOM 文本提取（支持 <img alt> Emoji 聚合、隔离引用推文与时间）
 * ===================================================================== */

export function extractNodeTextWithEmoji(node) {
  if (!node) return '';
  if (node.nodeType === 3) return node.nodeValue || '';
  if (node.nodeType !== 1) return '';

  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'TIME' || tag === 'SVG') return '';
  if (node.classList?.contains?.('xtk-qb-btn')) return '';
  if (tag === 'IMG') {
    return typeof node.getAttribute === 'function' ? (node.getAttribute('alt') || '') : (node.alt || '');
  }

  let out = '';
  const children = node.childNodes || [];
  for (let i = 0; i < children.length; i += 1) {
    out += extractNodeTextWithEmoji(children[i]);
  }
  return out;
}

export function isInsideQuotedTweet(node, article) {
  let cur = node?.parentElement;
  while (cur && cur !== article) {
    if (String(cur.tagName || '').toUpperCase() === 'ARTICLE') return true;
    const role = typeof cur.getAttribute === 'function' ? cur.getAttribute('role') : null;
    if (role === 'link' && typeof cur.querySelector === 'function') {
      if (
        cur.querySelector('[data-testid="User-Name"]') ||
        cur.querySelector('[data-testid="Tweet-User-Avatar"]')
      ) {
        return true;
      }
    }
    cur = cur.parentElement;
  }
  return false;
}

function belongsToArticle(node, article) {
  if (!node || !article) return false;
  if (typeof node.closest === 'function' && node.closest('article') !== article) {
    return false;
  }
  return !isInsideQuotedTweet(node, article);
}

export function extractDisplayName(article) {
  if (!article || typeof article.querySelector !== 'function') return null;

  const userNameBlock = article.querySelector('[data-testid="User-Name"]');
  if (userNameBlock && belongsToArticle(userNameBlock, article)) {
    const links = userNameBlock.querySelectorAll('a[href^="/"]');
    let firstNonEmpty = '';
    for (let i = 0; i < links.length; i += 1) {
      const a = links[i];
      if (typeof a.querySelector === 'function' && a.querySelector('time')) continue;
      const text = extractNodeTextWithEmoji(a).trim();
      if (!text) continue;
      if (!firstNonEmpty) firstNonEmpty = text;
      const href = a.getAttribute('href') || '';
      const handle = href.slice(1).split('/')[0].toLowerCase();
      if (!handle || text.toLowerCase() !== '@' + handle) {
        return { host: userNameBlock, name: text };
      }
    }
    if (firstNonEmpty) {
      return { host: userNameBlock, name: firstNonEmpty };
    }

    const firstLine = userNameBlock.querySelector('div:first-child') || userNameBlock;
    const fallback = extractNodeTextWithEmoji(firstLine).trim();
    return { host: userNameBlock, name: fallback };
  }

  const links = article.querySelectorAll('a[href^="/"]');
  for (let i = 0; i < links.length; i += 1) {
    const a = links[i];
    if (!belongsToArticle(a, article)) continue;
    if (typeof a.closest === 'function' && a.closest('div[dir="auto"]')) continue;
    const href = a.getAttribute('href') || '';
    if (!/^\/[A-Za-z0-9_]{1,30}$/.test(href)) continue;
    const dn = a.querySelector('div[dir="auto"]');
    const name = dn ? extractNodeTextWithEmoji(dn).trim() : '';
    if (name) {
      const host = a.parentElement?.parentElement || a.parentElement;
      return { host, name };
    }
  }

  return null;
}

export function collectTweetTexts(article) {
  if (!article || typeof article.querySelectorAll !== 'function') {
    return { nameText: '', contentText: '' };
  }

  let nameText = '';
  const userNameBlocks = article.querySelectorAll('[data-testid="User-Name"]');
  let foundLegacyName = false;
  for (let i = 0; i < userNameBlocks.length; i += 1) {
    const block = userNameBlocks[i];
    if (!belongsToArticle(block, article)) continue;
    foundLegacyName = true;
    const t = extractNodeTextWithEmoji(block).trim();
    if (t) nameText += t + ' ';
  }

  if (!foundLegacyName) {
    const links = article.querySelectorAll('a[href^="/"]');
    for (let i = 0; i < links.length; i += 1) {
      const a = links[i];
      if (!belongsToArticle(a, article)) continue;
      if (typeof a.closest === 'function' && a.closest('div[dir="auto"]')) continue;
      const href = a.getAttribute('href') || '';
      if (!/^\/[A-Za-z0-9_]{1,30}$/.test(href)) continue;
      const dn = a.querySelector('div[dir="auto"]');
      if (dn) nameText += extractNodeTextWithEmoji(dn) + ' ';
      const spans = a.querySelectorAll('span');
      for (let j = 0; j < spans.length; j += 1) {
        const sp = spans[j];
        if (!sp.children || sp.children.length === 0) {
          const t = (sp.textContent || '').trim();
          if (t.startsWith('@')) nameText += t + ' ';
        }
      }
    }
  }

  let contentText = '';
  const tweetTexts = article.querySelectorAll('[data-testid="tweetText"]');
  let foundTweetText = false;
  for (let i = 0; i < tweetTexts.length; i += 1) {
    const block = tweetTexts[i];
    if (!belongsToArticle(block, article)) continue;
    foundTweetText = true;
    const t = extractNodeTextWithEmoji(block).trim();
    if (t) contentText += t + ' ';
  }

  if (!foundTweetText) {
    const candidates = article.querySelectorAll('div[dir="auto"]');
    const collected = new Set();
    for (let i = 0; i < candidates.length; i += 1) {
      const block = candidates[i];
      if (!belongsToArticle(block, article)) continue;
      if (typeof block.closest === 'function') {
        if (
          block.closest('[data-testid="socialContext"]') ||
          block.closest('[data-testid="User-Name"]') ||
          block.closest('time') ||
          block.closest('a')
        ) {
          continue;
        }
      }
      // 跳过已被收集的父级 div[dir="auto"] 的子节点，避免重复拼接
      let ancestor = block.parentElement;
      let nested = false;
      while (ancestor && ancestor !== article) {
        if (collected.has(ancestor)) {
          nested = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (nested) continue;
      collected.add(block);
      const t = extractNodeTextWithEmoji(block).trim();
      if (t) contentText += t + ' ';
    }
  }

  return { nameText: nameText.trim(), contentText: contentText.trim() };
}
