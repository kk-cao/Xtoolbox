// ==UserScript==
// @name               Xtoolbox
// @name:zh-CN         Xtoolbox · X 阅读与效率工具箱
// @namespace          https://github.com/kk-cao/Xtoolbox
// @version            1.0.0
// @description        Minimal layout, compact media, enhanced image viewer, and local keyword filter with WebDAV sync for X (Twitter).
// @description:zh-CN  为 X (Twitter) 打造的轻量效率工具箱：极简布局、媒体压缩、看图增强与本地关键词屏蔽（支持 WebDAV 云同步），原生融入左侧导航栏与 Alt+X 控制中心。
// @author             kk-cao
// @license            MIT
// @match              https://x.com/*
// @match              https://twitter.com/*
// @run-at             document-start
// @noframes
// @connect            *
// @grant              GM_xmlhttpRequest
// @grant              GM_getValue
// @grant              GM_setValue
// @grant              GM_deleteValue
// @grant              unsafeWindow
// ==/UserScript==
(() => {
  // src/core/shared.js
  var Z_INDEX = Object.freeze({
    FLOAT: 2147483600,
    SM_HOVER_PREVIEW: 2147483635,
    VIEWER_BAR: 2147483640,
    MODAL: 2147483645,
    TOAST: 2147483646
  });
  var STORAGE_KEYS = Object.freeze({
    UI_STATE: "xtb_ui_v1",
    MINIMAL_ENABLED: "xtb_minimal_enabled_v1",
    MINIMAL_SETTINGS: "xtb_minimal_settings_v1",
    MEDIA_STATE: "xtb_media_v1",
    VIEWER_ENABLED: "xtb_viewer_enabled_v1",
    FILTER_ENABLED: "xtb_filter_enabled_v1",
    FILTER_RULES: "xtb_filter_rules_v1",
    FILTER_STATS: "xtb_filter_stats_v1"
  });
  var GM_STORAGE_KEYS = Object.freeze({
    WEBDAV_CONFIG: "xtb_webdav_v1"
  });
  var BRAND_MARK_SVG = [
    '<svg class="xtb-mark" viewBox="0 0 24 24" aria-hidden="true">',
    '  <rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>',
    '  <rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle class="xtb-mark__dot" cx="17.25" cy="17.25" r="3.75"/>',
    "</svg>"
  ].join("\n");
  var ICONS = Object.freeze({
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
  function createSvgEl(svgStr, className, doc) {
    let cls = "";
    let targetDoc = doc;
    if (typeof className === "string") {
      cls = className.trim();
    } else if (className && typeof className.createElement === "function" && !targetDoc) {
      targetDoc = className;
    }
    if (!targetDoc && typeof document !== "undefined") targetDoc = document;
    if (!targetDoc || !svgStr) return null;
    const markup = Object.prototype.hasOwnProperty.call(ICONS, svgStr) ? ICONS[svgStr] : String(svgStr);
    const tpl = targetDoc.createElement("template");
    tpl.innerHTML = markup.trim();
    const el = tpl.content?.firstElementChild || null;
    if (el && cls) {
      const existing = (el.getAttribute("class") || "").trim();
      const merged = Array.from(new Set(`${existing} ${cls}`.trim().split(/\s+/))).join(" ");
      el.setAttribute("class", merged);
    }
    return el;
  }
  function createBrandMark(active = false, doc = typeof document !== "undefined" ? document : null) {
    return createSvgEl(BRAND_MARK_SVG, active ? "xtb-mark--on" : "", doc);
  }
  function getPageWindow() {
    if (typeof unsafeWindow !== "undefined" && unsafeWindow) return unsafeWindow;
    if (typeof window !== "undefined") return window;
    return globalThis;
  }
  var pageWindow = getPageWindow();
  function isTopFrame(win = typeof window !== "undefined" ? window : null) {
    if (!win) return false;
    try {
      return win.top === win.self;
    } catch {
      return false;
    }
  }
  function whenBody(cb, doc = typeof document !== "undefined" ? document : null) {
    if (!doc || typeof cb !== "function") return () => {
    };
    if (doc.body) {
      cb(doc.body);
      return () => {
      };
    }
    let done = false;
    let mo = null;
    const cleanup = () => {
      if (mo) {
        try {
          mo.disconnect();
        } catch {
        }
        mo = null;
      }
      try {
        doc.removeEventListener("DOMContentLoaded", onDomReady);
      } catch {
      }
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
        done = true;
        cleanup();
      }
    };
    try {
      doc.addEventListener("DOMContentLoaded", onDomReady, { once: true });
    } catch {
    }
    if (typeof MutationObserver === "function") {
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
  function patchPageMethod(targetObj, methodName, wrapFn) {
    if (!targetObj || typeof targetObj[methodName] !== "function" || typeof wrapFn !== "function") {
      return () => {
      };
    }
    const orig = targetObj[methodName];
    const wrapped = wrapFn(orig);
    if (typeof wrapped !== "function") return () => {
    };
    let patched = false;
    if (typeof exportFunction === "function") {
      try {
        exportFunction(wrapped, targetObj, { defineAs: methodName });
        patched = true;
      } catch {
      }
    }
    if (!patched) {
      try {
        targetObj[methodName] = wrapped;
        patched = true;
      } catch {
        return () => {
        };
      }
    }
    let restored = false;
    return () => {
      if (restored) return;
      restored = true;
      try {
        targetObj[methodName] = orig;
      } catch {
      }
    };
  }
  var registeredStyles = /* @__PURE__ */ new Map();
  var styleKeeper = null;
  var stylePromotionScheduled = false;
  var repairWindowStart = 0;
  var repairCount = 0;
  var MAX_STYLE_REPAIRS_PER_SEC = 5;
  function upsertStyleElement(id, cssText, preferHead, doc) {
    const target = preferHead && doc.head ? doc.head : doc.head || doc.documentElement;
    if (!target) return null;
    let el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement("style");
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
    if (styleKeeper || !doc || typeof MutationObserver !== "function") return;
    const targets = [];
    if (doc.head) targets.push(doc.head);
    if (doc.documentElement && doc.documentElement !== doc.head) targets.push(doc.documentElement);
    if (targets.length === 0) return;
    styleKeeper = new MutationObserver(() => {
      const missing = [];
      for (const [id, cssText] of registeredStyles) {
        const el = doc.getElementById(id);
        const expectedParent = doc.head || doc.documentElement;
        if (!el || expectedParent && el.parentNode !== expectedParent) {
          missing.push([id, cssText]);
        }
      }
      if (missing.length === 0) return;
      const now = Date.now();
      if (now - repairWindowStart >= 1e3) {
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
      } catch {
      }
    }
  }
  function promoteStylesToHead(doc = typeof document !== "undefined" ? document : null) {
    if (!doc || !doc.head) return;
    for (const [id, cssText] of registeredStyles) {
      upsertStyleElement(id, cssText, true, doc);
    }
    startStyleKeeper(doc);
  }
  function injectStyle(id, cssText, doc = typeof document !== "undefined" ? document : null) {
    const text = String(cssText ?? "");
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
  var HIDE_CSS = [
    ".xtb-hide-filter, .xtb-hide-ad { height: 1px !important; min-height: 0 !important; max-height: 1px !important; overflow: hidden !important; visibility: hidden !important; pointer-events: none !important; padding: 0 !important; margin: 0 !important; border: 0 !important; }",
    ".xtb-hide-topic { display: none !important; }"
  ].join("\n");
  function ensureHideStyles(doc = typeof document !== "undefined" ? document : null) {
    return injectStyle("xtb-hide-css", HIDE_CSS, doc);
  }
  function resolveTweetContainer(article) {
    if (!article) return null;
    if (typeof article.closest === "function") {
      const li = article.closest("li");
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
  function createStorage(backingStore) {
    const mem = /* @__PURE__ */ new Map();
    const deleted = /* @__PURE__ */ new Set();
    function get(key, fallback = null) {
      const k = String(key);
      if (deleted.has(k)) return fallback;
      if (mem.has(k)) return mem.get(k);
      if (backingStore) {
        try {
          const val = backingStore.getItem(k);
          if (val !== null && val !== void 0) return val;
        } catch {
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
          return val !== null && val !== void 0;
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
        if (typeof validate === "function" && !validate(parsed)) return fallback;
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
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  }
  var storage = createStorage(getDefaultLocalStorage());
  function getDefaultGmApi() {
    if (typeof GM_getValue !== "function" || typeof GM_setValue !== "function") {
      return null;
    }
    const hasDelete = typeof GM_deleteValue === "function";
    return {
      getValue: (k, def) => GM_getValue(k, def),
      setValue: (k, v) => GM_setValue(k, v),
      deleteValue: hasDelete ? (k) => GM_deleteValue(k) : null
    };
  }
  function createGmStorage(gmApi) {
    const api = gmApi === void 0 ? getDefaultGmApi() : gmApi;
    const getFn = api && (typeof api.getValue === "function" ? api.getValue : typeof api.GM_getValue === "function" ? api.GM_getValue : null);
    const setFn = api && (typeof api.setValue === "function" ? api.setValue : typeof api.GM_setValue === "function" ? api.GM_setValue : null);
    const delFn = api && (typeof api.deleteValue === "function" ? api.deleteValue : typeof api.GM_deleteValue === "function" ? api.GM_deleteValue : null);
    const available = Boolean(getFn && setFn);
    const mem = /* @__PURE__ */ new Map();
    function getJson(key, fallback = null) {
      const k = String(key);
      if (mem.has(k)) {
        try {
          return JSON.parse(mem.get(k));
        } catch {
          return fallback;
        }
      }
      if (!available) return fallback;
      try {
        const raw = getFn(k, void 0);
        if (raw === void 0 || raw === null || raw === "") return fallback;
        if (typeof raw === "string") return JSON.parse(raw);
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
          setFn(k, "");
        }
        return true;
      } catch {
        return false;
      }
    }
    return { available, getJson, setJson, remove };
  }
  var gmStorage = createGmStorage();
  function detectIsZh(nav = typeof navigator !== "undefined" ? navigator : null, doc = typeof document !== "undefined" ? document : null) {
    const htmlLang = (doc?.documentElement?.lang || (typeof doc?.documentElement?.getAttribute === "function" ? doc.documentElement.getAttribute("lang") : "") || "").trim();
    if (htmlLang) return /^zh\b/i.test(htmlLang);
    const primary = typeof nav?.language === "string" ? nav.language.trim() : "";
    if (primary) return /^zh\b/i.test(primary);
    if (Array.isArray(nav?.languages)) {
      const first = nav.languages.find((item) => typeof item === "string" && item.trim());
      if (first) return /^zh\b/i.test(first.trim());
    }
    return false;
  }
  function isZh() {
    return detectIsZh();
  }
  function L(zh, en) {
    return isZh() ? zh : en;
  }
  function resolveDoc(parent, fallbackDoc) {
    return parent?.ownerDocument || fallbackDoc || (typeof document !== "undefined" ? document : null);
  }
  function buildRowText(doc, label, hint) {
    const wrap = doc.createElement("div");
    wrap.className = "xtb-row__text";
    const labelEl = doc.createElement("span");
    labelEl.className = "xtb-row__label";
    labelEl.textContent = label ?? "";
    wrap.appendChild(labelEl);
    if (hint) {
      const hintEl = doc.createElement("span");
      hintEl.className = "xtb-row__hint";
      hintEl.textContent = hint;
      wrap.appendChild(hintEl);
    }
    return wrap;
  }
  function buildSection(parent, title) {
    const doc = resolveDoc(parent);
    const sec = doc.createElement("div");
    sec.className = "xtb-section";
    if (title) {
      const h3 = doc.createElement("h3");
      h3.className = "xtb-section__title";
      h3.textContent = title;
      sec.appendChild(h3);
    }
    if (parent) parent.appendChild(sec);
    return sec;
  }
  function buildSwitch(opts = {}) {
    const {
      checked = false,
      ariaLabel = "",
      small = false,
      disabled = false,
      onChange,
      doc: optDoc
    } = opts;
    const doc = resolveDoc(null, optDoc);
    const el = doc.createElement("label");
    el.className = small ? "xtb-switch xtb-switch--sm" : "xtb-switch";
    const input = doc.createElement("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    if (ariaLabel) input.setAttribute("aria-label", ariaLabel);
    input.checked = Boolean(checked);
    if (disabled) input.disabled = true;
    const track = doc.createElement("span");
    track.className = "xtb-switch__track";
    input.addEventListener("change", () => {
      onChange?.(Boolean(input.checked));
    });
    el.appendChild(input);
    el.appendChild(track);
    function setChecked(v) {
      input.checked = Boolean(v);
    }
    return { el, input, setChecked };
  }
  function buildSwitchRow(parent, opts = {}) {
    const {
      label = "",
      hint,
      checked = false,
      ariaLabel,
      disabled = false,
      onChange
    } = opts;
    const doc = resolveDoc(parent);
    const el = doc.createElement("div");
    el.className = "xtb-row";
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
  function buildSegmented(parent, opts = {}) {
    const {
      ariaLabel = "",
      value,
      options = [],
      block = false,
      onChange,
      doc: optDoc
    } = opts;
    const doc = resolveDoc(parent, optDoc);
    const el = doc.createElement("div");
    el.className = block ? "xtb-seg xtb-seg--block" : "xtb-seg";
    el.setAttribute("role", "radiogroup");
    if (ariaLabel) el.setAttribute("aria-label", ariaLabel);
    let current = value;
    const entries = [];
    function sync() {
      for (const entry of entries) {
        entry.btn.setAttribute("aria-checked", entry.value === current ? "true" : "false");
      }
    }
    for (const opt of options) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "xtb-seg__opt";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", opt.value === current ? "true" : "false");
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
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
  function buildSegmentedRow(parent, opts = {}) {
    const {
      label = "",
      hint,
      ariaLabel,
      value,
      options = [],
      onChange
    } = opts;
    const doc = resolveDoc(parent);
    const el = doc.createElement("div");
    el.className = "xtb-row";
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
  function buildSliderRow(parent, opts = {}) {
    const {
      label = "",
      min = 0,
      max = 100,
      step = 1,
      value = min,
      formatValue,
      onInput,
      onChange
    } = opts;
    const doc = resolveDoc(parent);
    const el = doc.createElement("div");
    el.className = "xtb-slider";
    const head = doc.createElement("div");
    head.className = "xtb-slider__head";
    const labelEl = doc.createElement("span");
    labelEl.className = "xtb-row__label";
    labelEl.textContent = label;
    const valEl = doc.createElement("span");
    valEl.className = "xtb-slider__value";
    head.appendChild(labelEl);
    head.appendChild(valEl);
    const input = doc.createElement("input");
    input.type = "range";
    input.className = "xtb-range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    if (label) input.setAttribute("aria-label", label);
    const format = typeof formatValue === "function" ? formatValue : (v) => String(v);
    function setFill(v) {
      const span = max - min;
      const pct = span > 0 ? Math.min(100, Math.max(0, (v - min) / span * 100)) : 0;
      const pctStr = `${Math.round(pct * 100) / 100}%`;
      if (input.style && typeof input.style.setProperty === "function") {
        input.style.setProperty("--xtb-fill", pctStr);
      } else if (input.style) {
        input.style["--xtb-fill"] = pctStr;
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
    input.addEventListener("input", () => {
      const v = applyValue(input.value);
      onInput?.(v);
    });
    input.addEventListener("change", () => {
      const v = applyValue(input.value);
      onChange?.(v);
    });
    applyValue(value);
    el.appendChild(head);
    el.appendChild(input);
    if (parent) parent.appendChild(el);
    return { el, input, setValue: (v) => {
      applyValue(v);
    } };
  }

  // src/core/router.js
  function createRouter(pw = pageWindow, win = typeof window !== "undefined" ? window : null) {
    const listeners = /* @__PURE__ */ new Set();
    let started = false;
    let destroyed = false;
    let restorePush = null;
    let restoreReplace = null;
    function getHref() {
      try {
        return win?.location?.href ?? pw?.location?.href ?? "";
      } catch {
        return "";
      }
    }
    let lastHref = getHref();
    function notifyIfChanged() {
      const nextHref = getHref();
      if (nextHref === lastHref) return;
      const prevHref = lastHref;
      lastHref = nextHref;
      queueMicrotask(() => {
        if (destroyed) return;
        for (const fn of Array.from(listeners)) {
          try {
            fn(nextHref, prevHref);
          } catch {
          }
        }
      });
    }
    function start() {
      if (started) return;
      started = true;
      destroyed = false;
      lastHref = getHref();
      if (pw?.history) {
        restorePush = patchPageMethod(pw.history, "pushState", (orig) => function(...args) {
          const res = orig.apply(this, args);
          notifyIfChanged();
          return res;
        });
        restoreReplace = patchPageMethod(pw.history, "replaceState", (orig) => function(...args) {
          const res = orig.apply(this, args);
          notifyIfChanged();
          return res;
        });
      }
      try {
        win?.addEventListener?.("popstate", notifyIfChanged);
      } catch {
      }
      try {
        win?.addEventListener?.("hashchange", notifyIfChanged);
      } catch {
      }
    }
    function onChange(fn) {
      if (typeof fn !== "function") return () => {
      };
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    }
    function destroy() {
      destroyed = true;
      if (started) {
        started = false;
        try {
          restorePush?.();
        } catch {
        }
        try {
          restoreReplace?.();
        } catch {
        }
        restorePush = null;
        restoreReplace = null;
        try {
          win?.removeEventListener?.("popstate", notifyIfChanged);
        } catch {
        }
        try {
          win?.removeEventListener?.("hashchange", notifyIfChanged);
        } catch {
        }
      }
      listeners.clear();
    }
    return { getHref, start, onChange, destroy };
  }
  var router = createRouter();

  // src/ui/tokens.css.js
  var XTB_CSS = `
:root,
:root[data-xtb-theme="dark"]{
  --xtb-bg:#000000;
  --xtb-glass:rgba(22,24,28,.74);
  --xtb-solid:#16181c;
  --xtb-tint:rgba(255,255,255,.035);
  --xtb-hover:rgba(231,233,234,.08);
  --xtb-press:rgba(231,233,234,.14);
  --xtb-field:rgba(255,255,255,.055);
  --xtb-line:rgba(255,255,255,.10);
  --xtb-line-strong:#2f3336;
  --xtb-text:#e7e9ea;
  --xtb-muted:#8e9399;
  --xtb-accent:#1d9bf0;
  --xtb-accent-text:#4cb0f5;
  --xtb-accent-soft:rgba(29,155,240,.14);
  --xtb-accent-line:rgba(29,155,240,.38);
  --xtb-on-ink:#0f1419;
  --xtb-ink:#eff3f4;
  --xtb-seg-thumb:#33373b;
  --xtb-track-off:#3e4144;
  --xtb-thumb:#ffffff;
  --xtb-danger:#f4212e;
  --xtb-success:#00ba7c;
  --xtb-warn:#ffd400;
  --xtb-regex:#a78bfa;
  --xtb-scrim:rgba(0,0,0,.56);
  --xtb-shadow-modal:0 0 0 1px rgba(255,255,255,.07),0 24px 64px rgba(0,0,0,.62),0 4px 16px rgba(0,0,0,.42);
  --xtb-shadow-float:0 0 0 1px rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.5);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.06);
}
:root[data-xtb-theme="dim"]{
  --xtb-bg:#15202b;
  --xtb-glass:rgba(30,39,50,.76);
  --xtb-solid:#1e2732;
  --xtb-tint:rgba(255,255,255,.035);
  --xtb-hover:rgba(247,249,249,.08);
  --xtb-press:rgba(247,249,249,.14);
  --xtb-field:rgba(255,255,255,.06);
  --xtb-line:rgba(255,255,255,.10);
  --xtb-line-strong:#38444d;
  --xtb-text:#f7f9f9;
  --xtb-muted:#8b98a5;
  --xtb-accent:#1d9bf0;
  --xtb-accent-text:#4cb0f5;
  --xtb-accent-soft:rgba(29,155,240,.16);
  --xtb-accent-line:rgba(29,155,240,.40);
  --xtb-on-ink:#0f1419;
  --xtb-ink:#f7f9f9;
  --xtb-seg-thumb:#3a4652;
  --xtb-track-off:#4b5866;
  --xtb-thumb:#ffffff;
  --xtb-danger:#f4212e;
  --xtb-success:#00ba7c;
  --xtb-warn:#ffd400;
  --xtb-regex:#a78bfa;
  --xtb-scrim:rgba(5,10,15,.52);
  --xtb-shadow-modal:0 0 0 1px rgba(255,255,255,.07),0 24px 64px rgba(0,0,0,.5),0 4px 16px rgba(0,0,0,.3);
  --xtb-shadow-float:0 0 0 1px rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.4);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.06);
}
:root[data-xtb-theme="light"]{
  --xtb-bg:#ffffff;
  --xtb-glass:rgba(255,255,255,.80);
  --xtb-solid:#ffffff;
  --xtb-tint:rgba(15,20,25,.03);
  --xtb-hover:rgba(15,20,25,.06);
  --xtb-press:rgba(15,20,25,.10);
  --xtb-field:rgba(15,20,25,.045);
  --xtb-line:rgba(15,20,25,.09);
  --xtb-line-strong:#cfd9de;
  --xtb-text:#0f1419;
  --xtb-muted:#536471;
  --xtb-accent:#1478c8;
  --xtb-accent-text:#1068b0;
  --xtb-accent-soft:rgba(20,120,200,.10);
  --xtb-accent-line:rgba(20,120,200,.32);
  --xtb-on-ink:#ffffff;
  --xtb-ink:#0f1419;
  --xtb-seg-thumb:#ffffff;
  --xtb-track-off:#cfd9de;
  --xtb-thumb:#ffffff;
  --xtb-danger:#d3141f;
  --xtb-success:#00875a;
  --xtb-warn:#b25e00;
  --xtb-regex:#7c3aed;
  --xtb-scrim:rgba(15,20,25,.30);
  --xtb-shadow-modal:0 0 0 1px rgba(15,20,25,.07),0 24px 64px rgba(15,20,25,.18),0 4px 16px rgba(15,20,25,.08);
  --xtb-shadow-float:0 0 0 1px rgba(15,20,25,.08),0 8px 24px rgba(15,20,25,.14);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.7);
}
:root .xtb-ui,
:root[data-xtb-theme="dark"] .xtb-ui,
:root[data-xtb-theme="dim"] .xtb-ui{color-scheme:dark;}
:root[data-xtb-theme="light"] .xtb-ui{color-scheme:light;}
:root{
  --xtb-font:TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  --xtb-text-sm:13px;
  --xtb-text-body:15px;
  --xtb-text-title:17px;
  --xtb-text-nav:20px;
  --xtb-s1:4px;--xtb-s2:8px;--xtb-s3:12px;--xtb-s4:16px;--xtb-s5:20px;--xtb-s6:24px;--xtb-s8:32px;
  --xtb-r-sm:8px;--xtb-r-md:12px;--xtb-r-lg:20px;--xtb-r-pill:9999px;
  --xtb-ease:cubic-bezier(.22,1,.36,1);
  --xtb-dur-fast:140ms;--xtb-dur:200ms;--xtb-dur-slow:240ms;
  --xtb-blur:blur(24px) saturate(170%);
  --xtb-z-float:2147483600;
  --xtb-z-viewer:2147483640;
  --xtb-z-modal:2147483645;
  --xtb-z-toast:2147483646;
}

/* ---------- base ---------- */
.xtb-ui,.xtb-ui *,.xtb-ui *::before,.xtb-ui *::after{box-sizing:border-box;}
.xtb-ui{font-family:var(--xtb-font);font-size:var(--xtb-text-body);line-height:1.4;color:var(--xtb-text);
  -webkit-font-smoothing:antialiased;text-align:left;}
/* zero-specificity resets so component classes always win */
:where(.xtb-ui) :where(button,input,select){font:inherit;color:inherit;margin:0;}
:where(.xtb-ui) :where(button){cursor:pointer;background:none;border:0;padding:0;}
.xtb-ui svg{display:block;flex-shrink:0;}
.xtb-ui :focus{outline:none;}
.xtb-ui :focus-visible,.xtb-nav:focus-visible{outline:2px solid var(--xtb-accent);outline-offset:2px;}
.xtb-num{font-variant-numeric:tabular-nums;}

/* ---------- brand mark ---------- */
.xtb-mark{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;}
.xtb-mark__dot{fill:none;stroke:currentColor;transition:fill var(--xtb-dur) var(--xtb-ease),stroke var(--xtb-dur) var(--xtb-ease);}
.xtb-mark--on .xtb-mark__dot,
.xtb-nav[data-active="true"] .xtb-mark__dot{fill:var(--xtb-accent);stroke:var(--xtb-accent);}

/* ---------- left nav entry (lives inside X nav) ---------- */
.xtb-nav{display:flex;align-items:center;width:100%;padding:4px 0;color:var(--xtb-text);text-decoration:none;
  cursor:pointer;-webkit-tap-highlight-color:transparent;font-family:var(--xtb-font);background:none;border:0;}
.xtb-nav__inner{display:inline-flex;align-items:center;gap:20px;max-width:100%;padding:12px;border-radius:var(--xtb-r-pill);
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-nav:hover .xtb-nav__inner{background-color:var(--xtb-hover);}
.xtb-nav:active .xtb-nav__inner{background-color:var(--xtb-press);}
.xtb-nav__icon{width:26.25px;height:26.25px;display:grid;place-items:center;}
.xtb-nav__icon .xtb-mark{width:24px;height:24px;}
.xtb-nav__label{font-size:var(--xtb-text-nav);font-weight:400;line-height:24px;white-space:nowrap;padding-right:16px;}
.xtb-nav[aria-expanded="true"] .xtb-nav__label{font-weight:700;}
.xtb-nav--compact{justify-content:center;}
.xtb-nav--compact .xtb-nav__label{display:none;}
@media (max-width:1264px){.xtb-nav__label{display:none;}.xtb-nav{justify-content:center;}}

/* ---------- floating triggers ---------- */
.xtb-fab,.xtb-scrolltop{position:fixed;right:24px;z-index:var(--xtb-z-float);display:grid;place-items:center;
  border-radius:var(--xtb-r-pill);color:var(--xtb-text);background:var(--xtb-glass);
  -webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);box-shadow:var(--xtb-shadow-float);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-fab{bottom:24px;width:36px;height:36px;opacity:.55;}
.xtb-fab .xtb-mark{width:18px;height:18px;}
.xtb-fab:hover,.xtb-fab:focus-visible{opacity:1;}
.xtb-scrolltop{bottom:24px;width:40px;height:40px;opacity:0;transform:translateY(8px);pointer-events:none;}
.xtb-scrolltop svg{width:18px;height:18px;}
.xtb-scrolltop.is-visible{opacity:1;transform:none;pointer-events:auto;}
.xtb-scrolltop:hover{background-color:var(--xtb-solid);}
:root[data-xtb-fab] .xtb-scrolltop{bottom:72px;}

/* ---------- overlay + modal ---------- */
.xtb-overlay{position:fixed;inset:0;z-index:var(--xtb-z-modal);display:grid;place-items:center;padding:12px;
  background:var(--xtb-scrim);opacity:0;visibility:hidden;
  transition:opacity var(--xtb-dur) var(--xtb-ease),visibility 0s linear var(--xtb-dur);}
.xtb-overlay.is-open{opacity:1;visibility:visible;transition:opacity var(--xtb-dur) var(--xtb-ease),visibility 0s;}
.xtb-modal{position:relative;display:grid;grid-template-rows:52px minmax(0,1fr);
  width:min(640px,calc(100vw - 24px));height:min(480px,calc(100dvh - 24px));
  border-radius:var(--xtb-r-lg);overflow:hidden;background:var(--xtb-glass);
  -webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);
  box-shadow:var(--xtb-shadow-modal),var(--xtb-highlight);
  opacity:0;transform:translateY(8px) scale(.98);
  transition:opacity var(--xtb-dur-slow) var(--xtb-ease),transform var(--xtb-dur-slow) var(--xtb-ease);}
.xtb-overlay.is-open .xtb-modal{opacity:1;transform:none;}
@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){
  .xtb-modal,.xtb-fab,.xtb-scrolltop{background:var(--xtb-solid);}
}
.xtb-modal__header{display:flex;align-items:center;gap:var(--xtb-s3);padding:0 var(--xtb-s3) 0 var(--xtb-s5);
  border-bottom:1px solid var(--xtb-line);}
.xtb-brand{display:flex;align-items:center;gap:10px;margin-right:auto;min-width:0;}
.xtb-brand .xtb-mark{width:22px;height:22px;}
.xtb-brand__name{font-size:var(--xtb-text-title);font-weight:800;letter-spacing:-.02em;}
.xtb-kbd{display:inline-flex;align-items:center;gap:4px;color:var(--xtb-muted);font-size:var(--xtb-text-sm);}
.xtb-kbd kbd{font:inherit;font-weight:600;min-width:22px;height:22px;padding:0 6px;display:inline-grid;place-items:center;
  border:1px solid var(--xtb-line-strong);border-bottom-width:2px;border-radius:6px;color:var(--xtb-text);}
.xtb-modal__body{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:0;}

/* ---------- side nav (modules) ---------- */
.xtb-sidenav{display:flex;flex-direction:column;gap:2px;padding:var(--xtb-s3) var(--xtb-s2);
  background:var(--xtb-tint);border-right:1px solid var(--xtb-line);overflow-y:auto;}
.xtb-sidenav__item{position:relative;display:flex;align-items:center;gap:var(--xtb-s3);min-height:44px;padding:0 10px 0 12px;
  border-radius:var(--xtb-r-sm);color:var(--xtb-muted);cursor:pointer;user-select:none;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-sidenav__item:hover{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-sidenav__item[aria-selected="true"]{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-sidenav__item::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;
  background:var(--xtb-accent);opacity:0;transform:scaleY(.4);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-sidenav__item[aria-selected="true"]::before{opacity:1;transform:none;}
.xtb-sidenav__icon{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;}
.xtb-sidenav__label{flex:1;min-width:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xtb-sidenav__item[data-enabled="false"] .xtb-sidenav__label{opacity:.6;}

/* ---------- pane (settings workspace) ---------- */
.xtb-pane{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:var(--xtb-s5) var(--xtb-s6) var(--xtb-s6);
  scrollbar-width:thin;scrollbar-color:var(--xtb-line-strong) transparent;}
.xtb-pane__head{display:flex;align-items:flex-start;gap:var(--xtb-s4);padding-bottom:var(--xtb-s4);}
.xtb-pane__titles{flex:1;min-width:0;}
.xtb-pane__title{margin:0;font-size:var(--xtb-text-title);font-weight:700;line-height:1.3;letter-spacing:-.01em;}
.xtb-pane__desc{margin:4px 0 0;font-size:var(--xtb-text-sm);color:var(--xtb-muted);max-width:52ch;}
.xtb-pane[data-enabled="false"] :is(.xtb-section,.xtb-actions){opacity:.5;pointer-events:none;}
.xtb-section{padding:var(--xtb-s4) 0;border-top:1px solid var(--xtb-line);transition:opacity var(--xtb-dur) var(--xtb-ease);}
.xtb-section__title{margin:0 0 var(--xtb-s2);font-size:var(--xtb-text-sm);font-weight:700;color:var(--xtb-muted);}
.xtb-row{display:flex;align-items:center;justify-content:space-between;gap:var(--xtb-s4);min-height:44px;padding:6px 0;}
.xtb-row__text{flex:1;min-width:0;}
.xtb-row__label{display:block;font-weight:500;}
.xtb-row__hint{display:block;margin-top:2px;font-size:var(--xtb-text-sm);color:var(--xtb-muted);}
.xtb-actions{display:flex;align-items:center;justify-content:flex-end;gap:var(--xtb-s2);padding-top:var(--xtb-s4);border-top:1px solid var(--xtb-line);}
.xtb-actions__lead{margin-right:auto;}

/* ---------- switch ---------- */
.xtb-switch{position:relative;display:inline-flex;flex-shrink:0;width:36px;height:20px;cursor:pointer;
  --xtb-sw-pad:2px;--xtb-sw-knob:16px;}
.xtb-switch--sm{width:28px;height:16px;--xtb-sw-knob:12px;}
.xtb-switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1;}
.xtb-switch__track{position:absolute;inset:0;border-radius:var(--xtb-r-pill);background:var(--xtb-track-off);
  transition:background-color var(--xtb-dur) var(--xtb-ease);}
.xtb-switch__track::after{content:"";position:absolute;top:var(--xtb-sw-pad);left:var(--xtb-sw-pad);
  width:var(--xtb-sw-knob);height:var(--xtb-sw-knob);border-radius:50%;background:var(--xtb-thumb);
  box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform var(--xtb-dur) var(--xtb-ease);}
.xtb-switch input:checked + .xtb-switch__track{background:var(--xtb-accent);}
.xtb-switch input:checked + .xtb-switch__track::after{transform:translateX(16px);}
.xtb-switch--sm input:checked + .xtb-switch__track::after{transform:translateX(12px);}
.xtb-switch input:focus-visible + .xtb-switch__track{outline:2px solid var(--xtb-accent);outline-offset:2px;}
.xtb-switch input:disabled + .xtb-switch__track{opacity:.4;}

/* ---------- segmented control ---------- */
.xtb-seg{display:inline-flex;flex-shrink:0;padding:3px;gap:2px;border-radius:10px;background:var(--xtb-field);}
.xtb-seg--block{display:flex;width:100%;}
.xtb-seg__opt{flex:1;min-width:56px;height:30px;padding:0 12px;border-radius:7px;font-size:var(--xtb-text-sm);font-weight:600;
  color:var(--xtb-muted);white-space:nowrap;font-variant-numeric:tabular-nums;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),box-shadow var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-seg__opt:hover{color:var(--xtb-text);}
.xtb-seg__opt[aria-checked="true"]{background:var(--xtb-seg-thumb);color:var(--xtb-text);
  box-shadow:0 1px 2px rgba(0,0,0,.18),0 0 0 .5px var(--xtb-line);}

/* ---------- slider ---------- */
.xtb-slider{display:flex;flex-direction:column;gap:10px;padding:6px 0;}
.xtb-slider__head{display:flex;align-items:baseline;justify-content:space-between;gap:var(--xtb-s3);}
.xtb-slider__value{font-weight:700;font-variant-numeric:tabular-nums;color:var(--xtb-text);}
.xtb-range{--xtb-fill:50%;-webkit-appearance:none;appearance:none;width:100%;height:20px;margin:0;background:transparent;cursor:pointer;}
.xtb-range::-webkit-slider-runnable-track{height:4px;border-radius:var(--xtb-r-pill);
  background:linear-gradient(to right,var(--xtb-accent) var(--xtb-fill),var(--xtb-track-off) var(--xtb-fill));}
.xtb-range::-moz-range-track{height:4px;border-radius:var(--xtb-r-pill);background:var(--xtb-track-off);}
.xtb-range::-moz-range-progress{height:4px;border-radius:var(--xtb-r-pill);background:var(--xtb-accent);}
.xtb-range::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;
  background:var(--xtb-thumb);box-shadow:0 0 0 1px rgba(0,0,0,.08),0 1px 4px rgba(0,0,0,.35);
  transition:transform var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-range::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--xtb-thumb);
  box-shadow:0 0 0 1px rgba(0,0,0,.08),0 1px 4px rgba(0,0,0,.35);}
.xtb-range:active::-webkit-slider-thumb{transform:scale(1.15);}
.xtb-range:focus-visible{outline:none;}
.xtb-range:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--xtb-accent-line),0 1px 4px rgba(0,0,0,.35);}

/* ---------- inputs ---------- */
.xtb-input,.xtb-select{height:36px;min-width:0;padding:0 12px;border:1px solid transparent;border-radius:var(--xtb-r-sm);
  background:var(--xtb-field);color:var(--xtb-text);font-size:var(--xtb-text-body);
  transition:border-color var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-input::placeholder{color:var(--xtb-muted);}
.xtb-input:hover,.xtb-select:hover{border-color:var(--xtb-line);}
.xtb-input:focus-visible,.xtb-select:focus-visible{outline:none;border-color:var(--xtb-accent);background:transparent;}
.xtb-select{-webkit-appearance:none;appearance:none;padding-right:28px;cursor:pointer;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 10px center;background-size:12px;}
.xtb-select option{background:var(--xtb-solid);color:var(--xtb-text);}
.xtb-field{display:flex;align-items:stretch;gap:var(--xtb-s2);}
.xtb-field__group{flex:1;min-width:0;display:flex;align-items:stretch;border:1px solid transparent;border-radius:var(--xtb-r-sm);
  background:var(--xtb-field);transition:border-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-field__group:focus-within{border-color:var(--xtb-accent);}
.xtb-field__group .xtb-select,.xtb-field__group .xtb-input{border:0;border-radius:0;background-color:transparent;height:34px;}
.xtb-field__group .xtb-select{flex-shrink:0;border-right:1px solid var(--xtb-line);}
.xtb-field__group .xtb-input{flex:1;}
.xtb-field__group .xtb-input:focus-visible,.xtb-field__group .xtb-select:focus-visible{border-color:var(--xtb-line);}

/* ---------- buttons ---------- */
.xtb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 16px;flex-shrink:0;
  border-radius:var(--xtb-r-pill);font-size:var(--xtb-text-sm);font-weight:700;white-space:nowrap;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),opacity var(--xtb-dur-fast) var(--xtb-ease),box-shadow var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-btn--sm{height:30px;padding:0 12px;}
.xtb-btn--primary{background:var(--xtb-ink);color:var(--xtb-on-ink);}
.xtb-btn--primary:hover{opacity:.88;}
.xtb-btn--secondary{color:var(--xtb-text);box-shadow:inset 0 0 0 1px var(--xtb-line-strong);}
.xtb-btn--secondary:hover{background-color:var(--xtb-hover);}
.xtb-btn--ghost{color:var(--xtb-accent-text);padding:0 10px;}
.xtb-btn--ghost:hover{background-color:var(--xtb-accent-soft);}
.xtb-btn--danger{color:var(--xtb-danger);box-shadow:inset 0 0 0 1px currentColor;}
.xtb-btn--danger:hover{background-color:var(--xtb-hover);}
.xtb-btn:disabled{opacity:.4;pointer-events:none;}
.xtb-iconbtn{display:grid;place-items:center;width:34px;height:34px;flex-shrink:0;border-radius:50%;color:var(--xtb-muted);
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-iconbtn:hover{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-iconbtn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}

/* ---------- rule list ---------- */
.xtb-rules__meta{display:flex;align-items:center;justify-content:space-between;gap:var(--xtb-s3);margin:var(--xtb-s3) 0 var(--xtb-s2);}
.xtb-rules__count{font-size:var(--xtb-text-sm);color:var(--xtb-muted);font-variant-numeric:tabular-nums;}
.xtb-rules{list-style:none;margin:0;padding:0;}
.xtb-rule{display:flex;align-items:center;gap:var(--xtb-s3);min-height:40px;padding:0 4px 0 2px;border-bottom:1px solid var(--xtb-line);}
.xtb-rule:last-child{border-bottom:0;}
.xtb-rule__type{width:40px;flex-shrink:0;font-size:var(--xtb-text-sm);font-weight:700;color:var(--xtb-muted);}
.xtb-rule__type[data-type="regex"]{color:var(--xtb-regex);}
.xtb-rule__type[data-type="user"]{color:var(--xtb-accent-text);}
.xtb-rule__text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.xtb-rule__del{opacity:0;transition:opacity var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-rule:hover .xtb-rule__del,.xtb-rule__del:focus-visible{opacity:1;}
.xtb-rule__del:hover{color:var(--xtb-danger);}
.xtb-empty{padding:var(--xtb-s6) 0;text-align:center;font-size:var(--xtb-text-sm);color:var(--xtb-muted);}

/* ---------- banner (inline notice) ---------- */
.xtb-banner{display:flex;align-items:center;gap:var(--xtb-s3);margin-bottom:var(--xtb-s4);padding:10px 10px 10px 14px;
  border-radius:var(--xtb-r-md);background:var(--xtb-accent-soft);box-shadow:inset 0 0 0 1px var(--xtb-accent-line);}
.xtb-banner--warn{background:color-mix(in srgb,var(--xtb-warn) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xtb-warn) 40%,transparent);}
.xtb-banner__text{flex:1;min-width:0;font-size:var(--xtb-text-sm);}
.xtb-banner__actions{display:flex;gap:6px;flex-shrink:0;}

/* ---------- toast ---------- */
.xtb-toast-host{position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:var(--xtb-z-toast);
  display:flex;flex-direction:column;align-items:center;gap:var(--xtb-s2);pointer-events:none;}
.xtb-toast{display:flex;align-items:center;gap:10px;max-width:min(420px,calc(100vw - 32px));padding:10px 16px;
  border-radius:var(--xtb-r-pill);background:var(--xtb-ink);color:var(--xtb-on-ink);font-size:var(--xtb-text-sm);font-weight:600;
  box-shadow:var(--xtb-shadow-float);pointer-events:auto;opacity:0;transform:translateY(-8px);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-toast.is-in{opacity:1;transform:none;}
.xtb-toast::before{content:"";width:8px;height:8px;border-radius:50%;flex-shrink:0;background:var(--xtb-accent);}
.xtb-toast--ok::before{background:var(--xtb-success);}
.xtb-toast--warn::before{background:var(--xtb-warn);}
.xtb-toast--err::before{background:var(--xtb-danger);}

/* ---------- image viewer bar (always dark glass, sits on photo viewer) ---------- */
.xtb-viewerbar{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:var(--xtb-z-viewer);
  display:flex;align-items:center;gap:2px;height:48px;padding:0 6px;border-radius:var(--xtb-r-pill);
  color:#f7f9f9;background:rgba(15,20,25,.66);-webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);
  box-shadow:0 0 0 1px rgba(255,255,255,.10),0 12px 32px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);
  font-family:var(--xtb-font);transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-viewerbar[hidden]{display:none;}
.xtb-viewerbar__btn{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;color:inherit;background:none;border:0;cursor:pointer;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),transform var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-viewerbar__btn:hover{background-color:rgba(255,255,255,.12);}
.xtb-viewerbar__btn:active{transform:scale(.92);}
.xtb-viewerbar__btn:focus-visible{outline:2px solid #1d9bf0;outline-offset:1px;}
.xtb-viewerbar__btn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
.xtb-viewerbar__zoom{min-width:56px;text-align:center;font-size:var(--xtb-text-sm);font-weight:700;font-variant-numeric:tabular-nums;}
.xtb-viewerbar__sep{width:1px;height:20px;margin:0 6px;background:rgba(255,255,255,.16);}

/* ---------- responsive ---------- */
@media (max-width:560px){
  .xtb-modal{grid-template-rows:52px auto minmax(0,1fr);}
  .xtb-modal__body{display:contents;}
  .xtb-kbd{display:none;}
  .xtb-sidenav{flex-direction:row;gap:4px;padding:var(--xtb-s2);overflow-x:auto;overflow-y:hidden;
    border-right:0;border-bottom:1px solid var(--xtb-line);scrollbar-width:none;}
  .xtb-sidenav__item{flex-shrink:0;min-height:36px;gap:var(--xtb-s2);padding:0 10px;}
  .xtb-sidenav__item::before{left:12px;right:12px;top:auto;bottom:0;width:auto;height:2px;border-radius:2px 2px 0 0;transform:scaleX(.4);}
  .xtb-sidenav__item[aria-selected="true"]::before{transform:none;}
  .xtb-pane{padding:var(--xtb-s4);}
  .xtb-row{flex-wrap:wrap;}
  .xtb-field{flex-wrap:wrap;}
  .xtb-viewerbar{bottom:16px;}
  .xtb-fab,.xtb-scrolltop{right:16px;}
}

/* ---------- reduced motion ---------- */
@media (prefers-reduced-motion:reduce){
  [class*="xtb-"],[class*="xtb-"]::before,[class*="xtb-"]::after{
    transition-duration:.01ms !important;transition-delay:0s !important;animation-duration:.01ms !important;animation-iteration-count:1 !important;}
  .xtb-modal,.xtb-scrolltop,.xtb-toast{transform:none !important;}
}

/* ---------- tweet inline quick block ---------- */
.xtb-qb-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-left:4px;border:0;padding:0;border-radius:var(--xtb-r-pill);background:none;color:var(--xtb-muted);opacity:0;pointer-events:none;cursor:pointer;vertical-align:middle;flex-shrink:0;transition:opacity var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
article:not(article article):hover .xtb-qb-btn,article[data-testid="tweet"]:hover .xtb-qb-btn,.xtb-qb-btn:focus-visible{opacity:.6;pointer-events:auto;}
.xtb-qb-btn:hover{opacity:1;color:var(--xtb-danger);background-color:color-mix(in srgb,var(--xtb-danger) 12%,transparent);}
.xtb-qb-btn svg{width:14px;height:14px;display:block;}
`;
  var tokens_css_default = XTB_CSS;

  // src/ui/shell.js
  var STYLE_ID = "xtb-ui-styles";
  var SCROLL_TOP_THRESHOLD = 500;
  var TOAST_DURATION_MS = 1800;
  var TOAST_EXIT_MS = 260;
  var NAV_COMPACT_MAX_WIDTH = 120;
  var EDITABLE_TAGS = /* @__PURE__ */ new Set(["INPUT", "TEXTAREA", "SELECT"]);
  var RGB_RE = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/;
  var HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  function parseColorRgb(raw) {
    if (typeof raw !== "string") return null;
    const s = raw.trim().toLowerCase();
    if (!s || s === "transparent") return null;
    const rgbMatch = RGB_RE.exec(s);
    if (rgbMatch) {
      const r = Number(rgbMatch[1]);
      const g = Number(rgbMatch[2]);
      const b = Number(rgbMatch[3]);
      if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
      if (rgbMatch[4] !== void 0) {
        const aStr = rgbMatch[4];
        const alpha = aStr.endsWith("%") ? parseFloat(aStr) / 100 : parseFloat(aStr);
        if (!Number.isFinite(alpha) || alpha <= 0) return null;
      }
      return [r, g, b];
    }
    const hexMatch = HEX_RE.exec(s);
    if (hexMatch) {
      const hex = hexMatch[1];
      if (hex.length === 3) {
        return [
          parseInt(hex[0] + hex[0], 16),
          parseInt(hex[1] + hex[1], 16),
          parseInt(hex[2] + hex[2], 16)
        ];
      }
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      ];
    }
    return null;
  }
  function detectThemeFromRgb(rgbStr) {
    const rgb = parseColorRgb(rgbStr);
    if (!rgb) return null;
    const [r, g, b] = rgb;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma >= 180) return "light";
    if (b - r >= 10 && g > r && luma > 10 && luma < 120) return "dim";
    return "dark";
  }
  function isEditableTarget(el) {
    if (!el || typeof el !== "object") return false;
    let cur = el.nodeType === 3 ? el.parentElement : el;
    if (!cur || typeof cur !== "object") return false;
    const tag = typeof cur.tagName === "string" ? cur.tagName.toUpperCase() : "";
    if (EDITABLE_TAGS.has(tag)) return true;
    if (cur.isContentEditable === true) return true;
    while (cur && typeof cur === "object") {
      if (cur.isContentEditable === true) return true;
      const attr = typeof cur.getAttribute === "function" ? cur.getAttribute("contenteditable") : null;
      if (attr !== null && attr !== void 0) {
        const val = String(attr).trim().toLowerCase();
        if (val === "false") return false;
        if (val === "" || val === "true" || val === "plaintext-only") return true;
      }
      cur = cur.parentElement || null;
    }
    return false;
  }
  function getComputedBg(win, el) {
    if (!el || typeof win?.getComputedStyle !== "function") return "";
    try {
      return win.getComputedStyle(el)?.backgroundColor || "";
    } catch {
      return "";
    }
  }
  function detectThemeFromColorScheme(doc, win) {
    const inline = String(doc?.documentElement?.style?.colorScheme || "").trim().toLowerCase();
    if (inline === "light") return "light";
    if (inline === "dark") return "dark";
    if (typeof win?.getComputedStyle === "function" && doc?.documentElement) {
      try {
        const cs = String(win.getComputedStyle(doc.documentElement)?.colorScheme || "").trim().toLowerCase();
        if (cs === "light") return "light";
        if (cs === "dark") return "dark";
      } catch {
      }
    }
    return null;
  }
  function isSpanHidden(sp, stopAt, win) {
    if (typeof sp.getClientRects === "function") {
      try {
        if (sp.getClientRects().length === 0) return true;
      } catch {
      }
    }
    if (typeof win?.getComputedStyle === "function") {
      let cur = sp;
      while (cur) {
        try {
          const cs = win.getComputedStyle(cur);
          if (cs?.display === "none" || cs?.visibility === "hidden") return true;
        } catch {
        }
        if (cur === stopAt) break;
        cur = cur.parentElement || null;
      }
    }
    return false;
  }
  function findPrimaryNav(doc) {
    if (!doc || typeof doc.querySelector !== "function") return null;
    const bannerNav = doc.querySelector('header[role="banner"] nav[role="navigation"]');
    if (bannerNav) return bannerNav;
    const profileLink = doc.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (profileLink && typeof profileLink.closest === "function") {
      return profileLink.closest('nav[role="navigation"]');
    }
    return null;
  }
  function detectNavCompact(nav, navEl, win) {
    if (!nav) return false;
    if (typeof nav.getBoundingClientRect === "function") {
      try {
        const rect = nav.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.width < NAV_COMPACT_MAX_WIDTH) {
          return true;
        }
      } catch {
      }
    }
    let sibling = null;
    if (typeof nav.querySelector === "function") {
      const profile = nav.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      if (profile && profile !== navEl) {
        sibling = profile;
      } else {
        const links = typeof nav.querySelectorAll === "function" ? nav.querySelectorAll("a") : [];
        for (const link of links) {
          if (link !== navEl) {
            sibling = link;
            break;
          }
        }
      }
    }
    if (!sibling) return false;
    const text = (sibling.textContent || "").trim();
    if (!text) return true;
    if (typeof sibling.querySelectorAll === "function") {
      const spans = Array.from(sibling.querySelectorAll("span")).filter(
        (sp) => (sp.textContent || "").trim().length > 0
      );
      if (spans.length > 0) {
        const anyVisible = spans.some((sp) => !isSpanHidden(sp, sibling, win));
        if (!anyVisible) return true;
      }
    }
    if (typeof sibling.getBoundingClientRect === "function") {
      try {
        const rect = sibling.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.width < 100) return true;
      } catch {
      }
    }
    return false;
  }
  function createShell(mods = [], opts = {}) {
    const modList = Array.isArray(mods) ? mods.filter(Boolean) : [];
    const doc = opts.doc || (typeof document !== "undefined" ? document : null);
    const win = opts.win || (typeof window !== "undefined" ? window : null);
    const store = opts.storage || storage;
    const routeBus = opts.router || router;
    let mounted = false;
    let destroyed = false;
    let isOpen = false;
    let activeTab = null;
    let navEl = null;
    let fabEl = null;
    let fabMarkEl = null;
    let scrollTopEl = null;
    let overlayEl = null;
    let headerMarkEl = null;
    let toastHostEl = null;
    let unsubRouter = null;
    let scrollRaf = 0;
    const modEntries = [];
    const entryById = /* @__PURE__ */ new Map();
    const pendingBanners = /* @__PURE__ */ new Map();
    const activeTimers = /* @__PURE__ */ new Set();
    const activeRafs = /* @__PURE__ */ new Set();
    function trackTimeout(fn, delay) {
      const id = setTimeout(() => {
        activeTimers.delete(id);
        if (!destroyed) fn();
      }, delay);
      activeTimers.add(id);
      return id;
    }
    function trackRaf(fn) {
      if (typeof win?.requestAnimationFrame === "function") {
        const id = win.requestAnimationFrame(() => {
          activeRafs.delete(id);
          if (!destroyed) fn();
        });
        activeRafs.add(id);
        return id;
      }
      return trackTimeout(fn, 0);
    }
    function loadInitialTab() {
      const saved = store.getJson(STORAGE_KEYS.UI_STATE, null);
      if (saved && typeof saved === "object" && typeof saved.activeTab === "string") {
        if (modList.some((m) => m.id === saved.activeTab)) {
          return saved.activeTab;
        }
      }
      return modList[0]?.id ?? null;
    }
    function persistActiveTab(tabId) {
      const prev = store.getJson(STORAGE_KEYS.UI_STATE, null);
      const base = prev && typeof prev === "object" && !Array.isArray(prev) ? prev : {};
      store.setJson(STORAGE_KEYS.UI_STATE, { ...base, activeTab: tabId });
    }
    function syncTheme() {
      if (!doc?.documentElement) return "dark";
      const bodyTheme = detectThemeFromRgb(getComputedBg(win, doc.body));
      const htmlTheme = bodyTheme || detectThemeFromRgb(getComputedBg(win, doc.documentElement));
      const schemeTheme = htmlTheme || detectThemeFromColorScheme(doc, win);
      const theme = schemeTheme || "dark";
      const root = doc.documentElement;
      if (root.dataset) {
        if (root.dataset.xtbTheme !== theme) root.dataset.xtbTheme = theme;
      } else if (typeof root.setAttribute === "function") {
        root.setAttribute("data-xtb-theme", theme);
      }
      return theme;
    }
    function syncNavCompact() {
      if (destroyed || !navEl) return;
      const connected = navEl.isConnected !== void 0 ? navEl.isConnected : Boolean(navEl.parentNode);
      if (!connected) return;
      const nav = navEl.parentNode || findPrimaryNav(doc);
      if (!nav) return;
      navEl.classList.toggle("xtb-nav--compact", detectNavCompact(nav, navEl, win));
    }
    function syncNavActive() {
      let anyActive = false;
      for (const entry of modEntries) {
        let enabled = false;
        try {
          enabled = Boolean(entry.mod.isEnabled?.());
        } catch {
          enabled = false;
        }
        if (enabled) anyActive = true;
        const str = enabled ? "true" : "false";
        entry.navItem?.setAttribute("data-enabled", str);
        entry.pane?.setAttribute("data-enabled", str);
        entry.switchCtrl?.setChecked(enabled);
      }
      const activeStr = anyActive ? "true" : "false";
      navEl?.setAttribute("data-active", activeStr);
      headerMarkEl?.classList.toggle("xtb-mark--on", anyActive);
      fabMarkEl?.classList.toggle("xtb-mark--on", anyActive);
      return anyActive;
    }
    function selectTab(tabId, persist = true) {
      if (!entryById.has(tabId)) return;
      activeTab = tabId;
      for (const entry of modEntries) {
        const selected = entry.mod.id === activeTab;
        entry.navItem?.setAttribute("aria-selected", selected ? "true" : "false");
        if (entry.pane) {
          entry.pane.hidden = !selected;
          if (selected) {
            entry.pane.removeAttribute?.("hidden");
          } else {
            entry.pane.setAttribute?.("hidden", "");
          }
        }
      }
      if (persist) persistActiveTab(tabId);
    }
    function buildNavEl() {
      const a = doc.createElement("a");
      a.className = "xtb-nav";
      a.setAttribute("role", "button");
      a.setAttribute("href", "#");
      a.setAttribute("data-active", "false");
      a.setAttribute("aria-expanded", isOpen ? "true" : "false");
      a.setAttribute("aria-haspopup", "dialog");
      a.setAttribute("aria-label", "Xtoolbox (Alt+X)");
      const inner = doc.createElement("div");
      inner.className = "xtb-nav__inner";
      const iconWrap = doc.createElement("span");
      iconWrap.className = "xtb-nav__icon";
      const mark = createBrandMark(false, doc);
      if (mark) iconWrap.appendChild(mark);
      const label = doc.createElement("span");
      label.className = "xtb-nav__label";
      label.textContent = "Xtoolbox";
      inner.appendChild(iconWrap);
      inner.appendChild(label);
      a.appendChild(inner);
      a.addEventListener("click", (e) => {
        e.preventDefault?.();
        if (isOpen) closeModal();
        else openModal();
      });
      a.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Spacebar") {
          e.preventDefault?.();
          if (isOpen) closeModal();
          else openModal();
        }
      });
      return a;
    }
    function buildFabEl() {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "xtb-fab xtb-ui";
      btn.setAttribute("aria-label", L("打开 Xtoolbox (Alt+X)", "Open Xtoolbox (Alt+X)"));
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      btn.setAttribute("aria-haspopup", "dialog");
      fabMarkEl = createBrandMark(false, doc);
      if (fabMarkEl) btn.appendChild(fabMarkEl);
      btn.addEventListener("click", () => {
        if (isOpen) closeModal();
        else openModal();
      });
      return btn;
    }
    function buildScrollTopEl() {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "xtb-scrolltop xtb-ui";
      btn.setAttribute("aria-label", L("回到顶部", "Back to top"));
      const icon = createSvgEl(ICONS.scrollTop, "", doc);
      if (icon) btn.appendChild(icon);
      btn.addEventListener("click", () => {
        try {
          win?.scrollTo?.({ top: 0, behavior: "smooth" });
        } catch {
          win?.scrollTo?.(0, 0);
        }
      });
      return btn;
    }
    function removeFab() {
      if (fabEl?.parentNode) fabEl.parentNode.removeChild(fabEl);
      doc?.documentElement?.removeAttribute?.("data-xtb-fab");
    }
    function ensureEntry() {
      if (!doc || destroyed) return;
      const nav = findPrimaryNav(doc);
      if (nav) {
        removeFab();
        if (!navEl) navEl = buildNavEl();
        const profileLink = typeof nav.querySelector === "function" ? nav.querySelector('a[data-testid="AppTabBar_Profile_Link"]') : null;
        let anchor = profileLink;
        while (anchor && anchor.parentNode && anchor.parentNode !== nav) {
          anchor = anchor.parentNode;
        }
        if (anchor && anchor.parentNode === nav) {
          if (navEl.parentNode !== nav || anchor.nextSibling !== navEl) {
            nav.insertBefore(navEl, anchor.nextSibling || null);
          }
        } else if (navEl.parentNode !== nav) {
          nav.appendChild(navEl);
        }
        const compact = detectNavCompact(nav, navEl, win);
        navEl.classList.toggle("xtb-nav--compact", compact);
        navEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
      } else {
        if (navEl?.parentNode) navEl.parentNode.removeChild(navEl);
        if (doc.body) {
          if (!fabEl) fabEl = buildFabEl();
          if (fabEl.parentNode !== doc.body) {
            doc.body.appendChild(fabEl);
          }
          fabEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
          doc.documentElement?.setAttribute?.("data-xtb-fab", "");
        }
      }
    }
    function ensureBodyNode(el) {
      if (el && doc?.body && el.parentNode !== doc.body) {
        doc.body.appendChild(el);
      }
    }
    function buildModalDom() {
      const overlay = doc.createElement("div");
      overlay.className = "xtb-overlay xtb-ui";
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      const modal = doc.createElement("section");
      modal.className = "xtb-modal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "xtb-title");
      const header = doc.createElement("header");
      header.className = "xtb-modal__header";
      const brand = doc.createElement("div");
      brand.className = "xtb-brand";
      headerMarkEl = createBrandMark(false, doc);
      if (headerMarkEl) brand.appendChild(headerMarkEl);
      const brandName = doc.createElement("span");
      brandName.className = "xtb-brand__name";
      brandName.id = "xtb-title";
      brandName.textContent = "Xtoolbox";
      brand.appendChild(brandName);
      const kbdWrap = doc.createElement("span");
      kbdWrap.className = "xtb-kbd";
      const kbdAlt = doc.createElement("kbd");
      kbdAlt.textContent = "Alt";
      const kbdX = doc.createElement("kbd");
      kbdX.textContent = "X";
      kbdWrap.appendChild(kbdAlt);
      kbdWrap.appendChild(kbdX);
      const closeBtn = doc.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "xtb-iconbtn";
      closeBtn.setAttribute("aria-label", L("关闭", "Close"));
      const closeIcon = createSvgEl(ICONS.close, "", doc);
      if (closeIcon) closeBtn.appendChild(closeIcon);
      closeBtn.addEventListener("click", () => closeModal());
      header.appendChild(brand);
      header.appendChild(kbdWrap);
      header.appendChild(closeBtn);
      const body = doc.createElement("div");
      body.className = "xtb-modal__body";
      const sidenav = doc.createElement("nav");
      sidenav.className = "xtb-sidenav";
      sidenav.setAttribute("role", "tablist");
      sidenav.setAttribute("aria-orientation", "vertical");
      body.appendChild(sidenav);
      for (const mod of modList) {
        let enabled = false;
        try {
          enabled = Boolean(mod.isEnabled?.());
        } catch {
          enabled = false;
        }
        const navItem = doc.createElement("div");
        navItem.className = "xtb-sidenav__item";
        navItem.setAttribute("role", "tab");
        navItem.setAttribute("tabindex", "0");
        navItem.setAttribute("data-tab", mod.id);
        navItem.setAttribute("aria-selected", "false");
        navItem.setAttribute("data-enabled", enabled ? "true" : "false");
        const iconEl = createSvgEl(mod.icon || mod.id, "xtb-sidenav__icon", doc);
        if (iconEl) navItem.appendChild(iconEl);
        const labelEl = doc.createElement("span");
        labelEl.className = "xtb-sidenav__label";
        labelEl.textContent = mod.name || mod.id;
        navItem.appendChild(labelEl);
        const switchCtrl = buildSwitch({
          checked: enabled,
          small: true,
          ariaLabel: L(`启用${mod.name || mod.id}`, `Enable ${mod.name || mod.id}`),
          doc,
          onChange: (checked) => {
            try {
              mod.setEnabled?.(Boolean(checked));
            } finally {
              syncNavActive();
              syncNavCompact();
              trackRaf(() => {
                syncNavCompact();
              });
            }
          }
        });
        navItem.appendChild(switchCtrl.el);
        navItem.addEventListener("click", (e) => {
          if (e.target && typeof e.target.closest === "function" && e.target.closest(".xtb-switch")) {
            return;
          }
          selectTab(mod.id);
        });
        navItem.addEventListener("keydown", (e) => {
          if (e.target && typeof e.target.closest === "function" && e.target.closest(".xtb-switch")) {
            return;
          }
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault?.();
            selectTab(mod.id);
          }
        });
        sidenav.appendChild(navItem);
        const pane = doc.createElement("div");
        pane.className = "xtb-pane";
        pane.setAttribute("role", "tabpanel");
        pane.setAttribute("data-pane", mod.id);
        pane.setAttribute("data-enabled", enabled ? "true" : "false");
        pane.hidden = true;
        pane.setAttribute("hidden", "");
        const paneHead = doc.createElement("div");
        paneHead.className = "xtb-pane__head";
        const titles = doc.createElement("div");
        titles.className = "xtb-pane__titles";
        const h2 = doc.createElement("h2");
        h2.className = "xtb-pane__title";
        h2.textContent = mod.name || mod.id;
        titles.appendChild(h2);
        if (mod.desc) {
          const desc = doc.createElement("p");
          desc.className = "xtb-pane__desc";
          desc.textContent = mod.desc;
          titles.appendChild(desc);
        }
        paneHead.appendChild(titles);
        pane.appendChild(paneHead);
        try {
          mod.buildPane?.(pane);
        } catch {
        }
        body.appendChild(pane);
        const entry = {
          mod,
          navItem,
          switchCtrl,
          pane,
          paneHead,
          banners: /* @__PURE__ */ new Map()
        };
        modEntries.push(entry);
        entryById.set(mod.id, entry);
      }
      modal.appendChild(header);
      modal.appendChild(body);
      overlay.appendChild(modal);
      return overlay;
    }
    function renderBannerOnEntry(entry, spec) {
      const id = spec.id ? String(spec.id) : "default";
      const existing = entry.banners.get(id);
      if (existing?.parentNode) {
        existing.parentNode.removeChild(existing);
      }
      entry.banners.delete(id);
      const banner = doc.createElement("div");
      banner.className = spec.tone === "warn" ? "xtb-banner xtb-banner--warn" : "xtb-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("data-banner-id", id);
      const textEl = doc.createElement("div");
      textEl.className = "xtb-banner__text";
      textEl.textContent = String(spec.text ?? "");
      banner.appendChild(textEl);
      if (spec.ghostLabel || spec.primaryLabel) {
        const actions = doc.createElement("div");
        actions.className = "xtb-banner__actions";
        if (spec.ghostLabel) {
          const ghostBtn = doc.createElement("button");
          ghostBtn.type = "button";
          ghostBtn.className = "xtb-btn xtb-btn--ghost xtb-btn--sm";
          ghostBtn.textContent = String(spec.ghostLabel);
          ghostBtn.addEventListener("click", () => {
            spec.onGhost?.();
          });
          actions.appendChild(ghostBtn);
        }
        if (spec.primaryLabel) {
          const primaryBtn = doc.createElement("button");
          primaryBtn.type = "button";
          primaryBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
          primaryBtn.textContent = String(spec.primaryLabel);
          primaryBtn.addEventListener("click", () => {
            spec.onPrimary?.();
          });
          actions.appendChild(primaryBtn);
        }
        banner.appendChild(actions);
      }
      let insertRef = entry.paneHead.nextSibling || null;
      while (insertRef && insertRef.classList?.contains("xtb-banner")) {
        insertRef = insertRef.nextSibling || null;
      }
      entry.pane.insertBefore(banner, insertRef);
      entry.banners.set(id, banner);
      return banner;
    }
    function showBanner(modId, spec = {}) {
      if (destroyed || !modId || !spec) return null;
      const entry = entryById.get(modId);
      if (!entry) {
        const id = spec.id ? String(spec.id) : "default";
        if (!pendingBanners.has(modId)) pendingBanners.set(modId, /* @__PURE__ */ new Map());
        pendingBanners.get(modId).set(id, { ...spec, id });
        return null;
      }
      return renderBannerOnEntry(entry, spec);
    }
    function clearBanner(modId, id) {
      if (!modId) return;
      if (pendingBanners.has(modId)) {
        if (id === void 0) pendingBanners.delete(modId);
        else pendingBanners.get(modId).delete(String(id));
      }
      const entry = entryById.get(modId);
      if (!entry) return;
      if (id === void 0) {
        for (const el2 of entry.banners.values()) {
          if (el2.parentNode) el2.parentNode.removeChild(el2);
        }
        entry.banners.clear();
        return;
      }
      const key = String(id);
      const el = entry.banners.get(key);
      if (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
        entry.banners.delete(key);
      }
    }
    function showToast(msg, tone = "info") {
      if (destroyed || !doc?.body) return null;
      if (!toastHostEl) {
        toastHostEl = doc.createElement("div");
        toastHostEl.className = "xtb-toast-host xtb-ui";
        toastHostEl.setAttribute("aria-live", "polite");
      }
      ensureBodyNode(toastHostEl);
      const toast = doc.createElement("div");
      let cls = "xtb-toast";
      if (tone === "ok") cls += " xtb-toast--ok";
      else if (tone === "warn") cls += " xtb-toast--warn";
      else if (tone === "err") cls += " xtb-toast--err";
      toast.className = cls;
      toast.textContent = String(msg ?? "");
      toastHostEl.appendChild(toast);
      trackRaf(() => {
        toast.classList.add("is-in");
      });
      trackTimeout(() => {
        toast.classList.remove("is-in");
        trackTimeout(() => {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, TOAST_EXIT_MS);
      }, TOAST_DURATION_MS);
      return toast;
    }
    function openModal(tabId) {
      if (destroyed) return;
      if (!mounted) mount();
      if (!overlayEl) return;
      syncTheme();
      ensureBodyNode(overlayEl);
      syncNavActive();
      if (tabId && entryById.has(tabId)) {
        selectTab(tabId);
      } else if (!activeTab && modEntries.length > 0) {
        selectTab(modEntries[0].mod.id, false);
      }
      if (isOpen) return;
      isOpen = true;
      overlayEl.classList.add("is-open");
      navEl?.setAttribute("aria-expanded", "true");
      fabEl?.setAttribute("aria-expanded", "true");
      for (const entry of modEntries) {
        try {
          entry.mod.onMenuToggle?.(true);
        } catch {
        }
      }
    }
    function closeModal() {
      if (!isOpen) return;
      isOpen = false;
      overlayEl?.classList.remove("is-open");
      navEl?.setAttribute("aria-expanded", "false");
      fabEl?.setAttribute("aria-expanded", "false");
      for (const entry of modEntries) {
        try {
          entry.mod.onMenuToggle?.(false);
        } catch {
        }
      }
    }
    function updateScrollTop() {
      scrollRaf = 0;
      if (!scrollTopEl || destroyed) return;
      const y = win?.scrollY ?? win?.pageYOffset ?? doc?.documentElement?.scrollTop ?? 0;
      scrollTopEl.classList.toggle("is-visible", y > SCROLL_TOP_THRESHOLD);
    }
    function onScroll() {
      if (scrollRaf || destroyed) return;
      if (typeof win?.requestAnimationFrame === "function") {
        scrollRaf = win.requestAnimationFrame(updateScrollTop);
      } else {
        updateScrollTop();
      }
    }
    function onKeyDown(e) {
      if (destroyed || !e) return;
      if (e.key === "Escape" && isOpen) {
        e.preventDefault?.();
        e.stopImmediatePropagation?.();
        e.stopPropagation?.();
        closeModal();
        return;
      }
      const isAltX = Boolean(
        e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "x" || e.key === "X" || e.code === "KeyX")
      );
      if (!isAltX) return;
      if (isEditableTarget(e.target)) return;
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
      e.stopPropagation?.();
      if (isOpen) closeModal();
      else openModal();
    }
    function mount() {
      if (destroyed || !doc) return;
      if (mounted) {
        syncTheme();
        ensureEntry();
        ensureBodyNode(overlayEl);
        ensureBodyNode(scrollTopEl);
        syncNavActive();
        return;
      }
      mounted = true;
      injectStyle(STYLE_ID, tokens_css_default, doc);
      syncTheme();
      overlayEl = buildModalDom();
      ensureBodyNode(overlayEl);
      const initialTab = loadInitialTab();
      if (initialTab) selectTab(initialTab, false);
      for (const [modId, bannerMap] of pendingBanners) {
        const entry = entryById.get(modId);
        if (!entry) continue;
        for (const spec of bannerMap.values()) {
          renderBannerOnEntry(entry, spec);
        }
      }
      pendingBanners.clear();
      scrollTopEl = buildScrollTopEl();
      ensureBodyNode(scrollTopEl);
      updateScrollTop();
      ensureEntry();
      syncNavActive();
      doc.addEventListener?.("keydown", onKeyDown, true);
      win?.addEventListener?.("scroll", onScroll, { passive: true });
      unsubRouter = routeBus?.onChange?.(() => {
        if (destroyed) return;
        syncTheme();
        ensureEntry();
        syncNavActive();
      }) || null;
    }
    function tick() {
      if (!mounted || destroyed) return;
      syncTheme();
      ensureEntry();
      ensureBodyNode(overlayEl);
      ensureBodyNode(scrollTopEl);
      syncNavActive();
    }
    function destroy() {
      if (destroyed) return;
      if (isOpen) closeModal();
      destroyed = true;
      mounted = false;
      try {
        unsubRouter?.();
      } catch {
      }
      unsubRouter = null;
      doc?.removeEventListener?.("keydown", onKeyDown, true);
      win?.removeEventListener?.("scroll", onScroll);
      if (scrollRaf && typeof win?.cancelAnimationFrame === "function") {
        try {
          win.cancelAnimationFrame(scrollRaf);
        } catch {
        }
      }
      scrollRaf = 0;
      for (const id of activeTimers) clearTimeout(id);
      activeTimers.clear();
      if (typeof win?.cancelAnimationFrame === "function") {
        for (const id of activeRafs) {
          try {
            win.cancelAnimationFrame(id);
          } catch {
          }
        }
      }
      activeRafs.clear();
      removeFab();
      if (navEl?.parentNode) navEl.parentNode.removeChild(navEl);
      if (scrollTopEl?.parentNode) scrollTopEl.parentNode.removeChild(scrollTopEl);
      if (overlayEl?.parentNode) overlayEl.parentNode.removeChild(overlayEl);
      if (toastHostEl?.parentNode) toastHostEl.parentNode.removeChild(toastHostEl);
      navEl = null;
      fabEl = null;
      fabMarkEl = null;
      scrollTopEl = null;
      overlayEl = null;
      headerMarkEl = null;
      toastHostEl = null;
      modEntries.length = 0;
      entryById.clear();
      pendingBanners.clear();
    }
    const host = {
      showToast,
      showBanner,
      clearBanner,
      syncNavActive,
      openModal,
      closeModal
    };
    return {
      host,
      mount,
      tick,
      openModal,
      closeModal,
      syncNavActive,
      destroy
    };
  }

  // src/modules/minimal/index.js
  var STYLE_ID2 = "xtb-minimal-styles";
  var FIXED_NAV_Z = 500;
  var SEARCH_NARROW = 92;
  var SEARCH_WIDE = 370;
  var RIGHT_SIDEBAR_RESERVE = 374;
  var ALLOWED_WIDTHS = [600, 800, 1e3];
  var DEFAULT_SETTINGS = Object.freeze({
    hideRightSidebar: true,
    iconOnlyNav: true,
    timelineWidth: 600,
    hidePromotedPosts: true,
    hideTopicsSuggestions: true,
    hideCalls: true,
    hideCreatorStudio: true,
    hidePremium: true,
    hideViewCount: true,
    hideGrok: true,
    compactSettings: true,
    chatNative: true
  });
  var HTML_STATE_CLASSES = [
    "xtb-app-page",
    "xtb-settings-page",
    "xtb-grok-page",
    "xtb-chat-page",
    "xtb-search-page",
    "xtb-userlist-page",
    "xtb-sb-collapsed"
  ];
  var TAG_ROW = "xtb-settings-row";
  var TAG_LIST = "xtb-settings-list";
  var TAG_DETAIL = "xtb-settings-detail";
  var NAV_HIDE_ATTR = "data-xtb-nav-hide";
  var RE_SETTINGS = /^\/settings(?:\/|$)/;
  var RE_GROK = /^\/i\/grok(?:\/|$)/;
  var RE_CHAT_PATH = /^\/(?:messages|i\/chat)(?:\/|$)/;
  var RE_SEARCH = /^\/search(?:\/|$)/;
  var RE_USER_LIST = /^\/(?:i\/connect_people(?:\/|$)|[^/]+\/(?:followers|following|verified_followers)(?:\/|$)|i\/lists\/\d+\/members(?:\/|$))/;
  var AD_LABELS = /* @__PURE__ */ new Set([
    "广告",
    "廣告",
    "推广",
    "推廣",
    "广告推广",
    "Ad",
    "Promoted",
    "Sponsored",
    "広告",
    "プロモーション",
    "광고"
  ]);
  var AD_PHRASE_RE = /^(来自\s+\S+\s*的?(?:广告|推广)|來自\s+\S+\s*的?(?:廣告|推廣)|(?:Ad|Promoted|Sponsored)\s+(?:by|from|·)\s+\S+|From\s+\S+\s+·?\s*(?:Ad|Promoted|Sponsored))/i;
  var TOPIC_HEADING_RE = /^(推荐关注|推薦關注|Who to follow|Topics to follow|相关话题|你可能喜欢)$/i;
  var NAV_RULES = {
    hideCalls: { tag: "calls", label: /呼叫|通话|通話|\bcalls?\b/i, href: /^\/i\/calls?/i },
    hideCreatorStudio: { tag: "creator", label: /创作者|創作者|creator/i, href: /^\/i\/(jf\/)?creators?/i },
    hidePremium: { tag: "premium", label: /premium/i, href: /premium_sign_up|^\/i\/premium|^\/premium/i }
  };
  function normalizeTimelineWidth(v) {
    const n = Number(v);
    if (ALLOWED_WIDTHS.includes(n)) return n;
    if (!Number.isFinite(n) || n <= 600) return 600;
    if (n <= 800) return 800;
    return 1e3;
  }
  function loadMinimalSettings(raw) {
    const result = { ...DEFAULT_SETTINGS };
    let parsed = null;
    if (typeof raw === "string") {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      parsed = raw;
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (!Object.prototype.hasOwnProperty.call(parsed, key)) continue;
        if (key === "timelineWidth") {
          result.timelineWidth = normalizeTimelineWidth(parsed.timelineWidth);
        } else if (typeof parsed[key] === "boolean") {
          result[key] = parsed[key];
        }
      }
    }
    result.timelineWidth = normalizeTimelineWidth(result.timelineWidth);
    return result;
  }
  function resolveMinimalEnabled(st = storage) {
    return st.get(STORAGE_KEYS.MINIMAL_ENABLED, null) === "1";
  }
  function classifyRoute(pathname, search = "") {
    const path = typeof pathname === "string" ? pathname : "";
    const qs = typeof search === "string" ? search : "";
    const isSettings = RE_SETTINGS.test(path);
    const isGrok = RE_GROK.test(path);
    const isChatPath = RE_CHAT_PATH.test(path);
    const isSearch = RE_SEARCH.test(path);
    let isSearchUsers = false;
    if (isSearch && qs) {
      try {
        const params = new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : qs);
        isSearchUsers = (params.get("f") || "").toLowerCase() === "user";
      } catch {
        isSearchUsers = /(?:^\?|&)f=user(?:&|$)/i.test(qs);
      }
    }
    const isUserList = RE_USER_LIST.test(path) || isSearchUsers;
    return { isSettings, isGrok, isChatPath, isSearch, isUserList };
  }
  function buildMinimalCss(settings) {
    const s = loadMinimalSettings(settings);
    const css = [];
    const tw = normalizeTimelineWidth(s.timelineWidth);
    const gw = 900;
    const lw = 320;
    const dw = 640;
    const LEFT_COL = 'div:has(> div > div > div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
    const LEFT_STICKY = 'div:has(> div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
    const TOP_ASIDE = 'aside:not(main *):not([data-testid="sidebarColumn"] *):not(#layers *):not([role="dialog"] *)';
    const SB = '[data-testid="sidebarColumn"]:not(#layers *)';
    const NAV_SCOPE = 'nav:not(main nav):not([role="dialog"] *):not(.xtb-settings-list *)';
    const leftReserve = s.iconOnlyNav ? 190 : 310;
    const mainWidthExpr = s.hideRightSidebar ? `min(${tw}px, calc(100vw - ${leftReserve}px))` : `min(${tw}px, calc(100vw - ${leftReserve + RIGHT_SIDEBAR_RESERVE}px))`;
    const classicMainWithSidebarExpr = `min(calc(${tw}px + ${RIGHT_SIDEBAR_RESERVE}px), calc(100vw - ${leftReserve}px))`;
    if (s.iconOnlyNav) {
      css.push(`
      @media (min-width: 700px) {
        html:not(.xtb-chat-page) ${LEFT_STICKY} {
          position: fixed !important;
          left: 16px !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${FIXED_NAV_Z} !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY}::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_COL} {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div:first-child {
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div:first-child a[href="/home"] {
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a,
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button {
          width: 48px !important; min-width: 48px !important; max-width: 48px !important;
          height: 48px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a > span,
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button > span {
          justify-content: center !important; width: 48px !important; padding: 0 !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a > span > span:nth-child(2),
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button > span > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          width: 50px !important; min-width: 50px !important; max-width: 50px !important;
          height: 50px !important; min-height: 50px !important; padding: 0 !important; border-radius: 50% !important;
          background: transparent !important; background-color: transparent !important;
          border: 0 !important; box-shadow: none !important;
          color: #e7e9ea !important;
          display: grid !important; place-items: center !important;
          margin: 8px auto 0 !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post:hover,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(231, 233, 234, 0.1) !important;
        }
        html[data-xtb-theme="light"]:not(.xtb-chat-page) #sidebar-compose-post,
        html[data-xtb-theme="light"]:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          color: #0f1419 !important;
        }
        html[data-xtb-theme="light"]:not(.xtb-chat-page) #sidebar-compose-post:hover,
        html[data-xtb-theme="light"]:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(15, 20, 25, 0.1) !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] svg {
          color: currentColor !important; fill: currentColor !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post > span:first-child {
          display: flex !important;
          opacity: 1 !important;
          align-items: center !important;
          justify-content: center !important;
          width: 24px !important;
          height: 24px !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post > span:nth-child(2),
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] > div > span,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg)) > div {
          display: none !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post:not(:has(svg))::before,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg))::before {
          content: ''; display: block; width: 22px; height: 22px; background-color: currentColor;
          -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
          mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} button:has(img) {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} button:has(img) > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div {
          width: 0 !important; min-width: 0 !important;
          margin: 0 !important; padding: 0 !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div {
          position: fixed !important;
          left: 16px !important; right: auto !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${FIXED_NAV_Z} !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div > div {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          padding-left: 0 !important; padding-right: 0 !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div > div > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > a,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > button {
          width: auto !important;
          align-items: center !important;
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > a > div > div:nth-child(2),
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > button > div > div:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav {
          display: flex !important;
          width: 48px !important; min-width: 48px !important; max-width: 48px !important;
          height: 48px !important; padding: 0 !important;
          align-items: center !important; justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav__inner,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav .xtb-nav__inner {
          padding: 10px !important;
          gap: 0 !important;
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav__label,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav .xtb-nav__label {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] div:has(> [data-testid="SideNav_NewTweet_Button"]) {
          width: auto !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; align-items: center !important;
          border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] > div:nth-child(n+2) {
          display: none !important;
        }
        html.xtb-app-page div:has(> main) {
          margin-left: 96px !important;
          width: calc(100% - 96px) !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtb-app-page main {
          margin: 0 !important;
          width: 100% !important;
          max-width: none !important;
          flex: 1 1 auto !important;
        }
      }
      @media (min-width: 700px) and (max-width: 1019px) {
        html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) > div {
          width: 100% !important;
          justify-content: center !important;
        }
        html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main {
          width: min(${tw}px, calc(100vw - 190px)) !important;
          max-width: min(${tw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
        html.xtb-grok-page:not(.xtb-app-page) main {
          width: min(${gw}px, calc(100vw - 190px)) !important;
          max-width: min(${gw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
      }
    `);
    } else {
      css.push(`
      @media (min-width: 1020px) {
        html:not(.xtb-chat-page) header[role="banner"] {
          flex: 0 0 auto !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div {
          margin-left: 0 !important;
        }
        html:not(.xtb-app-page):not(.xtb-chat-page) div:has(> header[role="banner"]):has(> main) {
          justify-content: center !important;
        }
        html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) header[role="banner"] + main {
          margin: 0 !important;
        }
        html.xtb-app-page div:has(> main) {
          width: 100% !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtb-app-page main {
          margin: 0 !important;
          width: 100% !important;
          max-width: none !important;
          flex: 1 1 auto !important;
        }
      }
    `);
    }
    css.push(`
    @media (min-width: 1020px) {
      html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) {
        max-width: none !important;
        width: 100% !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) > div {
        width: 100% !important;
        justify-content: center !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main {
        width: ${mainWidthExpr} !important;
        max-width: ${mainWidthExpr} !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      ${!s.hideRightSidebar ? `
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) ${SB} {
        margin-left: 24px !important;
        margin-right: 0 !important;
      }
      ` : `
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page):not(.xtb-search-page) main [data-testid="primaryColumn"] {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      `}
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main [data-testid="primaryColumn"] > div > div:has(section) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtb-grok-page:not(.xtb-app-page) main {
        width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        max-width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div > div:has(> [data-testid="primaryColumn"]),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(> ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul) > div:has(ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul) > div:has(ul) > div:has(ul) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main section,
      html:not(.xtb-app-page):not(.xtb-chat-page) main header,
      html:not(.xtb-app-page):not(.xtb-chat-page) main ul,
      html:not(.xtb-app-page):not(.xtb-chat-page) main li,
      html:not(.xtb-app-page):not(.xtb-chat-page) main article {
        max-width: 100% !important;
      }
    }
  `);
    if (s.hideRightSidebar) {
      const HIDE_SB_PREFIX = "html:not(.xtb-app-page):not(.xtb-chat-page):not(.xtb-search-page)";
      css.push(`
      @media (min-width: 1020px) {
        ${HIDE_SB_PREFIX} div:has(> main) {
          display: flex !important;
          justify-content: center !important;
          width: 100% !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} section,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} nav,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div > div:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])),
        ${HIDE_SB_PREFIX} ${SB}:not(:has(form[role="search"])),
        ${HIDE_SB_PREFIX} ${SB} section:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])),
        ${HIDE_SB_PREFIX} ${SB} aside,
        ${HIDE_SB_PREFIX} ${SB} nav,
        ${HIDE_SB_PREFIX} ${SB} :is(div, section, aside, nav):has(form[role="search"]):not(form[role="search"]):not(form[role="search"] *) > *:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])):not(form[role="search"]):not([role="listbox"]):not([data-testid^="typeahead"]) {
          display: none !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE},
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"]) {
          display: block !important;
          position: fixed !important;
          right: 20px !important; left: auto !important; top: 9px !important;
          width: ${SEARCH_NARROW}px !important; min-width: 0 !important; max-width: calc(100vw - 40px) !important;
          height: 40px !important; min-height: 40px !important;
          margin: 0 !important; padding: 0 !important;
          overflow: visible !important; pointer-events: none !important; z-index: ${FIXED_NAV_Z} !important;
          background: transparent !important; border: none !important; box-shadow: none !important;
          transition: width 0.22s cubic-bezier(.2, .8, .2, 1) 0.12s !important;
        }
        html:has([role="dialog"][aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open) ${TOP_ASIDE},
        html:has([role="dialog"][aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open) ${SB},
        html:has([role="dialog"]:not(.xtb-modal) a[href^="/settings"]) ${TOP_ASIDE} {
          opacity: 0 !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE}:focus-within,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE}:has(form[role="search"] input:not(:placeholder-shown)),
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"]):focus-within,
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"] input:not(:placeholder-shown)) {
          width: min(${SEARCH_WIDE}px, calc(100vw - 40px)) !important;
          max-width: calc(100vw - 40px) !important;
          transition-delay: 0s !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div > div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"],
        ${HIDE_SB_PREFIX} ${SB} div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] {
          display: block !important;
          width: 100% !important; min-width: 0 !important; max-width: 100% !important;
          height: auto !important; min-height: 38px !important;
          margin: 0 !important; padding: 0 !important;
          position: relative !important; top: auto !important; bottom: auto !important; left: auto !important; right: auto !important;
          transform: none !important; box-sizing: border-box !important;
          visibility: visible !important; opacity: 1 !important; pointer-events: auto !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"] *,
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] * {
          min-width: 0 !important; max-width: 100% !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"],
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] { height: 38px !important; }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"] input,
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] input { font-size: 13px !important; }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} [role="listbox"],
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} [data-testid^="typeahead"],
        ${HIDE_SB_PREFIX} ${SB} [role="listbox"],
        ${HIDE_SB_PREFIX} ${SB} [data-testid^="typeahead"] {
          pointer-events: auto !important;
          max-width: calc(100vw - 40px) !important;
        }
      }
    `);
    }
    if (s.compactSettings) {
      css.push(`
      @media (min-width: 900px) {
        html.xtb-settings-page .${TAG_ROW} {
          justify-content: center !important;
          gap: 0 !important;
          column-gap: 0 !important;
        }
        html.xtb-settings-page .${TAG_LIST} {
          flex: 0 0 ${lw}px !important;
          width: ${lw}px !important;
          min-width: ${lw}px !important;
          max-width: ${lw}px !important;
          margin: 0 !important;
          border-right: 1px solid var(--xtb-line, rgba(113, 118, 123, .35)) !important;
        }
        html.xtb-settings-page .${TAG_LIST} > div,
        html.xtb-settings-page .${TAG_LIST} section {
          max-width: 100% !important;
        }
        html.xtb-settings-page .${TAG_DETAIL} {
          flex: 0 1 ${dw}px !important;
          width: ${dw}px !important;
          min-width: 0 !important;
          max-width: ${dw}px !important;
          margin: 0 !important;
        }
        html.xtb-settings-page .${TAG_ROW} > * { min-width: 240px !important; }
        html.xtb-settings-page .${TAG_ROW} > .${TAG_DETAIL} { min-width: 0 !important; }
      }
    `);
    }
    css.push(`
    article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"]) {
      max-width: 100% !important;
      width: 100% !important;
      justify-content: space-between !important;
    }
    article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"]) > div {
      max-width: none !important;
    }
  `);
    if (s.hideTopicsSuggestions) {
      css.push(`
      html:not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="TopicsModule"] {
        display: none !important;
      }
      html:not(.xtb-chat-page):not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="sidebarColumn"]:not(#layers *) article:has([data-testid="UserCell"]),
      html:not(.xtb-chat-page):not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="primaryColumn"]:not(#layers *) article:has([data-testid="UserCell"]):not(:has([data-testid="tweetText"])):not(:has(time)) {
        display: none !important;
      }
    `);
    }
    if (s.hideViewCount) {
      css.push(`
      article [role="group"]:not(:has([role="dialog"], [aria-modal="true"])) > div:has(a[href*="/analytics"]),
      article [role="group"] a[href*="/analytics"] {
        display: none !important;
      }
    `);
    }
    if (s.hideGrok) {
      css.push(`
      html:not(.xtb-grok-page) a[href="/i/grok"],
      html:not(.xtb-grok-page) [data-testid="GrokDrawer"],
      html:not(.xtb-grok-page) [aria-label="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *),
      html:not(.xtb-grok-page) button[aria-label*="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *):not([aria-label*="Follow" i]):not([aria-label*="关注"]):not([aria-label*="追蹤"]) {
        display: none !important;
      }
    `);
    }
    if (s.hidePremium) {
      css.push(`
      ${NAV_SCOPE} a:not(.xtb-nav)[href*="premium_sign_up"],
      ${NAV_SCOPE} a:not(.xtb-nav)[href^="/i/premium"],
      ${NAV_SCOPE} a:not(.xtb-nav)[href^="/premium"] {
        display: none !important;
      }
    `);
    }
    if (s.hideCalls) {
      css.push(`${NAV_SCOPE} a:not(.xtb-nav)[href^="/i/call"] { display: none !important; }`);
    }
    if (s.hideCreatorStudio) {
      css.push(`${NAV_SCOPE} a:not(.xtb-nav)[href*="/creators"] { display: none !important; }`);
    }
    css.push(`[${NAV_HIDE_ATTR}]:not(.xtb-nav) { display: none !important; }`);
    return css.join("\n");
  }
  function createMinimalModule() {
    let enabled = resolveMinimalEnabled(storage);
    let settings = loadMinimalSettings(storage.get(STORAGE_KEYS.MINIMAL_SETTINGS, null));
    let lastTagged = null;
    let observer = null;
    let unsubRouter = null;
    let scheduledRaf = 0;
    let resizeRaf = 0;
    let settingsModalRaf = 0;
    let ownPaneNodes = [];
    const promotedSigCache = /* @__PURE__ */ new WeakMap();
    function saveSettings() {
      storage.setJson(STORAGE_KEYS.MINIMAL_SETTINGS, settings);
    }
    function applyCSS() {
      injectStyle(STYLE_ID2, enabled ? buildMinimalCss(settings) : "");
    }
    function stripTagClasses(el) {
      if (!el || !el.classList) return;
      el.classList.remove(TAG_ROW, TAG_LIST, TAG_DETAIL);
    }
    function clearSettingsTags() {
      if (typeof document === "undefined") return;
      const list = document.querySelectorAll(`.${TAG_ROW}, .${TAG_LIST}, .${TAG_DETAIL}`);
      for (let i = 0; i < list.length; i++) stripTagClasses(list[i]);
      if (lastTagged) {
        stripTagClasses(lastTagged.row);
        stripTagClasses(lastTagged.list);
        stripTagClasses(lastTagged.detail);
        lastTagged = null;
      }
    }
    function findVisibleSettingsAnchor(main) {
      const links = main.querySelectorAll('a[href^="/settings"]');
      const n = Math.min(links.length, 40);
      for (let i = 0; i < n; i++) {
        const a = links[i];
        if (!a.isConnected) continue;
        const r = a.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) return a;
      }
      return null;
    }
    function findSettingsRow(main, anchor) {
      const mainRect = main.getBoundingClientRect();
      const mainW = mainRect.width || window.innerWidth;
      let row = anchor.parentElement;
      for (let depth = 0; row && row !== main && depth < 16; depth++, row = row.parentElement) {
        const kids = row.children;
        if (kids.length < 2 || kids.length > 4) continue;
        const cs = window.getComputedStyle(row);
        if (cs.display !== "flex" || cs.flexDirection !== "row") continue;
        const rr = row.getBoundingClientRect();
        if (rr.width < 720 || rr.height < 240) continue;
        if (rr.width < mainW * 0.55) continue;
        let first = null;
        let second = null;
        for (let i = 0; i < kids.length; i++) {
          const rk = kids[i].getBoundingClientRect();
          if (rk.width < 200 || rk.height < 120) continue;
          if (!first) first = kids[i];
          else {
            second = kids[i];
            break;
          }
        }
        if (!first || !second) continue;
        let list = null;
        let detail = null;
        if (first.contains(anchor)) {
          list = first;
          detail = second;
        } else if (second.contains(anchor)) {
          list = second;
          detail = first;
        } else continue;
        if (list.querySelectorAll('a[href^="/settings"]').length < 3) continue;
        if (Math.abs(first.getBoundingClientRect().top - second.getBoundingClientRect().top) > 160) continue;
        return { row, list, detail };
      }
      return null;
    }
    function applySettingsTags(found) {
      if (found.row.classList.contains(TAG_ROW) && found.list.classList.contains(TAG_LIST) && found.detail.classList.contains(TAG_DETAIL)) {
        lastTagged = found;
        return;
      }
      clearSettingsTags();
      found.row.classList.add(TAG_ROW);
      found.list.classList.add(TAG_LIST);
      found.detail.classList.add(TAG_DETAIL);
      lastTagged = found;
    }
    function tagSettingsLayout() {
      if (typeof document === "undefined" || typeof window === "undefined") return;
      const root = document.documentElement;
      const active = enabled && settings.compactSettings && window.innerWidth >= 900 && root && root.classList.contains("xtb-settings-page");
      if (!active) {
        clearSettingsTags();
        return;
      }
      const main = document.querySelector('main, main[role="main"]');
      if (!main) return;
      if (lastTagged && lastTagged.row && lastTagged.row.isConnected && lastTagged.list && lastTagged.list.isConnected && lastTagged.detail && lastTagged.detail.isConnected && lastTagged.row.classList.contains(TAG_ROW) && lastTagged.list.classList.contains(TAG_LIST) && lastTagged.detail.classList.contains(TAG_DETAIL)) {
        const rr = lastTagged.row.getBoundingClientRect();
        if (rr.width >= 720 && rr.height >= 200 && lastTagged.list.querySelector('a[href^="/settings"]')) {
          return;
        }
      }
      if (lastTagged && lastTagged.row && lastTagged.row.isConnected && lastTagged.row.classList.contains(TAG_ROW)) {
        const row = lastTagged.row;
        const rr = row.getBoundingClientRect();
        if (rr.width >= 720) {
          const kids = row.children;
          if (kids.length >= 2) {
            let listEl = null;
            let detailEl = null;
            for (let i = 0; i < kids.length; i++) {
              const k = kids[i];
              const rk = k.getBoundingClientRect();
              if (rk.width <= 0 && rk.height <= 0) continue;
              if (k.querySelector('a[href^="/settings"]')) listEl = listEl || k;
              else detailEl = detailEl || k;
            }
            if (listEl && detailEl && listEl !== detailEl) {
              for (let i = 0; i < kids.length; i++) {
                kids[i].classList.remove(TAG_LIST, TAG_DETAIL);
              }
              listEl.classList.add(TAG_LIST);
              detailEl.classList.add(TAG_DETAIL);
              lastTagged = { row, list: listEl, detail: detailEl };
              return;
            }
          }
        }
      }
      const anchor = findVisibleSettingsAnchor(main);
      if (!anchor) {
        clearSettingsTags();
        return;
      }
      const found = findSettingsRow(main, anchor);
      if (found) applySettingsTags(found);
      else clearSettingsTags();
    }
    function hasXchatEmbed() {
      if (typeof document === "undefined" || !document.body) return false;
      const embed = document.querySelector('main [data-testid="xchatEmbedRoot"]');
      if (!embed || embed.closest('#layers, [role="dialog"]')) return false;
      const r = embed.getBoundingClientRect();
      return r.width > 400 && r.height > 300;
    }
    function clearHtmlStateClasses() {
      if (typeof document === "undefined" || !document.documentElement) return;
      document.documentElement.classList.remove(...HTML_STATE_CLASSES);
    }
    function cancelSettingsModalRaf() {
      if (settingsModalRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(settingsModalRaf);
      }
      settingsModalRaf = 0;
    }
    function syncPageType(opts = {}) {
      if (typeof document === "undefined" || typeof window === "undefined") return;
      const root = document.documentElement;
      if (!root) return;
      if (!enabled) {
        cancelSettingsModalRaf();
        clearHtmlStateClasses();
        clearSettingsTags();
        return;
      }
      const route = classifyRoute(window.location.pathname, window.location.search);
      const hasBody = Boolean(document.body);
      const isSettingsModal = route.isSettings && hasBody && Boolean(document.querySelector('[role="dialog"] a[href^="/settings"]'));
      const isChat = (route.isChatPath || hasXchatEmbed()) && Boolean(settings.chatNative);
      let isApp = route.isSettings && !isSettingsModal;
      if (isApp && !opts.fromDeferred && !root.classList.contains("xtb-app-page") && hasBody && document.querySelector('[data-testid="primaryColumn"]') && typeof requestAnimationFrame === "function") {
        isApp = false;
        if (!settingsModalRaf) {
          settingsModalRaf = requestAnimationFrame(() => {
            settingsModalRaf = 0;
            syncPageType({ fromDeferred: true });
          });
        }
      } else if (!route.isSettings || isSettingsModal) {
        cancelSettingsModalRaf();
      }
      const sbCollapsed = Boolean(settings.hideRightSidebar) && !isApp && !isChat && !route.isSearch;
      root.classList.toggle("xtb-app-page", isApp);
      root.classList.toggle("xtb-settings-page", isApp);
      root.classList.toggle("xtb-grok-page", route.isGrok);
      root.classList.toggle("xtb-chat-page", isChat);
      root.classList.toggle("xtb-search-page", route.isSearch);
      root.classList.toggle("xtb-userlist-page", route.isUserList);
      root.classList.toggle("xtb-sb-collapsed", sbCollapsed);
      if (hasBody) tagSettingsLayout();
    }
    function computeArticleSignature(article) {
      const statusHref = article.querySelector('a[href*="/status/"]')?.getAttribute("href") || "";
      const userHref = article.querySelector('[data-testid="User-Name"] a[href^="/"]')?.getAttribute("href") || "";
      const paidHref = article.querySelector('a[href*="twclid="], a[href*="utm_medium=paid"]')?.getAttribute("href") || "";
      const textHead = (article.querySelector('[data-testid="tweetText"]')?.textContent || "").slice(0, 32);
      const spanCount = typeof article.getElementsByTagName === "function" ? article.getElementsByTagName("span").length : 0;
      return `${statusHref}|${userHref}|${paidHref}|${spanCount}|${textHead}`;
    }
    function isPromoted(article) {
      const paidLinks = article.querySelectorAll('a[href*="twclid="], a[href*="utm_medium=paid"]');
      for (let i = 0; i < paidLinks.length; i++) {
        const a = paidLinks[i];
        if (a.closest("article") !== article) continue;
        if (a.closest('[data-testid="tweetText"], [data-testid="card.wrapper"], div[dir="auto"]:not(a *)')) continue;
        return true;
      }
      const nodes = article.querySelectorAll("span, a, div");
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.childElementCount) continue;
        if (el.closest("article") !== article) continue;
        if (el.closest('[data-testid="User-Name"], [data-testid="tweetText"], [data-testid="card.wrapper"], div[dir="auto"]:not(a *), [role="group"]')) continue;
        const txt = (el.textContent || "").trim();
        if (!txt) continue;
        if (AD_LABELS.has(txt) || AD_PHRASE_RE.test(txt)) return true;
      }
      return false;
    }
    function restoreClass(className) {
      if (typeof document === "undefined") return;
      document.querySelectorAll(`.${className}`).forEach((el) => {
        el.classList.remove(className);
      });
    }
    function removePromoted() {
      if (typeof document === "undefined" || !document.body) return;
      const activeAdContainers = /* @__PURE__ */ new Set();
      const articles = document.querySelectorAll("article:not(article article)");
      for (let i = 0; i < articles.length; i++) {
        const article = articles[i];
        const container = resolveTweetContainer(article);
        if (!container) continue;
        const sig = computeArticleSignature(article);
        const cached = promotedSigCache.get(article);
        let promoted;
        if (cached && cached.slice(2) === sig) {
          promoted = cached[0] === "1";
        } else {
          promoted = isPromoted(article);
          promotedSigCache.set(article, `${promoted ? "1" : "0"}:${sig}`);
        }
        if (promoted) {
          activeAdContainers.add(container);
          container.classList.add("xtb-hide-ad");
        } else {
          container.classList.remove("xtb-hide-ad");
        }
      }
      document.querySelectorAll(".xtb-hide-ad").forEach((el) => {
        if (!activeAdContainers.has(el)) {
          el.classList.remove("xtb-hide-ad");
        }
      });
    }
    function removeTopics() {
      if (typeof document === "undefined" || !document.body) return;
      const root = document.documentElement;
      if (root && (root.classList.contains("xtb-userlist-page") || root.classList.contains("xtb-search-page"))) {
        restoreClass("xtb-hide-topic");
        return;
      }
      const activeTopicWraps = /* @__PURE__ */ new Set();
      document.querySelectorAll('[data-testid="TopicsModule"]').forEach((el) => {
        const wrap = el.closest('[data-testid="cellInnerDiv"]') || el.closest("article") || el.parentElement;
        if (wrap) {
          activeTopicWraps.add(wrap);
          wrap.classList.add("xtb-hide-topic");
        }
      });
      document.querySelectorAll("main ul > li").forEach((li) => {
        if (li.querySelector("article")) return;
        const headings = li.querySelectorAll('h1, h2, h3, [role="heading"]');
        for (let i = 0; i < headings.length; i++) {
          const txt = (headings[i].textContent || "").trim();
          if (TOPIC_HEADING_RE.test(txt)) {
            const target = li.firstElementChild || li;
            activeTopicWraps.add(target);
            target.classList.add("xtb-hide-topic");
            break;
          }
        }
      });
      document.querySelectorAll(".xtb-hide-topic").forEach((el) => {
        if (!activeTopicWraps.has(el)) {
          el.classList.remove("xtb-hide-topic");
        }
      });
    }
    function restoreNavHide(tag) {
      if (typeof document === "undefined") return;
      const sel = tag ? `[${NAV_HIDE_ATTR}="${tag}"]` : `[${NAV_HIDE_ATTR}]`;
      document.querySelectorAll(sel).forEach((el) => {
        el.removeAttribute(NAV_HIDE_ATTR);
      });
    }
    function runNavHides() {
      if (typeof document === "undefined" || !document.body) return;
      const links = document.querySelectorAll('nav a, header[role="banner"] a');
      for (const key of Object.keys(NAV_RULES)) {
        const r = NAV_RULES[key];
        if (!enabled || !settings[key]) {
          restoreNavHide(r.tag);
          continue;
        }
        for (let i = 0; i < links.length; i++) {
          const a = links[i];
          if (a.classList?.contains("xtb-nav")) continue;
          if (a.closest?.('.xtb-nav, main nav, [role="dialog"], .xtb-settings-list')) continue;
          const label = (a.getAttribute("aria-label") || a.textContent || "").trim();
          const href = a.getAttribute("href") || "";
          if (r.label.test(label) || r.href.test(href)) {
            a.setAttribute(NAV_HIDE_ATTR, r.tag);
          }
        }
      }
    }
    function runHides() {
      if (!enabled) return;
      if (settings.hidePromotedPosts) removePromoted();
      if (settings.hideTopicsSuggestions) removeTopics();
      runNavHides();
    }
    function scheduleMutationWork() {
      if (!enabled || scheduledRaf || typeof requestAnimationFrame !== "function") return;
      scheduledRaf = requestAnimationFrame(() => {
        scheduledRaf = 0;
        if (!enabled) return;
        syncPageType();
        runHides();
      });
    }
    function startObserver() {
      if (observer || typeof document === "undefined" || !document.body || typeof MutationObserver !== "function") return;
      observer = new MutationObserver(scheduleMutationWork);
      observer.observe(document.body, { childList: true, subtree: true });
    }
    function stopObserver() {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (scheduledRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(scheduledRaf);
      }
      scheduledRaf = 0;
    }
    function onResize() {
      if (!enabled || resizeRaf || typeof requestAnimationFrame !== "function") return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (!enabled) return;
        tagSettingsLayout();
      });
    }
    function onRouteChange() {
      if (!enabled) return;
      syncPageType();
      runHides();
    }
    function onSetting(key, v) {
      settings[key] = key === "timelineWidth" ? normalizeTimelineWidth(v) : Boolean(v);
      saveSettings();
      if (!enabled) return;
      applyCSS();
      syncPageType();
      if (key === "hidePromotedPosts") {
        if (settings.hidePromotedPosts) removePromoted();
        else restoreClass("xtb-hide-ad");
      }
      if (key === "hideTopicsSuggestions") {
        if (settings.hideTopicsSuggestions) removeTopics();
        else restoreClass("xtb-hide-topic");
      }
      if (NAV_RULES[key]) runNavHides();
      if (key === "compactSettings") {
        if (settings.compactSettings) tagSettingsLayout();
        else clearSettingsTags();
      }
    }
    function addSwitch(section, key, label, hint) {
      return buildSwitchRow(section, {
        label,
        hint,
        checked: Boolean(settings[key]),
        onChange: (v) => onSetting(key, v)
      });
    }
    function clearOwnPaneNodes() {
      for (let i = 0; i < ownPaneNodes.length; i++) {
        const node = ownPaneNodes[i];
        if (node && typeof node.remove === "function") {
          node.remove();
        } else if (node && node.parentNode && typeof node.parentNode.removeChild === "function") {
          node.parentNode.removeChild(node);
        }
      }
      ownPaneNodes = [];
    }
    function buildPane(paneBody) {
      if (!paneBody) return;
      clearOwnPaneNodes();
      const widthSec = buildSection(paneBody);
      buildSegmentedRow(widthSec, {
        label: L("时间线宽度", "Timeline width"),
        hint: L("单位 px，窄屏自动回落", "In px, falls back automatically on narrow screens"),
        value: normalizeTimelineWidth(settings.timelineWidth),
        options: ALLOWED_WIDTHS.map((w) => ({ label: String(w), value: w })),
        onChange: (w) => onSetting("timelineWidth", w)
      });
      const layoutSec = buildSection(paneBody, L("布局与侧栏", "Layout & Sidebars"));
      addSwitch(
        layoutSec,
        "iconOnlyNav",
        L("精简图标侧栏", "Icon-only left sidebar"),
        L("左侧栏仅保留图标与头像", "Show only icons and avatar in the left sidebar")
      );
      addSwitch(
        layoutSec,
        "hideRightSidebar",
        L("隐藏右侧趋势栏", "Hide right sidebar"),
        L("保留搜索框，聚焦时展开", "Keep search box, expands on focus")
      );
      addSwitch(
        layoutSec,
        "compactSettings",
        L("设置页紧凑双栏", "Compact settings layout"),
        L("收拢设置列表与详情间距", "Tighten spacing between settings list and details")
      );
      addSwitch(
        layoutSec,
        "chatNative",
        L("私信页保持原生双栏", "Keep native Messages layout"),
        L("聊天与私信页不套用时间线宽度", "Skip timeline width override on Messages pages")
      );
      const clutterSec = buildSection(paneBody, L("隐藏内容", "Hide Clutter"));
      addSwitch(clutterSec, "hidePromotedPosts", L("推广帖子", "Promoted posts"));
      addSwitch(clutterSec, "hideTopicsSuggestions", L("话题与推荐关注", "Topics & who to follow"));
      addSwitch(clutterSec, "hideGrok", L("Grok 入口", "Grok entries"));
      addSwitch(clutterSec, "hidePremium", L("Premium 入口", "Premium entry"));
      addSwitch(clutterSec, "hideCreatorStudio", L("创作者工作室", "Creator Studio"));
      addSwitch(clutterSec, "hideViewCount", L("帖子浏览量", "Post view counts"));
      addSwitch(clutterSec, "hideCalls", L("语音与视频呼叫", "Audio & video calls"));
      ownPaneNodes.push(widthSec, layoutSec, clutterSec);
    }
    function setEnabled(v) {
      enabled = Boolean(v);
      storage.set(STORAGE_KEYS.MINIMAL_ENABLED, enabled ? "1" : "0");
      if (enabled) ensureHideStyles();
      applyCSS();
      syncPageType();
      if (enabled) {
        startObserver();
        runHides();
      } else {
        stopObserver();
        restoreClass("xtb-hide-ad");
        restoreClass("xtb-hide-topic");
        restoreNavHide();
        clearSettingsTags();
      }
    }
    function initEarly() {
      applyCSS();
      if (enabled) syncPageType();
    }
    function init() {
      ensureHideStyles();
      applyCSS();
      syncPageType();
      if (!unsubRouter) {
        unsubRouter = router.onChange(onRouteChange);
      }
      if (typeof window !== "undefined") {
        window.addEventListener("resize", onResize, { passive: true });
      }
      if (enabled) {
        startObserver();
        runHides();
      }
    }
    function tick() {
      if (!enabled) return;
      syncPageType();
    }
    function destroy() {
      stopObserver();
      cancelSettingsModalRaf();
      if (resizeRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = 0;
      }
      if (unsubRouter) {
        unsubRouter();
        unsubRouter = null;
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onResize);
      }
      clearOwnPaneNodes();
      clearHtmlStateClasses();
      clearSettingsTags();
      restoreClass("xtb-hide-ad");
      restoreClass("xtb-hide-topic");
      restoreNavHide();
      injectStyle(STYLE_ID2, "");
    }
    return {
      id: "minimal",
      get name() {
        return L("极简布局", "Minimal Layout");
      },
      get desc() {
        return L("收起推广和杂项入口，让时间线更宽更安静。", "Hide clutter and widen your timeline for calmer reading.");
      },
      icon: "minimal",
      isEnabled: () => enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildPane,
      destroy,
      getTimelineWidth: () => normalizeTimelineWidth(settings.timelineWidth)
    };
  }

  // src/modules/short-media/index.js
  var STYLE_ID3 = "xtb-media-styles";
  var PREVIEW_ID = "xtb-hover-preview";
  var DEFAULT_HEIGHT = 180;
  var MIN_HEIGHT = 72;
  var MAX_HEIGHT = 360;
  var PLAY_ALLOW_WINDOW_MS = 1500;
  var HOVER_DELAY_MS = 240;
  var VIDEO_PLAYER_SELECTOR = "[data-testid='videoPlayer'], [data-testid='videoComponent']";
  var MODAL_SELECTOR = "#layers, [role='dialog'], [aria-modal='true']";
  var PREVIEW_HOST_SELECTOR = [
    "[data-testid='tweetPhoto']",
    "[data-testid='card.layoutLarge.media']",
    "[data-testid='article-cover-image']",
    "[data-testid='articleCoverImage']",
    "div[style*='--article-tone']"
  ].join(", ");
  var QUOTE_SELECTOR = "[data-testid='quoteTweet'], div[role='link']";
  var PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var BOOL_KEYS = ["fitMode", "timeline", "comments", "noAutoplay", "detailFull", "cards", "hoverPreview"];
  var BAKED = Object.freeze({
    height: DEFAULT_HEIGHT,
    fitMode: true,
    timeline: true,
    comments: true,
    noAutoplay: true,
    detailFull: true,
    cards: true,
    hoverPreview: true,
    enabled: false
  });
  function clampH(v) {
    if (v === null || v === void 0 || v === "" || typeof v === "boolean" || typeof v === "symbol") {
      return DEFAULT_HEIGHT;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) return DEFAULT_HEIGHT;
    return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.round(n)));
  }
  function createAutoplayBlockedError(pw = pageWindow) {
    const DomEx = pw?.DOMException || (typeof DOMException === "function" ? DOMException : null);
    if (typeof DomEx === "function") {
      try {
        return new DomEx("Autoplay blocked", "NotAllowedError");
      } catch {
      }
    }
    const ErrCtor = pw?.Error || Error;
    const err = new ErrCtor("Autoplay blocked");
    err.name = "NotAllowedError";
    return err;
  }
  function buildShortMediaCss(state = BAKED) {
    const h = clampH(state?.height);
    const fitMode = state?.fitMode !== false;
    const cards = state?.cards !== false;
    const fit = fitMode ? "contain" : "cover";
    const ART = 'html.xtb-media-on:not(.xtb-media-fs-active) main article:not(article article):not(.xtb-media-skip):not(.xtb-media-fs):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *):not(:has(:fullscreen)):not(:has(:-webkit-full-screen))';
    const ART_CARD = 'html.xtb-media-on:not(.xtb-media-fs-active) main article:not(article article):not(.xtb-media-skip):not(.xtb-media-fs):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *)';
    const photoImgCss = fitMode ? [
      `${ART} [data-testid='tweetPhoto'] img,`,
      `${ART} a[href*='/photo/'] img {`,
      "  object-fit: contain !important;",
      "  object-position: center !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  width: 100% !important;",
      "  height: auto !important;",
      "}",
      `${ART} [data-testid='tweetPhoto'] div[style*='background-image'] {`,
      "  background-size: contain !important;",
      "  background-position: center !important;",
      "  background-repeat: no-repeat !important;",
      "}"
    ].join("\n") : [
      `${ART} [data-testid='tweetPhoto'] img,`,
      `${ART} a[href*='/photo/'] img {`,
      "  object-fit: cover !important;",
      "  object-position: center !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  height: var(--xtb-media-h) !important;",
      "  width: 100% !important;",
      "}",
      `${ART} [data-testid='tweetPhoto'] div[style*='background-image'] {`,
      "  background-size: cover !important;",
      "  background-position: center !important;",
      "  background-repeat: no-repeat !important;",
      "}"
    ].join("\n");
    const cardCss = cards ? [
      `${ART_CARD} [data-testid='card.wrapper'] {`,
      "  max-height: calc(var(--xtb-media-h) + 64px) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'],`,
      `${ART_CARD} [data-testid='card.layoutSmall.media'] {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='card.layoutSmall.media'] img:not([src*='/emoji/']) {`,
      `  object-fit: ${fit} !important;`,
      "  max-height: var(--xtb-media-h) !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']) {`,
      "  width: 100% !important;",
      `  height: ${fitMode ? "auto" : "var(--xtb-media-h)"} !important;`,
      "}",
      `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} [data-testid='card.wrapper'] div[style*='aspect-ratio'],`,
      `${ART_CARD} a[href*='/article/']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} a[href*='/i/article/']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} a[href*='/article/'] div[style*='aspect-ratio'],`,
      `${ART_CARD} [data-testid='article-cover-image'],`,
      `${ART_CARD} [data-testid='articleCoverImage'] {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  aspect-ratio: unset !important;",
      "  padding-bottom: 0 !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:not(:has([data-testid='card.layoutSmall.media'])) img:not([src*='/emoji/']):not([data-testid='card.layoutSmall.media'] img),`,
      `${ART_CARD} a[href*='/article/'] img:not([src*='/emoji/']),`,
      `${ART_CARD} a[href*='/i/article/'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='article-cover-image'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='articleCoverImage'] img:not([src*='/emoji/']) {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  width: 100% !important;",
      `  height: ${fitMode ? "auto" : "var(--xtb-media-h)"} !important;`,
      `  object-fit: ${fit} !important;`,
      "}",
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) > div {`,
      "  aspect-ratio: unset !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  height: var(--xtb-media-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) img:not([src*='/emoji/']) {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      `  object-fit: ${fit} !important;`,
      "  object-position: center !important;",
      "}"
    ].join("\n") : "";
    const blocks = [
      `:root { --xtb-media-h: ${h}px; }`,
      "html.xtb-media-on :fullscreen, html.xtb-media-on :-webkit-full-screen { overflow: visible !important; }",
      "html.xtb-media-on :fullscreen video, html.xtb-media-on :-webkit-full-screen video { max-height: 100vh !important; height: 100% !important; width: 100% !important; object-fit: contain !important; }",
      "html.xtb-media-on :fullscreen [data-testid='videoPlayer'], html.xtb-media-on :fullscreen [data-testid='videoComponent'], html.xtb-media-on :-webkit-full-screen [data-testid='videoPlayer'], html.xtb-media-on :-webkit-full-screen [data-testid='videoComponent'] { max-height: 100vh !important; height: 100% !important; width: 100% !important; }",
      "html.xtb-media-on main article.xtb-media-fs, html.xtb-media-on main article:has(:fullscreen), html.xtb-media-on main article:has(:-webkit-full-screen) { max-height: none !important; overflow: visible !important; }",
      `html.xtb-media-on #layers [data-testid='videoPlayer'], html.xtb-media-on #layers [data-testid='videoComponent'], html.xtb-media-on #layers video, html.xtb-media-on [role="dialog"] [data-testid='videoPlayer'], html.xtb-media-on [role="dialog"] [data-testid='videoComponent'], html.xtb-media-on [role="dialog"] video, html.xtb-media-on [aria-modal="true"] [data-testid='videoPlayer'], html.xtb-media-on [aria-modal="true"] [data-testid='videoComponent'], html.xtb-media-on [aria-modal="true"] video { max-height: none !important; }`,
      `${ART} [data-testid='videoPlayer'],`,
      `${ART} [data-testid='videoComponent'],`,
      `${ART} [data-testid='videoPlayer'] > div,`,
      `${ART} [data-testid='videoComponent'] > div {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  height: var(--xtb-media-h) !important;",
      "  width: 100% !important;",
      "  padding-bottom: 0 !important;",
      "  aspect-ratio: unset !important;",
      "}",
      `${ART} div[style*='aspect-ratio']:has(video):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
      "  height: var(--xtb-media-h) !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  max-width: 100% !important;",
      "  padding-bottom: 0 !important;",
      "}",
      `${ART} div:has(> video) {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  height: var(--xtb-media-h) !important;",
      "  width: 100% !important;",
      "  padding-bottom: 0 !important;",
      "  aspect-ratio: unset !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} video {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      "  object-fit: contain !important;",
      "  object-position: center !important;",
      "}",
      `${ART} div:has(> video) img {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      `  object-fit: ${fit} !important;`,
      "  object-position: center !important;",
      "}",
      `${ART} div[style*='aspect-ratio']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
      "  height: var(--xtb-media-h) !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  max-width: 100% !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} div:has(> a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div:has(> div > a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div:has(a[href*='/photo/']):not([style*='aspect-ratio']):not(:has([role='group'])):not(:has([lang])):not(:has(article)):not(:has(a:not([href*='/photo/']))) {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} a[href*='/photo/'],`,
      `${ART} [data-testid='tweetPhoto'] {`,
      "  max-height: var(--xtb-media-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} div:has(> div[style*='padding-bottom'] a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div:has(> div[style*='padding-bottom'] video):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div:has(> div > div[style*='padding-bottom'] a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div:has(> div > div[style*='padding-bottom'] video):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
      "  align-self: stretch !important;",
      "  width: 100% !important;",
      "}",
      `${ART} div[style*='padding-bottom']:has([data-testid='ScrollSnap-List']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='padding-bottom']:has([style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='padding-bottom']:has(video):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div[style*='padding-bottom']:has(a[href*='/photo/']):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
      "  padding-bottom: 0 !important;",
      "  align-self: stretch !important;",
      "  width: 100% !important;",
      "  height: var(--xtb-media-h) !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} div:has(> [data-testid='ScrollSnap-List']):not([data-testid='tweetPhoto']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div:has(> div[style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='--x-carousel-bleed-limit'],`,
      `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']),`,
      `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']) > div {`,
      "  padding-bottom: 0 !important;",
      "  height: var(--xtb-media-h) !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "  overflow-y: hidden !important;",
      "}",
      `${ART} [data-testid='ScrollSnap-List'],`,
      `${ART} [data-testid='ScrollSnap-List'] > [role='presentation'],`,
      `${ART} [data-testid='ScrollSnap-List'] [data-testid='tweetPhoto'] {`,
      "  height: var(--xtb-media-h) !important;",
      "  max-height: var(--xtb-media-h) !important;",
      "}",
      photoImgCss
    ];
    if (cardCss) blocks.push(cardCss);
    return blocks.join("\n");
  }
  function loadState(store) {
    const next = { ...BAKED };
    const saved = store.getJson(
      STORAGE_KEYS.MEDIA_STATE,
      null,
      (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v)
    );
    if (!saved) return next;
    if (typeof saved.height !== "undefined") next.height = clampH(saved.height);
    for (const k of BOOL_KEYS) {
      if (typeof saved[k] === "boolean") next[k] = saved[k];
    }
    if (typeof saved.enabled === "boolean") next.enabled = saved.enabled;
    return next;
  }
  function isGifVideo(video) {
    if (!video) return false;
    if (video.loop || typeof video.hasAttribute === "function" && video.hasAttribute("loop")) return true;
    const host = typeof video.closest === "function" ? video.closest(VIDEO_PLAYER_SELECTOR) : null;
    if (host && typeof host.querySelector === "function") {
      if (host.querySelector("[aria-label*='GIF'], [data-testid*='gif']")) return true;
      const spans = host.querySelectorAll("span");
      for (let i = 0; i < spans.length; i++) {
        if ((spans[i].textContent || "").trim() === "GIF") return true;
      }
    }
    return false;
  }
  function isMainStatusArticle(art, currentId, index) {
    const times = art.querySelectorAll("time");
    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      if (t.closest("article") !== art) continue;
      if (t.closest(QUOTE_SELECTOR)) continue;
      const anchor = t.closest("a");
      if (anchor && (anchor.getAttribute("href") || "").includes(`/status/${currentId}`)) {
        return true;
      }
    }
    const selfLinks = art.querySelectorAll(`a[href*='/status/${currentId}']`);
    for (let i = 0; i < selfLinks.length; i++) {
      const lk = selfLinks[i];
      if (lk.closest("article") !== art) continue;
      if (lk.closest(QUOTE_SELECTOR)) continue;
      return true;
    }
    if (index === 0) {
      const firstTime = art.querySelector("time");
      if (firstTime && firstTime.closest("article") === art && !firstTime.closest(QUOTE_SELECTOR)) {
        const anchor = firstTime.closest("a");
        if (anchor) return (anchor.getAttribute("href") || "").includes(currentId);
      }
      const anyStatus = art.querySelector("a[href*='/status/']");
      if (!anyStatus || (anyStatus.getAttribute("href") || "").includes(currentId)) return true;
    }
    return false;
  }
  function mutationHasMediaTarget(records) {
    for (let i = 0; i < records.length; i++) {
      const added = records[i].addedNodes;
      if (!added || added.length === 0) continue;
      for (let j = 0; j < added.length; j++) {
        const node = added[j];
        if (!node || node.nodeType !== 1) continue;
        if (node.matches?.("article, video") || node.querySelector?.("article, video")) {
          return true;
        }
      }
    }
    return false;
  }
  function createShortMediaModule(deps = {}) {
    const store = deps.storage || storage;
    const pw = deps.pageWindow || pageWindow;
    const route = deps.router || router;
    const doc = deps.doc !== void 0 ? deps.doc : typeof document !== "undefined" ? document : null;
    const win = deps.win !== void 0 ? deps.win : typeof window !== "undefined" ? window : null;
    const state = loadState(store);
    const videoAllowedUntil = /* @__PURE__ */ new WeakMap();
    const cleanupBoundVideos = /* @__PURE__ */ new WeakSet();
    let earlyInited = false;
    let inited = false;
    let restorePlay = null;
    let unsubRouter = null;
    let observer = null;
    let observedMain = null;
    let rafId = 0;
    let previewBox = null;
    let previewImg = null;
    let hoverTimer = null;
    let hoverTarget = null;
    let hoverHost = null;
    let previewReqId = 0;
    let ownPaneNodes = [];
    function saveState() {
      store.setJson(STORAGE_KEYS.MEDIA_STATE, state);
    }
    function applyHeightVar(height) {
      const root = doc?.documentElement;
      if (root?.style?.setProperty) {
        root.style.setProperty("--xtb-media-h", `${clampH(height)}px`);
      }
    }
    function apply() {
      const root = doc?.documentElement;
      if (!root) return;
      injectStyle(STYLE_ID3, state.enabled ? buildShortMediaCss(state) : "", doc);
      if (state.enabled) {
        applyHeightVar(state.height);
      } else {
        root.style?.removeProperty?.("--xtb-media-h");
      }
      root.classList?.toggle("xtb-media-on", !!state.enabled);
    }
    function bindVideoSourceReset(video) {
      if (!video || cleanupBoundVideos.has(video) || typeof video.addEventListener !== "function") return;
      cleanupBoundVideos.add(video);
      const onReset = () => {
        videoAllowedUntil.delete(video);
        cleanupBoundVideos.delete(video);
        try {
          video.removeEventListener("emptied", onReset);
        } catch {
        }
        try {
          video.removeEventListener("loadstart", onReset);
        } catch {
        }
      };
      try {
        video.addEventListener("emptied", onReset);
        video.addEventListener("loadstart", onReset);
      } catch {
        cleanupBoundVideos.delete(video);
      }
    }
    function allowVideo(video, durationMs = PLAY_ALLOW_WINDOW_MS) {
      if (!video) return;
      const until = Date.now() + durationMs;
      const prev = videoAllowedUntil.get(video) || 0;
      if (until > prev) videoAllowedUntil.set(video, until);
      bindVideoSourceReset(video);
    }
    function isVideoAllowed(video) {
      if (!video) return false;
      return (videoAllowedUntil.get(video) || 0) >= Date.now();
    }
    function rejectAutoplay() {
      const PromiseCtor = pw?.Promise || Promise;
      return PromiseCtor.reject(createAutoplayBlockedError(pw));
    }
    function installPlayHook() {
      if (restorePlay) return;
      const mediaProto = pw?.HTMLMediaElement?.prototype || pw?.HTMLVideoElement?.prototype;
      if (!mediaProto || typeof mediaProto.play !== "function") return;
      restorePlay = patchPageMethod(mediaProto, "play", (origPlay) => function(...args) {
        if (!state.enabled || !state.noAutoplay) {
          return origPlay.apply(this, args);
        }
        const tag = typeof this?.tagName === "string" ? this.tagName.toUpperCase() : "";
        if (tag && tag !== "VIDEO") {
          return origPlay.apply(this, args);
        }
        const inModal = Boolean(typeof this?.closest === "function" && this.closest(MODAL_SELECTOR));
        if (inModal) return origPlay.apply(this, args);
        const fsEl = doc?.fullscreenElement || doc?.webkitFullscreenElement;
        const isFs = Boolean(fsEl && (fsEl === this || fsEl.contains?.(this)));
        if (isFs || isGifVideo(this) || isVideoAllowed(this) || Number(this?.currentTime) > 0.3) {
          if (isFs || Number(this?.currentTime) > 0.3) allowVideo(this);
          return origPlay.apply(this, args);
        }
        return rejectAutoplay();
      });
    }
    function markUserInteraction(target) {
      if (!state.enabled || !state.noAutoplay) return;
      const host = target?.closest?.(VIDEO_PLAYER_SELECTOR);
      if (!host) return;
      if (host.tagName === "VIDEO") allowVideo(host);
      const vids = host.querySelectorAll?.("video") || [];
      for (let i = 0; i < vids.length; i++) allowVideo(vids[i]);
    }
    function onUserInteract(e) {
      markUserInteraction(e?.target);
    }
    function syncFullscreenState() {
      if (!doc?.documentElement) return;
      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      const root = doc.documentElement;
      if (fsEl) {
        root.classList.add("xtb-media-fs-active");
        const art = fsEl.closest?.("article:not(article article)") || fsEl.closest?.("article");
        if (art) art.classList.add("xtb-media-fs");
        if (fsEl.tagName === "VIDEO") allowVideo(fsEl);
        const vids = fsEl.querySelectorAll?.("video") || [];
        for (let i = 0; i < vids.length; i++) allowVideo(vids[i]);
      } else {
        root.classList.remove("xtb-media-fs-active");
        const hosts = doc.querySelectorAll?.(".xtb-media-fs") || [];
        for (let i = 0; i < hosts.length; i++) hosts[i].classList.remove("xtb-media-fs");
      }
    }
    function getPathname() {
      try {
        return win?.location?.pathname || pw?.location?.pathname || "";
      } catch {
        return "";
      }
    }
    function isPhotoPage() {
      return PHOTO_ROUTE_RE.test(getPathname());
    }
    function updateTweetStates() {
      if (!doc?.querySelectorAll) return;
      const articles = doc.querySelectorAll("main article:not(article article)");
      if (!state.enabled) {
        for (let i = 0; i < articles.length; i++) {
          articles[i].classList.remove("xtb-media-skip");
        }
        return;
      }
      const pathname = getPathname();
      const match = pathname.match(/\/status\/(\d+)/);
      const currentId = match ? match[1] : null;
      for (let i = 0; i < articles.length; i++) {
        const art = articles[i];
        if (art.closest?.(MODAL_SELECTOR)) {
          art.classList.remove("xtb-media-skip");
          continue;
        }
        if (!currentId) {
          art.classList.toggle("xtb-media-skip", !state.timeline);
          continue;
        }
        const isMain = isMainStatusArticle(art, currentId, i);
        const skip = isMain ? state.detailFull : !state.comments;
        art.classList.toggle("xtb-media-skip", skip);
      }
    }
    function decorate() {
      updateTweetStates();
      if (!state.enabled || !state.noAutoplay || !doc?.querySelectorAll) return;
      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      const videos = doc.querySelectorAll("main video");
      for (let i = 0; i < videos.length; i++) {
        const vid = videos[i];
        if (vid.closest?.(MODAL_SELECTOR)) continue;
        if (fsEl && (fsEl === vid || fsEl.contains?.(vid))) continue;
        if (isGifVideo(vid) || isVideoAllowed(vid) || Number(vid.currentTime) > 0.3) continue;
        vid.autoplay = false;
        try {
          vid.removeAttribute?.("autoplay");
        } catch {
        }
        if (!vid.paused) {
          try {
            vid.pause();
          } catch {
          }
        }
      }
    }
    function cancelScheduled() {
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
    }
    function schedule() {
      if (rafId) return;
      if (typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          decorate();
        });
      } else {
        decorate();
      }
    }
    function disconnectObserver() {
      if (observer) {
        try {
          observer.disconnect();
        } catch {
        }
        observer = null;
      }
      observedMain = null;
    }
    function connectObserver() {
      if (!state.enabled || !doc || typeof MutationObserver !== "function") {
        disconnectObserver();
        return;
      }
      const main = doc.querySelector?.("main");
      if (!main) {
        disconnectObserver();
        return;
      }
      if (observer && observedMain === main && observedMain.isConnected) return;
      disconnectObserver();
      observedMain = main;
      observer = new MutationObserver((records) => {
        if (!state.enabled) return;
        if (mutationHasMediaTarget(records)) schedule();
      });
      try {
        observer.observe(main, { childList: true, subtree: true });
      } catch {
        disconnectObserver();
        return;
      }
      schedule();
    }
    function hideHoverPreview() {
      if (hoverTimer !== null) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      previewReqId += 1;
      hoverTarget = null;
      hoverHost = null;
      if (previewBox) previewBox.style.opacity = "0";
    }
    function ensurePreviewBox() {
      if (!doc) return false;
      if (!previewBox) {
        previewBox = doc.createElement("div");
        previewBox.id = PREVIEW_ID;
        previewBox.style.cssText = `position:fixed;left:0;top:0;z-index:${Z_INDEX.SM_HOVER_PREVIEW};pointer-events:none;border-radius:12px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.18);background:#000;opacity:0;transition:opacity .14s ease;`;
        previewImg = doc.createElement("img");
        previewImg.style.cssText = "display:block;width:100%;height:100%;object-fit:contain;";
        previewBox.appendChild(previewImg);
      }
      if (!previewBox.isConnected) {
        const mount = doc.body || doc.documentElement;
        if (!mount) return false;
        mount.appendChild(previewBox);
      }
      return true;
    }
    function showHoverPreview(img) {
      if (!state.enabled || !state.hoverPreview || isPhotoPage()) return;
      if (!img || !img.isConnected || !img.naturalWidth || !img.naturalHeight) return;
      if (!ensurePreviewBox()) return;
      const r = img.getBoundingClientRect();
      const vw = doc.documentElement?.clientWidth || win?.innerWidth || 1280;
      const vh = win?.innerHeight || 800;
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      const maxW = Math.min(720, Math.round(vw * 0.56));
      const maxH = Math.round(vh * 0.84);
      const scale = Math.min(maxW / nw, maxH / nh, 1.4);
      const boxW = Math.round(nw * scale);
      const boxH = Math.round(nh * scale);
      const anchorEl = doc.querySelector?.('[data-testid="primaryColumn"]') || doc.querySelector?.("main") || img;
      const mr = anchorEl.getBoundingClientRect();
      let left;
      if (vw - mr.right >= boxW + 28) left = mr.right + 16;
      else if (mr.left >= boxW + 28) left = mr.left - boxW - 16;
      else if (vw - r.right >= boxW + 20) left = r.right + 14;
      else if (r.left >= boxW + 20) left = r.left - boxW - 14;
      else left = Math.max(12, Math.round((vw - boxW) / 2));
      const top = Math.max(12, Math.min(vh - boxH - 12, Math.round(r.top + r.height / 2 - boxH / 2)));
      previewBox.style.width = `${boxW}px`;
      previewBox.style.height = `${boxH}px`;
      previewBox.style.left = `${left}px`;
      previewBox.style.top = `${top}px`;
      const nextSrc = img.currentSrc || img.src;
      if (!nextSrc) return;
      const reqId = ++previewReqId;
      if (previewImg.src === nextSrc && previewImg.complete && previewImg.naturalWidth > 0) {
        previewImg.onload = null;
        previewBox.style.opacity = "1";
        return;
      }
      previewBox.style.opacity = "0";
      previewImg.onload = () => {
        if (reqId !== previewReqId || hoverTarget !== img || !state.enabled || !state.hoverPreview) return;
        if (previewBox?.isConnected) previewBox.style.opacity = "1";
      };
      previewImg.src = nextSrc;
    }
    function resolvePreviewTarget(el) {
      if (!el || el.nodeType !== 1) return null;
      if (el.closest?.(MODAL_SELECTOR)) return null;
      const host = el.closest?.(PREVIEW_HOST_SELECTOR);
      let img = el.tagName === "IMG" ? el : host?.querySelector?.("img");
      if (!img) {
        const linkHost = el.closest?.("a[href*='/photo/'], a[href*='/article/'], a[href*='/i/article/']");
        if (linkHost) img = linkHost.querySelector?.("img");
      }
      if (!img || img.tagName !== "IMG") return null;
      if (img.closest?.(MODAL_SELECTOR)) return null;
      const src = img.getAttribute?.("src") || img.src || "";
      if (src.includes("/emoji/")) return null;
      const art = img.closest?.("main article:not(article article)");
      if (!art || art.classList?.contains("xtb-media-skip")) return null;
      const inPhoto = Boolean(img.closest?.("[data-testid='tweetPhoto'], a[href*='/photo/']"));
      const inCardOrArticle = Boolean(
        img.closest?.(
          "[data-testid='card.wrapper'], [data-testid='card.layoutLarge.media'], [data-testid='article-cover-image'], [data-testid='articleCoverImage'], div[style*='--article-tone'], a[href*='/article/'], a[href*='/i/article/']"
        )
      );
      if (!inPhoto && (!state.cards || !inCardOrArticle)) return null;
      return { img, host: host || img };
    }
    function onPointerOver(e) {
      if (!state.enabled || !state.hoverPreview || isPhotoPage()) {
        if (hoverTarget) hideHoverPreview();
        return;
      }
      const resolved = resolvePreviewTarget(e?.target);
      if (!resolved) {
        if (hoverTarget && (!hoverHost?.isConnected || !hoverHost.contains?.(e?.target))) {
          hideHoverPreview();
        }
        return;
      }
      const { img, host } = resolved;
      const r = img.getBoundingClientRect();
      if (r.width < 40 || r.height < 36) return;
      if (hoverTarget === img) return;
      hideHoverPreview();
      hoverTarget = img;
      hoverHost = host;
      hoverTimer = setTimeout(() => {
        hoverTimer = null;
        if (hoverTarget === img) showHoverPreview(img);
      }, HOVER_DELAY_MS);
    }
    function onPointerOut(e) {
      if (!hoverTarget) return;
      const related = e?.relatedTarget;
      if (hoverHost && related && typeof hoverHost.contains === "function" && hoverHost.contains(related)) {
        return;
      }
      if (hoverHost && typeof hoverHost.contains === "function" && e?.target && hoverHost.contains(e.target)) {
        hideHoverPreview();
        return;
      }
      if (e?.target === hoverTarget || !related) {
        hideHoverPreview();
      }
    }
    function onRouteChange() {
      hideHoverPreview();
      apply();
      if (state.enabled) {
        connectObserver();
        schedule();
      }
    }
    function initEarly() {
      if (earlyInited) return;
      earlyInited = true;
      installPlayHook();
      apply();
    }
    function init() {
      initEarly();
      if (inited) return;
      inited = true;
      doc?.addEventListener?.("click", onUserInteract, true);
      doc?.addEventListener?.("pointerdown", onUserInteract, true);
      doc?.addEventListener?.("fullscreenchange", syncFullscreenState);
      doc?.addEventListener?.("webkitfullscreenchange", syncFullscreenState);
      doc?.addEventListener?.("pointerover", onPointerOver, true);
      doc?.addEventListener?.("pointerout", onPointerOut, true);
      doc?.addEventListener?.("pointerdown", hideHoverPreview, true);
      win?.addEventListener?.("scroll", hideHoverPreview, { capture: true, passive: true });
      win?.addEventListener?.("blur", hideHoverPreview);
      unsubRouter = route?.onChange?.(onRouteChange) || null;
      if (state.enabled) {
        connectObserver();
        schedule();
      }
    }
    function tick() {
      if (!state.enabled) {
        disconnectObserver();
        return;
      }
      if (!observedMain || !observedMain.isConnected) {
        connectObserver();
      }
    }
    function commitSetting() {
      saveState();
      apply();
      if (state.enabled) {
        connectObserver();
        schedule();
      }
    }
    function buildPane(paneBody) {
      if (!paneBody) return;
      for (let i = 0; i < ownPaneNodes.length; i += 1) {
        const node = ownPaneNodes[i];
        if (node.parentNode === paneBody) paneBody.removeChild(node);
      }
      ownPaneNodes = [];
      const sizeSec = buildSection(paneBody);
      ownPaneNodes.push(sizeSec);
      const heightSlider = buildSliderRow(sizeSec, {
        label: L("最大媒体高度", "Max media height"),
        min: MIN_HEIGHT,
        max: MAX_HEIGHT,
        step: 4,
        value: state.height,
        formatValue: (v) => `${v} px`,
        onInput: (v) => {
          const h = clampH(v);
          state.height = h;
          applyHeightVar(h);
        },
        onChange: (v) => {
          state.height = clampH(v);
          saveState();
          apply();
        }
      });
      buildSegmentedRow(sizeSec, {
        label: L("图片填充模式", "Image fit mode"),
        hint: L("完整适应保留全图，铺满裁切填满容器", "Contain keeps the full image; cover fills the frame"),
        value: state.fitMode ? "contain" : "cover",
        options: [
          { label: L("完整适应", "Contain"), value: "contain" },
          { label: L("铺满裁切", "Cover"), value: "cover" }
        ],
        onChange: (v) => {
          state.fitMode = v === "contain";
          commitSetting();
        }
      });
      const behaviorSec = buildSection(paneBody, L("行为与交互", "Playback & preview"));
      ownPaneNodes.push(behaviorSec);
      buildSwitchRow(behaviorSec, {
        label: L("禁止视频自动播放", "Disable video autoplay"),
        hint: L("视频需手动点击才开始播放", "Play timeline videos only on click"),
        checked: !!state.noAutoplay,
        onChange: (v) => {
          state.noAutoplay = v;
          commitSetting();
        }
      });
      buildSwitchRow(behaviorSec, {
        label: L("悬停原图预览", "Hover preview"),
        hint: L("鼠标停在缩略图上时在侧边浮出原图", "Hover shortened images to preview full size"),
        checked: !!state.hoverPreview,
        onChange: (v) => {
          state.hoverPreview = v;
          if (!v) hideHoverPreview();
          commitSetting();
        }
      });
      const scopeSec = buildSection(paneBody, L("生效范围", "Apply to"));
      ownPaneNodes.push(scopeSec);
      buildSwitchRow(scopeSec, {
        label: L("时间线", "Timeline"),
        checked: !!state.timeline,
        onChange: (v) => {
          state.timeline = v;
          commitSetting();
        }
      });
      buildSwitchRow(scopeSec, {
        label: L("评论区", "Replies"),
        checked: !!state.comments,
        onChange: (v) => {
          state.comments = v;
          commitSetting();
        }
      });
      buildSwitchRow(scopeSec, {
        label: L("压缩外链卡片与文章封面", "Compact link cards and article covers"),
        checked: !!state.cards,
        onChange: (v) => {
          state.cards = v;
          commitSetting();
        }
      });
      buildSwitchRow(scopeSec, {
        label: L("压缩详情页主帖媒体", "Compact main post on detail page"),
        hint: L("关闭时详情页主帖保持原始高度", "Keep full height for the main post when off"),
        checked: !state.detailFull,
        onChange: (v) => {
          state.detailFull = !v;
          commitSetting();
        }
      });
      const paneDoc = paneBody.ownerDocument || doc;
      if (paneDoc) {
        const actions = paneDoc.createElement("div");
        actions.className = "xtb-actions";
        const resetBtn = paneDoc.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "xtb-btn xtb-btn--ghost xtb-btn--sm";
        resetBtn.textContent = L("恢复默认高度", "Reset default height");
        resetBtn.addEventListener("click", () => {
          state.height = DEFAULT_HEIGHT;
          heightSlider.setValue(DEFAULT_HEIGHT);
          saveState();
          apply();
        });
        actions.appendChild(resetBtn);
        paneBody.appendChild(actions);
        ownPaneNodes.push(actions);
      }
    }
    function onMenuToggle(open) {
      if (open) hideHoverPreview();
    }
    function setEnabled(v) {
      state.enabled = !!v;
      saveState();
      apply();
      if (!state.enabled) {
        hideHoverPreview();
        disconnectObserver();
        cancelScheduled();
        updateTweetStates();
        return;
      }
      connectObserver();
      schedule();
    }
    function destroy() {
      hideHoverPreview();
      cancelScheduled();
      disconnectObserver();
      if (unsubRouter) {
        try {
          unsubRouter();
        } catch {
        }
        unsubRouter = null;
      }
      if (restorePlay) {
        try {
          restorePlay();
        } catch {
        }
        restorePlay = null;
      }
      doc?.removeEventListener?.("click", onUserInteract, true);
      doc?.removeEventListener?.("pointerdown", onUserInteract, true);
      doc?.removeEventListener?.("fullscreenchange", syncFullscreenState);
      doc?.removeEventListener?.("webkitfullscreenchange", syncFullscreenState);
      doc?.removeEventListener?.("pointerover", onPointerOver, true);
      doc?.removeEventListener?.("pointerout", onPointerOut, true);
      doc?.removeEventListener?.("pointerdown", hideHoverPreview, true);
      win?.removeEventListener?.("scroll", hideHoverPreview, { capture: true });
      win?.removeEventListener?.("blur", hideHoverPreview);
      if (previewBox?.parentNode) {
        try {
          previewBox.parentNode.removeChild(previewBox);
        } catch {
        }
      }
      previewBox = null;
      previewImg = null;
      const tagged = doc?.querySelectorAll?.(".xtb-media-skip, .xtb-media-fs") || [];
      for (let i = 0; i < tagged.length; i++) {
        tagged[i].classList?.remove("xtb-media-skip", "xtb-media-fs");
      }
      injectStyle(STYLE_ID3, "", doc);
      doc?.documentElement?.style?.removeProperty?.("--xtb-media-h");
      doc?.documentElement?.classList?.remove("xtb-media-on", "xtb-media-fs-active");
      ownPaneNodes = [];
      earlyInited = false;
      inited = false;
    }
    return {
      id: "media",
      get name() {
        return L("媒体压缩", "Compact Media");
      },
      get desc() {
        return L(
          "限制时间线图片、视频与文章封面高度，避免长图霸屏。",
          "Cap media height in timelines and block video autoplay."
        );
      },
      icon: "media",
      isEnabled: () => !!state.enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildPane,
      onMenuToggle,
      destroy
    };
  }

  // src/modules/viewer/index.js
  var PHOTO_ROUTE_RE2 = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var SCALE_MIN = 0.1;
  var SCALE_MAX = 8;
  var SCALE_SNAP_EPSILON = 5e-3;
  var MAX_WHEEL_STEP_PX = 240;
  var WHEEL_SENSITIVITY = 2e-3;
  var WAIT_MODAL_TIMEOUT_MS = 3e3;
  var MODAL_MO_THROTTLE_MS = 120;
  var ROUTE_RECHECK_DELAY_MS = 360;
  var MODAL_Z_ACTIVE_MEDIA = 1e4;
  var MODAL_Z_CONTROLS = 2e4;
  var MODAL_Z_SIDEBAR = 3e4;
  function isPhotoRoute(pathname) {
    if (typeof pathname !== "string" || !pathname) return false;
    const cleanPath = pathname.split(/[?#]/, 1)[0];
    return PHOTO_ROUTE_RE2.test(cleanPath);
  }
  function computeDragMoved(startX, startY, curX, curY, threshold = 4) {
    if (!Number.isFinite(startX) || !Number.isFinite(startY) || !Number.isFinite(curX) || !Number.isFinite(curY)) {
      return false;
    }
    const limit = Number.isFinite(threshold) ? threshold : 4;
    return Math.hypot(curX - startX, curY - startY) > limit;
  }
  function computeNextScale(curScale, deltaY, opts = 0) {
    const isObj = opts !== null && typeof opts === "object";
    const deltaMode = isObj ? opts.deltaMode ?? 0 : typeof opts === "number" ? opts : 0;
    const min = isObj && Number.isFinite(opts.min) ? opts.min : SCALE_MIN;
    const max = isObj && Number.isFinite(opts.max) ? opts.max : SCALE_MAX;
    const maxStepPx = isObj && Number.isFinite(opts.maxStepPx) ? opts.maxStepPx : MAX_WHEEL_STEP_PX;
    const sensitivity = isObj && Number.isFinite(opts.sensitivity) ? opts.sensitivity : WHEEL_SENSITIVITY;
    const snapEpsilon = isObj && Number.isFinite(opts.snapEpsilon) ? opts.snapEpsilon : SCALE_SNAP_EPSILON;
    const baseScale = Number.isFinite(curScale) && curScale > 0 ? curScale : 1;
    const rawDelta = Number.isFinite(deltaY) ? deltaY : 0;
    let pxDelta = rawDelta;
    if (deltaMode === 1) pxDelta = rawDelta * 16;
    else if (deltaMode === 2) pxDelta = rawDelta * maxStepPx;
    const clampedDelta = Math.max(-maxStepPx, Math.min(maxStepPx, pxDelta));
    let next = baseScale * Math.exp(-clampedDelta * sensitivity);
    next = Math.max(min, Math.min(max, next));
    if (Math.abs(next - 1) <= snapEpsilon) return 1;
    return next;
  }
  function isTransformedState(state) {
    if (!state || typeof state !== "object") return false;
    const scale = Number.isFinite(state.scale) ? state.scale : 1;
    const x = Number.isFinite(state.x) ? state.x : 0;
    const y = Number.isFinite(state.y) ? state.y : 0;
    const rotate = Number.isFinite(state.rotate) ? state.rotate : 0;
    return Math.abs(scale - 1) > SCALE_SNAP_EPSILON || x !== 0 || y !== 0 || rotate % 360 !== 0;
  }
  function formatZoomPercent(scale) {
    const safe = Number.isFinite(scale) && scale > 0 ? scale : 1;
    return `${Math.round(safe * 100)}%`;
  }
  function createInitialState() {
    return {
      scale: 1,
      rotate: 0,
      x: 0,
      y: 0,
      isDragging: false,
      dragMoved: false,
      originX: 0,
      originY: 0,
      startX: 0,
      startY: 0,
      activePointerId: null
    };
  }
  function isTransparentColor(color) {
    if (!color || color === "transparent") return true;
    const match = color.match(/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)$/i);
    return Boolean(match && Number(match[1]) === 0);
  }
  function findOpaqueBackground(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = window.getComputedStyle(cur).backgroundColor;
      if (!isTransparentColor(bg)) return bg;
      cur = cur.parentElement;
    }
    const bodyBg = document.body ? window.getComputedStyle(document.body).backgroundColor : "";
    if (!isTransparentColor(bodyBg)) return bodyBg;
    const htmlBg = document.documentElement ? window.getComputedStyle(document.documentElement).backgroundColor : "";
    if (!isTransparentColor(htmlBg)) return htmlBg;
    return "#000";
  }
  function createViewerModule(deps = {}) {
    const store = deps.storage || storage;
    const routeBus = deps.router || router;
    let enabled = store.get(STORAGE_KEYS.VIEWER_ENABLED) !== "0";
    let initialized = false;
    let destroyed = false;
    let active = false;
    let menuOpen = false;
    let pausedForSubDialog = false;
    let state = createInitialState();
    let suppressNextClick = false;
    let suppressClickTimer = 0;
    let activeModal = null;
    let activeElement = null;
    let dragTarget = null;
    let toolbar = null;
    let zoomLabelEl = null;
    let lastToolbarLeft = "";
    let lastToolbarBottom = "";
    let lastHref = typeof location !== "undefined" ? location.href : "";
    let unsubRouter = null;
    let waitObserver = null;
    let waitTimer = 0;
    let modalObserver = null;
    let modalResizeObserver = null;
    let modalMoTimer = 0;
    let routeRecheckTimer = 0;
    let layoutRafId = 0;
    let windowListenersBound = false;
    const touchedElements = /* @__PURE__ */ new Set();
    const savedStyles = /* @__PURE__ */ new Map();
    let baseTransforms = /* @__PURE__ */ new WeakMap();
    function track(el) {
      if (el) touchedElements.add(el);
    }
    function put(el, prop, val, pri) {
      if (!el || !el.style) return;
      let rec = savedStyles.get(el);
      if (!rec) {
        rec = /* @__PURE__ */ new Map();
        savedStyles.set(el, rec);
      }
      if (!rec.has(prop)) {
        rec.set(prop, [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
      }
      if (val === "" || val == null) el.style.removeProperty(prop);
      else el.style.setProperty(prop, val, pri || "");
    }
    function restoreProp(el, prop) {
      const rec = savedStyles.get(el);
      if (!rec || !rec.has(prop)) return;
      const orig = rec.get(prop);
      el.style.removeProperty(prop);
      if (orig[0]) el.style.setProperty(prop, orig[0], orig[1]);
      rec.delete(prop);
      if (rec.size === 0) savedStyles.delete(el);
    }
    function restoreAllStyles() {
      savedStyles.forEach((rec, el) => {
        if (!el || !el.style) return;
        rec.forEach((orig, prop) => {
          el.style.removeProperty(prop);
          if (orig[0]) el.style.setProperty(prop, orig[0], orig[1]);
        });
      });
      savedStyles.clear();
    }
    function isInsideScrollable(element, boundary) {
      let el = element;
      while (el && el !== boundary && el !== document.body && el !== document.documentElement) {
        const style = window.getComputedStyle(el);
        if ((style.overflowY === "auto" || style.overflowY === "scroll") && el.scrollHeight > el.clientHeight) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    }
    function isPhotoDialog(dialog, rect) {
      if (rect.width < window.innerWidth * 0.6 || rect.height < window.innerHeight * 0.6) {
        return false;
      }
      const sidebar = getSidebar(dialog);
      const composers = dialog.querySelectorAll('[data-testid="tweetTextarea_0"]');
      for (let i = 0; i < composers.length; i++) {
        if (!sidebar || !sidebar.contains(composers[i])) {
          return false;
        }
      }
      return Boolean(
        dialog.querySelector('img[src*="twimg.com"], div[style*="background-image"][style*="twimg.com"]')
      );
    }
    function isBlockingSubDialog(dialog, rect) {
      if (dialog.getAttribute("aria-modal") === "true") return true;
      if (dialog.querySelector('[data-testid="tweetTextarea_0"]')) return true;
      return rect.width >= window.innerWidth * 0.35 && rect.height >= window.innerHeight * 0.25;
    }
    function inspectDialogs() {
      if (typeof document === "undefined" || typeof window === "undefined") {
        return { photoModal: null, obstructedBySubDialog: false };
      }
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="dialog"]');
      const upperDialogs = [];
      const seen = /* @__PURE__ */ new Set();
      for (let i = dialogs.length - 1; i >= 0; i--) {
        const d = dialogs[i];
        if (seen.has(d)) continue;
        seen.add(d);
        if (d.closest(".xtb-overlay, .xtb-ui")) continue;
        const r = d.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (isPhotoDialog(d, r)) {
          const obstructed = upperDialogs.some(
            (sub) => !d.contains(sub.el) && isBlockingSubDialog(sub.el, sub.rect)
          );
          return { photoModal: d, obstructedBySubDialog: obstructed };
        }
        upperDialogs.push({ el: d, rect: r });
      }
      return { photoModal: null, obstructedBySubDialog: false };
    }
    function getModalContainer() {
      const { photoModal, obstructedBySubDialog } = inspectDialogs();
      if (!photoModal || obstructedBySubDialog) return null;
      return photoModal;
    }
    function isValidSidebar(candidate, modal) {
      if (!candidate || candidate === modal) return false;
      if (activeElement && candidate.contains(activeElement)) return false;
      const modalRect = modal.getBoundingClientRect();
      const r = candidate.getBoundingClientRect();
      if (r.width <= 120 || r.width >= modalRect.width * 0.6) return false;
      if (r.left < modalRect.left + modalRect.width * 0.35) return false;
      return true;
    }
    function getSidebar(modal) {
      if (!modal) return null;
      const selectors = [
        '[data-testid="sidebarColumn"]',
        '[role="complementary"]',
        '[data-viewportview="true"]'
      ];
      for (const sel of selectors) {
        const el = modal.querySelector(sel);
        if (el && isValidSidebar(el, modal)) return el;
      }
      const layoutRow = modal.firstElementChild;
      if (layoutRow && layoutRow.children.length >= 2) {
        for (let i = 0; i < layoutRow.children.length; i++) {
          const col = layoutRow.children[i];
          if (!isValidSidebar(col, modal)) continue;
          const modalRect = modal.getBoundingClientRect();
          const r = col.getBoundingClientRect();
          if (col.querySelector("article") || r.left > modalRect.left + modalRect.width * 0.4) {
            return col;
          }
        }
      }
      return null;
    }
    function getActionGroup(modal) {
      if (!modal) return null;
      const sidebar = getSidebar(modal);
      const legacy = modal.querySelector(
        '[data-testid="like"], [data-testid="unlike"], [data-testid="reply"], [data-testid="retweet"]'
      );
      if (legacy) {
        const group = legacy.closest('[role="group"]');
        if (group && (!sidebar || !sidebar.contains(group))) return group;
      }
      const groups = modal.querySelectorAll('[role="group"]');
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (g.closest("article")) continue;
        if (sidebar && sidebar.contains(g)) continue;
        const r = g.getBoundingClientRect();
        if (r.width > 100 && r.height > 20 && r.top > window.innerHeight * 0.45) return g;
      }
      return null;
    }
    function getAnchorPoint(modal) {
      if (!modal) return null;
      const group = getActionGroup(modal);
      if (group) {
        const rect = group.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          return { x: rect.left + rect.width / 2, y: rect.top };
        }
      }
      const sidebar = getSidebar(modal);
      if (sidebar) {
        const sr = sidebar.getBoundingClientRect();
        if (sr.left > 200) return { x: sr.left / 2, y: window.innerHeight - 48 };
      }
      return null;
    }
    function findCenterElement(modal) {
      if (!modal) return null;
      const sidebar = getSidebar(modal);
      const candidates = Array.from(
        modal.querySelectorAll('img, div[style*="background-image"]')
      ).filter((el) => {
        const style = window.getComputedStyle(el);
        return style.opacity !== "0" && style.visibility !== "hidden" && style.display !== "none";
      });
      const anchor = getAnchorPoint(modal);
      const sidebarLeft = sidebar ? sidebar.getBoundingClientRect().left : 0;
      const stageW = sidebarLeft > 200 ? sidebarLeft : window.innerWidth;
      const centerX = anchor ? anchor.x : stageW / 2;
      const centerY = window.innerHeight / 2;
      let bestCandidate = null;
      let minDistance = Infinity;
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 50 || rect.height < 50) continue;
        if (sidebar && sidebar.contains(el)) continue;
        if (el.closest("article")) continue;
        const dist = Math.hypot(
          rect.left + rect.width / 2 - centerX,
          rect.top + rect.height / 2 - centerY
        );
        if (dist < minDistance) {
          minDistance = dist;
          bestCandidate = el;
        }
      }
      if (!bestCandidate || minDistance >= 650) return null;
      let target = bestCandidate;
      let parent = target.parentElement;
      for (let i = 0; i < 4; i++) {
        if (parent && parent !== modal && parent.tagName === "DIV" && Math.abs(parent.offsetWidth - bestCandidate.offsetWidth) < 50 && Math.abs(parent.offsetHeight - bestCandidate.offsetHeight) < 50) {
          target = parent;
          parent = parent.parentElement;
        } else {
          break;
        }
      }
      return target;
    }
    function ensureActiveElement(modal) {
      const canReuse = activeElement && activeElement.isConnected && modal && modal.contains(activeElement);
      if (canReuse && (isTransformedState(state) || state.isDragging)) {
        return activeElement;
      }
      const found = findCenterElement(modal);
      if (found && found !== activeElement) {
        unbindDrag();
        if (activeElement) restoreProp(activeElement, "cursor");
        activeElement = found;
        bindDrag(activeElement);
        return activeElement;
      }
      if (canReuse) {
        if (dragTarget !== activeElement) bindDrag(activeElement);
        return activeElement;
      }
      return null;
    }
    function updateZoomLabel() {
      if (!zoomLabelEl) return;
      zoomLabelEl.textContent = formatZoomPercent(state.scale);
    }
    function updateToolbarPosition(modal) {
      if (!toolbar || !modal) return;
      const anchor = getAnchorPoint(modal);
      const viewportCenter = window.innerWidth / 2;
      const targetX = anchor ? anchor.x : viewportCenter;
      const needsOffset = Math.abs(targetX - viewportCenter) > 4;
      const nextLeft = needsOffset ? `${Math.round(targetX)}px` : "";
      if (nextLeft !== lastToolbarLeft) {
        if (nextLeft) {
          toolbar.style.setProperty("left", nextLeft);
        } else {
          toolbar.style.removeProperty("left");
        }
        lastToolbarLeft = nextLeft;
      }
      let nextBottom = "";
      const actionGroup = getActionGroup(modal);
      if (actionGroup) {
        const rect = actionGroup.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const rectBottom = Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;
          if (rectBottom > window.innerHeight - 84) {
            nextBottom = `${Math.max(24, Math.round(window.innerHeight - rect.top + 12))}px`;
          }
        }
      }
      if (nextBottom !== lastToolbarBottom) {
        if (nextBottom) {
          toolbar.style.setProperty("bottom", nextBottom);
        } else {
          toolbar.style.removeProperty("bottom");
        }
        lastToolbarBottom = nextBottom;
      }
    }
    function syncToolbarVisibility() {
      if (!toolbar) return;
      const visible = active && enabled && !pausedForSubDialog && !menuOpen;
      toolbar.hidden = !visible;
    }
    function elevateUI(modal) {
      if (!modal) return;
      const sidebar = getSidebar(modal);
      const layoutRow = modal.firstElementChild;
      if (sidebar) {
        put(sidebar, "z-index", String(MODAL_Z_SIDEBAR), "important");
        if (window.getComputedStyle(sidebar).position === "static") {
          put(sidebar, "position", "relative", "important");
        }
        const rect = sidebar.getBoundingClientRect();
        const looksLikeRealPanel = rect.height > 0 && rect.height < window.innerHeight * 4;
        if (looksLikeRealPanel) {
          put(sidebar, "background-color", findOpaqueBackground(sidebar), "important");
        } else {
          restoreProp(sidebar, "background-color");
        }
        track(sidebar);
      }
      const actionGroup = getActionGroup(modal);
      if (actionGroup) {
        let p = actionGroup;
        for (let i = 0; i < 3; i++) {
          if (!p || !p.style || p === modal || p === layoutRow) break;
          if (sidebar && p.parentElement === sidebar.parentElement) break;
          if (activeElement && (p === activeElement || p.contains(activeElement))) break;
          put(p, "z-index", String(MODAL_Z_CONTROLS), "important");
          if (window.getComputedStyle(p).position === "static") {
            put(p, "position", "relative", "important");
          }
          track(p);
          p = p.parentElement;
        }
        put(actionGroup, "background", "rgba(0,0,0,0.45)", "important");
        put(actionGroup, "backdrop-filter", "blur(8px)", "important");
        put(actionGroup, "-webkit-backdrop-filter", "blur(8px)", "important");
        put(actionGroup, "border", "1px solid rgba(255,255,255,0.15)", "important");
        put(actionGroup, "border-radius", "999px", "important");
        put(actionGroup, "box-shadow", "0 4px 15px rgba(0,0,0,0.3)", "important");
        put(actionGroup, "padding", "8px 18px", "important");
        put(actionGroup, "margin-bottom", "10px", "important");
        track(actionGroup);
      }
      const btns = modal.querySelectorAll(
        '[data-testid="app-bar-back"], [data-testid="app-bar-close"], [data-testid="SideSheet_CloseButton"], button'
      );
      btns.forEach((el) => {
        if (activeElement && (el === activeElement || activeElement.contains(el))) return;
        if (sidebar && sidebar.contains(el)) return;
        if (el.closest("article")) return;
        if (actionGroup && actionGroup.contains(el)) return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.width > 90) return;
        put(el, "background-color", "rgba(0,0,0,0.5)", "important");
        put(el, "border-radius", "9999px", "important");
        put(el, "z-index", String(MODAL_Z_CONTROLS), "important");
        if (window.getComputedStyle(el).position === "static") {
          put(el, "position", "relative", "important");
        }
        track(el);
        let p = el.parentElement;
        for (let i = 0; i < 2; i++) {
          if (!p || !p.style || p === modal || p === layoutRow) break;
          if (sidebar && p.parentElement === sidebar.parentElement) break;
          if (activeElement && (p === activeElement || p.contains(activeElement))) break;
          put(p, "z-index", String(MODAL_Z_CONTROLS), "important");
          track(p);
          p = p.parentElement;
        }
      });
    }
    function unclipParents(element, modal) {
      if (!element) return;
      let node = element;
      for (let i = 0; i < 9; i++) {
        if (!node || node === modal || node === document.body) break;
        if (node.style) {
          const style = window.getComputedStyle(node);
          if (style.overflow !== "visible" || style.overflowX !== "visible" || style.overflowY !== "visible") {
            put(node, "overflow", "visible", "important");
          }
          const hasMask = style.maskImage && style.maskImage !== "none" || style.webkitMaskImage && style.webkitMaskImage !== "none" || style.webkitMask && style.webkitMask !== "none";
          if (hasMask) {
            put(node, "mask", "none");
            put(node, "-webkit-mask", "none");
          }
          track(node);
        }
        node = node.parentElement;
      }
    }
    function hideSiblings(activeEl, modal) {
      if (!modal || !activeEl) return;
      const sidebar = getSidebar(modal);
      const actionGroup = getActionGroup(modal);
      const path = [];
      let current = activeEl;
      while (current && current !== modal && current !== document.body) {
        path.push(current);
        current = current.parentElement;
      }
      const transformed = isTransformedState(state);
      for (const node of path) {
        const parent = node.parentElement;
        if (!parent) continue;
        for (const sibling of Array.from(parent.children)) {
          if (sibling === node) continue;
          if (sidebar && (sibling === sidebar || sibling.contains(sidebar) || sidebar.contains(sibling))) continue;
          if (actionGroup && (sibling === actionGroup || sibling.contains(actionGroup))) continue;
          if (sibling.tagName === "BUTTON" || sibling.querySelector('[data-testid="app-bar-back"], [data-testid="app-bar-close"], button[aria-label]')) {
            continue;
          }
          if (sibling.tagName === "IMG" || sibling.querySelector("img") || sibling.querySelector('div[style*="background-image"]')) {
            if (transformed) {
              sibling.dataset.xtbViewerHidden = "true";
              put(sibling, "opacity", "0", "important");
              put(sibling, "visibility", "hidden", "important");
              put(sibling, "pointer-events", "none", "important");
              track(sibling);
            } else if (sibling.dataset.xtbViewerHidden) {
              restoreProp(sibling, "opacity");
              restoreProp(sibling, "visibility");
              restoreProp(sibling, "pointer-events");
              delete sibling.dataset.xtbViewerHidden;
            }
          }
        }
      }
    }
    function updateTransform() {
      updateZoomLabel();
      const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
      if (!modal) return;
      const target = ensureActiveElement(modal);
      if (!target) return;
      if (!baseTransforms.has(target)) {
        const inlineTransform = target.style.getPropertyValue("transform").trim();
        baseTransforms.set(target, inlineTransform && inlineTransform !== "none" ? inlineTransform : "");
      }
      unclipParents(target, modal);
      if (!isTransformedState(state) && !state.isDragging) {
        hideSiblings(target, modal);
        restoreProp(target, "transform");
        restoreProp(target, "z-index");
        restoreProp(target, "transition");
        return;
      }
      const base = baseTransforms.get(target);
      const deltaTransform = `translate(${state.x}px, ${state.y}px) rotate(${state.rotate}deg) scale(${state.scale})`;
      const combined = base ? `${base} ${deltaTransform}` : deltaTransform;
      put(target, "transform", combined);
      put(target, "transition", state.isDragging ? "none" : "transform 0.1s linear");
      put(target, "z-index", String(MODAL_Z_ACTIVE_MEDIA));
      track(target);
      hideSiblings(target, modal);
      if (target.tagName === "DIV" && target.style.backgroundImage) {
        put(target, "background-size", "contain");
      }
    }
    function forceCleanup() {
      unbindDrag();
      restoreAllStyles();
      touchedElements.forEach((el) => {
        if (el && el.dataset) delete el.dataset.xtbViewerHidden;
      });
      touchedElements.clear();
      baseTransforms = /* @__PURE__ */ new WeakMap();
      state = createInitialState();
      updateZoomLabel();
    }
    function reset() {
      state = createInitialState();
      updateZoomLabel();
      const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
      if (activeElement) {
        if (modal) hideSiblings(activeElement, modal);
        restoreProp(activeElement, "transform");
        restoreProp(activeElement, "z-index");
        restoreProp(activeElement, "transition");
        put(activeElement, "cursor", "grab");
      }
    }
    function retargetIfUntransformed() {
      if (isTransformedState(state) || state.isDragging) return;
      const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
      if (modal) ensureActiveElement(modal);
    }
    function applyStepZoom(delta) {
      retargetIfUntransformed();
      let next = Math.round((state.scale + delta) * 1e4) / 1e4;
      next = Math.max(SCALE_MIN, Math.min(SCALE_MAX, next));
      if (Math.abs(next - 1) <= SCALE_SNAP_EPSILON) next = 1;
      state.scale = next;
      updateTransform();
    }
    function applyStepRotate(deltaDeg) {
      retargetIfUntransformed();
      state.rotate += deltaDeg;
      updateTransform();
    }
    function onPointerDown(e) {
      if (!enabled || !active || pausedForSubDialog || menuOpen) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      state.isDragging = true;
      state.dragMoved = false;
      state.originX = e.clientX;
      state.originY = e.clientY;
      state.startX = e.clientX - state.x;
      state.startY = e.clientY - state.y;
      state.activePointerId = e.pointerId;
      if (dragTarget) {
        put(dragTarget, "cursor", "grabbing");
        try {
          dragTarget.setPointerCapture?.(e.pointerId);
        } catch {
        }
      }
    }
    function onDoubleClick(e) {
      if (!enabled || !active || pausedForSubDialog || menuOpen) return;
      if (!isTransformedState(state)) return;
      e.preventDefault();
      e.stopPropagation();
      reset();
    }
    function bindDrag(el) {
      if (!el || dragTarget === el) return;
      unbindDrag();
      dragTarget = el;
      put(el, "cursor", "grab");
      track(el);
      el.addEventListener("pointerdown", onPointerDown);
      el.addEventListener("dblclick", onDoubleClick);
    }
    function unbindDrag() {
      if (!dragTarget) return;
      try {
        dragTarget.removeEventListener("pointerdown", onPointerDown);
        dragTarget.removeEventListener("dblclick", onDoubleClick);
      } catch {
      }
      dragTarget = null;
    }
    function finishDrag(e, suppressClickIfMoved) {
      if (!state.isDragging) return;
      if (e && state.activePointerId != null && e.pointerId !== state.activePointerId) return;
      const moved = state.dragMoved;
      const pointerId = state.activePointerId;
      state.isDragging = false;
      state.activePointerId = null;
      if (dragTarget) {
        if (pointerId != null) {
          try {
            dragTarget.releasePointerCapture?.(pointerId);
          } catch {
          }
        }
        put(dragTarget, "cursor", "grab");
      }
      if (suppressClickIfMoved && moved) {
        suppressNextClick = true;
        if (suppressClickTimer) clearTimeout(suppressClickTimer);
        suppressClickTimer = setTimeout(() => {
          suppressNextClick = false;
          suppressClickTimer = 0;
        }, 0);
      }
      updateTransform();
    }
    function onPointerMove(e) {
      if (!state.isDragging) return;
      if (state.activePointerId != null && e.pointerId !== state.activePointerId) return;
      if (!state.dragMoved && computeDragMoved(state.originX, state.originY, e.clientX, e.clientY, 4)) {
        state.dragMoved = true;
      }
      state.x = e.clientX - state.startX;
      state.y = e.clientY - state.startY;
      updateTransform();
    }
    function onPointerUp(e) {
      finishDrag(e, true);
    }
    function onPointerCancel(e) {
      finishDrag(e, false);
    }
    function onWindowBlur() {
      finishDrag(null, false);
    }
    function onWindowClickCapture(e) {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      if (suppressClickTimer) {
        clearTimeout(suppressClickTimer);
        suppressClickTimer = 0;
      }
      e.preventDefault();
      e.stopPropagation();
    }
    function onWheel(e) {
      if (!enabled || !active || pausedForSubDialog || menuOpen) return;
      if (!isPhotoRoute(location.pathname)) return;
      if (toolbar && toolbar.contains(e.target)) return;
      const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
      if (!modal) return;
      const sidebar = getSidebar(modal);
      if (sidebar && sidebar.contains(e.target)) return;
      if (isInsideScrollable(e.target, modal)) return;
      const target = ensureActiveElement(modal);
      if (!target) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      state.scale = computeNextScale(state.scale, e.deltaY, e.deltaMode);
      updateTransform();
    }
    function isEditableTarget2(el) {
      if (!el || el.nodeType !== 1) return false;
      const tag = String(el.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
      const ce = el.getAttribute?.("contenteditable");
      if (ce === "" || ce === "true" || ce === "plaintext-only") return true;
      if (el.getAttribute?.("role") === "textbox") return true;
      if (typeof el.closest === "function") {
        return Boolean(el.closest('[contenteditable="true"], [contenteditable=""], [role="textbox"]'));
      }
      return false;
    }
    function onKeyDown(e) {
      if (!enabled || !active || pausedForSubDialog || menuOpen) return;
      if (e.key !== "Escape") return;
      if (isEditableTarget2(e.target)) return;
      if (!isTransformedState(state)) return;
      e.preventDefault();
      e.stopImmediatePropagation?.();
      e.stopPropagation?.();
      reset();
    }
    function bindWindowListeners() {
      if (windowListenersBound) return;
      windowListenersBound = true;
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("blur", onWindowBlur);
      window.addEventListener("click", onWindowClickCapture, true);
      window.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("resize", scheduleLayoutUpdate);
    }
    function unbindWindowListeners() {
      if (!windowListenersBound) return;
      windowListenersBound = false;
      window.removeEventListener("wheel", onWheel, { passive: false });
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("click", onWindowClickCapture, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", scheduleLayoutUpdate);
    }
    function createToolbarButton(iconMarkup, label, onClick) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "xtb-viewerbar__btn";
      btn.setAttribute("aria-label", label);
      btn.title = label;
      const svg = createSvgEl(iconMarkup, "", document);
      if (svg) btn.appendChild(svg);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onClick();
      });
      return btn;
    }
    function createToolbarSep() {
      const sep = document.createElement("span");
      sep.className = "xtb-viewerbar__sep";
      sep.setAttribute("aria-hidden", "true");
      return sep;
    }
    function createToolbar() {
      if (toolbar && toolbar.isConnected) return toolbar;
      const orphan = document.querySelector(".xtb-viewerbar");
      if (orphan && orphan !== toolbar) {
        try {
          orphan.remove();
        } catch {
        }
      }
      toolbar = document.createElement("div");
      toolbar.className = "xtb-viewerbar";
      toolbar.setAttribute("role", "toolbar");
      toolbar.setAttribute("aria-label", L("看图增强工具栏", "Image viewer toolbar"));
      toolbar.hidden = true;
      toolbar.addEventListener("click", (e) => e.stopPropagation());
      zoomLabelEl = document.createElement("span");
      zoomLabelEl.className = "xtb-viewerbar__zoom";
      zoomLabelEl.textContent = formatZoomPercent(state.scale);
      toolbar.appendChild(createToolbarButton(ICONS.zoomOut, L("缩小", "Zoom out"), () => applyStepZoom(-0.2)));
      toolbar.appendChild(zoomLabelEl);
      toolbar.appendChild(createToolbarButton(ICONS.zoomIn, L("放大", "Zoom in"), () => applyStepZoom(0.2)));
      toolbar.appendChild(createToolbarSep());
      toolbar.appendChild(createToolbarButton(ICONS.rotLeft, L("逆时针旋转 90°", "Rotate left 90°"), () => applyStepRotate(-90)));
      toolbar.appendChild(createToolbarButton(ICONS.rotRight, L("顺时针旋转 90°", "Rotate right 90°"), () => applyStepRotate(90)));
      toolbar.appendChild(createToolbarSep());
      toolbar.appendChild(createToolbarButton(ICONS.reset, L("重置", "Reset"), reset));
      (document.body || document.documentElement).appendChild(toolbar);
      return toolbar;
    }
    function buildPane(paneBody) {
      if (!paneBody) return;
      const doc = paneBody.ownerDocument || (typeof document !== "undefined" ? document : null);
      if (!doc) return;
      const section = buildSection(paneBody, L("交互说明", "Controls"));
      const items = [
        {
          label: L("滚轮缩放", "Scroll to zoom"),
          hint: L("在大图区域滚动鼠标滚轮，平滑放大或缩小当前图片。", "Scroll over the photo stage to zoom in or out smoothly.")
        },
        {
          label: L("左键拖拽平移", "Drag to pan"),
          hint: L("按住鼠标左键拖动图片，放大后自由查看细节。", "Hold the left mouse button to pan freely across zoomed photos.")
        },
        {
          label: L("双击或点重置复原", "Double-click or reset"),
          hint: L("双击已变换的图片、按 Esc 或点击重置钮恢复默认视图。", "Double-click a transformed photo, press Esc, or click Reset to restore.")
        },
        {
          label: L("左右旋转 90°", "Rotate 90°"),
          hint: L("点击底部看图工具栏的旋转按钮，逆时针或顺时针旋转。", "Use the bottom viewer bar to rotate counterclockwise or clockwise.")
        }
      ];
      for (const item of items) {
        const row = doc.createElement("div");
        row.className = "xtb-row";
        const textWrap = doc.createElement("div");
        textWrap.className = "xtb-row__text";
        const labelEl = doc.createElement("span");
        labelEl.className = "xtb-row__label";
        labelEl.textContent = item.label;
        const hintEl = doc.createElement("span");
        hintEl.className = "xtb-row__hint";
        hintEl.textContent = item.hint;
        textWrap.appendChild(labelEl);
        textWrap.appendChild(hintEl);
        row.appendChild(textWrap);
        section.appendChild(row);
      }
    }
    function refreshActiveView() {
      if (!enabled || !active || destroyed) return;
      if (!isPhotoRoute(location.pathname)) {
        teardown();
        return;
      }
      const { photoModal, obstructedBySubDialog } = inspectDialogs();
      if (!photoModal) {
        teardown();
        if (isPhotoRoute(location.pathname)) startWaitObserver();
        return;
      }
      if (photoModal !== activeModal) {
        activate(photoModal);
        return;
      }
      pausedForSubDialog = obstructedBySubDialog;
      if (pausedForSubDialog && state.isDragging) {
        finishDrag(null, false);
      }
      syncToolbarVisibility();
      if (pausedForSubDialog) return;
      ensureActiveElement(photoModal);
      elevateUI(photoModal);
      updateToolbarPosition(photoModal);
    }
    function scheduleLayoutUpdate() {
      if (!active || layoutRafId) return;
      if (typeof requestAnimationFrame === "function") {
        layoutRafId = requestAnimationFrame(() => {
          layoutRafId = 0;
          refreshActiveView();
        });
      } else {
        refreshActiveView();
      }
    }
    function scheduleModalRefresh() {
      if (!active || modalMoTimer) return;
      modalMoTimer = setTimeout(() => {
        modalMoTimer = 0;
        refreshActiveView();
      }, MODAL_MO_THROTTLE_MS);
    }
    function disconnectModalObservers() {
      if (modalObserver) {
        try {
          modalObserver.disconnect();
        } catch {
        }
        modalObserver = null;
      }
      if (modalResizeObserver) {
        try {
          modalResizeObserver.disconnect();
        } catch {
        }
        modalResizeObserver = null;
      }
      if (modalMoTimer) {
        clearTimeout(modalMoTimer);
        modalMoTimer = 0;
      }
      if (layoutRafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(layoutRafId);
        layoutRafId = 0;
      }
    }
    function attachModalObservers(modal) {
      disconnectModalObservers();
      if (typeof MutationObserver === "function") {
        modalObserver = new MutationObserver(() => {
          scheduleModalRefresh();
        });
        try {
          modalObserver.observe(modal, { childList: true, subtree: true });
        } catch {
        }
        const layers = document.getElementById("layers");
        if (layers && layers !== modal) {
          try {
            modalObserver.observe(layers, { childList: true });
          } catch {
          }
        }
      }
      if (typeof ResizeObserver === "function") {
        modalResizeObserver = new ResizeObserver(() => {
          scheduleLayoutUpdate();
        });
        try {
          modalResizeObserver.observe(modal);
        } catch {
        }
      }
    }
    function stopWaitObserver() {
      if (waitObserver) {
        try {
          waitObserver.disconnect();
        } catch {
        }
        waitObserver = null;
      }
      if (waitTimer) {
        clearTimeout(waitTimer);
        waitTimer = 0;
      }
    }
    function startWaitObserver() {
      if (waitObserver || !enabled || destroyed || typeof MutationObserver !== "function") return;
      const layers = document.getElementById("layers");
      const target = layers || document.body;
      if (!target) return;
      waitObserver = new MutationObserver(() => {
        if (!enabled || destroyed || !isPhotoRoute(location.pathname)) {
          stopWaitObserver();
          return;
        }
        const { photoModal } = inspectDialogs();
        if (photoModal) {
          stopWaitObserver();
          activate(photoModal);
        }
      });
      try {
        waitObserver.observe(target, layers ? { childList: true, subtree: true } : { childList: true });
      } catch {
        waitObserver = null;
        return;
      }
      waitTimer = setTimeout(() => {
        stopWaitObserver();
      }, WAIT_MODAL_TIMEOUT_MS);
    }
    function clearRouteRecheckTimer() {
      if (routeRecheckTimer) {
        clearTimeout(routeRecheckTimer);
        routeRecheckTimer = 0;
      }
    }
    function activate(modal) {
      stopWaitObserver();
      if (active && activeModal !== modal) {
        forceCleanup();
        activeElement = null;
      }
      active = true;
      activeModal = modal;
      pausedForSubDialog = false;
      createToolbar();
      bindWindowListeners();
      attachModalObservers(modal);
      ensureActiveElement(modal);
      elevateUI(modal);
      lastToolbarLeft = "";
      lastToolbarBottom = "";
      updateToolbarPosition(modal);
      updateZoomLabel();
      syncToolbarVisibility();
    }
    function teardown() {
      active = false;
      pausedForSubDialog = false;
      clearRouteRecheckTimer();
      disconnectModalObservers();
      unbindWindowListeners();
      if (suppressClickTimer) {
        clearTimeout(suppressClickTimer);
        suppressClickTimer = 0;
      }
      suppressNextClick = false;
      if (toolbar) {
        toolbar.hidden = true;
        toolbar.style.removeProperty("left");
        toolbar.style.removeProperty("bottom");
      }
      lastToolbarLeft = "";
      lastToolbarBottom = "";
      forceCleanup();
      activeElement = null;
      activeModal = null;
    }
    function syncRoute() {
      if (destroyed) return;
      const currentHref = typeof location !== "undefined" ? location.href : "";
      const currentPath = typeof location !== "undefined" ? location.pathname : "";
      if (!enabled || !isPhotoRoute(currentPath)) {
        lastHref = currentHref;
        clearRouteRecheckTimer();
        stopWaitObserver();
        if (active) teardown();
        return;
      }
      const hrefChanged = currentHref !== lastHref;
      lastHref = currentHref;
      if (hrefChanged && active) {
        forceCleanup();
        activeElement = null;
      }
      const { photoModal, obstructedBySubDialog } = inspectDialogs();
      if (photoModal) {
        stopWaitObserver();
        if (!active || activeModal !== photoModal) {
          activate(photoModal);
        }
        pausedForSubDialog = obstructedBySubDialog;
        syncToolbarVisibility();
        if (!pausedForSubDialog) {
          ensureActiveElement(photoModal);
          elevateUI(photoModal);
          updateToolbarPosition(photoModal);
        }
        if (hrefChanged) {
          clearRouteRecheckTimer();
          const expectedHref = currentHref;
          routeRecheckTimer = setTimeout(() => {
            routeRecheckTimer = 0;
            if (destroyed || !enabled || !active || pausedForSubDialog) return;
            if (typeof location === "undefined" || location.href !== expectedHref || !isPhotoRoute(location.pathname)) {
              return;
            }
            if (isTransformedState(state) || state.isDragging) return;
            const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
            if (!modal) return;
            ensureActiveElement(modal);
            elevateUI(modal);
            updateToolbarPosition(modal);
          }, ROUTE_RECHECK_DELAY_MS);
        }
        return;
      }
      clearRouteRecheckTimer();
      if (active) teardown();
      startWaitObserver();
    }
    function setEnabled(v) {
      enabled = Boolean(v);
      store.set(STORAGE_KEYS.VIEWER_ENABLED, enabled ? "1" : "0");
      if (enabled) {
        syncRoute();
      } else {
        stopWaitObserver();
        teardown();
      }
    }
    function init() {
      if (initialized || destroyed) return;
      initialized = true;
      unsubRouter = routeBus.onChange(() => {
        syncRoute();
      });
      syncRoute();
    }
    function tick() {
      if (!enabled || destroyed) return;
      const onPhoto = typeof location !== "undefined" && isPhotoRoute(location.pathname);
      if (!onPhoto) {
        if (active || waitObserver) {
          stopWaitObserver();
          teardown();
        }
        return;
      }
      if (!active) {
        const { photoModal } = inspectDialogs();
        if (photoModal) activate(photoModal);
      } else if (!activeModal || !activeModal.isConnected) {
        teardown();
        startWaitObserver();
      }
    }
    function onMenuToggle(open) {
      menuOpen = Boolean(open);
      if (menuOpen && state.isDragging) {
        finishDrag(null, false);
      }
      syncToolbarVisibility();
    }
    function destroy() {
      destroyed = true;
      stopWaitObserver();
      teardown();
      if (unsubRouter) {
        try {
          unsubRouter();
        } catch {
        }
        unsubRouter = null;
      }
      if (toolbar) {
        try {
          toolbar.remove();
        } catch {
        }
        toolbar = null;
      }
      zoomLabelEl = null;
    }
    return {
      id: "viewer",
      get name() {
        return L("看图增强", "Image Viewer");
      },
      get desc() {
        return L(
          "在 X 大图弹窗中支持滚轮缩放、自由拖拽与 90° 旋转。",
          "Zoom, pan, and rotate images smoothly inside X photo modals."
        );
      },
      icon: "viewer",
      isEnabled: () => enabled,
      setEnabled,
      buildPane,
      init,
      tick,
      onMenuToggle,
      destroy
    };
  }

  // src/modules/xblock/rules.js
  var MAX_RULE_LENGTH = 200;
  var MAX_MATCH_TEXT_LENGTH = 4e3;
  var ALLOWED_REGEX_FLAGS = ["i", "m", "s", "u"];
  var REGEX_LITERAL_RE = /^\/(.+)\/([dgimsuvy]*)$/;
  var EMPTY_REGEX_RE = /^\/+\s*([dgimsuvy]*)$/;
  function isRegexRuleValue(value) {
    return typeof value === "string" && REGEX_LITERAL_RE.test(value);
  }
  function getRuleDisplayType(rule) {
    if (!rule || typeof rule !== "object") return "text";
    if (rule.type === "name" || rule.type === "user") return "user";
    if (isRegexRuleValue(rule.value)) return "regex";
    return "text";
  }
  function normalizeRuleType(rawType) {
    if (rawType === "name" || rawType === "user") return "name";
    if (rawType === "content" || rawType === "text" || rawType === "regex") return "content";
    return null;
  }
  function normalizeAndValidateRule(raw) {
    let type;
    let forceRegex = false;
    let rawValue;
    if (typeof raw === "string") {
      rawValue = raw;
    } else if (raw && typeof raw === "object") {
      const mappedType = normalizeRuleType(raw.type);
      if (!mappedType) {
        return { ok: false, error: "invalid-type" };
      }
      if (typeof raw.value !== "string") {
        return { ok: false, error: "invalid-value" };
      }
      type = mappedType;
      forceRegex = raw.type === "regex";
      rawValue = raw.value;
    } else {
      return { ok: false, error: "invalid-input" };
    }
    let trimmed = rawValue.trim();
    if (!trimmed) {
      return { ok: false, error: "empty" };
    }
    if (trimmed === "/" || trimmed === "//" || EMPTY_REGEX_RE.test(trimmed)) {
      return { ok: false, error: "empty-regex" };
    }
    if (forceRegex && !REGEX_LITERAL_RE.test(trimmed)) {
      trimmed = `/${trimmed}/i`;
    }
    const match = trimmed.match(REGEX_LITERAL_RE);
    if (match) {
      const pattern = match[1];
      const rawFlags = match[2] || "";
      if (pattern.length > MAX_RULE_LENGTH) {
        return { ok: false, error: "too-long" };
      }
      const safeFlags = ALLOWED_REGEX_FLAGS.filter((f) => rawFlags.includes(f)).join("");
      try {
        new RegExp(pattern, safeFlags);
      } catch (err) {
        return { ok: false, error: err?.message || "invalid-regex" };
      }
      const value = `/${pattern}/${safeFlags}`;
      const res2 = { ok: true, value, isRegex: true, pattern, flags: safeFlags };
      if (type) res2.type = type;
      return res2;
    }
    if (trimmed.length > MAX_RULE_LENGTH) {
      return { ok: false, error: "too-long" };
    }
    const res = { ok: true, value: trimmed, isRegex: false };
    if (type) res.type = type;
    return res;
  }
  function ruleDedupKey(rule) {
    const isRe = isRegexRuleValue(rule.value);
    return `${rule.type}::${isRe ? rule.value : rule.value.toLowerCase()}`;
  }
  function sanitizeRules(list) {
    if (!Array.isArray(list)) return [];
    const seen = /* @__PURE__ */ new Set();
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
  function mergeRuleLists(baseRules, incomingRules) {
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
  function applyRulePatch(diskRules, patch = {}) {
    let rules = sanitizeRules(diskRules);
    if (Array.isArray(patch.remove) && patch.remove.length > 0) {
      const removeKeys = /* @__PURE__ */ new Set();
      for (const item of patch.remove) {
        const res = normalizeAndValidateRule(item);
        if (res.ok && res.type) {
          removeKeys.add(ruleDedupKey({ type: res.type, value: res.value }));
        } else if (item && typeof item.value === "string") {
          const mapped = normalizeRuleType(item.type);
          if (mapped) removeKeys.add(ruleDedupKey({ type: mapped, value: item.value }));
        }
      }
      rules = rules.filter((r) => !removeKeys.has(ruleDedupKey(r)));
    }
    if (Array.isArray(patch.add) && patch.add.length > 0) {
      return mergeRuleLists(rules, patch.add);
    }
    return { rules, added: 0, skippedDup: 0, skippedInvalid: 0 };
  }
  function compileRules(rules) {
    const nameMatchers = [];
    const contentMatchers = [];
    for (const item of Array.isArray(rules) ? rules : []) {
      const res = normalizeAndValidateRule(item);
      if (!res.ok || !res.type) continue;
      const target = res.type === "name" ? nameMatchers : contentMatchers;
      if (res.isRegex) {
        try {
          const re = new RegExp(res.pattern, res.flags);
          target.push({ isRegex: true, re });
        } catch {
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
        }
      } else {
        if (lower === null) lower = text.toLowerCase();
        if (lower.includes(m.kw)) return true;
      }
    }
    return false;
  }
  function matchTweet(compiled, nameText, contentText) {
    if (!compiled) return false;
    if (matchAgainstList(compiled.nameMatchers, nameText)) return true;
    return matchAgainstList(compiled.contentMatchers, contentText);
  }
  function parseImportText(text, defaultType = "content") {
    const fallbackType = defaultType === "name" || defaultType === "user" ? "name" : defaultType === "regex" ? "regex" : "content";
    const trimmed = String(text ?? "").trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((r) => r && typeof r.value === "string" && normalizeRuleType(r.type)).map((r) => ({ type: r.type, value: r.value.trim() })).filter((r) => r.value.length > 0);
      }
    } catch {
    }
    return trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const looksRegex = /^\/.*\/[dgimsuvy]*$/.test(line);
      if (looksRegex) return { type: "content", value: line };
      if (fallbackType === "regex") return { type: "regex", value: line };
      return { type: fallbackType, value: line };
    });
  }
  function isShortDisplayName(name) {
    return Array.from(String(name ?? "").trim()).length <= 1;
  }
  function loadStoredRules(st = storage) {
    const stored = st.getJson(STORAGE_KEYS.FILTER_RULES, [], Array.isArray);
    return sanitizeRules(stored);
  }
  function extractNodeTextWithEmoji(node) {
    if (!node) return "";
    if (node.nodeType === 3) return node.nodeValue || "";
    if (node.nodeType !== 1) return "";
    const tag = String(node.tagName || "").toUpperCase();
    if (tag === "TIME" || tag === "SVG") return "";
    if (node.classList?.contains?.("xtb-qb-btn")) return "";
    if (tag === "IMG") {
      return typeof node.getAttribute === "function" ? node.getAttribute("alt") || "" : node.alt || "";
    }
    let out = "";
    const children = node.childNodes || [];
    for (let i = 0; i < children.length; i += 1) {
      out += extractNodeTextWithEmoji(children[i]);
    }
    return out;
  }
  function isInsideQuotedTweet(node, article) {
    let cur = node?.parentElement;
    while (cur && cur !== article) {
      if (String(cur.tagName || "").toUpperCase() === "ARTICLE") return true;
      const role = typeof cur.getAttribute === "function" ? cur.getAttribute("role") : null;
      if (role === "link" && typeof cur.querySelector === "function") {
        if (cur.querySelector('[data-testid="User-Name"]') || cur.querySelector('[data-testid="Tweet-User-Avatar"]')) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }
  function belongsToArticle(node, article) {
    if (!node || !article) return false;
    if (typeof node.closest === "function" && node.closest("article") !== article) {
      return false;
    }
    return !isInsideQuotedTweet(node, article);
  }
  function extractDisplayName(article) {
    if (!article || typeof article.querySelector !== "function") return null;
    const userNameBlock = article.querySelector('[data-testid="User-Name"]');
    if (userNameBlock && belongsToArticle(userNameBlock, article)) {
      const links2 = userNameBlock.querySelectorAll('a[href^="/"]');
      let firstNonEmpty = "";
      for (let i = 0; i < links2.length; i += 1) {
        const a = links2[i];
        if (typeof a.querySelector === "function" && a.querySelector("time")) continue;
        const text = extractNodeTextWithEmoji(a).trim();
        if (!text) continue;
        if (!firstNonEmpty) firstNonEmpty = text;
        const href = a.getAttribute("href") || "";
        const handle = href.slice(1).split("/")[0].toLowerCase();
        if (!handle || text.toLowerCase() !== "@" + handle) {
          return { host: userNameBlock, name: text };
        }
      }
      if (firstNonEmpty) {
        return { host: userNameBlock, name: firstNonEmpty };
      }
      const firstLine = userNameBlock.querySelector("div:first-child") || userNameBlock;
      const fallback = extractNodeTextWithEmoji(firstLine).trim();
      return { host: userNameBlock, name: fallback };
    }
    const links = article.querySelectorAll('a[href^="/"]');
    for (let i = 0; i < links.length; i += 1) {
      const a = links[i];
      if (!belongsToArticle(a, article)) continue;
      if (typeof a.closest === "function" && a.closest('div[dir="auto"]')) continue;
      const href = a.getAttribute("href") || "";
      if (!/^\/[A-Za-z0-9_]{1,30}$/.test(href)) continue;
      const dn = a.querySelector('div[dir="auto"]');
      const name = dn ? extractNodeTextWithEmoji(dn).trim() : "";
      if (name) {
        const host = a.parentElement?.parentElement || a.parentElement;
        return { host, name };
      }
    }
    return null;
  }
  function collectTweetTexts(article) {
    if (!article || typeof article.querySelectorAll !== "function") {
      return { nameText: "", contentText: "" };
    }
    let nameText = "";
    const userNameBlocks = article.querySelectorAll('[data-testid="User-Name"]');
    let foundLegacyName = false;
    for (let i = 0; i < userNameBlocks.length; i += 1) {
      const block = userNameBlocks[i];
      if (!belongsToArticle(block, article)) continue;
      foundLegacyName = true;
      const t = extractNodeTextWithEmoji(block).trim();
      if (t) nameText += t + " ";
    }
    if (!foundLegacyName) {
      const links = article.querySelectorAll('a[href^="/"]');
      for (let i = 0; i < links.length; i += 1) {
        const a = links[i];
        if (!belongsToArticle(a, article)) continue;
        if (typeof a.closest === "function" && a.closest('div[dir="auto"]')) continue;
        const href = a.getAttribute("href") || "";
        if (!/^\/[A-Za-z0-9_]{1,30}$/.test(href)) continue;
        const dn = a.querySelector('div[dir="auto"]');
        if (dn) nameText += extractNodeTextWithEmoji(dn) + " ";
        const spans = a.querySelectorAll("span");
        for (let j = 0; j < spans.length; j += 1) {
          const sp = spans[j];
          if (!sp.children || sp.children.length === 0) {
            const t = (sp.textContent || "").trim();
            if (t.startsWith("@")) nameText += t + " ";
          }
        }
      }
    }
    let contentText = "";
    const tweetTexts = article.querySelectorAll('[data-testid="tweetText"]');
    let foundTweetText = false;
    for (let i = 0; i < tweetTexts.length; i += 1) {
      const block = tweetTexts[i];
      if (!belongsToArticle(block, article)) continue;
      foundTweetText = true;
      const t = extractNodeTextWithEmoji(block).trim();
      if (t) contentText += t + " ";
    }
    if (!foundTweetText) {
      const candidates = article.querySelectorAll('div[dir="auto"]');
      const collected = /* @__PURE__ */ new Set();
      for (let i = 0; i < candidates.length; i += 1) {
        const block = candidates[i];
        if (!belongsToArticle(block, article)) continue;
        if (typeof block.closest === "function") {
          if (block.closest('[data-testid="socialContext"]') || block.closest('[data-testid="User-Name"]') || block.closest("time") || block.closest("a")) {
            continue;
          }
        }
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
        if (t) contentText += t + " ";
      }
    }
    return { nameText: nameText.trim(), contentText: contentText.trim() };
  }

  // src/modules/xblock/webdav.js
  var WEBDAV_FIXED_SUBPATH = "Xtoolbox/rules.json";
  var CLOUD_CHECK_INTERVAL = 5 * 60 * 1e3;
  var DEFAULT_WEBDAV_TIMEOUT = 15e3;
  function encodeWebdavSubpath(subpath = WEBDAV_FIXED_SUBPATH) {
    return String(subpath).split("/").filter(Boolean).map((seg) => encodeURIComponent(seg)).join("/");
  }
  function stripUrlCredentials(rawUrl) {
    if (!rawUrl) return "";
    try {
      const u = new URL(String(rawUrl));
      u.username = "";
      u.password = "";
      return u.href;
    } catch {
      return String(rawUrl).replace(/\/\/[^/@\s]+@/g, "//***@");
    }
  }
  function isLoopbackHost(hostname) {
    const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    return h === "localhost" || h === "127.0.0.1" || h === "::1";
  }
  function isPrivateLanHost(hostname) {
    const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (h.endsWith(".local")) return true;
    const parts = h.split(".");
    if (parts.length !== 4) return false;
    const nums = parts.map((p) => /^\d{1,3}$/.test(p) ? Number(p) : -1);
    if (nums.some((n) => n < 0 || n > 255)) return false;
    const [a, b] = nums;
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return false;
  }
  function validateWebdavUrl(rawUrl, { allowInsecureLan = false } = {}) {
    let u;
    try {
      u = new URL(String(rawUrl || "").trim());
    } catch {
      const err2 = new Error(L("WebDAV 地址格式不正确。", "Invalid WebDAV URL."));
      err2.code = "INVALID_URL";
      throw err2;
    }
    if (u.protocol === "https:") {
      return u;
    }
    if (u.protocol === "http:") {
      if (isLoopbackHost(u.hostname)) {
        return u;
      }
      if (isPrivateLanHost(u.hostname)) {
        if (allowInsecureLan) return u;
        const err3 = new Error(
          L(
            "检测到局域网 HTTP 地址（明文传输），需显式确认后才允许使用。",
            "Private network HTTP URL detected. Explicit confirmation is required."
          )
        );
        err3.code = "INSECURE_LAN";
        throw err3;
      }
      const err2 = new Error(
        L(
          "出于安全考虑，WebDAV 必须使用 HTTPS 地址（仅本机回环或已确认局域网允许 HTTP）。",
          "WebDAV requires HTTPS (HTTP is only allowed for localhost or confirmed LAN)."
        )
      );
      err2.code = "INSECURE_HTTP";
      throw err2;
    }
    const err = new Error(L("仅支持 HTTPS/HTTP WebDAV 地址。", "Only HTTPS/HTTP WebDAV URLs are supported."));
    err.code = "UNSUPPORTED_PROTOCOL";
    throw err;
  }
  function buildFullWebdavUrl(base, opts = {}) {
    const trimmed = String(base || "").trim();
    if (!trimmed) return "";
    const u = validateWebdavUrl(trimmed, opts);
    const basePath = u.pathname.replace(/\/+$/, "");
    const encodedSubpath = encodeWebdavSubpath(WEBDAV_FIXED_SUBPATH);
    return `${u.origin}${basePath}/${encodedSubpath}`;
  }
  function normalizeWebdavConfig(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    return {
      base: String(src.base || "").trim(),
      username: String(src.username || ""),
      password: String(src.password || ""),
      autoBackup: Boolean(src.autoBackup),
      allowInsecureLan: Boolean(src.allowInsecureLan),
      lastSyncedHash: typeof src.lastSyncedHash === "string" ? src.lastSyncedHash : ""
    };
  }
  function isPlainObject(val) {
    return Boolean(val && typeof val === "object" && !Array.isArray(val));
  }
  function loadWebdavConfig({ gmStorage: gmStorage2 = gmStorage } = {}) {
    const stored = gmStorage2.getJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, null);
    return isPlainObject(stored) ? normalizeWebdavConfig(stored) : normalizeWebdavConfig(null);
  }
  function saveWebdavConfig(cfg, { gmStorage: gmStorage2 = gmStorage } = {}) {
    const config = normalizeWebdavConfig(cfg);
    const saved = gmStorage2.setJson(GM_STORAGE_KEYS.WEBDAV_CONFIG, config);
    return {
      config,
      saved,
      ephemeral: !gmStorage2.available
    };
  }
  function encodeBasicAuth(user, pass) {
    const raw = `${user || ""}:${pass || ""}`;
    const bytes = new TextEncoder().encode(raw);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return "Basic " + btoa(binary);
  }
  function webdavRequest({ method, url, user = "", pass = "", data, headers, timeout = DEFAULT_WEBDAV_TIMEOUT, allowInsecureLan = false }, deps = {}) {
    const reqFn = deps.requestFn || (typeof GM_xmlhttpRequest === "function" ? GM_xmlhttpRequest : null);
    return new Promise((resolve, reject) => {
      if (typeof reqFn !== "function") {
        reject(new Error(L("当前环境不支持跨域请求。", "Cross-origin requests are not supported here.")));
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
              if (reqUrl.protocol === "https:" && finalParsed.protocol !== "https:") {
                throw new Error("protocol-downgrade");
              }
            } catch {
              const err2 = new Error(
                L(
                  `拦截到不安全的重定向目标：${stripUrlCredentials(res.finalUrl)}`,
                  `Blocked insecure redirect target: ${stripUrlCredentials(res.finalUrl)}`
                )
              );
              err2.code = "INSECURE_REDIRECT";
              reject(err2);
              return;
            }
          }
          if (res && res.status >= 200 && res.status < 300) {
            resolve(res);
            return;
          }
          const status = res?.status ?? 0;
          const snippet = String(res?.responseText || "").trim().slice(0, 200);
          const err = new Error(
            L(`请求失败，状态码 ${status}`, `Request failed (HTTP ${status})`) + (snippet ? `: ${snippet}` : "")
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
          err.code = "NETWORK_ERROR";
          reject(err);
        },
        ontimeout: () => {
          const err = new Error(L("请求超时。", "Request timed out."));
          err.code = "TIMEOUT";
          reject(err);
        },
        onabort: () => {
          const err = new Error(L("请求已中止。", "Request aborted."));
          err.code = "ABORTED";
          reject(err);
        }
      });
    });
  }
  function ensureRemoteDirectories(fileUrl, user, pass, opts = {}, deps = {}) {
    const subpathParts = WEBDAV_FIXED_SUBPATH.split("/").filter(Boolean);
    subpathParts.pop();
    if (subpathParts.length === 0) return Promise.resolve();
    let dirUrls;
    try {
      const u = validateWebdavUrl(fileUrl, opts);
      const fullSegments = u.pathname.split("/").filter(Boolean);
      fullSegments.pop();
      const baseSegments = fullSegments.slice(0, Math.max(0, fullSegments.length - subpathParts.length));
      let acc = baseSegments.length ? "/" + baseSegments.join("/") : "";
      dirUrls = subpathParts.map((seg) => {
        acc += "/" + encodeURIComponent(seg);
        return `${u.origin}${acc}/`;
      });
    } catch (err) {
      return Promise.reject(err);
    }
    let chain = Promise.resolve();
    for (const dirUrl of dirUrls) {
      chain = chain.then(
        () => webdavRequest(
          { method: "MKCOL", url: dirUrl, user, pass, allowInsecureLan: opts.allowInsecureLan },
          deps
        ).catch((err) => {
          if (err && (err.status === 401 || err.status === 403 || err.code === "INSECURE_REDIRECT")) {
            throw err;
          }
        })
      );
    }
    return chain;
  }
  async function testWebdavConnection({ cfg }, deps = {}) {
    const allowInsecureLan = Boolean(cfg?.allowInsecureLan);
    const baseStr = String(cfg?.base || "").trim();
    if (!baseStr) {
      const err = new Error(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."));
      err.code = "MISSING_BASE";
      throw err;
    }
    const parsed = validateWebdavUrl(baseStr, { allowInsecureLan });
    const basePath = parsed.pathname.replace(/\/+$/, "");
    const probeUrl = `${parsed.origin}${basePath}/`;
    try {
      const res = await webdavRequest(
        {
          method: "PROPFIND",
          url: probeUrl,
          user: cfg.username,
          pass: cfg.password,
          headers: { Depth: "0" },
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
              method: "GET",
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
  function hashRules(rules) {
    const normalized = sanitizeRules(rules);
    const keys = normalized.map(ruleDedupKey).sort();
    const payload = keys.join("\n");
    let h1 = 2166136261;
    let h2 = 16777619;
    for (let i = 0; i < payload.length; i += 1) {
      const c = payload.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619) >>> 0;
      h2 ^= c + i & 255;
      h2 = Math.imul(h2, 2246822507) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }
  function diffRuleSets(localRules, remoteRules) {
    const localClean = sanitizeRules(localRules);
    const remoteClean = sanitizeRules(remoteRules);
    const localKeys = new Set(localClean.map(ruleDedupKey));
    const remoteKeys = new Set(remoteClean.map(ruleDedupKey));
    const remoteOnly = remoteClean.filter((r) => !localKeys.has(ruleDedupKey(r)));
    const localOnly = localClean.filter((r) => !remoteKeys.has(ruleDedupKey(r)));
    return { localClean, remoteClean, remoteOnly, localOnly };
  }
  async function backupRulesToWebdav({ cfg, localRules, silent = false, force = false }, deps = {}) {
    const cleanLocal = sanitizeRules(localRules);
    if (cleanLocal.length === 0 && !force) {
      return { status: "skipped-empty", hash: hashRules(cleanLocal) };
    }
    const allowInsecureLan = Boolean(cfg.allowInsecureLan);
    const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
    if (!fullUrl) {
      const err = new Error(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."));
      err.code = "MISSING_BASE";
      throw err;
    }
    if (!force) {
      let remoteRes = null;
      try {
        remoteRes = await webdavRequest(
          { method: "GET", url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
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
        }
        if (parsed) {
          const { remoteClean, remoteOnly } = diffRuleSets(cleanLocal, parsed);
          const remoteHash = hashRules(remoteClean);
          const cloudChanged = !cfg.lastSyncedHash || remoteHash !== cfg.lastSyncedHash;
          if (cloudChanged && remoteOnly.length > 0) {
            return {
              status: "conflict",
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
        method: "PUT",
        url: fullUrl,
        user: cfg.username,
        pass: cfg.password,
        data: JSON.stringify(cleanLocal),
        headers: { "Content-Type": "application/json" },
        allowInsecureLan
      },
      deps
    );
    const syncedHash = hashRules(cleanLocal);
    const latestCfg = loadWebdavConfig(deps);
    if (latestCfg.base === cfg.base) {
      saveWebdavConfig(Object.assign({}, latestCfg, { lastSyncedHash: syncedHash }), deps);
    }
    return { status: "uploaded", hash: syncedHash };
  }
  async function restoreRulesFromWebdav({ cfg }, deps = {}) {
    const allowInsecureLan = Boolean(cfg.allowInsecureLan);
    const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
    if (!fullUrl) {
      const err = new Error(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."));
      err.code = "MISSING_BASE";
      throw err;
    }
    const res = await webdavRequest(
      { method: "GET", url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
      deps
    );
    let parsed;
    try {
      parsed = JSON.parse(res.responseText);
    } catch {
      throw new Error(L("云端文件格式不正确。", "Invalid cloud file format."));
    }
    if (!Array.isArray(parsed)) {
      throw new Error(L("云端文件格式不正确。", "Invalid cloud file format."));
    }
    const clean = sanitizeRules(parsed);
    const syncedHash = hashRules(clean);
    const latestCfg = loadWebdavConfig(deps);
    if (latestCfg.base === cfg.base) {
      saveWebdavConfig(Object.assign({}, latestCfg, { lastSyncedHash: syncedHash }), deps);
    }
    return { rules: clean, hash: syncedHash };
  }
  async function checkCloudRulesUpdate({ cfg, localRules, dismissedHash = "" }, deps = {}) {
    const allowInsecureLan = Boolean(cfg.allowInsecureLan);
    const fullUrl = buildFullWebdavUrl(cfg.base, { allowInsecureLan });
    if (!fullUrl) return { hasUpdate: false };
    const res = await webdavRequest(
      { method: "GET", url: fullUrl, user: cfg.username, pass: cfg.password, allowInsecureLan },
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
    if (remoteOnly.length === 0 || dismissedHash && remoteHash === dismissedHash) {
      return { hasUpdate: false, remoteHash };
    }
    return {
      hasUpdate: true,
      remoteRules: remoteClean,
      remoteOnly,
      remoteHash
    };
  }

  // src/modules/xblock/index.js
  var MODULE_ID = "block";
  var HIDE_CLASS = "xtb-hide-filter";
  var QB_CLASS = "xtb-qb-btn";
  var BANNER_UPDATE_ID = "block-cloud-update";
  var BANNER_CONFLICT_ID = "block-cloud-conflict";
  var MAX_COUNTED_IDS = 3e3;
  var SCAN_THROTTLE_MS = 80;
  var SCAN_MAX_WAIT_MS = 200;
  var AUTO_BACKUP_DELAY_MS = 6e4;
  function readStats() {
    const raw = storage.getJson(STORAGE_KEYS.FILTER_STATS, null);
    const total = Number.isInteger(raw?.total) && raw.total >= 0 ? raw.total : 0;
    const lastCloudCheck = Number.isFinite(raw?.lastCloudCheck) && raw.lastCloudCheck >= 0 ? raw.lastCloudCheck : 0;
    const countedIds = Array.isArray(raw?.countedIds) ? raw.countedIds.filter((id) => typeof id === "string" && id).slice(-MAX_COUNTED_IDS) : [];
    return { total, countedIds, lastCloudCheck };
  }
  function createXBlockModule() {
    let enabled = storage.get(STORAGE_KEYS.FILTER_ENABLED) === "1";
    let rulesList = [];
    let rulesVersion = 0;
    let compiledRules = compileRules([]);
    let activeFilter = "all";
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
    let dismissedCloudHash = "";
    let warnedEphemeral = false;
    let articleCache = /* @__PURE__ */ new WeakMap();
    const countedEls = /* @__PURE__ */ new WeakSet();
    const initialStats = readStats();
    let totalHiddenCount = initialStats.total;
    let lastCloudCheckAt = initialStats.lastCloudCheck;
    const countedIds = new Set(initialStats.countedIds);
    function toast(msg, tone = "info") {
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
      }, 1e3);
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
        if (oldest === void 0) break;
        countedIds.delete(oldest);
      }
      return true;
    }
    function tweetIdOf(article) {
      if (!article || typeof article.querySelectorAll !== "function") return null;
      const times = article.querySelectorAll("time");
      for (let i = 0; i < times.length; i += 1) {
        const t = times[i];
        if (t.closest?.("article") !== article || isInsideQuotedTweet(t, article)) continue;
        const anchor = t.closest?.('a[href*="/status/"]');
        if (anchor && anchor.closest?.("article") === article && !isInsideQuotedTweet(anchor, article)) {
          const m = (anchor.getAttribute("href") || "").match(/\/status\/(\d+)/);
          if (m) return m[1];
        }
      }
      const links = article.querySelectorAll('a[href*="/status/"]');
      for (let i = 0; i < links.length; i += 1) {
        const a = links[i];
        if (a.closest?.("article") !== article || isInsideQuotedTweet(a, article)) continue;
        const m = (a.getAttribute("href") || "").match(/\/status\/(\d+)/);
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
      if (!e || e.key !== STORAGE_KEYS.FILTER_RULES && e.key !== null) return;
      setRulesInMemory(loadStoredRules(storage));
      if (paneRoot) renderRuleList();
      if (enabled) {
        unhideAll();
        scanAndHideTweets();
      }
    }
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
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        return navigator.clipboard.writeText(str);
      }
      return new Promise((resolve, reject) => {
        try {
          const ta = document.createElement("textarea");
          ta.value = str;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          const ok = typeof document.execCommand === "function" && document.execCommand("copy");
          document.body.removeChild(ta);
          if (ok) resolve();
          else reject(new Error("copy-failed"));
        } catch (err) {
          reject(err);
        }
      });
    }
    function unhideAll() {
      if (typeof document === "undefined") return;
      document.querySelectorAll(`.${HIDE_CLASS}`).forEach((el) => {
        el.classList.remove(HIDE_CLASS);
      });
    }
    function removeQuickBlockButtons() {
      if (typeof document === "undefined") return;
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
      if (code === "empty" || code === "empty-regex") {
        return L("规则不能为空或仅包含斜杠。", "Rule cannot be empty or bare slashes.");
      }
      if (code === "too-long") {
        return L("规则长度不能超过 200 个字符。", "Rule length cannot exceed 200 characters.");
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
        toast(L("WebDAV 正在同步中，请稍候…", "WebDAV sync in progress..."), "info");
        return;
      }
      const cfg = loadWebdavConfig({ gmStorage });
      if (!cfg.base) {
        toast(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."), "err");
        return;
      }
      webdavBusy = true;
      setWebdavButtonsDisabled(true);
      try {
        await testWebdavConnection({ cfg }, { gmStorage });
        toast(L("WebDAV 连接正常。", "WebDAV connection succeeded."), "ok");
      } catch (err) {
        if (err && err.code === "INSECURE_LAN") {
          const allow = confirm(
            L(
              "检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续测试吗？",
              "Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?"
            )
          );
          if (allow) {
            saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { gmStorage });
            webdavBusy = false;
            setWebdavButtonsDisabled(false);
            return await runTestConnection();
          }
        }
        toast(L("连接失败：", "Connection failed: ") + (err?.message || String(err)), "err");
      } finally {
        webdavBusy = false;
        setWebdavButtonsDisabled(false);
      }
    }
    async function runBackup({ silent = false, force = false } = {}) {
      if (webdavBusy) {
        if (!silent) toast(L("WebDAV 正在同步中，请稍候…", "WebDAV sync in progress..."), "info");
        return;
      }
      syncRulesFromStorage();
      const cfg = loadWebdavConfig({ gmStorage });
      if (!cfg.base) {
        if (!silent) toast(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."), "err");
        return;
      }
      if (rulesList.length === 0 && !force) {
        if (silent) return;
        const ok = confirm(
          L(
            "当前本地规则为空，确定要用空列表覆盖云端备份吗？",
            "Local rules are empty. Overwrite cloud backup with an empty list?"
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
        if (result.status === "skipped-empty") return;
        if (result.status === "conflict") {
          const addedCount = result.remoteOnly.length;
          if (hostApi?.showBanner) {
            const bannerEl = hostApi.showBanner(MODULE_ID, {
              id: BANNER_CONFLICT_ID,
              tone: "warn",
              text: L(
                `云端备份包含 ${addedCount} 条本地没有的新规则，为防误覆盖请选择处理方式。`,
                `Cloud backup contains ${addedCount} rule(s) missing locally. Choose how to sync.`
              ),
              primaryLabel: L("合并后上传", "Merge & Upload"),
              ghostLabel: L("覆盖云端", "Overwrite"),
              onPrimary: () => {
                hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
                const merged = mutateRules({ add: result.remoteRules });
                if (paneRoot) renderRuleList();
                scanAndHideTweets();
                toast(L(`已合并 ${merged.added} 条规则，正在上传…`, `Merged ${merged.added} rules, uploading...`), "info");
                runBackup({ silent: false, force: true });
              },
              onGhost: () => {
                hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
                runBackup({ silent: false, force: true });
              }
            });
            if (!silent) {
              bannerEl?.scrollIntoView?.({ block: "nearest" });
              toast(
                L(
                  `云端有 ${addedCount} 条新规则，请在面板顶部确认同步方式。`,
                  `Cloud has ${addedCount} new rule(s). Review sync options at the top.`
                ),
                "warn"
              );
            }
          } else if (!silent) {
            toast(
              L(`云端存在 ${addedCount} 条新增规则，已中止覆盖。`, `Cloud has ${addedCount} new rules; overwrite aborted.`),
              "warn"
            );
          }
          return;
        }
        hostApi?.clearBanner?.(MODULE_ID, BANNER_CONFLICT_ID);
        toast(
          silent ? L("已自动备份到 WebDAV。", "Auto-synced to WebDAV.") : L("已备份到 WebDAV。", "Backed up to WebDAV."),
          "ok"
        );
      } catch (err) {
        if (err && err.code === "INSECURE_LAN" && !silent) {
          const allow = confirm(
            L(
              "检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续备份吗？",
              "Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?"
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
          silent ? L("自动备份失败。", "Auto-sync failed.") : L("备份失败：", "Backup failed: ") + (err?.message || String(err)),
          "err"
        );
      } finally {
        webdavBusy = false;
        setWebdavButtonsDisabled(false);
      }
    }
    async function runRestore() {
      if (webdavBusy) {
        toast(L("WebDAV 正在同步中，请稍候…", "WebDAV sync in progress..."), "info");
        return;
      }
      const cfg = loadWebdavConfig({ gmStorage });
      if (!cfg.base) {
        toast(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."), "err");
        return;
      }
      const ok = confirm(
        L(
          "将用云端备份覆盖当前规则清单，本地未备份的改动会丢失，确定继续吗？",
          "Overwrite local rules with cloud backup? Unsaved local changes will be lost."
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
        toast(L("已从 WebDAV 恢复规则。", "Restored rules from WebDAV."), "ok");
      } catch (err) {
        if (err && err.code === "INSECURE_LAN") {
          const allow = confirm(
            L(
              "检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续恢复吗？",
              "Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?"
            )
          );
          if (allow) {
            saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { gmStorage });
            webdavBusy = false;
            setWebdavButtonsDisabled(false);
            return await runRestore();
          }
        }
        toast(L("恢复失败：", "Restore failed: ") + (err?.message || String(err)), "err");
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
      ).then((res) => {
        lastCloudCheckAt = Date.now();
        schedulePersistStats();
        if (!enabled || !res.hasUpdate) return;
        hostApi?.showBanner?.(MODULE_ID, {
          id: BANNER_UPDATE_ID,
          tone: "info",
          text: L(
            `云端有 ${res.remoteOnly.length} 条新规则（云端共 ${res.remoteRules.length} 条 / 本地 ${rulesList.length} 条）。`,
            `Cloud backup has ${res.remoteOnly.length} new rule(s) (cloud: ${res.remoteRules.length}, local: ${rulesList.length}).`
          ),
          primaryLabel: L("合并到本地", "Merge"),
          ghostLabel: L("忽略", "Ignore"),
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
            toast(L(`已合并 ${merged.added} 条新规则。`, `Merged ${merged.added} new rules.`), "ok");
          },
          onGhost: () => {
            dismissedCloudHash = res.remoteHash || "";
            hostApi?.clearBanner?.(MODULE_ID, BANNER_UPDATE_ID);
          }
        });
      }).catch(() => {
        lastCloudCheckAt = Date.now();
        schedulePersistStats();
      });
    }
    function attachQuickBlockButton(article, dnInfo) {
      if (!dnInfo || !dnInfo.host || dnInfo.host.querySelector(`.${QB_CLASS}`)) return;
      const doc = dnInfo.host.ownerDocument || document;
      const qb = doc.createElement("button");
      qb.type = "button";
      qb.className = QB_CLASS;
      const label = L("一键屏蔽此用户名", "Filter this display name");
      qb.title = label;
      qb.setAttribute("aria-label", label);
      const svg = createSvgEl("quickBlock", doc);
      if (svg) qb.appendChild(svg);
      const stop = (e) => {
        e.preventDefault();
        e.stopPropagation();
      };
      qb.addEventListener("pointerdown", stop);
      qb.addEventListener("mousedown", stop);
      qb.addEventListener("click", (e) => {
        stop(e);
        const latest = extractDisplayName(article);
        const displayName = latest?.name?.trim() || "";
        if (!displayName) {
          toast(L("未能提取到有效用户名。", "Could not extract display name."), "err");
          return;
        }
        const validated = normalizeAndValidateRule({ type: "name", value: displayName });
        if (!validated.ok) {
          toast(formatRuleError(validated.error), "err");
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
        const res = mutateRules({ add: [{ type: "name", value: validated.value }] });
        if (res.added > 0) {
          if (paneRoot) renderRuleList();
          scheduleAutoBackup();
        }
        scanAndHideTweets();
        toast(
          res.added === 0 ? L(`「${validated.value}」已在屏蔽列表中。`, `"${validated.value}" is already filtered.`) : L(`已屏蔽用户「${validated.value}」。`, `Filtered "${validated.value}".`),
          res.added === 0 ? "info" : "ok"
        );
      });
      dnInfo.host.appendChild(qb);
    }
    function scanAndHideTweets() {
      if (!enabled || typeof document === "undefined") return;
      const hiddenEls = document.querySelectorAll(`.${HIDE_CLASS}`);
      for (let i = 0; i < hiddenEls.length; i += 1) {
        const el = hiddenEls[i];
        if (!el.matches?.("article") && !el.querySelector?.("article")) {
          el.classList.remove(HIDE_CLASS);
        }
      }
      const scope = document.querySelector('main, main[role="main"]') || document;
      const articles = scope.querySelectorAll("article:not(article article)");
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
          articleCache.set(article, { ver: rulesVersion, sig: "" });
          continue;
        }
        const { nameText, contentText } = collectTweetTexts(article);
        const sig = nameText + "\0" + contentText;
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
      if (observer || typeof MutationObserver !== "function") return;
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
      if (!enabled || typeof document === "undefined") return;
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
        try {
          observer.disconnect();
        } catch {
        }
      }
      observedMain = null;
    }
    function tick() {
      if (!started || !enabled || typeof document === "undefined") return;
      const main = document.querySelector('main, main[role="main"]');
      if (!observedMain || !observedMain.isConnected || main && observedMain !== main) {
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
      if (displayType === "regex") return L("正则", "Regex");
      if (displayType === "user") return L("用户", "User");
      return L("词", "Word");
    }
    function renderRuleList() {
      if (!listEl || !emptyEl) return;
      const doc = paneRoot?.ownerDocument || document;
      updateCountLabel();
      const filtered = activeFilter === "all" ? rulesList : rulesList.filter((rule) => getRuleDisplayType(rule) === activeFilter);
      listEl.textContent = "";
      if (filtered.length === 0) {
        listEl.hidden = true;
        emptyEl.hidden = false;
        emptyEl.textContent = rulesList.length === 0 ? L("暂无屏蔽规则，在上方添加或导入规则", "No filter rules yet. Add or import rules above.") : L("当前分类下暂无规则", "No rules in this category.");
        return;
      }
      listEl.hidden = false;
      emptyEl.hidden = true;
      for (let i = 0; i < filtered.length; i += 1) {
        const rule = filtered[i];
        const displayType = getRuleDisplayType(rule);
        const li = doc.createElement("li");
        li.className = "xtb-rule";
        const typeSpan = doc.createElement("span");
        typeSpan.className = "xtb-rule__type";
        typeSpan.setAttribute("data-type", displayType);
        typeSpan.textContent = ruleTypeLabel(displayType);
        const textSpan = doc.createElement("span");
        textSpan.className = "xtb-rule__text";
        textSpan.textContent = rule.value;
        textSpan.title = rule.value;
        const delBtn = doc.createElement("button");
        delBtn.type = "button";
        delBtn.className = "xtb-iconbtn xtb-rule__del";
        delBtn.setAttribute("aria-label", L(`删除规则 ${rule.value}`, `Remove rule ${rule.value}`));
        const closeIcon = createSvgEl("close", doc);
        if (closeIcon) delBtn.appendChild(closeIcon);
        delBtn.addEventListener("click", () => {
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
      const defaultType = activeFilter === "user" ? "name" : activeFilter === "regex" ? "regex" : "content";
      const incoming = parseImportText(text, defaultType);
      if (incoming.length === 0) {
        toast(L("未识别到有效规则，请检查格式。", "No valid rules found. Please check the format."), "err");
        return false;
      }
      const result = mutateRules({ add: incoming });
      if (enabled) scanAndHideTweets();
      if (result.added > 0) scheduleAutoBackup();
      let msg = L(`导入完成：新增 ${result.added} 条`, `Imported: ${result.added} added`);
      if (result.skippedDup) msg += L(`，跳过重复 ${result.skippedDup} 条`, `, ${result.skippedDup} duplicates skipped`);
      if (result.skippedInvalid) msg += L(`，跳过无效 ${result.skippedInvalid} 条`, `, ${result.skippedInvalid} invalid skipped`);
      const tone = result.added > 0 ? "ok" : result.skippedInvalid > 0 ? "err" : "info";
      toast(msg + (isZh() ? "。" : "."), tone);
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
      const rulesSection = buildSection(paneBody);
      ownPaneNodes.push(rulesSection);
      const fieldEl = doc.createElement("div");
      fieldEl.className = "xtb-field";
      const groupEl = doc.createElement("div");
      groupEl.className = "xtb-field__group";
      const typeSelect = doc.createElement("select");
      typeSelect.className = "xtb-select";
      typeSelect.setAttribute("aria-label", L("规则类型", "Rule type"));
      const selectOpts = [
        { value: "text", label: L("关键词", "Keyword") },
        { value: "regex", label: L("正则", "Regex") },
        { value: "user", label: L("用户名", "Username") }
      ];
      for (const opt of selectOpts) {
        const o = doc.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        typeSelect.appendChild(o);
      }
      const ruleInput = doc.createElement("input");
      ruleInput.className = "xtb-input";
      ruleInput.type = "text";
      ruleInput.autocomplete = "off";
      ruleInput.spellcheck = false;
      ruleInput.setAttribute("aria-label", L("规则内容", "Rule value"));
      function syncInputPlaceholder() {
        if (typeSelect.value === "regex") {
          ruleInput.placeholder = L("输入正则表达式，如 广告|推广", "Enter regex pattern, e.g. spam|promo");
        } else if (typeSelect.value === "user") {
          ruleInput.placeholder = L("输入用户名或 @handle", "Enter username or @handle");
        } else {
          ruleInput.placeholder = L("输入要屏蔽的关键词", "Enter keyword to filter");
        }
      }
      syncInputPlaceholder();
      typeSelect.addEventListener("change", syncInputPlaceholder);
      const addBtn = doc.createElement("button");
      addBtn.type = "button";
      addBtn.className = "xtb-btn xtb-btn--primary";
      addBtn.textContent = L("添加", "Add");
      groupEl.appendChild(typeSelect);
      groupEl.appendChild(ruleInput);
      fieldEl.appendChild(groupEl);
      fieldEl.appendChild(addBtn);
      rulesSection.appendChild(fieldEl);
      const metaEl = doc.createElement("div");
      metaEl.className = "xtb-rules__meta";
      segControl = buildSegmented(metaEl, {
        ariaLabel: L("按类型筛选规则", "Filter rules by type"),
        value: activeFilter,
        options: [
          { label: L("全部", "All"), value: "all" },
          { label: L("关键词", "Keyword"), value: "text" },
          { label: L("正则", "Regex"), value: "regex" },
          { label: L("用户", "User"), value: "user" }
        ],
        onChange: (next) => {
          activeFilter = next;
          renderRuleList();
        },
        doc
      });
      countEl = doc.createElement("span");
      countEl.className = "xtb-rules__count";
      metaEl.appendChild(countEl);
      rulesSection.appendChild(metaEl);
      listEl = doc.createElement("ul");
      listEl.className = "xtb-rules";
      rulesSection.appendChild(listEl);
      emptyEl = doc.createElement("div");
      emptyEl.className = "xtb-empty";
      rulesSection.appendChild(emptyEl);
      function handleAdd() {
        const raw = ruleInput.value;
        if (!raw.trim()) return;
        const selectedKind = typeSelect.value;
        const validated = normalizeAndValidateRule({ type: selectedKind, value: raw });
        if (!validated.ok) {
          toast(formatRuleError(validated.error), "err");
          return;
        }
        if (validated.type === "name" && !validated.isRegex && isShortDisplayName(validated.value)) {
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
          if (activeFilter !== "all" && activeFilter !== displayType) {
            activeFilter = displayType;
            segControl?.setValue(activeFilter);
          }
          renderRuleList();
          if (enabled) scanAndHideTweets();
          scheduleAutoBackup();
          toast(L("已添加规则。", "Rule added."), "ok");
        } else {
          toast(L(`「${validated.value}」已在屏蔽列表中。`, `"${validated.value}" is already filtered.`), "info");
        }
        ruleInput.value = "";
      }
      addBtn.addEventListener("click", handleAdd);
      ruleInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          handleAdd();
        }
      });
      const actionsRow = doc.createElement("div");
      actionsRow.className = "xtb-actions";
      const exportBtn = doc.createElement("button");
      exportBtn.type = "button";
      exportBtn.className = "xtb-btn xtb-btn--ghost xtb-btn--sm xtb-actions__lead";
      exportBtn.textContent = L("导出规则", "Export");
      const importToggleBtn = doc.createElement("button");
      importToggleBtn.type = "button";
      importToggleBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
      importToggleBtn.textContent = L("导入规则", "Import");
      importToggleBtn.setAttribute("aria-expanded", "false");
      const webdavToggleBtn = doc.createElement("button");
      webdavToggleBtn.type = "button";
      webdavToggleBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
      webdavToggleBtn.textContent = L("WebDAV 同步", "WebDAV");
      webdavToggleBtn.setAttribute("aria-expanded", "false");
      const clearBtn = doc.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "xtb-btn xtb-btn--danger xtb-btn--sm";
      clearBtn.textContent = L("清空规则", "Clear");
      actionsRow.appendChild(exportBtn);
      actionsRow.appendChild(importToggleBtn);
      actionsRow.appendChild(webdavToggleBtn);
      actionsRow.appendChild(clearBtn);
      paneBody.appendChild(actionsRow);
      ownPaneNodes.push(actionsRow);
      const importSection = buildSection(paneBody, L("批量导入规则", "Import Rules"));
      importSection.hidden = true;
      ownPaneNodes.push(importSection);
      const importTextarea = doc.createElement("textarea");
      importTextarea.className = "xtb-input";
      importTextarea.rows = 4;
      importTextarea.style.cssText = "width:100%;height:auto;min-height:88px;padding:8px 12px;resize:vertical;font:inherit;";
      importTextarea.placeholder = L(
        "每行输入一条关键词或 /正则/，也支持粘贴导出的 JSON 数组",
        "One keyword or /regex/ per line, or paste an exported JSON array"
      );
      importTextarea.setAttribute("aria-label", L("导入规则内容", "Rules to import"));
      importSection.appendChild(importTextarea);
      const importActions = doc.createElement("div");
      importActions.className = "xtb-actions";
      importActions.style.borderTop = "0";
      importActions.style.paddingTop = "12px";
      const importCancelBtn = doc.createElement("button");
      importCancelBtn.type = "button";
      importCancelBtn.className = "xtb-btn xtb-btn--ghost xtb-btn--sm";
      importCancelBtn.textContent = L("取消", "Cancel");
      const importConfirmBtn = doc.createElement("button");
      importConfirmBtn.type = "button";
      importConfirmBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
      importConfirmBtn.textContent = L("确认导入", "Import");
      importActions.appendChild(importCancelBtn);
      importActions.appendChild(importConfirmBtn);
      importSection.appendChild(importActions);
      const webdavSection = buildSection(paneBody, L("WebDAV 云同步", "WebDAV Sync"));
      webdavSection.hidden = true;
      ownPaneNodes.push(webdavSection);
      const urlField = doc.createElement("div");
      urlField.className = "xtb-field";
      const webdavBaseInput = doc.createElement("input");
      webdavBaseInput.className = "xtb-input";
      webdavBaseInput.type = "url";
      webdavBaseInput.autocomplete = "off";
      webdavBaseInput.style.flex = "1";
      webdavBaseInput.placeholder = L("WebDAV 根地址，如 https://dav.example.com/", "WebDAV URL, e.g. https://dav.example.com/");
      webdavBaseInput.setAttribute("aria-label", L("WebDAV 根地址", "WebDAV Base URL"));
      urlField.appendChild(webdavBaseInput);
      webdavSection.appendChild(urlField);
      const credField = doc.createElement("div");
      credField.className = "xtb-field";
      credField.style.marginTop = "8px";
      const webdavUserInput = doc.createElement("input");
      webdavUserInput.className = "xtb-input";
      webdavUserInput.type = "text";
      webdavUserInput.autocomplete = "off";
      webdavUserInput.style.flex = "1";
      webdavUserInput.placeholder = L("用户名", "Username");
      webdavUserInput.setAttribute("aria-label", L("WebDAV 用户名", "WebDAV Username"));
      const webdavPassInput = doc.createElement("input");
      webdavPassInput.className = "xtb-input";
      webdavPassInput.type = "password";
      webdavPassInput.autocomplete = "new-password";
      webdavPassInput.style.flex = "1";
      webdavPassInput.placeholder = L("密码或应用授权码", "Password or app token");
      webdavPassInput.setAttribute("aria-label", L("WebDAV 密码", "WebDAV Password"));
      credField.appendChild(webdavUserInput);
      credField.appendChild(webdavPassInput);
      webdavSection.appendChild(credField);
      const savedCfg = loadWebdavConfig({ gmStorage });
      webdavBaseInput.value = savedCfg.base || "";
      webdavUserInput.value = savedCfg.username || "";
      webdavPassInput.value = savedCfg.password || "";
      const autoBackupRow = buildSwitchRow(webdavSection, {
        label: L("自动备份到云端", "Auto-backup to cloud"),
        hint: L("停止编辑 1 分钟后自动同步", "Sync 1 minute after editing stops"),
        checked: Boolean(savedCfg.autoBackup),
        onChange: () => {
          persistWebdavCfg();
        }
      });
      if (!gmStorage.available) {
        const warnHint = doc.createElement("span");
        warnHint.className = "xtb-row__hint";
        warnHint.textContent = L(
          "当前环境不支持 GM 安全存储，WebDAV 配置无法持久保存，仅在本次页面有效。",
          "GM storage unavailable: WebDAV settings cannot be persisted and apply to this session only."
        );
        webdavSection.appendChild(warnHint);
      }
      const webdavActions = doc.createElement("div");
      webdavActions.className = "xtb-actions";
      webdavActions.style.borderTop = "0";
      webdavActions.style.paddingTop = "12px";
      const testBtn = doc.createElement("button");
      testBtn.type = "button";
      testBtn.className = "xtb-btn xtb-btn--ghost xtb-btn--sm xtb-actions__lead";
      testBtn.textContent = L("测试连接", "Test");
      const restoreBtn = doc.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
      restoreBtn.textContent = L("从云端恢复", "Restore");
      const backupBtn = doc.createElement("button");
      backupBtn.type = "button";
      backupBtn.className = "xtb-btn xtb-btn--secondary xtb-btn--sm";
      backupBtn.textContent = L("备份到云端", "Backup");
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
            lastSyncedHash: baseChanged ? "" : prev.lastSyncedHash
          },
          { gmStorage }
        );
        if (res.ephemeral && !warnedEphemeral) {
          warnedEphemeral = true;
          toast(
            L(
              "当前环境无 GM 安全存储，WebDAV 凭据无法持久保存，刷新后需重填。",
              "GM storage unavailable: WebDAV credentials cannot be persisted across reloads."
            ),
            "warn"
          );
        }
      }
      webdavBaseInput.addEventListener("change", persistWebdavCfg);
      webdavUserInput.addEventListener("change", persistWebdavCfg);
      webdavPassInput.addEventListener("change", persistWebdavCfg);
      exportBtn.addEventListener("click", () => {
        syncRulesFromStorage();
        renderRuleList();
        const text = JSON.stringify(rulesList);
        copyToClipboard(text).then(() => {
          toast(L("已复制规则 JSON 到剪贴板。", "Rules JSON copied to clipboard."), "ok");
        }).catch(() => {
          prompt(L("自动复制失败，请手动复制：", "Copy manually:"), text);
        });
      });
      importToggleBtn.addEventListener("click", () => {
        const nextOpen = importSection.hidden;
        importSection.hidden = !nextOpen;
        importToggleBtn.setAttribute("aria-expanded", String(nextOpen));
        if (nextOpen) importTextarea.focus();
      });
      importCancelBtn.addEventListener("click", () => {
        importSection.hidden = true;
        importToggleBtn.setAttribute("aria-expanded", "false");
        importTextarea.value = "";
      });
      importConfirmBtn.addEventListener("click", () => {
        const ok = importRulesFromText(importTextarea.value);
        if (ok) {
          importTextarea.value = "";
          importSection.hidden = true;
          importToggleBtn.setAttribute("aria-expanded", "false");
          renderRuleList();
        }
      });
      webdavToggleBtn.addEventListener("click", () => {
        const nextOpen = webdavSection.hidden;
        webdavSection.hidden = !nextOpen;
        webdavToggleBtn.setAttribute("aria-expanded", String(nextOpen));
        if (nextOpen) webdavBaseInput.focus();
      });
      clearBtn.addEventListener("click", () => {
        if (rulesList.length === 0) {
          toast(L("当前没有可清空的规则。", "No rules to clear."), "info");
          return;
        }
        const ok = confirm(
          L(
            "将清空全部本地屏蔽规则，确定继续吗？",
            "Clear all local filter rules? This cannot be undone."
          )
        );
        if (!ok) return;
        clearAllRules();
        activeFilter = "all";
        segControl?.setValue("all");
        renderRuleList();
        unhideAll();
        if (enabled) scanAndHideTweets();
        toast(L("已清空全部规则。", "All rules cleared."), "ok");
      });
      testBtn.addEventListener("click", () => {
        persistWebdavCfg();
        runTestConnection();
      });
      backupBtn.addEventListener("click", () => {
        persistWebdavCfg();
        runBackup({ silent: false });
      });
      restoreBtn.addEventListener("click", () => {
        persistWebdavCfg();
        runRestore();
      });
      setWebdavButtonsDisabled(webdavBusy);
      renderRuleList();
    }
    function setEnabled(v) {
      const next = Boolean(v);
      enabled = next;
      storage.set(STORAGE_KEYS.FILTER_ENABLED, enabled ? "1" : "0");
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
        articleCache = /* @__PURE__ */ new WeakMap();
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
      if (!storageListenerBound && typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("storage", onStorageEvent);
        storageListenerBound = true;
      }
      if (!unsubRouter) {
        unsubRouter = router.onChange(() => {
          if (!enabled) return;
          const main = typeof document !== "undefined" ? document.querySelector('main, main[role="main"]') : null;
          if (!observedMain || !observedMain.isConnected || main && observedMain !== main) {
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
      if (storageListenerBound && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("storage", onStorageEvent);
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
      articleCache = /* @__PURE__ */ new WeakMap();
    }
    return {
      id: MODULE_ID,
      get name() {
        return L("关键词屏蔽", "Keyword Filter");
      },
      get desc() {
        return L(
          "命中关键词、正则或用户名的帖子将被自动折叠。",
          "Collapse posts matching your keywords, regex rules, or usernames."
        );
      },
      icon: "block",
      isEnabled: () => enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildPane,
      destroy
    };
  }

  // src/index.js
  var VERSION = true ? "1.0.0" : "1.0.0";
  var TICK_INTERVAL_MS = 2e3;
  function bootstrap() {
    if (!isTopFrame()) return;
    if (pageWindow.__xtoolbox) return;
    pageWindow.__xtoolbox = VERSION;
    const mods = [
      createMinimalModule(),
      createShortMediaModule(),
      createViewerModule(),
      createXBlockModule()
    ];
    const shell = createShell(mods);
    ensureHideStyles();
    router.start();
    for (const mod of mods) {
      try {
        mod.initEarly?.();
      } catch (err) {
        console.error("[Xtoolbox]", mod.id, err);
      }
    }
    whenBody(() => {
      promoteStylesToHead();
      ensureHideStyles();
      shell.mount();
      for (const mod of mods) {
        try {
          mod.init?.(shell.host);
        } catch (err) {
          console.error("[Xtoolbox]", mod.id, err);
        }
      }
      shell.syncNavActive();
      let tickTimer = null;
      const runTicks = () => {
        if (document.hidden) return;
        try {
          shell.tick?.();
        } catch (err) {
          console.error("[Xtoolbox] shell.tick", err);
        }
        for (const mod of mods) {
          try {
            mod.tick?.();
          } catch (err) {
            console.error("[Xtoolbox]", mod.id, err);
          }
        }
      };
      const stopTicker = () => {
        if (tickTimer !== null) {
          clearInterval(tickTimer);
          tickTimer = null;
        }
      };
      const startTicker = () => {
        if (document.hidden || tickTimer !== null) return;
        tickTimer = setInterval(runTicks, TICK_INTERVAL_MS);
      };
      const onVisibilityChange = () => {
        if (document.hidden) {
          stopTicker();
        } else {
          runTicks();
          startTicker();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      startTicker();
    });
  }
  bootstrap();
})();
