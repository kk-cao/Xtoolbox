/* global unsafeWindow, exportFunction, GM_getValue, GM_setValue, GM_deleteValue */

export const Z_INDEX = Object.freeze({
  FLOAT: 2147483600,
  SM_HOVER_PREVIEW: 2147483635,
  VIEWER_BAR: 2147483640,
  MODAL: 2147483645,
  TOAST: 2147483646
});

export const STORAGE_KEYS = Object.freeze({
  UI_STATE: 'xtb_ui_v1',
  MINIMAL_ENABLED: 'xtb_minimal_enabled_v1',
  MINIMAL_SETTINGS: 'xtb_minimal_settings_v1',
  MEDIA_STATE: 'xtb_media_v1',
  VIEWER_ENABLED: 'xtb_viewer_enabled_v1',
  FILTER_ENABLED: 'xtb_filter_enabled_v1',
  FILTER_RULES: 'xtb_filter_rules_v1',
  FILTER_STATS: 'xtb_filter_stats_v1'
});

export const GM_STORAGE_KEYS = Object.freeze({
  WEBDAV_CONFIG: 'xtb_webdav_v1'
});

export const BRAND_MARK_SVG = [
  '<svg class="xtb-mark" viewBox="0 0 24 24" aria-hidden="true">',
  '  <rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>',
  '  <rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle class="xtb-mark__dot" cx="17.25" cy="17.25" r="3.75"/>',
  '</svg>'
].join('\n');

export const ICONS = Object.freeze({
  minimal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg>',
  media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
  viewer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  block: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  scrollTop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  zoomOut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  zoomIn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  rotLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L3 10"/></svg>',
  rotRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L21 10"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 15v5h-5M4 15v5h5M20 9V4h-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  quickBlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>'
});

export function createSvgEl(svgStr, className, doc) {
  let cls = '';
  let targetDoc = doc;
  if (typeof className === 'string') {
    cls = className.trim();
  } else if (className && typeof className.createElement === 'function' && !targetDoc) {
    targetDoc = className;
  }
  if (!targetDoc && typeof document !== 'undefined') targetDoc = document;
  if (!targetDoc || !svgStr) return null;

  const markup = Object.prototype.hasOwnProperty.call(ICONS, svgStr) ? ICONS[svgStr] : String(svgStr);
  const tpl = targetDoc.createElement('template');
  tpl.innerHTML = markup.trim();
  const el = tpl.content?.firstElementChild || null;
  if (el && cls) {
    const existing = (el.getAttribute('class') || '').trim();
    const merged = Array.from(new Set(`${existing} ${cls}`.trim().split(/\s+/))).join(' ');
    el.setAttribute('class', merged);
  }
  return el;
}

export function createBrandMark(active = false, doc = typeof document !== 'undefined' ? document : null) {
  return createSvgEl(BRAND_MARK_SVG, active ? 'xtb-mark--on' : '', doc);
}

export function getPageWindow() {
  if (typeof unsafeWindow !== 'undefined' && unsafeWindow) return unsafeWindow;
  if (typeof window !== 'undefined') return window;
  return globalThis;
}

export const pageWindow = getPageWindow();

export function isTopFrame(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    return win.top === win.self;
  } catch {
    return false;
  }
}

export function whenBody(cb, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof cb !== 'function') return () => {};
  if (doc.body) {
    cb(doc.body);
    return () => {};
  }

  let done = false;
  let mo = null;

  const cleanup = () => {
    if (mo) {
      try { mo.disconnect(); } catch {}
      mo = null;
    }
    try { doc.removeEventListener('DOMContentLoaded', onDomReady); } catch {}
  };

  const trigger = () => {
    if (done) return;
    done = true;
    cleanup();
    if (doc.body) cb(doc.body);
  };

  const onDomReady = () => {
    if (doc.body) {
      trigger();
    } else {
      // Non-HTML document (e.g. XML/SVG): stop observing to prevent leaks
      done = true;
      cleanup();
    }
  };

  try {
    doc.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } catch {}

  if (typeof MutationObserver === 'function') {
    try {
      mo = new MutationObserver(() => {
        if (doc.body) trigger();
      });
      mo.observe(doc.documentElement || doc, { childList: true, subtree: true });
    } catch {
      mo = null;
    }
  }

  return cleanup;
}

