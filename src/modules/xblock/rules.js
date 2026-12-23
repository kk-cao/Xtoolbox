import { STORAGE_KEYS, storage as defStore } from '../../core/shared.js';

export const MAX_RULE_LENGTH = 200;
export const MAX_MATCH_TEXT_LENGTH = 4000;

const FLAGS = ['i', 'm', 's', 'u'], RE_LIT = /^\/(.+)\/([dgimsuvy]*)$/, EMPTY_RE = /^\/+\s*([dgimsuvy]*)$/;
const SEL_USER = '[data-testid="User-Name"]', SEL_LINK = 'a[href^="/"]', SEL_AUTO = 'div[dir="auto"]';
const SKIP_AUTO = ['[data-testid="socialContext"]', SEL_USER, 'time', 'a'];
const TYPE_MAP = { name: 'name', user: 'name', content: 'content', text: 'content', regex: 'content' };

const arr = (x) => (Array.isArray(x) ? x : []);
const fail = (error) => ({ ok: false, error });
const tagOf = (n) => String(n.tagName || '').toUpperCase();
const q = (n, s) => n.querySelector?.(s);
const qAll = (n, s) => n.querySelectorAll(s);
const textOf = (n) => nodeText(n).trim();
const hasAnc = (n, stop, fn) => { for (let p = n?.parentElement; p && p !== stop; p = p.parentElement) if (fn(p)) return true; return false; };

export const isRegexRuleValue = (v) => typeof v === 'string' && RE_LIT.test(v);
export const isShortDisplayName = (s) => Array.from(String(s ?? '').trim()).length <= 1;
export const getRuleDisplayType = (r) => (!r || typeof r !== 'object' ? 'text'
  : r.type === 'name' || r.type === 'user' ? 'user' : isRegexRuleValue(r.value) ? 'regex' : 'text');
const dedupKey = (r) => `${r.type}::${isRegexRuleValue(r.value) ? r.value : r.value.toLowerCase()}`;

function normRule(raw) {
  let type, forceRe = false, val = raw;
  if (typeof raw !== 'string') {
    if (!raw || typeof raw !== 'object') return fail('invalid-input');
    if (!(type = TYPE_MAP[raw.type])) return fail('invalid-type');
    if (typeof raw.value !== 'string') return fail('invalid-value');
    forceRe = raw.type === 'regex'; val = raw.value;
  }
  let s = val.trim();
  if (!s) return fail('empty');
  if (EMPTY_RE.test(s)) return fail('empty-regex');
  if (forceRe && !RE_LIT.test(s)) s = `/${s}/i`;
  const m = s.match(RE_LIT);
  if ((m ? m[1] : s).length > MAX_RULE_LENGTH) return fail('too-long');
  if (!m) return { ok: true, value: s, isRegex: false, ...(type && { type }) };
  const [, pattern, rawF = ''] = m, flags = FLAGS.filter((f) => rawF.includes(f)).join('');
  try { new RegExp(pattern, flags); } catch (e) { return fail(e?.message || 'invalid-regex'); }
  return { ok: true, value: `/${pattern}/${flags}`, isRegex: true, pattern, flags, ...(type && { type }) };
}

export function mergeRuleLists(base, incoming) {
  const rules = [], seen = new Set();
  const push = (x) => {
    const r = normRule(x);
    if (!r.ok || !r.type) return 0;
    const rule = { type: r.type, value: r.value }, k = dedupKey(rule);
    if (seen.has(k)) return -1;
    seen.add(k); rules.push(rule); return 1;
  };
  arr(base).forEach(push);
  let added = 0, skippedDup = 0, skippedInvalid = 0;
  for (const x of arr(incoming)) { const c = push(x); c > 0 ? (added += 1) : c < 0 ? (skippedDup += 1) : (skippedInvalid += 1); }
  return { rules, added, skippedDup, skippedInvalid };
}

const sanitize = (list) => mergeRuleLists(list, []).rules;
// 新用户初始为空，绝不写入默认词库
export const loadStoredRules = (st = defStore) => sanitize(st.getJson(STORAGE_KEYS.FILTER_RULES, [], Array.isArray));

export function applyRulePatch(disk, patch = {}) {
  let rules = sanitize(disk);
  const rm = new Set(arr(patch.remove).map((x) => {
    const r = normRule(x), t = r.ok ? r.type : TYPE_MAP[x?.type], v = r.ok ? r.value : x?.value;
    return t && typeof v === 'string' ? dedupKey({ type: t, value: v }) : '';
  }));
  if (rm.size) rules = rules.filter((r) => !rm.has(dedupKey(r)));
  return arr(patch.add).length ? mergeRuleLists(rules, patch.add) : { rules, added: 0, skippedDup: 0, skippedInvalid: 0 };
}

