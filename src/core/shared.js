/* global unsafeWindow, exportFunction, GM_getValue, GM_setValue, GM_deleteValue */

export const Z_INDEX = Object.freeze({
  MN_FIXED_NAV: 40,
  VW_ACTIVE_MEDIA: 1000,
  VW_MODAL_SIDEBAR: 15000,
  VW_MODAL_CONTROLS: 20000,
  SM_HOVER_PREVIEW: 2147483630,
  VW_TOOLBAR: 2147483640,
  HUB_ROOT: 2147483645,
  HUB_TOP_BTN: 1,
  HUB_DOCK: 10,
  HUB_PANEL: 20,
  HUB_BANNER: 30,
  HUB_TOAST: 40
});

export const STORAGE_KEYS = Object.freeze({
  HUB: 'x_toolkit_hub_v1',
  ONBOARDED: 'x_neat_onboarded_v1',
  XB_RULES: 'x_kw_local_filter_v4',
  XB_TOTAL: 'x_kw_total_hidden_v1',
  XB_DEFAULT_VER: 'x_kw_default_rules_version_v1',
  XB_ENABLED: 'x_kw_module_enabled_v1',
  XB_WEBDAV_LEGACY: 'x_kw_webdav_config_v1',
  XB_WEBDAV_GM: 'x_kw_webdav_config_gm_v1',
  XB_WEBDAV_CHECK: 'x_kw_webdav_last_check_v1',
  XB_COUNTED: 'x_kw_counted_ids_v1',
  VW_ENABLED: 'x_viewer_enabled_v1',
  SM_STATE: 'x-short-media-v2',
  MN_SETTINGS: 'x_minimal_settings_v1',
  MN_ENABLED: 'x_minimal_enabled_v1'
});

export const GM_STORAGE_KEYS = Object.freeze({
  XB_WEBDAV: STORAGE_KEYS.XB_WEBDAV_GM
});

export const ICONS = Object.freeze({
  x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  block: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-5.5 0-9.5-4.5-10.5-8 .68-2.37 2.1-4.44 4.05-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c5.5 0 9.5 4.5 10.5 8a12.4 12.4 0 0 1-1.67 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>',
  viewer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4L21 21"/><path d="M10.5 8v5M8 10.5h5"/></svg>',
  minimal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M9.5 3.5v17"/></svg>',
  short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5.5l5 4 5-4" stroke-width="2.3"/><line x1="4" y1="12" x2="20" y2="12" stroke-width="2"/><path d="M7 18.5l5-4 5 4" stroke-width="2.3"/></svg>',
  top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>'
});

export function createSvgEl(svgOrKey, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !svgOrKey) return null;
  const markup = Object.prototype.hasOwnProperty.call(ICONS, svgOrKey) ? ICONS[svgOrKey] : String(svgOrKey);
  const tpl = doc.createElement('template');
  tpl.innerHTML = markup.trim();
  return tpl.content.firstElementChild || null;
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
  '.xtk-hide-xb, .xtk-hide-mn-ad { height: 1px !important; min-height: 0 !important; max-height: 1px !important; overflow: hidden !important; visibility: hidden !important; pointer-events: none !important; padding: 0 !important; margin: 0 !important; border: 0 !important; }',
  '.xtk-hide-mn-topic { display: none !important; }'
].join('\n');

export function ensureHideStyles(doc = typeof document !== 'undefined' ? document : null) {
  return injectStyle('xtk-hide-css', HIDE_CSS, doc);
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
 *  通用面板表单控件
 * ===================================================================== */
export function buildSection(parent, text) {
  const doc = parent.ownerDocument || document;
  const s = doc.createElement('div');
  s.className = 'xtk-sec';
  s.textContent = text;
  parent.appendChild(s);
  return s;
}

export function buildChipGroup(parent, title, items) {
  if (title) buildSection(parent, title);
  const doc = parent.ownerDocument || document;
  const box = doc.createElement('div');
  box.className = 'xtk-chipbox';
  items.forEach((it) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'xtk-tog' + (it.checked ? ' on' : '');
    b.textContent = it.label;
    b.setAttribute('aria-pressed', it.checked ? 'true' : 'false');
    if (it.tip) b.title = it.tip;
    b.addEventListener('click', () => {
      const v = !b.classList.contains('on');
      b.classList.toggle('on', v);
      b.setAttribute('aria-pressed', v ? 'true' : 'false');
      it.onChange(v);
    });
    box.appendChild(b);
  });
  parent.appendChild(box);
  return box;
}