export function patchPageMethod(targetObj, methodName, wrapFn) {
  if (!targetObj || typeof targetObj[methodName] !== 'function' || typeof wrapFn !== 'function') {
    return () => {};
  }
  const orig = targetObj[methodName];
  const wrapped = wrapFn(orig);
  if (typeof wrapped !== 'function') return () => {};

  let patched = false;
  if (typeof exportFunction === 'function') {
    try {
      exportFunction(wrapped, targetObj, { defineAs: methodName });
      patched = true;
    } catch {}
  }
  if (!patched) {
    try {
      targetObj[methodName] = wrapped;
      patched = true;
    } catch {
      return () => {};
    }
  }

  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    try {
      targetObj[methodName] = orig;
    } catch {}
  };
}

/* =====================================================================
 *  样式注入与单一熔断保活 MO
 * ===================================================================== */
const registeredStyles = new Map();
let styleKeeper = null;
let stylePromotionScheduled = false;
let repairWindowStart = 0;
let repairCount = 0;
const MAX_STYLE_REPAIRS_PER_SEC = 5;

function upsertStyleElement(id, cssText, preferHead, doc) {
  const target = preferHead && doc.head ? doc.head : (doc.head || doc.documentElement);
  if (!target) return null;

  let el = doc.getElementById(id);
  if (!el) {
    el = doc.createElement('style');
    el.id = id;
  }
  if (el.textContent !== cssText) {
    el.textContent = cssText;
  }
  if (el.parentNode !== target) {
    target.appendChild(el);
  }
  return el;
}

function startStyleKeeper(doc) {
  if (styleKeeper || !doc || typeof MutationObserver !== 'function') return;
  const targets = [];
  if (doc.head) targets.push(doc.head);
  if (doc.documentElement && doc.documentElement !== doc.head) targets.push(doc.documentElement);
  if (targets.length === 0) return;

  styleKeeper = new MutationObserver(() => {
    const missing = [];
    for (const [id, cssText] of registeredStyles) {
      const el = doc.getElementById(id);
      const expectedParent = doc.head || doc.documentElement;
      if (!el || (expectedParent && el.parentNode !== expectedParent)) {
        missing.push([id, cssText]);
      }
    }
    if (missing.length === 0) return;

    const now = Date.now();
    if (now - repairWindowStart >= 1000) {
      repairWindowStart = now;
      repairCount = 0;
    }
    if (repairCount >= MAX_STYLE_REPAIRS_PER_SEC) return;
    repairCount += 1;

    for (const [id, cssText] of missing) {
      upsertStyleElement(id, cssText, Boolean(doc.head), doc);
    }
  });

  for (const t of targets) {
    try {
      styleKeeper.observe(t, { childList: true });
    } catch {}
  }
}

export function promoteStylesToHead(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.head) return;
  for (const [id, cssText] of registeredStyles) {
    upsertStyleElement(id, cssText, true, doc);
  }
  startStyleKeeper(doc);
}

export function injectStyle(id, cssText, doc = typeof document !== 'undefined' ? document : null) {
  const text = String(cssText ?? '');
  registeredStyles.set(id, text);
  if (!doc) return null;

  const el = upsertStyleElement(id, text, Boolean(doc.head), doc);
  if (doc.head) {
    startStyleKeeper(doc);
  } else if (!stylePromotionScheduled) {
    stylePromotionScheduled = true;
    whenBody(() => {
      stylePromotionScheduled = false;
      promoteStylesToHead(doc);
    }, doc);
  }
  return el;
}

const HIDE_CSS = [
  '.xtb-hide-filter, .xtb-hide-ad { height: 1px !important; min-height: 0 !important; max-height: 1px !important; overflow: hidden !important; visibility: hidden !important; pointer-events: none !important; padding: 0 !important; margin: 0 !important; border: 0 !important; }',
  '.xtb-hide-topic { display: none !important; }'
].join('\n');

