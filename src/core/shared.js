/* global unsafeWindow, exportFunction, GM_getValue, GM_setValue, GM_deleteValue */

export const Z_INDEX = Object.freeze({
  FLOAT: 2147483600, SM_HOVER_PREVIEW: 2147483635,
  VIEWER_BAR: 2147483640, MODAL: 2147483645, TOAST: 2147483646
});
export const STORAGE_KEYS = Object.freeze({
  UI_STATE: 'xtb_ui_v1', MINIMAL_ENABLED: 'xtb_minimal_enabled_v1',
  MINIMAL_SETTINGS: 'xtb_minimal_settings_v1', MEDIA_STATE: 'xtb_media_v1',
  VIEWER_ENABLED: 'xtb_viewer_enabled_v1', FILTER_ENABLED: 'xtb_filter_enabled_v1',
  FILTER_RULES: 'xtb_filter_rules_v1', FILTER_STATS: 'xtb_filter_stats_v1',
  LOCATION_ENABLED: 'xtb_location_enabled_v1', LOCATION_SETTINGS: 'xtb_location_settings_v1',
  LOCATION_CACHE: 'xtb_location_cache_v1', DOWNLOAD: 'xtb_download_v1'
});
export const GM_STORAGE_KEYS = Object.freeze({ WEBDAV_CONFIG: 'xtb_webdav_v1' });