export function buildRadioGroup(parent, title, options) {
  if (title) buildSection(parent, title);
  const doc = parent.ownerDocument || document;
  const box = doc.createElement('div');
  box.className = 'xtk-chipbox';
  box.setAttribute('role', 'radiogroup');

  let current = options.value;
  const buttons = [];

  options.items.forEach((it) => {
    const selected = it.value === current;
    const b = doc.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.className = 'xtk-tog' + (selected ? ' on' : '');
    b.textContent = it.label;
    b.setAttribute('aria-checked', selected ? 'true' : 'false');
    if (it.tip) b.title = it.tip;
    b.addEventListener('click', () => {
      if (it.value === current) return;
      current = it.value;
      buttons.forEach((entry) => {
        const on = entry.value === current;
        entry.el.classList.toggle('on', on);
        entry.el.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      options.onChange?.(current);
    });
    box.appendChild(b);
    buttons.push({ el: b, value: it.value });
  });

  parent.appendChild(box);
  return box;
}

export function buildSlider(parent, opts) {
  const doc = parent.ownerDocument || document;
  const sec = doc.createElement('div');
  sec.className = 'xtk-slider';
  sec.innerHTML =
    '<div class="xtk-slider-head"><span class="xtk-slider-label"></span><span class="xtk-slider-val"></span></div>' +
    '<input type="range" class="xtk-range" />' +
    '<div class="xtk-chips"></div>';

  sec.querySelector('.xtk-slider-label').textContent = opts.label;
  const valEl = sec.querySelector('.xtk-slider-val');
  const range = sec.querySelector('.xtk-range');
  range.min = String(opts.min);
  range.max = String(opts.max);
  range.step = String(opts.step);

  const chipBox = sec.querySelector('.xtk-chips');
  const chips = [];
  const commit = opts.onCommit || opts.set;
  const format = typeof opts.format === 'function' ? opts.format : (v) => String(v);

  function mark(v) {
    valEl.textContent = format(v);
    chips.forEach((c) => { c.el.classList.toggle('active', v === c.value); });
  }

  function renderValue(raw) {
    const v = Number.isFinite(raw) ? raw : opts.min;
    mark(v);
    range.value = String(v);
  }

  (opts.presets || []).forEach((p) => {
    const el = doc.createElement('div');
    el.className = 'xtk-chip';
    el.textContent = p.label;
    el.addEventListener('click', () => {
      cancelPending();
      renderValue(p.value);
      opts.onInput?.(p.value);
      commit?.(p.value);
      renderValue(opts.get());
    });
    chipBox.appendChild(el);
    chips.push({ el, value: p.value });
  });

  let pendingRaf = 0;
  let latest = opts.min;

  function cancelPending() {
    if (pendingRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pendingRaf);
    }
    pendingRaf = 0;
  }

  range.addEventListener('input', () => {
    latest = Number(range.value);
    mark(latest);
    if (typeof opts.onInput !== 'function') return;
    if (typeof requestAnimationFrame === 'function') {
      if (pendingRaf) return;
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0;
        opts.onInput(latest);
      });
    } else {
      opts.onInput(latest);
    }
  });

  range.addEventListener('change', () => {
    cancelPending();
    const v = Number(range.value);
    opts.onInput?.(v);
    commit?.(v);
    renderValue(opts.get());
  });

  renderValue(opts.get());
  parent.appendChild(sec);
  return sec;
}