export function ensureHideStyles(doc = typeof document !== 'undefined' ? document : null) {
  return injectStyle('xtb-hide-css', HIDE_CSS, doc);
}

export function resolveTweetContainer(article) {
  if (!article) return null;
  if (typeof article.closest === 'function') {
    const li = article.closest('li');
    if (li) {
      let node = article;
      while (node && node.parentElement && node.parentElement !== li) {
        node = node.parentElement;
      }
      return node && node.parentElement === li ? node : li;
    }
    const cell = article.closest('[data-testid="cellInnerDiv"]');
    if (cell) return cell;
  }
  return article;
}

/* =====================================================================
 *  安全存储（全仓唯一访问 localStorage 的模块）与 GM 隔离存储
 * ===================================================================== */
export function createStorage(backingStore) {
  const mem = new Map();
  const deleted = new Set();

  function get(key, fallback = null) {
    const k = String(key);
    if (deleted.has(k)) return fallback;
    if (mem.has(k)) return mem.get(k);
    if (backingStore) {
      try {
        const val = backingStore.getItem(k);
        if (val !== null && val !== undefined) return val;
      } catch {
        // SecurityError or restricted storage: fall through to fallback
      }
    }
    return fallback;
  }

  function set(key, value) {
    const k = String(key);
    const str = String(value);
    deleted.delete(k);
    if (backingStore) {
      try {
        backingStore.setItem(k, str);
        mem.delete(k);
        return true;
      } catch {
        // SecurityError / QuotaExceededError: degrade to in-memory overlay for current session
        mem.set(k, str);
        return false;
      }
    }
    mem.set(k, str);
    return false;
  }

  function remove(key) {
    const k = String(key);
    mem.delete(k);
    if (backingStore) {
      try {
        backingStore.removeItem(k);
        deleted.delete(k);
        return true;
      } catch {
        deleted.add(k);
        return false;
      }
    }
    deleted.add(k);
    return false;
  }

  function has(key) {
    const k = String(key);
    if (deleted.has(k)) return false;
    if (mem.has(k)) return true;
    if (backingStore) {
      try {
        const val = backingStore.getItem(k);
        return val !== null && val !== undefined;
      } catch {
        return false;
      }
    }
    return false;
  }

  function getJson(key, fallback = null, validate) {
    const raw = get(key, null);
    if (raw === null) return fallback;
    try {
      const parsed = JSON.parse(raw);
      if (typeof validate === 'function' && !validate(parsed)) return fallback;
      return parsed;
    } catch {
      return fallback;
    }
  }

  function setJson(key, value) {
    try {
      return set(key, JSON.stringify(value));
    } catch {
      return false;
    }
  }

  return { get, set, remove, has, getJson, setJson };
}

function getDefaultLocalStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const storage = createStorage(getDefaultLocalStorage());

function getDefaultGmApi() {
  if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function') {
    return null;
  }
  const hasDelete = typeof GM_deleteValue === 'function';
  return {
    getValue: (k, def) => GM_getValue(k, def),
    setValue: (k, v) => GM_setValue(k, v),
    deleteValue: hasDelete ? (k) => GM_deleteValue(k) : null
  };
}

export function createGmStorage(gmApi) {
  const api = gmApi === undefined ? getDefaultGmApi() : gmApi;
  const getFn = api && (
    typeof api.getValue === 'function' ? api.getValue :
    typeof api.GM_getValue === 'function' ? api.GM_getValue : null
  );
  const setFn = api && (
    typeof api.setValue === 'function' ? api.setValue :
    typeof api.GM_setValue === 'function' ? api.GM_setValue : null
  );
  const delFn = api && (
    typeof api.deleteValue === 'function' ? api.deleteValue :
    typeof api.GM_deleteValue === 'function' ? api.GM_deleteValue : null
  );
  const available = Boolean(getFn && setFn);
  const mem = new Map();

  function getJson(key, fallback = null) {
    const k = String(key);
    if (mem.has(k)) {
      try { return JSON.parse(mem.get(k)); } catch { return fallback; }
    }
    if (!available) return fallback;
    try {
      const raw = getFn(k, undefined);
      if (raw === undefined || raw === null || raw === '') return fallback;
      if (typeof raw === 'string') return JSON.parse(raw);
      return raw;
    } catch {
      return fallback;
    }
  }

  function setJson(key, value) {
    const k = String(key);
    let serialized;
    try {
      serialized = JSON.stringify(value);
    } catch {
      return false;
    }
    if (!available) {
      mem.set(k, serialized);
      return false;
    }
    try {
      setFn(k, serialized);
      mem.delete(k);
      return true;
    } catch {
      mem.set(k, serialized);
      return false;
    }
  }

  function remove(key) {
    const k = String(key);
    mem.delete(k);
    if (!available) return false;
    try {
      if (delFn) {
        delFn(k);
      } else {
        setFn(k, '');
      }
      return true;
    } catch {
      return false;
    }
  }

  return { available, getJson, setJson, remove };
}