const defDoc = () => (typeof document !== 'undefined' ? document : null);
const fnOf = (f) => (typeof f === 'function' ? f : null);
const BLOCK_D = '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>';
const ICON_DEFS = {
  minimal: ['<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>', 1.75],
  media: ['<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>', 1.75],
  download: ['<path d="M12 3v12m-5-5 5 5 5-5M3 15v3a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-3"/>', 1.9],
  viewer: ['<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 1.75],
  block: [BLOCK_D, 1.75], quickBlock: [BLOCK_D],
  location: ['<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/>', 1.75],
  close: ['<path d="M18 6L6 18M6 6l12 12"/>'], scrollTop: ['<path d="M12 19V5M5 12l7-7 7 7"/>'],
  zoomOut: ['<path d="M5 12h14"/>'], zoomIn: ['<path d="M12 5v14M5 12h14"/>'],
  rotLeft: ['<path d="M3 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L3 10"/>'],
  rotRight: ['<path d="M21 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L21 10"/>'],
  reset: ['<path d="M4 9V4h5M20 15v5h-5M4 15v5h5M20 9V4h-5"/>'],
  trash: ['<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>']
};

export const BRAND_MARK_SVG =
  '<svg class="xtb-mark" viewBox="0 0 24 24" aria-hidden="true">' +
  '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>' +
  '<rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle class="xtb-mark__dot" cx="17.25" cy="17.25" r="3.75"/></svg>';

export const ICONS = Object.freeze(Object.fromEntries(
  Object.entries(ICON_DEFS).map(([k, [d, w = 2]]) => [
    k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  ])
));

export function createSvgEl(svg, cls, doc) {
  const c = typeof cls === 'string' ? cls.trim() : '';
  const d = doc || (cls?.createElement ? cls : defDoc());
  if (!d || !svg) return null;
  const t = d.createElement('template');
  t.innerHTML = (Object.hasOwn(ICONS, svg) ? ICONS[svg] : String(svg)).trim();
  const n = t.content?.firstElementChild || null;
  if (n && c) n.setAttribute('class', [...new Set(`${n.getAttribute('class') || ''} ${c}`.trim().split(/\s+/))].join(' '));
  return n;
}

export const createBrandMark = (on = false, doc = defDoc()) => createSvgEl(BRAND_MARK_SVG, on ? 'xtb-mark--on' : '', doc);
export const getPageWindow = () => (typeof unsafeWindow !== 'undefined' && unsafeWindow) || (typeof window !== 'undefined' ? window : globalThis);
export const pageWindow = getPageWindow();
export const isTopFrame = (win = typeof window !== 'undefined' ? window : null) => {
  try { return Boolean(win && win.top === win.self); } catch { return false; }
};
const MEDIA_MODAL_RE = /^\/[^/]+\/(?:status\/\d+\/(?:photo|video)(?:\/\d+)?|photo|header_photo)\/?$/;
export const isMediaModalPath = (p) => typeof p === 'string' && MEDIA_MODAL_RE.test(p.split(/[?#]/, 1)[0]);

export function whenBody(cb, doc = defDoc()) {
  if (!doc || !fnOf(cb)) return () => {};
  if (doc.body) { cb(doc.body); return () => {}; }
  let done = false, mo = null;
  const stop = () => { try { mo?.disconnect(); } catch {} mo = null; try { doc.removeEventListener('DOMContentLoaded', onReady); } catch {} };
  const fire = () => { if (!done) { done = true; stop(); if (doc.body) cb(doc.body); } };
  // 非 HTML 文档在 DOMContentLoaded 后必断 MO 防泄漏
  const onReady = () => (doc.body ? fire() : (done = true, stop()));
  try { doc.addEventListener('DOMContentLoaded', onReady, { once: true }); } catch {}
  if (typeof MutationObserver === 'function') {
    try { (mo = new MutationObserver(() => doc.body && fire())).observe(doc.documentElement || doc, { childList: true, subtree: true }); } catch { mo = null; }
  }
  return stop;
}

export function patchPageMethod(obj, name, wrap) {
  const orig = fnOf(obj?.[name]);
  const fn = orig && fnOf(wrap) ? fnOf(wrap(orig)) : null;
  if (!fn) return () => {};
  let ok = false;
  if (typeof exportFunction === 'function') { try { exportFunction(fn, obj, { defineAs: name }); ok = true; } catch {} }
  if (!ok) { try { obj[name] = fn; } catch { return () => {}; } }
  let off = false;
  return () => { if (!off) { off = true; try { obj[name] = orig; } catch {} } };
}

// 样式注入与 5 次/秒熔断保活
const styles = new Map();
let keeper = null, promo = false, winAt = 0, repairs = 0;

function upsertStyle(id, css, toHead, doc) {
  const t = (toHead && doc.head) || doc.head || doc.documentElement;
  if (!t) return null;
  const n = doc.getElementById(id) || Object.assign(doc.createElement('style'), { id });
  if (n.textContent !== css) n.textContent = css;
  if (n.parentNode !== t) t.appendChild(n);
  return n;
}

function startKeeper(doc) {
  if (keeper || !doc || typeof MutationObserver !== 'function') return;
  const roots = [doc.head, doc.documentElement].filter((t, i, a) => t && a.indexOf(t) === i);
  if (!roots.length) return;
  keeper = new MutationObserver(() => {
    const p = doc.head || doc.documentElement;
    const miss = [...styles].filter(([id]) => { const n = doc.getElementById(id); return !n || (p && n.parentNode !== p); });
    if (!miss.length) return;
    const now = Date.now();
    if (now - winAt >= 1000) { winAt = now; repairs = 0; }
    if (repairs >= 5) return;
    repairs += 1;
    miss.forEach(([id, css]) => upsertStyle(id, css, Boolean(doc.head), doc));
  });
  roots.forEach((t) => { try { keeper.observe(t, { childList: true }); } catch {} });
}

export function promoteStylesToHead(doc = defDoc()) {
  if (!doc?.head) return;
  styles.forEach((css, id) => upsertStyle(id, css, true, doc));
  startKeeper(doc);
}

export function injectStyle(id, css, doc = defDoc()) {
  const s = String(css ?? '');
  styles.set(id, s);
  if (!doc) return null;
  const n = upsertStyle(id, s, Boolean(doc.head), doc);
  if (doc.head) startKeeper(doc);
  else if (!promo) { promo = true; whenBody(() => { promo = false; promoteStylesToHead(doc); }, doc); }
  return n;
}

const HIDE_CSS =
  '.xtb-hide-filter, .xtb-hide-ad{height:1px!important;min-height:0!important;max-height:1px!important;' +
  'overflow:hidden!important;visibility:hidden!important;pointer-events:none!important;padding:0!important;margin:0!important;border:0!important}\n' +
  '.xtb-hide-topic{display:none!important}';
export const ensureHideStyles = (doc = defDoc()) => injectStyle('xtb-hide-css', HIDE_CSS, doc);

export function resolveTweetContainer(art) {
  if (!art?.closest) return art || null;
  const li = art.closest('li');
  if (li) {
    let n = art;
    while (n?.parentElement && n.parentElement !== li) n = n.parentElement;
    return n?.parentElement === li ? n : li;
  }
  return art.closest('[data-testid="cellInnerDiv"]') || art;
}

// 安全存储（全仓唯一 localStorage 访问点）与 GM 隔离存储
const MISS = Symbol();
export function createStorage(store) {
  const mem = new Map(), del = new Set();
  const api = {
    get(k, fb = null) {
      k = String(k);
      if (del.has(k)) return fb;
      if (mem.has(k)) return mem.get(k);
      try { const v = store?.getItem(k); if (v != null) return v; } catch {}
      return fb;
    },
    set(k, v) {
      k = String(k); v = String(v); del.delete(k);
      if (store) { try { store.setItem(k, v); mem.delete(k); return true; } catch {} }
      mem.set(k, v);
      return false;
    },
    remove(k) {
      k = String(k); mem.delete(k);
      if (store) { try { store.removeItem(k); del.delete(k); return true; } catch {} }
      del.add(k);
      return false;
    },
    has: (k) => api.get(k, MISS) !== MISS,
    getJson(k, fb = null, check) {
      const r = api.get(k, null);
      if (r === null) return fb;
      try { const v = JSON.parse(r); return fnOf(check) && !check(v) ? fb : v; } catch { return fb; }
    },
    setJson: (k, v) => { try { return api.set(k, JSON.stringify(v)); } catch { return false; } }
  };
  return api;
}
export const storage = createStorage((() => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
})());

export function createGmStorage(gmApi) {
  // 油猴沙箱要求裸标识符守卫 GM_*
  const api = gmApi !== undefined ? gmApi : (
    typeof GM_getValue === 'function' && typeof GM_setValue === 'function' ? {
      getValue: (k, d) => GM_getValue(k, d),
      setValue: (k, v) => GM_setValue(k, v),
      deleteValue: typeof GM_deleteValue === 'function' ? (k) => GM_deleteValue(k) : null
    } : null
  );
  const getFn = fnOf(api?.getValue) || fnOf(api?.GM_getValue);
  const setFn = fnOf(api?.setValue) || fnOf(api?.GM_setValue);
  const delFn = fnOf(api?.deleteValue) || fnOf(api?.GM_deleteValue);
  const available = Boolean(getFn && setFn), mem = new Map();
  return {
    available,
    getJson(k, fb = null) {
      k = String(k);
      if (mem.has(k)) { try { return JSON.parse(mem.get(k)); } catch { return fb; } }
      if (!available) return fb;
      try { const r = getFn(k, undefined); return r == null || r === '' ? fb : (typeof r === 'string' ? JSON.parse(r) : r); } catch { return fb; }
    },
    setJson(k, v) {
      k = String(k);
      let r;
      try { r = JSON.stringify(v); } catch { return false; }
      if (available) { try { setFn(k, r); mem.delete(k); return true; } catch {} }
      mem.set(k, r);
      return false;
    },
    remove(k) {
      k = String(k); mem.delete(k);
      if (!available) return false;
      try { delFn ? delFn(k) : setFn(k, ''); return true; } catch { return false; }
    }
  };
}
export const gmStorage = createGmStorage();

// i18n
export function detectIsZh(nav = typeof navigator !== 'undefined' ? navigator : null, doc = defDoc()) {
  const h = (doc?.documentElement?.lang || doc?.documentElement?.getAttribute?.('lang') || '').trim();
  return /^zh\b/i.test(h || (nav?.language || nav?.languages?.find((s) => typeof s === 'string' && s.trim()) || '').trim());
}
let langCache = null;
export const normalizeLang = (v) => (v === 'zh' || v === 'en' ? v : 'auto');
const readLang = (store) => normalizeLang(store?.getJson?.(STORAGE_KEYS.UI_STATE, null)?.lang);
export function getLang(store = storage) {
  if (store === storage && langCache !== null) return langCache;
  const v = readLang(store);
  if (store === storage) langCache = v;
  return v;
}
export function setLang(v, store = storage) {
  const next = normalizeLang(v);
  langCache = next;
  const prev = store?.getJson?.(STORAGE_KEYS.UI_STATE, null);
  store?.setJson?.(STORAGE_KEYS.UI_STATE, { ...(prev && typeof prev === 'object' && !Array.isArray(prev) ? prev : {}), lang: next });
  return next;
}
export const syncLangCache = (store = storage) => (langCache = readLang(store));
export const isZh = (nav, doc) => {
  const p = getLang();
  return p === 'zh' ? true : p === 'en' ? false : detectIsZh(nav, doc);
};
export const L = (zh, en) => (isZh() ? zh : en);

// 公共原语：el() 与 createScope()
const BOOL_RE = /^(checked|disabled|hidden)$/;
const PROP_RE = /^(id|type|value|min|max|step|title|placeholder)$/;

export function el(tag, props, ...children) {
  const isP = props && typeof props === 'object' && !Array.isArray(props) && !('nodeType' in props) && !('tagName' in props);
  const p = isP ? props : null;
  const doc = p?.$doc?.createElement ? p.$doc : p?.$doc?.ownerDocument || defDoc();
  const n = doc.createElement(tag);
  if (p) for (const [k, v] of Object.entries(p)) {
    if (k === '$doc' || v == null) continue;
    if (k === 'class' || k === 'className') { if (v) n.className = String(v); }
    else if (k === 'text') n.textContent = String(v);
    else if (k === 'html') n.innerHTML = String(v);
    else if (k === 'style') {
      if (typeof v === 'string') n.style ? (n.style.cssText = v) : n.setAttribute('style', v);
      else for (const [a, b] of Object.entries(v)) if (b != null && n.style) a[0] === '-' && n.style.setProperty ? n.style.setProperty(a, String(b)) : (n.style[a] = b);
    } else if (k === 'attrs') {
      for (const [a, b] of Object.entries(v)) if (b != null && b !== false) n.setAttribute(a, b === true ? '' : String(b));
    } else if (k.startsWith('on') && fnOf(v)) n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (BOOL_RE.test(k)) n[k] = Boolean(v);
    else if (PROP_RE.test(k)) { if (v !== false) n[k] = String(v); }
    else if (v !== false) n.setAttribute(k, v === true ? '' : String(v));
  }
  const add = (c) => {
    if (c == null || c === false || c === true) return;
    if (Array.isArray(c)) return c.forEach(add);
    if (typeof c === 'string' || typeof c === 'number') doc.createTextNode ? n.appendChild(doc.createTextNode(String(c))) : (n.textContent += String(c));
    else n.appendChild(c);
  };
  (isP ? children : [props, ...children]).forEach(add);
  return n;
}

export function createScope() {
  const set = new Set();
  const add = (fn) => {
    if (!fnOf(fn)) return () => {};
    const off = () => { if (set.delete(off)) try { fn(); } catch {} };
    set.add(off);
    return off;
  };
  return {
    add,
    on: (t, ev, fn, opts) => (t?.addEventListener ? (t.addEventListener(ev, fn, opts), add(() => t.removeEventListener(ev, fn, opts))) : () => {}),
    timer: (fn, ms) => { let off = () => {}; const id = setTimeout(() => { set.delete(off); fn(); }, ms); return (off = add(() => clearTimeout(id))); },
    raf(fn) {
      let off = () => {}, done = false;
      const req = fnOf(globalThis.requestAnimationFrame);
      const run = (t) => { done = true; set.delete(off); fn(t); };
      const id = req ? req(run) : setTimeout(() => run(Date.now()), 16);
      if (!done) off = add(() => (req ? globalThis.cancelAnimationFrame?.(id) : clearTimeout(id)));
      return off;
    },
    dispose: () => [...set].forEach((off) => off())
  };
}

// DESIGN.md 4.4 控件构造器
const mk = (d) => (t, p, ...c) => el(t, p ? { $doc: d, ...p } : { $doc: d }, ...c);
const mount = (p, n) => (p?.appendChild(n), n);
const rowText = (h, l, hint) => h('div', { class: 'xtb-row__text' },
  h('span', { class: 'xtb-row__label', text: l ?? '' }),
  hint && h('span', { class: 'xtb-row__hint', text: hint })
);

export const buildSection = (p, title) => {
  const h = mk(p);
  return mount(p, h('div', { class: 'xtb-section' }, title && h('h3', { class: 'xtb-section__title', text: title })));
};
export function buildSwitch({ checked = false, ariaLabel = '', small = false, disabled = false, onChange, doc } = {}) {
  const h = mk(doc);
  const input = h('input', {
    type: 'checkbox', role: 'switch', 'aria-label': ariaLabel || null,
    checked, disabled, onChange: () => onChange?.(Boolean(input.checked))
  });
  return {
    el: h('label', { class: small ? 'xtb-switch xtb-switch--sm' : 'xtb-switch' }, input, h('span', { class: 'xtb-switch__track' })),
    input, setChecked: (v) => { input.checked = Boolean(v); }
  };
}
export function buildSwitchRow(p, { label = '', hint, checked = false, ariaLabel, disabled = false, onChange } = {}) {
  const h = mk(p), sw = buildSwitch({ checked, ariaLabel: ariaLabel || label, disabled, onChange, doc: p });
  return { el: mount(p, h('div', { class: 'xtb-row' }, rowText(h, label, hint), sw.el)), input: sw.input, setChecked: sw.setChecked };
}
export function buildSegmented(p, { ariaLabel = '', value, options = [], block = false, onChange, doc } = {}) {
  let cur = value;
  const h = mk(doc || p);
  const items = options.map((o) => ({
    v: o.value,
    b: h('button', {
      type: 'button', class: 'xtb-seg__opt', role: 'radio', 'aria-checked': String(o.value === cur), text: o.label,
      onClick: () => { if (o.value !== cur) { cur = o.value; sync(); onChange?.(cur); } }
    })
  }));
  const sync = () => items.forEach((x) => x.b.setAttribute('aria-checked', String(x.v === cur)));
  const wrap = h('div', { class: block ? 'xtb-seg xtb-seg--block' : 'xtb-seg', role: 'radiogroup', 'aria-label': ariaLabel || null }, items.map((x) => x.b));
  return { el: mount(p, wrap), setValue: (v) => { cur = v; sync(); } };
}
export function buildSegmentedRow(p, { label = '', hint, ariaLabel, value, options = [], onChange } = {}) {
  const h = mk(p), row = h('div', { class: 'xtb-row' }, rowText(h, label, hint));
  const seg = buildSegmented(row, { ariaLabel: ariaLabel || label, value, options, onChange, doc: p });
  return { el: mount(p, row), setValue: seg.setValue };
}

export function buildSliderRow(p, { label = '', min = 0, max = 100, step = 1, value = min, formatValue, onInput, onChange } = {}) {
  const h = mk(p), fmt = fnOf(formatValue) || String;
  const valEl = h('span', { class: 'xtb-slider__value' });
  const apply = (raw) => {
    const n = Number(raw), v = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
    input.value = String(v);
    valEl.textContent = fmt(v);
    const pct = max > min ? `${Math.round(Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) * 100) / 100}%` : '0%';
    input.style?.setProperty ? input.style.setProperty('--xtb-fill', pct) : input.style && (input.style['--xtb-fill'] = pct);
    return v;
  };
  const input = h('input', {
    type: 'range', class: 'xtb-range', min, max, step, 'aria-label': label || null,
    onInput: () => onInput?.(apply(input.value)), onChange: () => onChange?.(apply(input.value))
  });
  apply(value);
  const head = h('div', { class: 'xtb-slider__head' }, h('span', { class: 'xtb-row__label', text: label }), valEl);
  return { el: mount(p, h('div', { class: 'xtb-slider' }, head, input)), input, setValue: (v) => { apply(v); } };
}