export function compileRules(rules) {
  const out = { name: [], content: [] };
  for (const x of arr(rules)) {
    const r = normRule(x);
    if (!r.ok || !r.type) continue;
    try { out[r.type].push(r.isRegex ? { isRegex: true, re: new RegExp(r.pattern, r.flags) } : { isRegex: false, kw: r.value.toLowerCase() }); } catch {}
  }
  return { nameMatchers: out.name, contentMatchers: out.content };
}

function matchList(list, raw) {
  if (!raw || !list.length) return false;
  const text = raw.length > MAX_MATCH_TEXT_LENGTH ? raw.slice(0, MAX_MATCH_TEXT_LENGTH) : raw;
  let low = null;
  for (const m of list) {
    if (m.isRegex) { try { if (m.re.test(text)) return true; } catch {} }
    else if ((low ??= text.toLowerCase()).includes(m.kw)) return true;
  }
  return false;
}

export const matchTweet = (c, name, content) => Boolean(c && (matchList(c.nameMatchers, name) || matchList(c.contentMatchers, content)));

export function parseImportText(text, defType = 'content') {
  const fb = { name: 'name', user: 'name', regex: 'regex' }[defType] || 'content', s = String(text ?? '').trim();
  if (!s) return [];
  try {
    const p = JSON.parse(s);
    if (Array.isArray(p)) return p.filter((r) => r && typeof r.value === 'string' && TYPE_MAP[r.type]).map((r) => ({ type: r.type, value: r.value.trim() })).filter((r) => r.value);
  } catch {}
  return s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map((line) => ({ type: /^\/.*\/[dgimsuvy]*$/.test(line) ? 'content' : fb, value: line }));
}

function nodeText(n) {
  if (!n) return '';
  if (n.nodeType === 3) return n.nodeValue || '';
  if (n.nodeType !== 1) return '';
  const t = tagOf(n);
  if (t === 'TIME' || t === 'SVG' || n.classList?.contains?.('xtb-qb-btn') || n.classList?.contains?.('xtb-loc-badge')) return '';
  return t === 'IMG' ? n.getAttribute?.('alt') || n.alt || '' : [...(n.childNodes || [])].map(nodeText).join('');
}

const inQuote = (n, art) => hasAnc(n, art, (p) =>
  tagOf(p) === 'ARTICLE' || (p.getAttribute?.('role') === 'link' && (q(p, SEL_USER) || q(p, '[data-testid="Tweet-User-Avatar"]')))
);
const ownNode = (n, art) => Boolean(n && art && (!n.closest || n.closest('article') === art) && !inQuote(n, art));
const profileLinks = (art) => [...qAll(art, SEL_LINK)].filter(
  (a) => ownNode(a, art) && !a.closest?.(SEL_AUTO) && /^\/[A-Za-z0-9_]{1,30}$/.test(a.getAttribute('href') || '')
);

export function extractDisplayName(art) {
  if (!art?.querySelector) return null;
  const blk = q(art, SEL_USER);
  if (blk && ownNode(blk, art)) {
    let first = '';
    for (const a of qAll(blk, SEL_LINK)) {
      if (q(a, 'time')) continue;
      const txt = textOf(a);
      if (!txt) continue;
      first ||= txt;
      const h = (a.getAttribute('href') || '').slice(1).split('/')[0].toLowerCase();
      if (!h || txt.toLowerCase() !== '@' + h) return { host: blk, name: txt };
    }
    return { host: blk, name: first || textOf(q(blk, 'div:first-child') || blk) };
  }
  for (const a of profileLinks(art)) {
    const name = textOf(q(a, SEL_AUTO));
    if (name) return { host: a.parentElement?.parentElement || a.parentElement, name };
  }
  return null;
}

export function collectTweetTexts(art) {
  if (!art?.querySelectorAll) return { nameText: '', contentText: '' };
  const names = [], contents = [];
  const grab = (sel, out) => {
    let hit = 0;
    for (const b of qAll(art, sel)) if (ownNode(b, art)) { hit = 1; const t = textOf(b); if (t) out.push(t); }
    return hit;
  };
  if (!grab(SEL_USER, names)) {
    for (const a of profileLinks(art)) {
      const dn = q(a, SEL_AUTO);
      if (dn) names.push(nodeText(dn));
      for (const sp of qAll(a, 'span')) if (!sp.children?.length && (sp.textContent || '').trim().startsWith('@')) names.push(sp.textContent.trim());
    }
  }
  if (!grab('[data-testid="tweetText"]', contents)) {
    const seen = new Set();
    for (const b of qAll(art, SEL_AUTO)) {
      if (!ownNode(b, art) || SKIP_AUTO.some((s) => b.closest?.(s)) || hasAnc(b, art, (p) => seen.has(p))) continue;
      seen.add(b); const t = textOf(b); if (t) contents.push(t);
    }
  }
  return { nameText: names.join(' ').trim(), contentText: contents.join(' ').trim() };
}

export { normRule as normalizeAndValidateRule, dedupKey as ruleDedupKey, sanitize as sanitizeRules, nodeText as extractNodeTextWithEmoji, inQuote as isInsideQuotedTweet };