export const gmStorage = createGmStorage();

/* =====================================================================
 *  语言检测与 i18n
 * ===================================================================== */
export function detectIsZh(
  nav = typeof navigator !== 'undefined' ? navigator : null,
  doc = typeof document !== 'undefined' ? document : null
) {
  const htmlLang = (
    doc?.documentElement?.lang ||
    (typeof doc?.documentElement?.getAttribute === 'function' ? doc.documentElement.getAttribute('lang') : '') ||
    ''
  ).trim();
  if (htmlLang) return /^zh\b/i.test(htmlLang);

  const primary = typeof nav?.language === 'string' ? nav.language.trim() : '';
  if (primary) return /^zh\b/i.test(primary);

  if (Array.isArray(nav?.languages)) {
    const first = nav.languages.find((item) => typeof item === 'string' && item.trim());
    if (first) return /^zh\b/i.test(first.trim());
  }
  return false;
}

export function isZh() {
  return detectIsZh();
}

export function L(zh, en) {
  return isZh() ? zh : en;
}

/* =====================================================================
 *  DESIGN.md 第 4.4 节控件构造器（零盒中盒、精确类名与 aria 属性）
 * ===================================================================== */
function resolveDoc(parent, fallbackDoc) {
  return parent?.ownerDocument || fallbackDoc || (typeof document !== 'undefined' ? document : null);
}

function buildRowText(doc, label, hint) {
  const wrap = doc.createElement('div');
  wrap.className = 'xtb-row__text';

  const labelEl = doc.createElement('span');
  labelEl.className = 'xtb-row__label';
  labelEl.textContent = label ?? '';
  wrap.appendChild(labelEl);

  if (hint) {
    const hintEl = doc.createElement('span');
    hintEl.className = 'xtb-row__hint';
    hintEl.textContent = hint;
    wrap.appendChild(hintEl);
  }
  return wrap;
}

export function buildSection(parent, title) {
  const doc = resolveDoc(parent);
  const sec = doc.createElement('div');
  sec.className = 'xtb-section';
  if (title) {
    const h3 = doc.createElement('h3');
    h3.className = 'xtb-section__title';
    h3.textContent = title;
    sec.appendChild(h3);
  }
  if (parent) parent.appendChild(sec);
  return sec;
}

export function buildSwitch(opts = {}) {
  const {
    checked = false,
    ariaLabel = '',
    small = false,
    disabled = false,
    onChange,
    doc: optDoc
  } = opts;
  const doc = resolveDoc(null, optDoc);

  const el = doc.createElement('label');
  el.className = small ? 'xtb-switch xtb-switch--sm' : 'xtb-switch';

  const input = doc.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  if (ariaLabel) input.setAttribute('aria-label', ariaLabel);
  input.checked = Boolean(checked);
  if (disabled) input.disabled = true;

  const track = doc.createElement('span');
  track.className = 'xtb-switch__track';

  input.addEventListener('change', () => {
    onChange?.(Boolean(input.checked));
  });

  el.appendChild(input);
  el.appendChild(track);

  function setChecked(v) {
    input.checked = Boolean(v);
  }

  return { el, input, setChecked };
}

export function buildSwitchRow(parent, opts = {}) {
  const {
    label = '',
    hint,
    checked = false,
    ariaLabel,
    disabled = false,
    onChange
  } = opts;
  const doc = resolveDoc(parent);

  const el = doc.createElement('div');
  el.className = 'xtb-row';
  el.appendChild(buildRowText(doc, label, hint));

  const sw = buildSwitch({
    checked,
    ariaLabel: ariaLabel || label,
    disabled,
    onChange,
    doc
  });
  el.appendChild(sw.el);

  if (parent) parent.appendChild(el);
  return { el, input: sw.input, setChecked: sw.setChecked };
}

export function buildSegmented(parent, opts = {}) {
  const {
    ariaLabel = '',
    value,
    options = [],
    block = false,
    onChange,
    doc: optDoc
  } = opts;
  const doc = resolveDoc(parent, optDoc);

  const el = doc.createElement('div');
  el.className = block ? 'xtb-seg xtb-seg--block' : 'xtb-seg';
  el.setAttribute('role', 'radiogroup');
  if (ariaLabel) el.setAttribute('aria-label', ariaLabel);

  let current = value;
  const entries = [];

  function sync() {
    for (const entry of entries) {
      entry.btn.setAttribute('aria-checked', entry.value === current ? 'true' : 'false');
    }
  }

  for (const opt of options) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'xtb-seg__opt';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', opt.value === current ? 'true' : 'false');
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      if (opt.value === current) return;
      current = opt.value;
      sync();
      onChange?.(current);
    });
    el.appendChild(btn);
    entries.push({ btn, value: opt.value });
  }

  function setValue(v) {
    current = v;
    sync();
  }

  if (parent) parent.appendChild(el);
  return { el, setValue };
}

export function buildSegmentedRow(parent, opts = {}) {
  const {
    label = '',
    hint,
    ariaLabel,
    value,
    options = [],
    onChange
  } = opts;
  const doc = resolveDoc(parent);

  const el = doc.createElement('div');
  el.className = 'xtb-row';
  el.appendChild(buildRowText(doc, label, hint));

  const seg = buildSegmented(el, {
    ariaLabel: ariaLabel || label,
    value,
    options,
    onChange,
    doc
  });

  if (parent) parent.appendChild(el);
  return { el, setValue: seg.setValue };
}

export function buildSliderRow(parent, opts = {}) {
  const {
    label = '',
    min = 0,
    max = 100,
    step = 1,
    value = min,
    formatValue,
    onInput,
    onChange
  } = opts;
  const doc = resolveDoc(parent);

  const el = doc.createElement('div');
  el.className = 'xtb-slider';

  const head = doc.createElement('div');
  head.className = 'xtb-slider__head';

  const labelEl = doc.createElement('span');
  labelEl.className = 'xtb-row__label';
  labelEl.textContent = label;

  const valEl = doc.createElement('span');
  valEl.className = 'xtb-slider__value';

  head.appendChild(labelEl);
  head.appendChild(valEl);

  const input = doc.createElement('input');
  input.type = 'range';
  input.className = 'xtb-range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  if (label) input.setAttribute('aria-label', label);

  const format = typeof formatValue === 'function' ? formatValue : (v) => String(v);

  function setFill(v) {
    const span = max - min;
    const pct = span > 0 ? Math.min(100, Math.max(0, ((v - min) / span) * 100)) : 0;
    const pctStr = `${Math.round(pct * 100) / 100}%`;
    if (input.style && typeof input.style.setProperty === 'function') {
      input.style.setProperty('--xtb-fill', pctStr);
    } else if (input.style) {
      input.style['--xtb-fill'] = pctStr;
    }
  }

  function applyValue(raw) {
    const num = Number(raw);
    const v = Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : min;
    input.value = String(v);
    valEl.textContent = format(v);
    setFill(v);
    return v;
  }

  input.addEventListener('input', () => {
    const v = applyValue(input.value);
    onInput?.(v);
  });

  input.addEventListener('change', () => {
    const v = applyValue(input.value);
    onChange?.(v);
  });

  applyValue(value);

  el.appendChild(head);
  el.appendChild(input);

  if (parent) parent.appendChild(el);
  return { el, input, setValue: (v) => { applyValue(v); } };
}
