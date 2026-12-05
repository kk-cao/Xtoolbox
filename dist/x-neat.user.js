// ==UserScript==
// @name         X 轻净工具箱 · 极简布局 / 媒体压缩 / 看图增强 / 屏蔽 [测试版]
// @name:en      X Neat · Minimal UI, Compact Media, Image Viewer & Filter [Beta]
// @namespace    https://greasyfork.org/en/users/1551895-piliplan
// @version      4.6.0-beta.2
// @description  低调的 X (Twitter) 清理与增强工具箱：整合极简界面、压缩时间线媒体（含文章封面与多视频轮播）、大图看图增强（滚轮缩放/拖拽/旋转）与本地关键词屏蔽。界面随浏览器语言自动切换中/英文。仅在你主动配置 WebDAV 云备份时才会发起网络请求，无任何数据收集。
// @description:en  A lightweight, low-key cleanup & enhancement toolkit for X (Twitter): Minimal UI, Compact Media (including X Articles & carousels), Image Viewer (zoom/drag/rotate), and local Keyword Filter in one floating hub. Network requests are only made if you configure WebDAV sync.
// @author       kk-cao (forked from PILIPLAN)
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        unsafeWindow
// @connect      *
// @license      MIT
// ==/UserScript==
(() => {
  // src/core/shared.js
  var Z_INDEX = Object.freeze({
    MN_FIXED_NAV: 40,
    VW_ACTIVE_MEDIA: 1e3,
    VW_MODAL_SIDEBAR: 15e3,
    VW_MODAL_CONTROLS: 2e4,
    SM_HOVER_PREVIEW: 2147483630,
    VW_TOOLBAR: 2147483640,
    HUB_ROOT: 2147483645,
    HUB_TOP_BTN: 1,
    HUB_DOCK: 10,
    HUB_PANEL: 20,
    HUB_BANNER: 30,
    HUB_TOAST: 40
  });
  var STORAGE_KEYS = Object.freeze({
    HUB: "x_toolkit_hub_v1",
    ONBOARDED: "x_neat_onboarded_v1",
    XB_RULES: "x_kw_local_filter_v4",
    XB_TOTAL: "x_kw_total_hidden_v1",
    XB_DEFAULT_VER: "x_kw_default_rules_version_v1",
    XB_ENABLED: "x_kw_module_enabled_v1",
    XB_WEBDAV_LEGACY: "x_kw_webdav_config_v1",
    XB_WEBDAV_GM: "x_kw_webdav_config_gm_v1",
    XB_WEBDAV_CHECK: "x_kw_webdav_last_check_v1",
    XB_COUNTED: "x_kw_counted_ids_v1",
    VW_ENABLED: "x_viewer_enabled_v1",
    SM_STATE: "x-short-media-v2",
    MN_SETTINGS: "x_minimal_settings_v1",
    MN_ENABLED: "x_minimal_enabled_v1"
  });
  var GM_STORAGE_KEYS = Object.freeze({
    XB_WEBDAV: STORAGE_KEYS.XB_WEBDAV_GM
  });
  var ICONS = Object.freeze({
    x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    block: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-5.5 0-9.5-4.5-10.5-8 .68-2.37 2.1-4.44 4.05-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c5.5 0 9.5 4.5 10.5 8a12.4 12.4 0 0 1-1.67 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>',
    viewer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4L21 21"/><path d="M10.5 8v5M8 10.5h5"/></svg>',
    minimal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M9.5 3.5v17"/></svg>',
    short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5.5l5 4 5-4" stroke-width="2.3"/><line x1="4" y1="12" x2="20" y2="12" stroke-width="2"/><path d="M7 18.5l5-4 5 4" stroke-width="2.3"/></svg>',
    top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>'
  });
  function createSvgEl(svgOrKey, doc = typeof document !== "undefined" ? document : null) {
    if (!doc || !svgOrKey) return null;
    const markup = Object.prototype.hasOwnProperty.call(ICONS, svgOrKey) ? ICONS[svgOrKey] : String(svgOrKey);
    const tpl = doc.createElement("template");
    tpl.innerHTML = markup.trim();
    return tpl.content.firstElementChild || null;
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
    ".xtk-hide-xb, .xtk-hide-mn-ad { height: 1px !important; min-height: 0 !important; max-height: 1px !important; overflow: hidden !important; visibility: hidden !important; pointer-events: none !important; padding: 0 !important; margin: 0 !important; border: 0 !important; }",
    ".xtk-hide-mn-topic { display: none !important; }"
  ].join("\n");
  function ensureHideStyles(doc = typeof document !== "undefined" ? document : null) {
    return injectStyle("xtk-hide-css", HIDE_CSS, doc);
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
  function buildSection(parent, text) {
    const doc = parent.ownerDocument || document;
    const s = doc.createElement("div");
    s.className = "xtk-sec";
    s.textContent = text;
    parent.appendChild(s);
    return s;
  }
  function buildChipGroup(parent, title, items) {
    if (title) buildSection(parent, title);
    const doc = parent.ownerDocument || document;
    const box = doc.createElement("div");
    box.className = "xtk-chipbox";
    items.forEach((it) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "xtk-tog" + (it.checked ? " on" : "");
      b.textContent = it.label;
      b.setAttribute("aria-pressed", it.checked ? "true" : "false");
      if (it.tip) b.title = it.tip;
      b.addEventListener("click", () => {
        const v = !b.classList.contains("on");
        b.classList.toggle("on", v);
        b.setAttribute("aria-pressed", v ? "true" : "false");
        it.onChange(v);
      });
      box.appendChild(b);
    });
    parent.appendChild(box);
    return box;
  }
  function buildRadioGroup(parent, title, options) {
    if (title) buildSection(parent, title);
    const doc = parent.ownerDocument || document;
    const box = doc.createElement("div");
    box.className = "xtk-chipbox";
    box.setAttribute("role", "radiogroup");
    let current = options.value;
    const buttons = [];
    options.items.forEach((it) => {
      const selected = it.value === current;
      const b = doc.createElement("button");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.className = "xtk-tog" + (selected ? " on" : "");
      b.textContent = it.label;
      b.setAttribute("aria-checked", selected ? "true" : "false");
      if (it.tip) b.title = it.tip;
      b.addEventListener("click", () => {
        if (it.value === current) return;
        current = it.value;
        buttons.forEach((entry) => {
          const on = entry.value === current;
          entry.el.classList.toggle("on", on);
          entry.el.setAttribute("aria-checked", on ? "true" : "false");
        });
        options.onChange?.(current);
      });
      box.appendChild(b);
      buttons.push({ el: b, value: it.value });
    });
    parent.appendChild(box);
    return box;
  }
  function buildSlider(parent, opts) {
    const doc = parent.ownerDocument || document;
    const sec = doc.createElement("div");
    sec.className = "xtk-slider";
    sec.innerHTML = '<div class="xtk-slider-head"><span class="xtk-slider-label"></span><span class="xtk-slider-val"></span></div><input type="range" class="xtk-range" /><div class="xtk-chips"></div>';
    sec.querySelector(".xtk-slider-label").textContent = opts.label;
    const valEl = sec.querySelector(".xtk-slider-val");
    const range = sec.querySelector(".xtk-range");
    range.min = String(opts.min);
    range.max = String(opts.max);
    range.step = String(opts.step);
    const chipBox = sec.querySelector(".xtk-chips");
    const chips = [];
    const commit = opts.onCommit || opts.set;
    const format = typeof opts.format === "function" ? opts.format : (v) => String(v);
    function mark(v) {
      valEl.textContent = format(v);
      chips.forEach((c) => {
        c.el.classList.toggle("active", v === c.value);
      });
    }
    function renderValue(raw) {
      const v = Number.isFinite(raw) ? raw : opts.min;
      mark(v);
      range.value = String(v);
    }
    (opts.presets || []).forEach((p) => {
      const el = doc.createElement("div");
      el.className = "xtk-chip";
      el.textContent = p.label;
      el.addEventListener("click", () => {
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
      if (pendingRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(pendingRaf);
      }
      pendingRaf = 0;
    }
    range.addEventListener("input", () => {
      latest = Number(range.value);
      mark(latest);
      if (typeof opts.onInput !== "function") return;
      if (typeof requestAnimationFrame === "function") {
        if (pendingRaf) return;
        pendingRaf = requestAnimationFrame(() => {
          pendingRaf = 0;
          opts.onInput(latest);
        });
      } else {
        opts.onInput(latest);
      }
    });
    range.addEventListener("change", () => {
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

  // src/hub/hub.css.js
  var HUB_CSS = `
:root,
:root[data-xtk-theme="dark"],
#xtk-root,
#xtk-root[data-theme="dark"]{
  --xtk-primary:#1d9bf0;--xtk-primary-soft:rgba(29,155,240,.16);--xtk-primary-glow:rgba(29,155,240,.42);
  --xtk-danger:#f4212e;--xtk-regex:#8a2be2;
  --xtk-hub-bg:rgba(10,10,10,.82);--xtk-panel:#000;--xtk-inner:#16181c;--xtk-border:#2f3336;
  --xtk-text:#e7e9ea;--xtk-sub:#71767b;--xtk-hover:rgba(255,255,255,.09);--xtk-track:rgba(255,255,255,.2);
  --xtk-shadow:0 8px 28px rgba(255,255,255,.06),0 2px 10px rgba(0,0,0,.6);
}
:root[data-xtk-theme="dim"],
#xtk-root[data-theme="dim"]{
  --xtk-hub-bg:rgba(21,32,43,.86);--xtk-panel:#15202b;--xtk-inner:#1e2732;--xtk-border:#38444d;
  --xtk-text:#f7f9f9;--xtk-sub:#8b98a5;--xtk-hover:rgba(255,255,255,.09);--xtk-track:rgba(255,255,255,.22);
  --xtk-shadow:0 8px 28px rgba(0,0,0,.45);
}
:root[data-xtk-theme="light"],
#xtk-root[data-theme="light"]{
  --xtk-hub-bg:rgba(255,255,255,.9);--xtk-panel:#fff;--xtk-inner:#f7f9f9;--xtk-border:#dde4e8;
  --xtk-text:#0f1419;--xtk-sub:#536471;--xtk-hover:rgba(15,20,25,.07);--xtk-track:rgba(15,20,25,.2);
  --xtk-shadow:0 8px 30px rgba(0,0,0,.16),0 0 1px rgba(0,0,0,.14);
}

#xtk-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:${Z_INDEX.HUB_ROOT};pointer-events:none;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;
  font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased;color:var(--xtk-text);}
#xtk-root,#xtk-root *{box-sizing:border-box;}
#xtk-root button,#xtk-root input,#xtk-root select,#xtk-root textarea{font:inherit;letter-spacing:normal;margin:0;text-transform:none;}

#xtk-root .xtk-hub{position:absolute;z-index:${Z_INDEX.HUB_DOCK};width:40px;display:flex;flex-direction:column;align-items:center;pointer-events:none;
  user-select:none;-webkit-user-select:none;transition:opacity .25s ease,visibility .25s ease,transform .3s ease;}
#xtk-root .xtk-hub.anim-pos{transition:top .28s cubic-bezier(.2,.8,.2,1),opacity .3s ease,transform .3s ease;}
#xtk-root.xtk-evade .xtk-hub,#xtk-root.xtk-evade .xtk-panel,#xtk-root.xtk-evade .xtk-top-btn{opacity:0 !important;visibility:hidden !important;pointer-events:none !important;}
#xtk-root.xtk-evade .xtk-hub *{pointer-events:none !important;}

#xtk-root .xtk-main{position:relative;appearance:none;-webkit-appearance:none;border:1px solid var(--xtk-border);padding:0;width:40px;height:40px;
  border-radius:50%;display:grid;place-items:center;background:var(--xtk-panel);color:var(--xtk-text);cursor:grab;touch-action:none;outline:none;
  box-shadow:var(--xtk-shadow);pointer-events:auto;
  transition:background .22s ease,color .22s ease,border-color .22s ease,transform .15s ease;}
#xtk-root .xtk-main:hover{border-color:var(--xtk-sub);}
#xtk-root .xtk-main:active{cursor:grabbing;transform:scale(.92);}
#xtk-root .xtk-main svg{width:18px;height:18px;display:block;}
#xtk-root .xtk-hub.expanded .xtk-main{background:var(--xtk-primary);border-color:var(--xtk-primary);color:#fff;}

#xtk-root .xtk-subs-wrap{display:grid;grid-template-rows:0fr;width:100%;transition:grid-template-rows .18s cubic-bezier(.2,.9,.3,1);}
#xtk-root .xtk-hub.expanded .xtk-subs-wrap{grid-template-rows:1fr;}
#xtk-root .xtk-subs{overflow:clip;overflow-clip-margin:14px;min-height:0;}
#xtk-root .xtk-subs-in{display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:10px;}

#xtk-root .xtk-sub{position:relative;appearance:none;-webkit-appearance:none;border:1px solid var(--xtk-border);padding:0;width:36px;height:36px;
  border-radius:50%;display:grid;place-items:center;background-color:var(--xtk-panel);color:var(--xtk-sub);cursor:pointer;outline:none;flex-shrink:0;
  box-shadow:var(--xtk-shadow);opacity:0;transform:translateY(-10px) scale(.6);pointer-events:none;
  transition:color .16s ease,background-color .16s ease,border-color .16s ease,box-shadow .2s ease,transform .16s cubic-bezier(.2,.9,.3,1),opacity .12s ease;}
#xtk-root .xtk-hub.expanded .xtk-sub{opacity:1;transform:none;pointer-events:auto;
  transition-delay:0s,0s,0s,0s,calc(var(--i) * 20ms),calc(var(--i) * 20ms);}
#xtk-root .xtk-hub:not(.expanded) .xtk-subs-wrap{transition:grid-template-rows .2s cubic-bezier(.4,0,.2,1) .04s;}
#xtk-root .xtk-hub:not(.expanded) .xtk-sub{transition-delay:0s,0s,0s,0s,calc((var(--n, 4) - 1 - var(--i)) * 18ms),calc((var(--n, 4) - 1 - var(--i)) * 18ms);}
#xtk-root .xtk-sub svg{width:18px;height:18px;display:block;}
#xtk-root .xtk-sub:hover{background-color:color-mix(in srgb,var(--xtk-text) 8%,var(--xtk-panel));color:var(--xtk-text);border-color:var(--xtk-sub);}
#xtk-root .xtk-hub.expanded .xtk-sub:active{transform:scale(.9);transition-delay:0s;}
#xtk-root .xtk-sub.on{color:var(--xtk-primary);border-color:var(--xtk-primary);
  background-color:color-mix(in srgb,var(--xtk-primary) 16%,var(--xtk-panel));
  box-shadow:var(--xtk-shadow),0 0 10px var(--xtk-primary-glow);}
#xtk-root .xtk-sub.open{box-shadow:var(--xtk-shadow),0 0 0 3px var(--xtk-primary-soft);}
#xtk-root .xtk-sub.on.open{box-shadow:var(--xtk-shadow),0 0 0 3px var(--xtk-primary-soft),0 0 10px var(--xtk-primary-glow);}
#xtk-root .xtk-sub:not(.on).open{color:var(--xtk-text);border-color:var(--xtk-sub);}

#xtk-root .xtk-panel{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_PANEL};max-width:calc(100vw - 20px);
  background:var(--xtk-panel);border:1px solid var(--xtk-border);border-radius:16px;
  box-shadow:var(--xtk-shadow);color:var(--xtk-text);pointer-events:none;opacity:0;visibility:hidden;
  transform:translateX(var(--dx,12px)) scale(.97);
  transition:opacity .18s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s linear .26s,background .25s ease,border-color .25s ease;}
#xtk-root .xtk-panel.side-left{--dx:12px;transform-origin:right top;}
#xtk-root .xtk-panel.side-right{--dx:-12px;transform-origin:left top;}
#xtk-root .xtk-panel.show{opacity:1;visibility:visible;pointer-events:auto;transform:none;
  transition:opacity .18s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s,background .25s ease,border-color .25s ease;}
#xtk-root .xtk-panel::after{content:'';position:absolute;top:var(--ay,26px);width:10px;height:10px;background:var(--xtk-panel);
  border:1px solid var(--xtk-border);transform:translateY(-50%) rotate(45deg);}
#xtk-root .xtk-panel.side-left::after{right:-6px;border-left:0;border-bottom:0;}
#xtk-root .xtk-panel.side-right::after{left:-6px;border-right:0;border-top:0;}

#xtk-root .xtk-phead{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 14px;border-bottom:1px solid var(--xtk-border);}
#xtk-root .xtk-picon{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;flex-shrink:0;
  background:var(--xtk-primary-soft);color:var(--xtk-primary);}
#xtk-root .xtk-picon svg{width:17px;height:17px;display:block;}
#xtk-root .xtk-ptitles{flex:1;min-width:0;}
#xtk-root .xtk-ptitle{font-size:14px;font-weight:700;line-height:1.25;}
#xtk-root .xtk-pclose{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--xtk-sub);cursor:pointer;
  font-size:14px;line-height:1;padding:5px 7px;border-radius:7px;transition:background .15s,color .15s;}
#xtk-root .xtk-pclose:hover{background:var(--xtk-hover);color:var(--xtk-text);}
#xtk-root .xtk-pbody{padding:12px 14px 14px;max-height:calc(100vh - 110px);overflow-y:auto;scrollbar-width:thin;transition:opacity .2s ease;}
#xtk-root .xtk-panel.is-off .xtk-pbody{opacity:.5;}

#xtk-root .xtk-switch{position:relative;width:34px;height:20px;flex-shrink:0;cursor:pointer;display:block;}
#xtk-root .xtk-switch input{opacity:0;width:0;height:0;position:absolute;}
#xtk-root .xtk-track{position:absolute;left:0;top:0;right:0;bottom:0;background:var(--xtk-track);border-radius:999px;transition:background .2s ease;}
#xtk-root .xtk-thumb{position:absolute;top:3px;left:3px;width:14px;height:14px;background:#fff;border-radius:50%;
  transition:transform .2s cubic-bezier(.2,.8,.2,1);box-shadow:0 1px 3px rgba(0,0,0,.3);}
#xtk-root .xtk-switch input:checked + .xtk-track{background:var(--xtk-primary);}
#xtk-root .xtk-switch input:checked + .xtk-track .xtk-thumb{transform:translateX(14px);}
#xtk-root .xtk-switch input:focus-visible + .xtk-track{box-shadow:0 0 0 3px var(--xtk-primary-soft);}

#xtk-root .xtk-input,#xtk-root .xtk-select{width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--xtk-border);
  background:var(--xtk-inner);color:var(--xtk-text);outline:none;font-size:13px;transition:border-color .15s;}
#xtk-root .xtk-input:focus,#xtk-root .xtk-select:focus{border-color:var(--xtk-primary);}
#xtk-root .xtk-input-sm{padding:6px 8px;font-size:12px;border-radius:7px;}
#xtk-root .xtk-input::placeholder{color:var(--xtk-sub);}
#xtk-root .xtk-select{width:86px;flex-shrink:0;color:var(--xtk-primary);font-weight:700;cursor:pointer;}
#xtk-root .xtk-textarea{height:64px;resize:vertical;font-size:12px;display:block;font-family:inherit;}
#xtk-root .xtk-btn{white-space:nowrap;appearance:none;-webkit-appearance:none;border:0;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer;
  display:flex;align-items:center;justify-content:center;transition:filter .15s,background .15s,transform .1s;}
#xtk-root .xtk-btn:active{transform:scale(.96);}
#xtk-root .xtk-btn-primary{background:var(--xtk-primary);color:#fff;}
#xtk-root .xtk-btn-primary:hover{filter:brightness(1.1);}
#xtk-root .xtk-btn-ghost{background:transparent;color:var(--xtk-text);border:1px solid var(--xtk-border);}
#xtk-root .xtk-btn-ghost:hover{background:var(--xtk-hover);}
#xtk-root .xtk-btn-flex{flex:1;font-size:12px;padding:6px;}
#xtk-root .xtk-btnrow{display:flex;gap:6px;margin-top:6px;}

#xtk-root .xtk-slider-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:8px;}
#xtk-root .xtk-slider-label{color:var(--xtk-sub);font-weight:500;}
#xtk-root .xtk-slider-val{color:var(--xtk-primary);font-weight:700;background:var(--xtk-primary-soft);padding:1px 7px;border-radius:6px;font-variant-numeric:tabular-nums;}
#xtk-root .xtk-range{-webkit-appearance:none;appearance:none;width:100%;height:4px;background:var(--xtk-track);border-radius:999px;outline:none;display:block;margin:0 0 10px;padding:0;border:0;}
#xtk-root .xtk-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;border-radius:50%;background:var(--xtk-primary);
  cursor:pointer;border:2px solid #fff;box-shadow:0 0 6px var(--xtk-primary-glow);}
#xtk-root .xtk-range::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:var(--xtk-primary);cursor:pointer;border:2px solid #fff;}
#xtk-root .xtk-chips{display:flex;gap:6px;}
#xtk-root .xtk-chip{flex:1;padding:3px 0;font-size:11px;font-weight:600;border-radius:6px;background:var(--xtk-inner);color:var(--xtk-sub);
  border:1px solid var(--xtk-border);cursor:pointer;text-align:center;transition:all .15s ease;}
#xtk-root .xtk-chip:hover{background:var(--xtk-primary-soft);color:var(--xtk-primary);border-color:var(--xtk-primary);}
#xtk-root .xtk-chip.active{background:var(--xtk-primary);color:#fff;border-color:var(--xtk-primary);}
#xtk-root .xtk-sec{font-size:11px;font-weight:700;color:var(--xtk-sub);margin:14px 0 7px;}
#xtk-root .xtk-pbody > .xtk-sec:first-child{margin-top:0;}
#xtk-root .xtk-pbody > .xtk-slider:not(:first-child){margin-top:12px;}
#xtk-root .xtk-chipbox{display:flex;flex-wrap:wrap;gap:6px;}
#xtk-root .xtk-tog{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border-radius:999px;
  border:1px solid var(--xtk-border);background:var(--xtk-inner);color:var(--xtk-sub);font-size:12px;font-weight:600;line-height:1.3;cursor:pointer;
  white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .1s ease;}
#xtk-root .xtk-tog:hover{color:var(--xtk-text);border-color:var(--xtk-sub);}
#xtk-root .xtk-tog:active{transform:scale(.96);}
#xtk-root .xtk-tog.on{background:var(--xtk-primary-soft);border-color:var(--xtk-primary);color:var(--xtk-primary);}
#xtk-root .xtk-tog.on::before{content:'✓';font-size:11px;}

#xtk-root .xtk-toast{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_TOAST};max-width:290px;white-space:normal;background:var(--xtk-panel);border:1px solid var(--xtk-border);
  border-radius:8px;padding:6px 10px;font-size:11px;box-shadow:var(--xtk-shadow);opacity:0;transition:opacity .25s ease;pointer-events:none;}
#xtk-root .xtk-banner{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_BANNER};width:230px;max-width:calc(100vw - 16px);background:var(--xtk-panel);border:1px solid var(--xtk-border);
  border-radius:10px;padding:8px 10px;font-size:11px;box-shadow:var(--xtk-shadow);line-height:1.5;pointer-events:auto;}
#xtk-root .xtk-banner-btns{display:flex;gap:6px;margin-top:6px;}
#xtk-root .xtk-bbtn{flex:1;appearance:none;-webkit-appearance:none;background:transparent;color:var(--xtk-text);text-align:center;padding:4px;border-radius:6px;border:1px solid var(--xtk-border);cursor:pointer;}
#xtk-root .xtk-bbtn:hover{background:var(--xtk-hover);}
#xtk-root .xtk-bbtn-primary{background:var(--xtk-primary);border-color:var(--xtk-primary);color:#fff;font-weight:600;}
#xtk-root .xtk-bbtn-primary:hover{background:var(--xtk-primary);filter:brightness(1.08);}

#xtk-root .xtk-top-btn{position:fixed;bottom:28px;z-index:${Z_INDEX.HUB_TOP_BTN};width:38px;height:38px;border-radius:50%;
  background:var(--xtk-panel);border:1px solid var(--xtk-border);color:var(--xtk-sub);
  box-shadow:var(--xtk-shadow);display:grid;place-items:center;cursor:pointer;outline:none;
  opacity:0;visibility:hidden;pointer-events:none;transform:translateY(12px) scale(.9);
  transition:opacity .22s ease,transform .22s cubic-bezier(.2,.8,.2,1),visibility 0s linear .22s,background .2s,border-color .2s,color .2s;}
#xtk-root .xtk-top-btn.show{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition:opacity .22s ease,transform .22s cubic-bezier(.2,.8,.2,1),visibility 0s;}
#xtk-root .xtk-top-btn:hover{color:var(--xtk-primary);border-color:var(--xtk-primary);background:var(--xtk-primary-soft);}
#xtk-root .xtk-top-btn:active{transform:scale(.92);}
#xtk-root .xtk-top-btn svg{width:18px;height:18px;display:block;}

@media (prefers-reduced-motion: reduce){
  #xtk-root *{transition-duration:.01ms !important;transition-delay:0s !important;}
}
`;
  var hub_css_default = HUB_CSS;

  // src/hub/layout.js
  var HUB_W = 40;
  var PANEL_W = 312;
  function getHubLogicalHeight(expanded, modCount = 4, hubW = HUB_W) {
    const w = Number.isFinite(hubW) && hubW > 0 ? hubW : HUB_W;
    const count = Number.isFinite(modCount) && modCount > 0 ? modCount : 0;
    return expanded ? w + 10 + count * 46 : w;
  }
  function computeHubPos({
    vw,
    vh,
    hubW = HUB_W,
    hubH,
    dockRight = true,
    left,
    top,
    expanded,
    modCount = 4,
    margin = 4,
    dockOffset = 20
  }) {
    const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1024;
    const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 768;
    const w = Number.isFinite(hubW) && hubW > 0 ? hubW : HUB_W;
    const h = Number.isFinite(hubH) && hubH > 0 ? hubH : typeof expanded === "boolean" ? getHubLogicalHeight(expanded, modCount, w) : w;
    const rawTop = Number.isFinite(top) ? top : 68;
    const maxTop = Math.max(margin, safeVh - h - margin);
    const clampedTop = Math.max(margin, Math.min(maxTop, rawTop));
    if (dockRight) {
      const dockedLeft = Math.max(margin, safeVw - w - dockOffset);
      return {
        left: dockedLeft,
        top: clampedTop,
        right: dockOffset,
        dockRight: true
      };
    }
    const rawLeft = Number.isFinite(left) ? left : safeVw - w - dockOffset;
    const maxLeft = Math.max(margin, safeVw - w - margin);
    const clampedLeft = Math.max(margin, Math.min(maxLeft, rawLeft));
    return {
      left: clampedLeft,
      top: clampedTop,
      right: null,
      dockRight: false
    };
  }
  function computeMenuPos({
    vw,
    vh,
    hubRect,
    btnRect = null,
    panelW = PANEL_W,
    panelH = 0,
    gap = 14,
    margin = 10
  }) {
    const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1024;
    const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 768;
    const availW = Math.max(0, safeVw - 2 * margin);
    const effectiveW = Math.max(0, Math.min(Number.isFinite(panelW) && panelW > 0 ? panelW : PANEL_W, availW));
    const effectiveH = Number.isFinite(panelH) && panelH > 0 ? panelH : 0;
    const hr = hubRect || { left: safeVw - HUB_W - 20, right: safeVw - 20, top: 68, width: HUB_W };
    const openLeft = hr.left + hr.width / 2 > safeVw / 2;
    const rawLeft = openLeft ? hr.left - gap - effectiveW : hr.right + gap;
    const maxLeft = Math.max(margin, safeVw - effectiveW - margin);
    const left = Math.max(margin, Math.min(maxLeft, rawLeft));
    const maxTop = Math.max(margin, safeVh - effectiveH - margin);
    const top = Math.max(margin, Math.min(maxTop, Number.isFinite(hr.top) ? hr.top : margin));
    let rawAy = 26;
    if (btnRect && Number.isFinite(btnRect.top) && Number.isFinite(btnRect.height)) {
      rawAy = btnRect.top + btnRect.height / 2 - top;
    }
    const ay = effectiveH >= 44 ? Math.max(22, Math.min(effectiveH - 22, rawAy)) : effectiveH / 2;
    return { left, top, ay, openLeft, width: effectiveW };
  }
  function computeToastPos({
    vw,
    vh,
    hubRect,
    elW = 230,
    elH = 40,
    margin = 8
  }) {
    const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1024;
    const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 768;
    const availW = Math.max(0, safeVw - 2 * margin);
    const rawW = Number.isFinite(elW) && elW > 0 ? elW : 230;
    const w = Math.min(rawW, availW);
    const h = Number.isFinite(elH) && elH > 0 ? elH : 40;
    const hr = hubRect || { left: safeVw - HUB_W - 20, right: safeVw - 20, top: 68, bottom: 108, width: HUB_W };
    let top = hr.top - h - margin;
    if (top < margin) top = hr.bottom + margin;
    if (top + h > safeVh - margin) top = safeVh - h - margin;
    if (top < margin) top = margin;
    const hubOnRight = hr.left + hr.width / 2 > safeVw / 2;
    const rawLeft = hubOnRight ? hr.right - w : hr.left;
    const maxLeft = Math.max(margin, safeVw - w - margin);
    const left = Math.max(margin, Math.min(maxLeft, rawLeft));
    return { left, top };
  }
  function detectThemeFromRgb(bgString) {
    if (typeof bgString !== "string") return null;
    const trimmed = bgString.trim();
    if (!trimmed || trimmed.toLowerCase() === "transparent") return null;
    const match = trimmed.match(
      /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
    );
    if (!match) return null;
    const r = Number(match[1]);
    const g = Number(match[2]);
    const b = Number(match[3]);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    if (match[4] !== void 0) {
      const alpha = match[4].endsWith("%") ? parseFloat(match[4]) / 100 : Number(match[4]);
      if (!Number.isFinite(alpha) || alpha <= 0) return null;
    }
    if (Math.round(r) === 21 && Math.round(g) === 32 && Math.round(b) === 43) return "dim";
    const brightness = (r * 299 + g * 587 + b * 114) / 1e3;
    return brightness < 128 ? "dark" : "light";
  }
  function computeTopBtnPos({
    vw,
    colRect = null,
    fallbackTimelineWidth = 600
  }) {
    const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1024;
    const maxLeft = Math.max(16, safeVw - 50);
    let targetLeft;
    if (colRect && Number.isFinite(colRect.right) && (colRect.width === void 0 || colRect.width > 0)) {
      targetLeft = Math.max(16, Math.min(maxLeft, colRect.right + 12));
    } else {
      const tw = Number.isFinite(fallbackTimelineWidth) && fallbackTimelineWidth > 0 ? fallbackTimelineWidth : 600;
      targetLeft = Math.max(16, Math.min(maxLeft, safeVw / 2 + tw / 2 + 12));
    }
    return {
      left: targetLeft,
      bottom: targetLeft > safeVw - 135 ? 86 : 28
    };
  }

  // src/hub/hub.js
  var PHOTO_PATH_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var ONBOARDING_LEGACY_KEYS = [
    STORAGE_KEYS.HUB,
    STORAGE_KEYS.MN_SETTINGS,
    STORAGE_KEYS.SM_STATE,
    STORAGE_KEYS.XB_RULES
  ];
  function shouldShowOnboarding(st = storage) {
    if (!st || st.has(STORAGE_KEYS.ONBOARDED)) return false;
    return ONBOARDING_LEGACY_KEYS.every((k) => !st.has(k));
  }
  function isPhotoPathname(pathname) {
    return typeof pathname === "string" && PHOTO_PATH_RE.test(pathname);
  }
  function createHub(mods = []) {
    const MODS = Array.isArray(mods) ? mods : [];
    const hub = { left: null, top: null, expanded: false, menu: null, dockRight: true };
    const panels = /* @__PURE__ */ Object.create(null);
    const subBtns = /* @__PURE__ */ Object.create(null);
    let rootEl = null;
    let hubEl = null;
    let topBtnEl = null;
    let mounted = false;
    let collapseTimer = null;
    let animPosTimer = null;
    let evadeTimer = null;
    let onboardTimer = null;
    let scrollRaf = 0;
    let hubHovered = false;
    let themeMO = null;
    let panelRO = null;
    let cleanups = [];
    function getViewportWidth() {
      return document.documentElement?.clientWidth || window.innerWidth;
    }
    function loadHub() {
      const p = storage.getJson(
        STORAGE_KEYS.HUB,
        null,
        (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v)
      );
      if (!p) return;
      if (Number.isFinite(p.left)) hub.left = p.left;
      if (Number.isFinite(p.top)) hub.top = p.top;
      if (typeof p.expanded === "boolean") hub.expanded = p.expanded;
      if (typeof p.menu === "string") hub.menu = p.menu;
      if (typeof p.dockRight === "boolean") hub.dockRight = p.dockRight;
    }
    function saveHub() {
      storage.setJson(STORAGE_KEYS.HUB, hub);
    }
    function applyTheme(t) {
      if (!t) return;
      const docEl = document.documentElement;
      if (docEl && docEl.dataset.xtkTheme !== t) {
        docEl.dataset.xtkTheme = t;
      }
      if (rootEl && rootEl.getAttribute("data-theme") !== t) {
        rootEl.setAttribute("data-theme", t);
      }
    }
    function updateTheme() {
      if (!rootEl) return;
      let detected = null;
      if (document.body) {
        detected = detectThemeFromRgb(getComputedStyle(document.body).backgroundColor || "");
      }
      if (!detected && document.documentElement) {
        detected = detectThemeFromRgb(getComputedStyle(document.documentElement).backgroundColor || "");
      }
      if (detected) applyTheme(detected);
    }
    function placeFloating(el) {
      if (!el || !hubEl) return;
      el.style.left = "0px";
      el.style.top = "0px";
      const pos = computeToastPos({
        vw: getViewportWidth(),
        vh: window.innerHeight,
        hubRect: hubEl.getBoundingClientRect(),
        elW: el.offsetWidth,
        elH: el.offsetHeight
      });
      el.style.left = pos.left + "px";
      el.style.top = pos.top + "px";
    }
    function showToast(message, isError = false, duration = 2200) {
      if (!rootEl) return;
      let toast = rootEl.querySelector(".xtk-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.className = "xtk-toast";
        rootEl.appendChild(toast);
      }
      toast.textContent = String(message ?? "");
      toast.style.color = isError ? "var(--xtk-danger)" : "var(--xtk-text)";
      placeFloating(toast);
      toast.style.opacity = "1";
      clearTimeout(toast._hideTimer);
      toast._hideTimer = setTimeout(() => {
        toast.style.opacity = "0";
      }, duration || 2200);
    }
    function clearBanner(id) {
      if (!rootEl) return;
      const banners = rootEl.querySelectorAll(".xtk-banner");
      banners.forEach((b) => {
        if (id === void 0 || id === null || b.dataset.bannerId === String(id)) {
          b.remove();
        }
      });
    }
    function showBanner({ id, text, primaryLabel, secondaryLabel, onPrimary, onSecondary } = {}) {
      if (!rootEl) return null;
      clearBanner(id);
      const banner = document.createElement("div");
      banner.className = "xtk-banner";
      if (id !== void 0 && id !== null) banner.dataset.bannerId = String(id);
      const msgEl = document.createElement("div");
      msgEl.textContent = String(text ?? "");
      banner.appendChild(msgEl);
      if (primaryLabel || secondaryLabel) {
        const btns = document.createElement("div");
        btns.className = "xtk-banner-btns";
        if (primaryLabel) {
          const okBtn = document.createElement("button");
          okBtn.type = "button";
          okBtn.className = "xtk-bbtn xtk-bbtn-primary";
          okBtn.textContent = String(primaryLabel);
          okBtn.addEventListener("click", () => {
            banner.remove();
            onPrimary?.();
          });
          btns.appendChild(okBtn);
        }
        if (secondaryLabel) {
          const noBtn = document.createElement("button");
          noBtn.type = "button";
          noBtn.className = "xtk-bbtn";
          noBtn.textContent = String(secondaryLabel);
          noBtn.addEventListener("click", () => {
            banner.remove();
            onSecondary?.();
          });
          btns.appendChild(noBtn);
        }
        banner.appendChild(btns);
      }
      rootEl.appendChild(banner);
      placeFloating(banner);
      return banner;
    }
    function isBlockingModalVisible() {
      const modals = document.querySelectorAll('[aria-modal="true"]');
      if (!modals.length) return false;
      const vw = getViewportWidth();
      const vh = window.innerHeight;
      const onPhoto = isPhotoPathname(window.location?.pathname || "");
      const hr = hubEl ? hubEl.getBoundingClientRect() : null;
      for (const el of modals) {
        if (el.closest("#xtk-root")) continue;
        if (onPhoto && (el.querySelector('[data-testid="swipe-to-dismiss"]') || !el.querySelector('[data-testid="tweetTextarea_0"]'))) {
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width < 280 || r.height < 180) continue;
        const isLargeOverlay = r.width >= vw * 0.7 && r.height >= vh * 0.6;
        const overlapsHub = Boolean(
          hr && r.right > hr.left && r.left < hr.right && r.bottom > hr.top && r.top < hr.bottom
        );
        if (isLargeOverlay || overlapsHub) return true;
      }
      return false;
    }
    function searchCoversHub() {
      if (!hubEl || !document.documentElement?.classList.contains("xtk-sb-collapsed")) return false;
      const cols = document.querySelectorAll('aside, [data-testid="sidebarColumn"]');
      let activeCol = null;
      for (const col of cols) {
        if (col.matches(":focus-within") || col.querySelector("input:not(:placeholder-shown)")) {
          activeCol = col;
          break;
        }
      }
      if (!activeCol) return false;
      const c = activeCol.getBoundingClientRect();
      const h = hubEl.getBoundingClientRect();
      return h.right > c.left - 8 && h.left < c.right + 8 && h.top < c.top + 560;
    }
    function syncEvade() {
      if (!rootEl) return;
      const shouldEvade = isBlockingModalVisible() || searchCoversHub();
      rootEl.classList.toggle("xtk-evade", shouldEvade);
      if (shouldEvade && hub.menu) closeMenu();
    }
    function scheduleEvadeCheck() {
      if (evadeTimer) clearTimeout(evadeTimer);
      evadeTimer = setTimeout(() => {
        evadeTimer = null;
        syncEvade();
      }, 80);
    }
    function cancelAnimPos() {
      if (animPosTimer) {
        clearTimeout(animPosTimer);
        animPosTimer = null;
      }
      hubEl?.classList.remove("anim-pos");
    }
    function setHubPos(l, t) {
      if (!hubEl) return;
      const pos = computeHubPos({
        vw: getViewportWidth(),
        vh: window.innerHeight,
        hubW: HUB_W,
        hubH: getHubLogicalHeight(hub.expanded, MODS.length, HUB_W),
        dockRight: hub.dockRight,
        left: l,
        top: t
      });
      hub.top = pos.top;
      hub.left = pos.left;
      hubEl.style.top = pos.top + "px";
      if (pos.dockRight) {
        hubEl.style.left = "auto";
        hubEl.style.right = pos.right + "px";
      } else {
        hubEl.style.right = "auto";
        hubEl.style.left = pos.left + "px";
      }
    }
    function ensureFits() {
      if (!hubEl) return;
      const need = getHubLogicalHeight(true, MODS.length, HUB_W);
      const r = hubEl.getBoundingClientRect();
      if (r.top + need > window.innerHeight - 8) {
        cancelAnimPos();
        const nt = Math.max(4, window.innerHeight - need - 8);
        hubEl.classList.add("anim-pos");
        hubEl.style.top = nt + "px";
        hub.top = nt;
        animPosTimer = setTimeout(() => {
          animPosTimer = null;
          hubEl?.classList.remove("anim-pos");
          positionMenu();
          saveHub();
        }, 320);
      }
    }
    function syncAll() {
      const zh = isZh();
      MODS.forEach((mod) => {
        const on = Boolean(mod.isEnabled?.());
        const btn = subBtns[mod.id];
        if (btn) {
          btn.classList.toggle("on", on);
          btn.classList.toggle("open", hub.menu === mod.id);
          btn.setAttribute("aria-pressed", on ? "true" : "false");
          btn.title = mod.name + (zh ? "：" : ": ") + (on ? L("已开启", "On") : L("已关闭", "Off")) + (mod.hasMenu ? L("（点击打开菜单，右键快速开关）", " (Click: settings · Right-click: toggle)") : L("（点击开关）", " (Click to toggle)"));
        }
        const p = panels[mod.id];
        if (p) {
          p.classList.toggle("is-off", !on);
          const cb = p.querySelector('[data-r="master"]');
          if (cb) cb.checked = on;
        }
      });
    }
    function positionMenu() {
      const id = hub.menu;
      if (!id || !panels[id] || !hubEl) return;
      const panel = panels[id];
      const btn = subBtns[id];
      const vw = getViewportWidth();
      const clampedW = Math.max(0, Math.min(PANEL_W, Math.max(0, vw - 20))) + "px";
      if (panel.style.width !== clampedW) panel.style.width = clampedW;
      const pos = computeMenuPos({
        vw,
        vh: window.innerHeight,
        hubRect: hubEl.getBoundingClientRect(),
        btnRect: btn ? btn.getBoundingClientRect() : null,
        panelW: PANEL_W,
        panelH: panel.offsetHeight || 0
      });
      panel.classList.toggle("side-left", pos.openLeft);
      panel.classList.toggle("side-right", !pos.openLeft);
      const widthPx = pos.width + "px";
      if (panel.style.width !== widthPx) panel.style.width = widthPx;
      panel.style.left = pos.left + "px";
      panel.style.top = pos.top + "px";
      panel.style.setProperty("--ay", pos.ay + "px");
    }
    function ensurePanel(mod) {
      if (panels[mod.id]) return panels[mod.id];
      const p = document.createElement("div");
      p.className = "xtk-panel side-left";
      p.dataset.id = mod.id;
      p.style.width = PANEL_W + "px";
      p.innerHTML = `
      <div class="xtk-phead">
        <span class="xtk-picon"></span>
        <div class="xtk-ptitles"><div class="xtk-ptitle"></div></div>
        <label class="xtk-switch"><input type="checkbox" data-r="master" /><span class="xtk-track"><span class="xtk-thumb"></span></span></label>
        <button class="xtk-pclose" type="button">✕</button>
      </div>
      <div class="xtk-pbody"></div>`;
      p.querySelector(".xtk-picon").innerHTML = mod.icon || "";
      p.querySelector(".xtk-ptitle").textContent = mod.name || mod.id;
      p.querySelector(".xtk-switch").title = L("开关此工具", "Toggle tool");
      p.querySelector(".xtk-pclose").title = L("关闭菜单", "Close");
      rootEl.appendChild(p);
      panels[mod.id] = p;
      mod.buildMenu?.(p.querySelector(".xtk-pbody"));
      p.querySelector('[data-r="master"]').addEventListener("change", (e) => {
        mod.setEnabled?.(e.target.checked);
        syncAll();
      });
      p.querySelector(".xtk-pclose").addEventListener("click", () => closeMenu());
      panelRO?.observe(p);
      syncAll();
      void p.offsetWidth;
      return p;
    }
    function clearAutoCollapse() {
      if (collapseTimer) {
        clearTimeout(collapseTimer);
        collapseTimer = null;
      }
    }
    function scheduleAutoCollapse() {
      clearAutoCollapse();
      if (!hub.expanded || hub.menu || hubHovered) return;
      collapseTimer = setTimeout(() => {
        collapseTimer = null;
        if (hub.expanded && !hub.menu && !hubHovered) {
          setExpanded(false);
        }
      }, 5e3);
    }
    function notifyMenuToggle(open) {
      MODS.forEach((m) => {
        try {
          m.onMenuToggle?.(open);
        } catch {
        }
      });
    }
    function openMenu(id) {
      const mod = MODS.find((m) => m.id === id);
      if (!mod || !mod.hasMenu) return;
      ensurePanel(mod);
      hub.menu = id;
      clearAutoCollapse();
      positionMenu();
      Object.keys(panels).forEach((pid) => panels[pid].classList.toggle("show", pid === id));
      syncAll();
      saveHub();
      notifyMenuToggle(true);
    }
    function closeMenu() {
      if (!hub.menu) return;
      hub.menu = null;
      Object.keys(panels).forEach((pid) => panels[pid].classList.remove("show"));
      syncAll();
      saveHub();
      scheduleAutoCollapse();
      notifyMenuToggle(false);
    }
    function setExpanded(v) {
      hub.expanded = Boolean(v);
      hubEl?.classList.toggle("expanded", hub.expanded);
      if (hub.expanded) {
        ensureFits();
        scheduleAutoCollapse();
      } else {
        clearAutoCollapse();
        if (hub.menu) closeMenu();
      }
      syncAll();
      saveHub();
    }
    function toggleModule(mod) {
      const next = !mod.isEnabled?.();
      mod.setEnabled?.(next);
      syncAll();
      showToast(mod.name + (next ? L(" 已开启", " On") : L(" 已关闭", " Off")), false);
      scheduleAutoCollapse();
    }
    function getFallbackTimelineWidth() {
      const mn = MODS.find((m) => m.id === "minimal");
      if (mn && typeof mn.getTimelineWidth === "function") {
        const w = mn.getTimelineWidth();
        if (Number.isFinite(w) && w > 0) return w;
      }
      return 600;
    }
    function positionTopButton() {
      if (!topBtnEl) return;
      const col = document.querySelector('[data-testid="primaryColumn"]') || document.querySelector("main");
      const colRect = col ? col.getBoundingClientRect() : null;
      const pos = computeTopBtnPos({
        vw: getViewportWidth(),
        colRect: colRect && colRect.width > 0 ? colRect : null,
        fallbackTimelineWidth: getFallbackTimelineWidth()
      });
      topBtnEl.style.left = pos.left + "px";
      topBtnEl.style.bottom = pos.bottom + "px";
    }
    function updateTopButtonVisibility() {
      if (!topBtnEl) return;
      const scrolled = (window.scrollY || document.documentElement?.scrollTop || 0) > 400;
      topBtnEl.classList.toggle("show", scrolled);
      if (scrolled) positionTopButton();
    }
    function repositionHub() {
      if (!mounted) return;
      setHubPos(hub.left, hub.top);
      positionMenu();
      positionTopButton();
      syncEvade();
    }
    const host = Object.freeze({
      showToast,
      showBanner,
      clearBanner,
      placeFloating,
      repositionHub
    });
    function addListener(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      cleanups.push(() => target.removeEventListener(type, handler, options));
    }
    function mount() {
      if (mounted) return host;
      mounted = true;
      const triggerOnboarding = shouldShowOnboarding(storage);
      loadHub();
      injectStyle("xtk-style", hub_css_default);
      rootEl = document.createElement("div");
      rootEl.id = "xtk-root";
      applyTheme("dark");
      hubEl = document.createElement("div");
      hubEl.className = "xtk-hub" + (hub.expanded ? " expanded" : "");
      hubEl.style.setProperty("--n", String(MODS.length));
      hubEl.innerHTML = `
      <button class="xtk-main" type="button" aria-label="${L("X 轻净工具箱", "X Neat")}">${ICONS.x}</button>
      <div class="xtk-subs-wrap"><div class="xtk-subs"><div class="xtk-subs-in"></div></div></div>`;
      rootEl.appendChild(hubEl);
      const main = hubEl.querySelector(".xtk-main");
      function updateMainTitle() {
        main.title = hub.dockRight ? L("X 轻净工具箱（点击展开，上下拖动调高度，右键切换自由拖动）", "X Neat (Click: expand · Drag vertically · Right-click: free drag)") : L("X 轻净工具箱（点击展开，拖动可移动，右键开启始终吸附右侧）", "X Neat (Click: expand · Drag anywhere · Right-click: dock right)");
      }
      updateMainTitle();
      topBtnEl = document.createElement("button");
      topBtnEl.type = "button";
      topBtnEl.className = "xtk-top-btn";
      topBtnEl.title = L("回到顶部（不刷新推文）", "Back to top (no refresh)");
      topBtnEl.setAttribute("aria-label", L("回到顶部", "Back to top"));
      topBtnEl.innerHTML = ICONS.top;
      topBtnEl.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      rootEl.appendChild(topBtnEl);
      const subsIn = hubEl.querySelector(".xtk-subs-in");
      MODS.forEach((mod, i) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "xtk-sub";
        btn.style.setProperty("--i", String(i));
        btn.innerHTML = mod.icon || "";
        btn.addEventListener("click", () => {
          if (mod.hasMenu) {
            if (hub.menu === mod.id) closeMenu();
            else openMenu(mod.id);
          } else {
            toggleModule(mod);
          }
        });
        btn.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleModule(mod);
        });
        subsIn.appendChild(btn);
        subBtns[mod.id] = btn;
      });
      if (typeof ResizeObserver !== "undefined") {
        panelRO = new ResizeObserver(() => {
          if (hub.menu) positionMenu();
        });
      }
      document.documentElement.appendChild(rootEl);
      updateTheme();
      setHubPos(hub.left, hub.top);
      if (hub.expanded) ensureFits();
      syncAll();
      let activePointerId = null;
      let dragging = false;
      let moved = false;
      let sx = 0;
      let sy = 0;
      let il = 0;
      let it = 0;
      function releaseDrag(pointerId) {
        if (pointerId !== null && pointerId !== void 0) {
          try {
            main.releasePointerCapture(pointerId);
          } catch {
          }
        }
        dragging = false;
        activePointerId = null;
      }
      main.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (activePointerId !== null) return;
        cancelAnimPos();
        activePointerId = e.pointerId;
        dragging = true;
        moved = false;
        sx = e.clientX;
        sy = e.clientY;
        const r = hubEl.getBoundingClientRect();
        il = r.left;
        it = r.top;
        try {
          main.setPointerCapture(e.pointerId);
        } catch {
        }
      });
      main.addEventListener("pointermove", (e) => {
        if (!dragging || e.pointerId !== activePointerId) return;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > 4) moved = true;
        if (moved) {
          setHubPos(il + dx, it + dy);
          positionMenu();
        }
      });
      main.addEventListener("pointerup", (e) => {
        if (!dragging || e.pointerId !== activePointerId) return;
        const wasMoved = moved;
        releaseDrag(e.pointerId);
        if (wasMoved) saveHub();
        else setExpanded(!hub.expanded);
      });
      main.addEventListener("pointercancel", (e) => {
        if (!dragging || e.pointerId !== activePointerId) return;
        const wasMoved = moved;
        releaseDrag(e.pointerId);
        if (wasMoved) saveHub();
      });
      main.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (dragging || activePointerId !== null) {
          releaseDrag(activePointerId);
          moved = false;
        }
        hub.dockRight = !hub.dockRight;
        setHubPos(hubEl.getBoundingClientRect().left, hub.top);
        positionMenu();
        updateMainTitle();
        saveHub();
        showToast(
          hub.dockRight ? L("已开启：始终吸附右侧", "Docked to right edge") : L("已切换：自由拖动位置", "Free-drag mode"),
          false
        );
      });
      hubEl.addEventListener("pointerenter", (e) => {
        if (e.pointerType !== "mouse") return;
        hubHovered = true;
        clearAutoCollapse();
      });
      hubEl.addEventListener("pointerleave", (e) => {
        if (e.pointerType !== "mouse") return;
        hubHovered = false;
        scheduleAutoCollapse();
      });
      addListener(window, "resize", repositionHub);
      cleanups.push(router.onChange(() => {
        scheduleEvadeCheck();
        positionTopButton();
      }));
      const onScroll = () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          updateTopButtonVisibility();
        });
      };
      addListener(window, "scroll", onScroll, { passive: true });
      addListener(document, "focusin", scheduleEvadeCheck, true);
      addListener(document, "focusout", scheduleEvadeCheck, true);
      addListener(document, "input", scheduleEvadeCheck, true);
      addListener(document, "pointerdown", (e) => {
        if (!hub.menu || rootEl?.classList.contains("xtk-evade")) return;
        if (rootEl && rootEl.contains(e.target)) return;
        closeMenu();
      }, true);
      addListener(window, "keydown", (e) => {
        if (e.key === "Escape" && hub.menu && !rootEl?.classList.contains("xtk-evade") && !isPhotoPathname(window.location?.pathname || "")) {
          closeMenu();
        }
      });
      if (typeof MutationObserver === "function") {
        themeMO = new MutationObserver(updateTheme);
        if (document.body) {
          themeMO.observe(document.body, { attributes: true, attributeFilter: ["style", "class"] });
        }
        if (document.documentElement) {
          themeMO.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
        }
      }
      if (hub.expanded && hub.menu) {
        const mod = MODS.find((m) => m.id === hub.menu);
        if (mod && mod.hasMenu) openMenu(mod.id);
        else hub.menu = null;
      } else {
        hub.menu = null;
        scheduleAutoCollapse();
      }
      updateTopButtonVisibility();
      syncEvade();
      if (triggerOnboarding) {
        storage.set(STORAGE_KEYS.ONBOARDED, "1");
        onboardTimer = setTimeout(() => {
          onboardTimer = null;
          showToast(
            L(
              "X 轻净工具箱已就绪：点击右侧 X 图标可开启极简 / 压缩 / 屏蔽",
              "X Neat ready: click the X icon on the right for Minimal UI, Compact Media & Filter"
            ),
            false,
            4500
          );
        }, 1200);
      }
      return host;
    }
    function tick() {
      if (!mounted) return;
      syncEvade();
    }
    function destroy() {
      if (!mounted) return;
      mounted = false;
      clearAutoCollapse();
      cancelAnimPos();
      if (evadeTimer) {
        clearTimeout(evadeTimer);
        evadeTimer = null;
      }
      if (onboardTimer) {
        clearTimeout(onboardTimer);
        onboardTimer = null;
      }
      if (scrollRaf && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(scrollRaf);
        scrollRaf = 0;
      }
      themeMO?.disconnect();
      themeMO = null;
      panelRO?.disconnect();
      panelRO = null;
      cleanups.forEach((fn) => {
        try {
          fn();
        } catch {
        }
      });
      cleanups = [];
      const toast = rootEl?.querySelector(".xtk-toast");
      if (toast?._hideTimer) {
        clearTimeout(toast._hideTimer);
        toast._hideTimer = null;
      }
      rootEl?.remove();
      rootEl = null;
      hubEl = null;
      topBtnEl = null;
      Object.keys(panels).forEach((k) => {
        delete panels[k];
      });
      Object.keys(subBtns).forEach((k) => {
        delete subBtns[k];
      });
    }
    return {
      host,
      mount,
      tick,
      repositionHub,
      syncAll,
      openMenu,
      closeMenu,
      destroy
    };
  }

  // src/modules/xblock/xblock.css.js
  var XBLOCK_CSS = `
#xtk-root .xtk-xb-add{display:flex;gap:8px;align-items:stretch;}
#xtk-root .xtk-addgroup{flex:1;min-width:0;display:flex;align-items:stretch;border:1px solid var(--xtk-border);border-radius:10px;
  background:var(--xtk-inner);overflow:hidden;transition:border-color .15s ease;}
#xtk-root .xtk-addgroup:focus-within{border-color:var(--xtk-primary);}
#xtk-root .xtk-addgroup .xtk-select{width:auto;flex-shrink:0;border:0;border-right:1px solid var(--xtk-border);border-radius:0;
  background-color:transparent;-webkit-appearance:none;appearance:none;padding:8px 22px 8px 10px;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 7px center;background-size:10px;}
#xtk-root .xtk-addgroup .xtk-input{flex:1;min-width:0;border:0;border-radius:0;background:transparent;padding:8px 10px;}
#xtk-root .xtk-addbtn{flex-shrink:0;padding:0 16px;border-radius:10px;}
#xtk-root .xtk-select option{background:var(--xtk-panel);color:var(--xtk-text);}
#xtk-root .xtk-counter{margin:10px 0 8px;color:var(--xtk-primary);font-size:12px;}
#xtk-root .xtk-box{border:1px solid var(--xtk-border);border-radius:10px;overflow:hidden;background:var(--xtk-inner);}
#xtk-root .xtk-tabs{display:flex;border-bottom:1px solid var(--xtk-border);}
#xtk-root .xtk-tab{flex:1;text-align:center;padding:8px 0;cursor:pointer;font-weight:600;color:var(--xtk-sub);
  border-bottom:2px solid transparent;margin-bottom:-1px;transition:color .15s,border-color .15s;}
#xtk-root .xtk-tab:hover{color:var(--xtk-text);}
#xtk-root .xtk-tab.active{color:var(--xtk-text);border-bottom-color:var(--xtk-primary);}
#xtk-root .xtk-search{padding:8px;border-bottom:1px solid var(--xtk-border);background:var(--xtk-panel);}
#xtk-root .xtk-list{max-height:168px;overflow-y:auto;padding:0 4px;background:var(--xtk-panel);scrollbar-width:thin;}
#xtk-root .xtk-li{display:flex;justify-content:space-between;align-items:center;padding:8px 6px;border-bottom:1px solid var(--xtk-border);font-size:13px;}
#xtk-root .xtk-li:last-child{border-bottom:0;}
#xtk-root .xtk-li-t{flex:1;word-break:break-all;padding-right:10px;}
#xtk-root .xtk-li-del{color:var(--xtk-danger);cursor:pointer;font-size:12px;font-weight:600;padding:6px 10px;margin:-4px -6px;border-radius:6px;transition:background .15s;}
#xtk-root .xtk-li-del:hover{background:rgba(244,33,46,.12);}
#xtk-root .xtk-tag-re{color:var(--xtk-regex);border:1px solid var(--xtk-regex);border-radius:3px;padding:1px 4px;margin-right:6px;font-size:10px;}
#xtk-root .xtk-empty{color:var(--xtk-sub);font-size:12px;text-align:center;padding:14px 0;}
#xtk-root .xtk-links{display:flex;justify-content:center;gap:16px;margin-top:8px;font-size:11px;}
#xtk-root .xtk-link{color:var(--xtk-sub);cursor:pointer;padding:4px 2px;transition:color .15s;}
#xtk-root .xtk-link:hover{color:var(--xtk-text);}
#xtk-root .xtk-link-danger:hover{color:var(--xtk-danger);}
#xtk-root .xtk-link-primary:hover{color:var(--xtk-primary);}
#xtk-root .xtk-check{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--xtk-sub);margin-top:8px;cursor:pointer;user-select:none;}
#xtk-root .xtk-check input{margin:0;cursor:pointer;}

.xtk-qb-btn{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-left:6px;border-radius:4px;
  color:#71767b;opacity:0;pointer-events:none;cursor:pointer;vertical-align:middle;flex-shrink:0;transition:opacity .15s ease,color .15s ease,background .15s ease;}
article:not(article article):hover .xtk-qb-btn,
article[data-testid="tweet"]:hover .xtk-qb-btn{opacity:0.48;pointer-events:auto;}
.xtk-qb-btn:hover{opacity:1 !important;color:#f4212e !important;background:rgba(244,33,46,.12);}
.xtk-qb-btn svg{width:13px;height:13px;display:block;}
`.trim();

  // src/modules/xblock/rules.js
  var CURRENT_DEFAULT_VERSION = 3;
  var MAX_RULE_LENGTH = 200;
  var MAX_MATCH_TEXT_LENGTH = 4e3;
  var ALLOWED_REGEX_FLAGS = ["i", "m", "s", "u"];
  var REGEX_LITERAL_RE = /^\/(.+)\/([dgimsuvy]*)$/;
  var EMPTY_REGEX_RE = /^\/+\s*([dgimsuvy]*)$/;
  var DEFAULT_RULES_VERSIONED = Object.freeze([
    { type: "name", value: "破处", v: 1 },
    { type: "name", value: "外围", v: 1 },
    { type: "name", value: "处男", v: 1 },
    { type: "name", value: "炮友", v: 1 },
    { type: "name", value: "一夜情", v: 1 },
    { type: "name", value: "约炮", v: 1 },
    { type: "name", value: "固炮", v: 1 },
    { type: "name", value: "约p", v: 2 },
    { type: "name", value: "寻欢必备", v: 2 },
    { type: "name", value: "主人任务", v: 2 },
    { type: "name", value: "线下资源", v: 2 },
    { type: "name", value: "真实约见", v: 2 },
    { type: "name", value: "chu男", v: 2 },
    { type: "name", value: "涩播", v: 2 },
    { type: "name", value: "专业牵线", v: 2 },
    { type: "name", value: "无偿线下", v: 2 },
    { type: "content", value: "/比她好看的.*?没她骚/", v: 2 },
    { type: "content", value: "/30\\+的.*?体制内老师/", v: 2 },
    { type: "content", value: "/体制内老师.*?sao的很/", v: 2 },
    { type: "content", value: "/sao货.*?没人比她sao/", v: 2 },
    { type: "content", value: "/推特.*?第一骚/", v: 2 },
    { type: "content", value: "/刷了半天.*?主页能打/", v: 3 },
    { type: "content", value: "/太涩了.*?顶不住/", v: 3 }
  ]);
  function isRegexRuleValue(value) {
    return typeof value === "string" && REGEX_LITERAL_RE.test(value);
  }
  function normalizeAndValidateRule(raw) {
    let type;
    let rawValue;
    if (typeof raw === "string") {
      rawValue = raw;
    } else if (raw && typeof raw === "object") {
      if (raw.type !== "name" && raw.type !== "content") {
        return { ok: false, error: "invalid-type" };
      }
      if (typeof raw.value !== "string") {
        return { ok: false, error: "invalid-value" };
      }
      type = raw.type;
      rawValue = raw.value;
    } else {
      return { ok: false, error: "invalid-input" };
    }
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return { ok: false, error: "empty" };
    }
    if (trimmed === "/" || trimmed === "//" || EMPTY_REGEX_RE.test(trimmed)) {
      return { ok: false, error: "empty-regex" };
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
        new RegExp(pattern, safeFlags || "i");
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
        } else if (item && (item.type === "name" || item.type === "content") && typeof item.value === "string") {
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
  function compileRules(rules) {
    const nameMatchers = [];
    const contentMatchers = [];
    for (const item of Array.isArray(rules) ? rules : []) {
      const res = normalizeAndValidateRule(item);
      if (!res.ok || !res.type) continue;
      const target = res.type === "name" ? nameMatchers : contentMatchers;
      if (res.isRegex) {
        try {
          const re = new RegExp(res.pattern, res.flags || "i");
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
  function parseImportText(text, defaultType = "name") {
    const fallbackType = defaultType === "content" ? "content" : "name";
    const trimmed = String(text ?? "").trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((r) => r && typeof r.value === "string" && (r.type === "name" || r.type === "content")).map((r) => ({ type: r.type, value: r.value.trim() })).filter((r) => r.value.length > 0);
      }
    } catch {
    }
    return trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const looksRegex = /^\/.*\/[dgimsuvy]*$/.test(line);
      return { type: looksRegex ? "content" : fallbackType, value: line };
    });
  }
  function isShortDisplayName(name) {
    return Array.from(String(name ?? "").trim()).length <= 1;
  }
  function resolveInitialEnabled(st = storage, gmSt = gmStorage) {
    if (st.has(STORAGE_KEYS.XB_ENABLED)) {
      return st.get(STORAGE_KEYS.XB_ENABLED) !== "0";
    }
    const hasGmWebdav = Boolean(gmSt && gmSt.getJson(STORAGE_KEYS.XB_WEBDAV_GM, null));
    return Boolean(
      st.has(STORAGE_KEYS.XB_TOTAL) || st.has(STORAGE_KEYS.XB_WEBDAV_LEGACY) || hasGmWebdav || st.has(STORAGE_KEYS.HUB)
    );
  }
  function getDefaultRules(isZhLocale) {
    return isZhLocale ? DEFAULT_RULES_VERSIONED.map((r) => ({ type: r.type, value: r.value })) : [];
  }
  function loadStoredRules(st = storage, { isZhLocale = false, persistDefaults = true } = {}) {
    const stored = st.getJson(STORAGE_KEYS.XB_RULES, [], Array.isArray);
    let rules = sanitizeRules(stored);
    if (isZhLocale && persistDefaults) {
      const parsedVer = Number.parseInt(st.get(STORAGE_KEYS.XB_DEFAULT_VER, "0"), 10);
      const appliedVersion = Number.isFinite(parsedVer) && parsedVer >= 0 ? parsedVer : 0;
      if (appliedVersion < CURRENT_DEFAULT_VERSION) {
        const incoming = DEFAULT_RULES_VERSIONED.filter((dr) => dr.v > appliedVersion).map((dr) => ({ type: dr.type, value: dr.value }));
        rules = mergeRuleLists(rules, incoming).rules;
        st.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
        st.setJson(STORAGE_KEYS.XB_RULES, rules);
      }
    }
    return rules;
  }
  function extractNodeTextWithEmoji(node) {
    if (!node) return "";
    if (node.nodeType === 3) return node.nodeValue || "";
    if (node.nodeType !== 1) return "";
    const tag = String(node.tagName || "").toUpperCase();
    if (tag === "TIME" || tag === "SVG") return "";
    if (node.classList?.contains?.("xtk-qb-btn")) return "";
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
  var WEBDAV_FIXED_SUBPATH = "Xblock-X平台本地屏蔽脚本/rules.json";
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
    const src = raw && typeof raw === "object" ? raw : {};
    let base = src.base;
    let migratedFromUrl = false;
    if (base === void 0 && typeof src.url === "string") {
      base = src.url;
      const encodedSub = encodeWebdavSubpath(WEBDAV_FIXED_SUBPATH);
      if (base.endsWith(WEBDAV_FIXED_SUBPATH)) {
        base = base.slice(0, -WEBDAV_FIXED_SUBPATH.length);
      } else if (base.endsWith(encodedSub)) {
        base = base.slice(0, -encodedSub.length);
      }
      migratedFromUrl = true;
    }
    return {
      config: {
        base: String(base || "").trim(),
        username: String(src.username || ""),
        password: String(src.password || ""),
        autoBackup: Boolean(src.autoBackup),
        allowInsecureLan: Boolean(src.allowInsecureLan),
        lastSyncedHash: typeof src.lastSyncedHash === "string" ? src.lastSyncedHash : ""
      },
      migratedFromUrl
    };
  }
  function isPlainObject(val) {
    return Boolean(val && typeof val === "object" && !Array.isArray(val));
  }
  function loadWebdavConfig({ storage: storage2 = storage, gmStorage: gmStorage2 = gmStorage } = {}) {
    const empty = normalizeWebdavConfig(null).config;
    const hasLegacy = storage2.has(STORAGE_KEYS.XB_WEBDAV_LEGACY);
    if (gmStorage2.available) {
      const existingGm = gmStorage2.getJson(STORAGE_KEYS.XB_WEBDAV_GM, null);
      if (isPlainObject(existingGm)) {
        const { config, migratedFromUrl } = normalizeWebdavConfig(existingGm);
        if (migratedFromUrl) {
          gmStorage2.setJson(STORAGE_KEYS.XB_WEBDAV_GM, config);
        }
        if (hasLegacy) {
          storage2.remove(STORAGE_KEYS.XB_WEBDAV_LEGACY);
        }
        return config;
      }
      if (hasLegacy) {
        const legacyRaw = storage2.getJson(STORAGE_KEYS.XB_WEBDAV_LEGACY, null);
        if (isPlainObject(legacyRaw)) {
          const { config } = normalizeWebdavConfig(legacyRaw);
          const persisted = gmStorage2.setJson(STORAGE_KEYS.XB_WEBDAV_GM, config);
          if (persisted === true) {
            storage2.remove(STORAGE_KEYS.XB_WEBDAV_LEGACY);
          }
          return config;
        }
        storage2.remove(STORAGE_KEYS.XB_WEBDAV_LEGACY);
      }
      return empty;
    }
    const memCfg = gmStorage2.getJson(STORAGE_KEYS.XB_WEBDAV_GM, null);
    if (isPlainObject(memCfg)) {
      return normalizeWebdavConfig(memCfg).config;
    }
    if (hasLegacy) {
      const legacyRaw = storage2.getJson(STORAGE_KEYS.XB_WEBDAV_LEGACY, null);
      if (isPlainObject(legacyRaw)) {
        return normalizeWebdavConfig(legacyRaw).config;
      }
    }
    return empty;
  }
  function saveWebdavConfig(cfg, { storage: storage2 = storage, gmStorage: gmStorage2 = gmStorage } = {}) {
    const { config } = normalizeWebdavConfig(cfg);
    const saved = gmStorage2.setJson(STORAGE_KEYS.XB_WEBDAV_GM, config);
    if (gmStorage2.available && saved === true && storage2.has(STORAGE_KEYS.XB_WEBDAV_LEGACY)) {
      storage2.remove(STORAGE_KEYS.XB_WEBDAV_LEGACY);
    }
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
  var MAX_COUNTED_IDS = 3e3;
  var SCAN_THROTTLE_MS = 80;
  var SCAN_MAX_WAIT_MS = 200;
  var AUTO_BACKUP_DELAY_MS = 6e4;
  function createXBlockModule() {
    let enabled = resolveInitialEnabled(storage, gmStorage);
    let defaultsPersisted = false;
    let rulesList = [];
    let rulesVersion = 0;
    let compiledRules = compileRules([]);
    let hiddenCountSession = 0;
    let activeTab = "name";
    let searchQuery = "";
    let menuBody = null;
    let counterEl = null;
    let hostApi = null;
    let started = false;
    let observedMain = null;
    let observer = null;
    let unsubRouter = null;
    let storageListenerBound = false;
    let scanTimer = null;
    let maxWaitTimer = null;
    let autoBackupTimer = null;
    let persistCountedTimer = null;
    let webdavBusy = false;
    let dismissedCloudHash = "";
    let warnedEphemeral = false;
    let articleCache = /* @__PURE__ */ new WeakMap();
    const countedEls = /* @__PURE__ */ new WeakSet();
    const countedIds = /* @__PURE__ */ new Set();
    const initialCounted = storage.getJson(STORAGE_KEYS.XB_COUNTED, [], Array.isArray);
    for (let i = Math.max(0, initialCounted.length - MAX_COUNTED_IDS); i < initialCounted.length; i += 1) {
      if (typeof initialCounted[i] === "string" && initialCounted[i]) {
        countedIds.add(initialCounted[i]);
      }
    }
    function toast(msg, isError = false, duration = 2200) {
      hostApi?.showToast?.(msg, isError, duration);
    }
    function getCumulativeCount() {
      const parsed = Number.parseInt(storage.get(STORAGE_KEYS.XB_TOTAL, "0"), 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    function addCumulativeCount() {
      const next = getCumulativeCount() + 1;
      storage.set(STORAGE_KEYS.XB_TOTAL, String(next));
      return next;
    }
    function persistCounted() {
      if (persistCountedTimer) return;
      persistCountedTimer = setTimeout(() => {
        persistCountedTimer = null;
        storage.setJson(STORAGE_KEYS.XB_COUNTED, Array.from(countedIds).slice(-MAX_COUNTED_IDS));
      }, 1500);
    }
    function addCountedId(id) {
      if (countedIds.has(id)) return false;
      countedIds.add(id);
      while (countedIds.size > MAX_COUNTED_IDS) {
        const oldest = countedIds.values().next().value;
        if (oldest === void 0) break;
        countedIds.delete(oldest);
      }
      persistCounted();
      return true;
    }
    function tweetIdOf(article) {
      if (!article || typeof article.querySelector !== "function") return null;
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
      hiddenCountSession += 1;
      addCumulativeCount();
      updateCounterUI();
    }
    function setRulesInMemory(nextRules) {
      rulesList = nextRules;
      rulesVersion += 1;
      compiledRules = compileRules(rulesList);
    }
    function ensureRulesLoaded(persistDefaults) {
      const loaded = loadStoredRules(storage, {
        isZhLocale: isZh(),
        persistDefaults: Boolean(persistDefaults)
      });
      if (persistDefaults) defaultsPersisted = true;
      setRulesInMemory(loaded);
    }
    function syncRulesFromStorage() {
      if (!storage.has(STORAGE_KEYS.XB_RULES)) return;
      const diskRules = loadStoredRules(storage, {
        isZhLocale: isZh(),
        persistDefaults: false
      });
      setRulesInMemory(diskRules);
    }
    function onStorageEvent(e) {
      if (!e || e.key !== STORAGE_KEYS.XB_RULES && e.key !== null) return;
      const diskRules = loadStoredRules(storage, {
        isZhLocale: isZh(),
        persistDefaults: false
      });
      setRulesInMemory(diskRules);
      if (menuBody) renderRuleTabsAndList();
      if (enabled) {
        unhideAll();
        scanAndHideTweets();
      }
    }
    function mutateRules(patch) {
      if (!defaultsPersisted) {
        ensureRulesLoaded(true);
      }
      const diskRules = loadStoredRules(storage, {
        isZhLocale: isZh(),
        persistDefaults: true
      });
      const result = applyRulePatch(diskRules, patch);
      storage.setJson(STORAGE_KEYS.XB_RULES, result.rules);
      setRulesInMemory(result.rules);
      return result;
    }
    function resetToDefaults() {
      const defaults = getDefaultRules(isZh());
      storage.setJson(STORAGE_KEYS.XB_RULES, defaults);
      if (isZh()) {
        storage.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
      }
      defaultsPersisted = true;
      setRulesInMemory(defaults);
      return defaults;
    }
    function replaceRulesFromCloud(cloudRules) {
      const clean = sanitizeRules(cloudRules);
      storage.setJson(STORAGE_KEYS.XB_RULES, clean);
      if (isZh()) {
        storage.set(STORAGE_KEYS.XB_DEFAULT_VER, String(CURRENT_DEFAULT_VERSION));
      }
      defaultsPersisted = true;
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
      document.querySelectorAll(".xtk-hide-xb").forEach((el) => {
        el.classList.remove("xtk-hide-xb");
      });
    }
    function removeQuickBlockButtons() {
      if (typeof document === "undefined") return;
      document.querySelectorAll(".xtk-qb-btn").forEach((btn) => btn.remove());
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
      if (!menuBody) return;
      const b1 = menuBody.querySelector('[data-r="webdav-backup"]');
      const b2 = menuBody.querySelector('[data-r="webdav-restore"]');
      if (b1) b1.disabled = disabled;
      if (b2) b2.disabled = disabled;
    }
    function scheduleAutoBackup() {
      if (autoBackupTimer) {
        clearTimeout(autoBackupTimer);
        autoBackupTimer = null;
      }
      const cfg = loadWebdavConfig({ storage, gmStorage });
      if (!cfg.autoBackup || !cfg.base) return;
      autoBackupTimer = setTimeout(() => {
        autoBackupTimer = null;
        syncRulesFromStorage();
        const latestCfg = loadWebdavConfig({ storage, gmStorage });
        if (!enabled || !latestCfg.autoBackup || !latestCfg.base || rulesList.length === 0) return;
        runBackup({ silent: true });
      }, AUTO_BACKUP_DELAY_MS);
    }
    async function runBackup({ silent = false, force = false } = {}) {
      if (webdavBusy) {
        if (!silent) toast(L("WebDAV 正在同步中，请稍候…", "WebDAV sync in progress..."), false);
        return;
      }
      syncRulesFromStorage();
      let cfg = loadWebdavConfig({ storage, gmStorage });
      if (!cfg.base) {
        if (!silent) toast(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."), true);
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
          { storage, gmStorage }
        );
        if (result.status === "skipped-empty") return;
        if (result.status === "conflict") {
          const addedCount = result.remoteOnly.length;
          if (hostApi?.showBanner) {
            hostApi.showBanner({
              id: "xb-cloud-conflict",
              text: L(
                `云端备份已变更，包含 ${addedCount} 条本地没有的新规则。为防误覆写，请选择处理方式：`,
                `Cloud backup changed with ${addedCount} rule(s) missing locally. Choose how to sync:`
              ),
              primaryLabel: L("合并后上传", "Merge & Upload"),
              secondaryLabel: L("强制覆盖云端", "Force Overwrite"),
              onPrimary: () => {
                const merged = mutateRules({ add: result.remoteRules });
                if (menuBody) renderRuleTabsAndList();
                scanAndHideTweets();
                toast(L(`已合并 ${merged.added} 条规则，正在上传…`, `Merged ${merged.added} rules, uploading...`), false);
                runBackup({ silent: false, force: true });
              },
              onSecondary: () => {
                runBackup({ silent: false, force: true });
              }
            });
          } else if (!silent) {
            toast(
              L(`云端存在 ${addedCount} 条新增规则，已中止覆盖。`, `Cloud has ${addedCount} new rules; overwrite aborted.`),
              true
            );
          }
          return;
        }
        hostApi?.clearBanner?.("xb-cloud-conflict");
        toast(
          silent ? L("☁ 已自动备份", "☁ Synced to WebDAV") : L("已备份到 WebDAV。", "Backed up to WebDAV."),
          false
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
            saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { storage, gmStorage });
            webdavBusy = false;
            setWebdavButtonsDisabled(false);
            return await runBackup({ silent, force });
          }
        }
        toast(
          silent ? L("自动备份失败", "Auto-sync failed") : L("备份失败：", "Backup failed: ") + (err?.message || String(err)),
          true,
          3200
        );
      } finally {
        webdavBusy = false;
        setWebdavButtonsDisabled(false);
      }
    }
    async function runRestore() {
      if (webdavBusy) {
        toast(L("WebDAV 正在同步中，请稍候…", "WebDAV sync in progress..."), false);
        return;
      }
      const cfg = loadWebdavConfig({ storage, gmStorage });
      if (!cfg.base) {
        toast(L("请先填写 WebDAV 根地址。", "Please enter your WebDAV base URL first."), true);
        return;
      }
      const ok = confirm(
        L(
          "将用云端备份覆盖当前规则清单，本地未备份过的改动会丢失，确定要继续吗？",
          "Overwrite local rules with cloud backup? Unsaved local changes will be lost."
        )
      );
      if (!ok) return;
      webdavBusy = true;
      setWebdavButtonsDisabled(true);
      try {
        const { rules } = await restoreRulesFromWebdav({ cfg }, { storage, gmStorage });
        replaceRulesFromCloud(rules);
        if (menuBody) renderRuleTabsAndList();
        unhideAll();
        scanAndHideTweets();
        toast(L("已从 WebDAV 恢复。", "Restored from WebDAV."), false);
      } catch (err) {
        if (err && err.code === "INSECURE_LAN") {
          const allow = confirm(
            L(
              "检测到局域网 HTTP 地址（账号密码将明文传输）。确认允许此地址并继续恢复吗？",
              "Private LAN HTTP URL detected (credentials sent in plaintext). Allow and continue?"
            )
          );
          if (allow) {
            saveWebdavConfig(Object.assign({}, cfg, { allowInsecureLan: true }), { storage, gmStorage });
            webdavBusy = false;
            setWebdavButtonsDisabled(false);
            return await runRestore();
          }
        }
        toast(L("恢复失败：", "Restore failed: ") + (err?.message || String(err)), true, 3200);
      } finally {
        webdavBusy = false;
        setWebdavButtonsDisabled(false);
      }
    }
    function checkCloudForUpdates() {
      if (!enabled) return;
      const cfg = loadWebdavConfig({ storage, gmStorage });
      if (!cfg.base) return;
      const parsedLast = Number.parseInt(storage.get(STORAGE_KEYS.XB_WEBDAV_CHECK, "0"), 10);
      const last = Number.isFinite(parsedLast) ? parsedLast : 0;
      if (Date.now() - last < CLOUD_CHECK_INTERVAL) return;
      checkCloudRulesUpdate(
        { cfg, localRules: rulesList, dismissedHash: dismissedCloudHash },
        { storage, gmStorage }
      ).then((res) => {
        storage.set(STORAGE_KEYS.XB_WEBDAV_CHECK, String(Date.now()));
        if (!enabled || !res.hasUpdate) return;
        hostApi?.showBanner?.({
          id: "xb-cloud-update",
          text: L(
            `云端备份有 ${res.remoteOnly.length} 条本地未包含的新规则（云端共 ${res.remoteRules.length} 条 / 本地 ${rulesList.length} 条）。`,
            `Cloud backup has ${res.remoteOnly.length} new rule(s) (cloud: ${res.remoteRules.length}, local: ${rulesList.length}).`
          ),
          primaryLabel: L("合并到本地", "Merge"),
          secondaryLabel: L("忽略", "Ignore"),
          onPrimary: () => {
            const merged = mutateRules({ add: res.remoteRules });
            if (res.remoteHash) {
              const latestCfg = loadWebdavConfig({ storage, gmStorage });
              if (latestCfg.base === cfg.base) {
                saveWebdavConfig(
                  Object.assign({}, latestCfg, { lastSyncedHash: res.remoteHash }),
                  { storage, gmStorage }
                );
              }
            }
            if (menuBody) renderRuleTabsAndList();
            scanAndHideTweets();
            toast(L(`已合并 ${merged.added} 条新规则`, `Merged ${merged.added} new rules`), false);
          },
          onSecondary: () => {
            dismissedCloudHash = res.remoteHash || "";
          }
        });
      }).catch(() => {
        storage.set(STORAGE_KEYS.XB_WEBDAV_CHECK, String(Date.now()));
      });
    }
    function attachQuickBlockButton(article, dnInfo) {
      if (!dnInfo || !dnInfo.host || dnInfo.host.querySelector(".xtk-qb-btn")) return;
      const qb = document.createElement("span");
      qb.className = "xtk-qb-btn";
      qb.title = L("一键屏蔽此昵称关键词", "Filter this display name");
      const svg = createSvgEl("block", document);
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
          toast(L("未能提取到有效昵称", "Could not extract display name"), true);
          return;
        }
        const validated = normalizeAndValidateRule({ type: "name", value: displayName });
        if (!validated.ok) {
          toast(formatRuleError(validated.error), true);
          return;
        }
        if (isShortDisplayName(validated.value)) {
          const confirmed = confirm(
            L(
              `昵称「${validated.value}」仅有 1 个字符，屏蔽后可能误伤大量无关推文，确定要添加吗？`,
              `Display name "${validated.value}" is only 1 character and may hide many unrelated posts. Add anyway?`
            )
          );
          if (!confirmed) return;
        }
        const res = mutateRules({ add: [{ type: "name", value: validated.value }] });
        if (res.added > 0) {
          if (menuBody) renderRuleTabsAndList();
          scheduleAutoBackup();
        }
        scanAndHideTweets();
        toast(
          res.added === 0 ? L(`「${validated.value}」已在屏蔽列表中`, `"${validated.value}" is already filtered`) : L(`已屏蔽昵称含「${validated.value}」的内容`, `Filtered "${validated.value}"`),
          false
        );
      });
      dnInfo.host.appendChild(qb);
    }
    function scanAndHideTweets() {
      if (!enabled || typeof document === "undefined") return;
      const hiddenEls = document.querySelectorAll(".xtk-hide-xb");
      for (let i = 0; i < hiddenEls.length; i += 1) {
        const el = hiddenEls[i];
        if (!el.matches?.("article") && !el.querySelector?.("article")) {
          el.classList.remove("xtk-hide-xb");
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
          container.classList.remove("xtk-hide-xb");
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
          if (!container.classList.contains("xtk-hide-xb")) {
            container.classList.add("xtk-hide-xb");
            countOnce(article);
          }
        } else {
          container.classList.remove("xtk-hide-xb");
        }
      }
    }
    function isQbMutationNode(node) {
      if (!node || node.nodeType !== 1) return false;
      return Boolean(node.classList?.contains("xtk-qb-btn") || node.closest?.(".xtk-qb-btn"));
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
    function updateCounterUI() {
      if (!counterEl) return;
      counterEl.textContent = "";
      const total = getCumulativeCount();
      if (isZh()) {
        counterEl.append(
          document.createTextNode("本次已拦截: "),
          createBoldText(hiddenCountSession),
          document.createTextNode(" 条  |  累计总拦截: "),
          createBoldText(total),
          document.createTextNode(" 条")
        );
      } else {
        counterEl.append(
          document.createTextNode("Session: "),
          createBoldText(hiddenCountSession),
          document.createTextNode("  |  Total hidden: "),
          createBoldText(total)
        );
      }
    }
    function createBoldText(val) {
      const b = document.createElement("b");
      b.textContent = String(val);
      return b;
    }
    function renderRuleTabsAndList() {
      if (!menuBody) return;
      const q = (r) => menuBody.querySelector(`[data-r="${r}"]`);
      const listContainer = q("list");
      const tabNameEl = q("tab-name");
      const tabContentEl = q("tab-content");
      if (!listContainer || !tabNameEl || !tabContentEl) return;
      const nameCount = rulesList.filter((r) => r.type === "name").length;
      const contentCount = rulesList.filter((r) => r.type === "content").length;
      tabNameEl.textContent = `${L("昵称规则", "Names")} (${nameCount})`;
      tabContentEl.textContent = `${L("正文规则", "Posts")} (${contentCount})`;
      tabNameEl.classList.toggle("active", activeTab === "name");
      tabContentEl.classList.toggle("active", activeTab === "content");
      listContainer.textContent = "";
      const lowerQuery = searchQuery.toLowerCase();
      const filteredRules = rulesList.filter(
        (r) => r.type === activeTab && r.value.toLowerCase().includes(lowerQuery)
      );
      if (filteredRules.length === 0) {
        const emptyEl = document.createElement("div");
        emptyEl.className = "xtk-empty";
        emptyEl.textContent = L("暂无匹配的规则", "No matching rules");
        listContainer.appendChild(emptyEl);
        return;
      }
      filteredRules.forEach((rule) => {
        const item = document.createElement("div");
        item.className = "xtk-li";
        const textContainer = document.createElement("div");
        textContainer.className = "xtk-li-t";
        if (isRegexRuleValue(rule.value)) {
          const tag = document.createElement("span");
          tag.className = "xtk-tag-re";
          tag.textContent = L("正则", "Regex");
          textContainer.appendChild(tag);
        }
        textContainer.appendChild(document.createTextNode(rule.value));
        const delBtn = document.createElement("span");
        delBtn.className = "xtk-li-del";
        delBtn.textContent = L("删除", "Remove");
        delBtn.onclick = () => {
          mutateRules({ remove: [rule] });
          renderRuleTabsAndList();
          scanAndHideTweets();
          scheduleAutoBackup();
        };
        item.appendChild(textContainer);
        item.appendChild(delBtn);
        listContainer.appendChild(item);
      });
    }
    function importRulesFromText(text) {
      const incoming = parseImportText(text, activeTab);
      if (incoming.length === 0) {
        toast(L("没有识别到有效的规则，请检查粘贴的内容格式。", "No valid rules found. Please check the format."), true, 3e3);
        return false;
      }
      const result = mutateRules({ add: incoming });
      scanAndHideTweets();
      if (result.added > 0) scheduleAutoBackup();
      let msg = L(`导入完成：新增 ${result.added} 条`, `Imported: ${result.added} added`);
      if (result.skippedDup) msg += L(`，跳过重复 ${result.skippedDup} 条`, `, ${result.skippedDup} duplicates skipped`);
      if (result.skippedInvalid) msg += L(`，跳过无效规则 ${result.skippedInvalid} 条`, `, ${result.skippedInvalid} invalid skipped`);
      toast(msg + (isZh() ? "。" : "."), result.added === 0 && result.skippedInvalid > 0, 3200);
      return result.added > 0 || result.skippedDup > 0;
    }
    function buildMenu(body) {
      menuBody = body;
      const exportLabel = L("↓ 导出规则", "↓ Export");
      body.innerHTML = `
      <div class="xtk-xb-add">
        <div class="xtk-addgroup">
          <select class="xtk-select" data-r="type" title="${L("要屏蔽的内容类型", "Target field")}">
            <option value="name">${L("昵称", "Name")}</option>
            <option value="content">${L("正文", "Post")}</option>
          </select>
          <input class="xtk-input" data-r="input" type="text" placeholder="${L("拦截词，支持 /正则/", "Keyword or /regex/")}" autocomplete="off" spellcheck="false" />
        </div>
        <button class="xtk-btn xtk-btn-primary xtk-addbtn" data-r="add" type="button">${L("添加", "Add")}</button>
      </div>
      <div class="xtk-counter" data-r="counter"></div>
      <div class="xtk-box">
        <div class="xtk-tabs">
          <div class="xtk-tab" data-r="tab-name">${L("昵称规则", "Names")}</div>
          <div class="xtk-tab" data-r="tab-content">${L("正文规则", "Posts")}</div>
        </div>
        <div class="xtk-search"><input class="xtk-input xtk-input-sm" data-r="search" type="text" placeholder="${L("搜索当前列表中的规则...", "Filter rules...")}" autocomplete="off" spellcheck="false" /></div>
        <div class="xtk-list" data-r="list"></div>
      </div>
      <div class="xtk-links">
        <span class="xtk-link" data-r="export">${exportLabel}</span>
        <span class="xtk-link" data-r="import-toggle">${L("↑ 导入规则", "↑ Import")}</span>
        <span class="xtk-link xtk-link-danger" data-r="reset">${L("↺ 恢复默认", "↺ Reset")}</span>
      </div>
      <div data-r="import-box" style="display:none; margin-top:8px;">
        <textarea class="xtk-input xtk-textarea" data-r="import-text" placeholder="${L("粘贴规则，每行一个词；也支持粘贴导出的 JSON", "One keyword or /regex/ per line, or JSON")}"></textarea>
        <div class="xtk-btnrow">
          <button class="xtk-btn xtk-btn-primary xtk-btn-flex" data-r="import-confirm" type="button">${L("确认导入", "Import")}</button>
          <button class="xtk-btn xtk-btn-ghost xtk-btn-flex" data-r="import-cancel" type="button">${L("取消", "Cancel")}</button>
        </div>
      </div>
      <div class="xtk-links">
        <span class="xtk-link" data-r="webdav-toggle">${L("☁ WebDAV 备份", "☁ WebDAV Sync")}</span>
        <span class="xtk-link xtk-link-primary" data-r="feedback">${L("💬 反馈问题", "💬 Feedback")}</span>
      </div>
      <div data-r="webdav-box" style="display:none; margin-top:8px;">
        <input class="xtk-input xtk-input-sm" data-r="webdav-base" type="text" placeholder="${L("WebDAV 根地址，如 https://dav.example.com/", "WebDAV URL, e.g. https://dav.example.com/")}" autocomplete="off" />
        <div class="xtk-btnrow" style="margin:6px 0;">
          <input class="xtk-input xtk-input-sm" data-r="webdav-user" type="text" placeholder="${L("用户名", "Username")}" autocomplete="off" />
          <input class="xtk-input xtk-input-sm" data-r="webdav-pass" type="password" placeholder="${L("密码", "Password")}" autocomplete="new-password" />
        </div>
        <div class="xtk-btnrow">
          <button class="xtk-btn xtk-btn-primary xtk-btn-flex" data-r="webdav-backup" type="button">${L("备份到云端", "Backup")}</button>
          <button class="xtk-btn xtk-btn-ghost xtk-btn-flex" data-r="webdav-restore" type="button">${L("从云端恢复", "Restore")}</button>
        </div>
        <label class="xtk-check"><input data-r="webdav-auto" type="checkbox" /> ${L("停止编辑 1 分钟后自动备份到云端", "Auto-sync 1 min after editing")}</label>
      </div>
    `;
      const q = (r) => body.querySelector(`[data-r="${r}"]`);
      counterEl = q("counter");
      q("search").value = searchQuery;
      renderRuleTabsAndList();
      updateCounterUI();
      q("tab-name").onclick = () => {
        activeTab = "name";
        renderRuleTabsAndList();
      };
      q("tab-content").onclick = () => {
        activeTab = "content";
        renderRuleTabsAndList();
      };
      q("search").addEventListener("input", (e) => {
        searchQuery = e.target.value.trim();
        renderRuleTabsAndList();
      });
      q("add").onclick = () => {
        const input = q("input");
        const typeSelect = q("type");
        const raw = input.value;
        const type = typeSelect.value;
        if (!raw.trim()) return;
        const validated = normalizeAndValidateRule({ type, value: raw });
        if (!validated.ok) {
          toast(formatRuleError(validated.error), true, 3e3);
          return;
        }
        const res = mutateRules({ add: [{ type, value: validated.value }] });
        if (res.added > 0) {
          if (activeTab !== type) activeTab = type;
          q("search").value = "";
          searchQuery = "";
          renderRuleTabsAndList();
          scanAndHideTweets();
          scheduleAutoBackup();
        } else {
          toast(L(`「${validated.value}」已在屏蔽列表中`, `"${validated.value}" is already filtered`), false);
        }
        input.value = "";
      };
      q("input").addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          q("add").click();
        }
      });
      q("reset").onclick = () => {
        const ok = confirm(
          L(
            "将恢复为脚本自带的默认规则清单，确定继续吗？",
            "Reset and clear all filter rules? This will remove every custom rule."
          )
        );
        if (!ok) return;
        resetToDefaults();
        if (activeTab !== "name") activeTab = "name";
        searchQuery = "";
        q("search").value = "";
        renderRuleTabsAndList();
        scanAndHideTweets();
        toast(L("已恢复默认规则", "Rules reset"), false);
      };
      const exportLink = q("export");
      exportLink.onclick = () => {
        syncRulesFromStorage();
        if (menuBody) renderRuleTabsAndList();
        const text = JSON.stringify(rulesList);
        copyToClipboard(text).then(() => {
          exportLink.textContent = L("已复制 ✓", "Copied ✓");
          setTimeout(() => {
            exportLink.textContent = exportLabel;
          }, 1500);
        }).catch(() => {
          prompt(L("自动复制失败，请手动复制：", "Copy manually:"), text);
        });
      };
      const importBox = q("import-box");
      const importTextarea = q("import-text");
      q("import-toggle").onclick = () => {
        const showing = importBox.style.display !== "none";
        importBox.style.display = showing ? "none" : "block";
        if (!showing) importTextarea.focus();
      };
      q("import-cancel").onclick = () => {
        importBox.style.display = "none";
        importTextarea.value = "";
      };
      q("import-confirm").onclick = () => {
        const ok = importRulesFromText(importTextarea.value);
        if (ok) {
          importTextarea.value = "";
          importBox.style.display = "none";
          renderRuleTabsAndList();
        }
      };
      q("feedback").onclick = () => {
        const url = isZh() ? "https://greasyfork.org/zh-CN/scripts/587384" : "https://greasyfork.org/en/scripts/587384";
        window.open(url, "_blank", "noopener,noreferrer");
      };
      const webdavBox = q("webdav-box");
      const webdavBaseInput = q("webdav-base");
      const webdavUserInput = q("webdav-user");
      const webdavPassInput = q("webdav-pass");
      const webdavAutoCheckbox = q("webdav-auto");
      const savedWebdavCfg = loadWebdavConfig({ storage, gmStorage });
      webdavBaseInput.value = savedWebdavCfg.base || "";
      webdavUserInput.value = savedWebdavCfg.username || "";
      webdavPassInput.value = savedWebdavCfg.password || "";
      webdavAutoCheckbox.checked = Boolean(savedWebdavCfg.autoBackup);
      function persistWebdavCfg() {
        const prev = loadWebdavConfig({ storage, gmStorage });
        const nextBase = webdavBaseInput.value.trim();
        const baseChanged = nextBase !== prev.base;
        const res = saveWebdavConfig(
          {
            base: nextBase,
            username: webdavUserInput.value.trim(),
            password: webdavPassInput.value,
            autoBackup: webdavAutoCheckbox.checked,
            allowInsecureLan: baseChanged ? false : prev.allowInsecureLan,
            lastSyncedHash: baseChanged ? "" : prev.lastSyncedHash
          },
          { storage, gmStorage }
        );
        if (res.ephemeral && !warnedEphemeral) {
          warnedEphemeral = true;
          toast(
            L(
              "当前环境无安全 GM 存储，WebDAV 凭据仅暂存本次页面内存，刷新后需重填。",
              "GM storage unavailable: WebDAV credentials are kept in memory only for this session."
            ),
            true,
            4e3
          );
        }
      }
      webdavBaseInput.addEventListener("change", persistWebdavCfg);
      webdavUserInput.addEventListener("change", persistWebdavCfg);
      webdavPassInput.addEventListener("change", persistWebdavCfg);
      webdavAutoCheckbox.addEventListener("change", persistWebdavCfg);
      q("webdav-toggle").onclick = () => {
        const showing = webdavBox.style.display !== "none";
        webdavBox.style.display = showing ? "none" : "block";
      };
      q("webdav-backup").onclick = () => {
        persistWebdavCfg();
        runBackup({ silent: false });
      };
      q("webdav-restore").onclick = () => {
        persistWebdavCfg();
        runRestore();
      };
      setWebdavButtonsDisabled(webdavBusy);
    }
    function setEnabled(v) {
      const next = Boolean(v);
      enabled = next;
      storage.set(STORAGE_KEYS.XB_ENABLED, enabled ? "1" : "0");
      if (enabled) {
        if (!defaultsPersisted) {
          ensureRulesLoaded(true);
          if (menuBody) renderRuleTabsAndList();
        }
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
        if (persistCountedTimer) {
          clearTimeout(persistCountedTimer);
          persistCountedTimer = null;
        }
        removeQuickBlockButtons();
        hostApi?.clearBanner?.("xb-cloud-update");
        hostApi?.clearBanner?.("xb-cloud-conflict");
        unhideAll();
        articleCache = /* @__PURE__ */ new WeakMap();
      }
    }
    function initEarly() {
      injectStyle("xtk-xblock-style", XBLOCK_CSS);
      loadWebdavConfig({ storage, gmStorage });
    }
    function init(host) {
      hostApi = host || null;
      injectStyle("xtk-xblock-style", XBLOCK_CSS);
      ensureHideStyles();
      ensureRulesLoaded(enabled);
      if (menuBody) renderRuleTabsAndList();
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
      if (persistCountedTimer) {
        clearTimeout(persistCountedTimer);
        persistCountedTimer = null;
      }
      removeQuickBlockButtons();
      hostApi?.clearBanner?.("xb-cloud-update");
      hostApi?.clearBanner?.("xb-cloud-conflict");
      unhideAll();
      articleCache = /* @__PURE__ */ new WeakMap();
    }
    return {
      id: "xblock",
      get name() {
        return L("关键词屏蔽", "Word Filter");
      },
      icon: ICONS.block,
      hasMenu: true,
      isEnabled: () => enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildMenu,
      destroy
    };
  }

  // src/modules/viewer/index.js
  var PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var SCALE_MIN = 0.1;
  var SCALE_MAX = 8;
  var SCALE_SNAP_EPSILON = 5e-3;
  var MAX_WHEEL_STEP_PX = 240;
  var WHEEL_SENSITIVITY = 2e-3;
  var WAIT_MODAL_TIMEOUT_MS = 3e3;
  var MODAL_MO_THROTTLE_MS = 120;
  var ROUTE_RECHECK_DELAY_MS = 360;
  function isPhotoRoute(pathname) {
    if (typeof pathname !== "string" || !pathname) return false;
    const cleanPath = pathname.split(/[?#]/, 1)[0];
    return PHOTO_ROUTE_RE.test(cleanPath);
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
    let enabled = store.get(STORAGE_KEYS.VW_ENABLED) !== "0";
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
    let lastToolbarX = 0;
    let lastToolbarY = 0;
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
      if (dialog.querySelector('[data-testid="tweetTextarea_0"]')) {
        return false;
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
        if (d.closest("#xtk-root")) continue;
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
    function updateToolbarPosition(modal) {
      if (!toolbar || !modal) return;
      const anchor = getAnchorPoint(modal);
      const targetX = anchor ? anchor.x : window.innerWidth / 2;
      const targetY = anchor ? window.innerHeight - anchor.y + 10 : 40;
      if (Math.abs(targetX - lastToolbarX) < 0.5 && Math.abs(targetY - lastToolbarY) < 0.5) return;
      toolbar.style.left = targetX + "px";
      toolbar.style.bottom = targetY + "px";
      lastToolbarX = targetX;
      lastToolbarY = targetY;
    }
    function syncToolbarVisibility() {
      if (!toolbar) return;
      const visible = active && enabled && !pausedForSubDialog && !menuOpen;
      toolbar.style.opacity = visible ? "1" : "0";
      toolbar.style.pointerEvents = visible ? "auto" : "none";
    }
    function elevateUI(modal) {
      if (!modal) return;
      const sidebar = getSidebar(modal);
      const layoutRow = modal.firstElementChild;
      if (sidebar) {
        put(sidebar, "z-index", String(Z_INDEX.VW_MODAL_SIDEBAR), "important");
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
          put(p, "z-index", String(Z_INDEX.VW_MODAL_CONTROLS), "important");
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
        put(el, "z-index", String(Z_INDEX.VW_MODAL_CONTROLS), "important");
        if (window.getComputedStyle(el).position === "static") {
          put(el, "position", "relative", "important");
        }
        track(el);
        let p = el.parentElement;
        for (let i = 0; i < 2; i++) {
          if (!p || !p.style || p === modal || p === layoutRow) break;
          if (sidebar && p.parentElement === sidebar.parentElement) break;
          if (activeElement && (p === activeElement || p.contains(activeElement))) break;
          put(p, "z-index", String(Z_INDEX.VW_MODAL_CONTROLS), "important");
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
              sibling.dataset.fusionHidden = "true";
              put(sibling, "opacity", "0", "important");
              put(sibling, "visibility", "hidden", "important");
              put(sibling, "pointer-events", "none", "important");
              track(sibling);
            } else if (sibling.dataset.fusionHidden) {
              restoreProp(sibling, "opacity");
              restoreProp(sibling, "visibility");
              restoreProp(sibling, "pointer-events");
              delete sibling.dataset.fusionHidden;
            }
          }
        }
      }
    }
    function updateTransform() {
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
      put(target, "z-index", String(Z_INDEX.VW_ACTIVE_MEDIA));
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
        if (el && el.dataset) delete el.dataset.fusionHidden;
      });
      touchedElements.clear();
      baseTransforms = /* @__PURE__ */ new WeakMap();
      state = createInitialState();
    }
    function reset() {
      state = createInitialState();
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
      let next = state.scale + delta;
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
    function bindDrag(el) {
      if (!el || dragTarget === el) return;
      unbindDrag();
      dragTarget = el;
      put(el, "cursor", "grab");
      track(el);
      el.addEventListener("pointerdown", onPointerDown);
    }
    function unbindDrag() {
      if (!dragTarget) return;
      try {
        dragTarget.removeEventListener("pointerdown", onPointerDown);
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
    function onKeyDown(e) {
      if (!enabled || !active || pausedForSubDialog || menuOpen) return;
      if (e.key === "Escape") reset();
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
      window.addEventListener("keydown", onKeyDown);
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
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", scheduleLayoutUpdate);
    }
    function createToolbar() {
      if (toolbar && toolbar.isConnected) return toolbar;
      const existing = document.getElementById("x-fusion-toolbar");
      if (existing) {
        toolbar = existing;
        toolbar.style.zIndex = String(Z_INDEX.VW_TOOLBAR);
        return toolbar;
      }
      toolbar = document.createElement("div");
      toolbar.id = "x-fusion-toolbar";
      toolbar.setAttribute("role", "toolbar");
      toolbar.setAttribute("aria-label", L("看图增强工具栏", "Image viewer toolbar"));
      toolbar.style.cssText = `position: fixed; transform: translateX(-50%); z-index: ${Z_INDEX.VW_TOOLBAR}; background: rgba(0, 0, 0, 0.45); padding: 8px 25px; border-radius: 50px; display: flex; gap: 25px; align-items: center; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,0.15); opacity: 0; pointer-events: none; transition: opacity 0.2s;`;
      const btns = [
        {
          t: "⟲",
          label: L("逆时针旋转 90°", "Rotate left 90°"),
          f: () => applyStepRotate(-90)
        },
        {
          t: "－",
          label: L("缩小", "Zoom out"),
          f: () => applyStepZoom(-0.2)
        },
        {
          t: "RESET",
          label: L("重置", "Reset"),
          f: reset,
          s: "font-size: 11px; font-weight: bold;"
        },
        {
          t: "＋",
          label: L("放大", "Zoom in"),
          f: () => applyStepZoom(0.2)
        },
        {
          t: "⟳",
          label: L("顺时针旋转 90°", "Rotate right 90°"),
          f: () => applyStepRotate(90)
        }
      ];
      btns.forEach((b) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = b.t;
        btn.setAttribute("aria-label", b.label);
        btn.title = b.label;
        btn.style.cssText = `background: transparent; border: 0; padding: 0; line-height: 1; color: rgba(255, 255, 255, 0.9); cursor: pointer; font-size: 22px; user-select: none; ${b.s || ""}`;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          b.f();
        });
        toolbar.appendChild(btn);
      });
      (document.body || document.documentElement).appendChild(toolbar);
      return toolbar;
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
      lastToolbarX = 0;
      lastToolbarY = 0;
      updateToolbarPosition(modal);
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
        toolbar.style.opacity = "0";
        toolbar.style.pointerEvents = "none";
      }
      lastToolbarX = 0;
      lastToolbarY = 0;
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
      store.set(STORAGE_KEYS.VW_ENABLED, enabled ? "1" : "0");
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
    }
    return {
      id: "viewer",
      get name() {
        return L("看图增强", "Image Viewer");
      },
      icon: ICONS.viewer,
      hasMenu: false,
      isEnabled: () => enabled,
      setEnabled,
      init,
      tick,
      onMenuToggle,
      destroy
    };
  }

  // src/modules/short-media/index.js
  var STYLE_ID = "x-short-media-style";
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
  var PHOTO_ROUTE_RE2 = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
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
    const ART = 'html.xsm-on:not(.xsm-fullscreen-active) main article:not(article article):not(.xsm-skip):not(.xsm-fullscreen-host):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *):not(:has(:fullscreen)):not(:has(:-webkit-full-screen))';
    const ART_CARD = 'html.xsm-on:not(.xsm-fullscreen-active) main article:not(article article):not(.xsm-skip):not(.xsm-fullscreen-host):not(#layers *):not([role="dialog"] *):not([aria-modal="true"] *)';
    const photoImgCss = fitMode ? [
      `${ART} [data-testid='tweetPhoto'] img,`,
      `${ART} a[href*='/photo/'] img {`,
      "  object-fit: contain !important;",
      "  object-position: center !important;",
      "  max-height: var(--xsm-h) !important;",
      "  width: 100% !important;",
      "  height: 100% !important;",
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
      "  max-height: var(--xsm-h) !important;",
      "  height: var(--xsm-h) !important;",
      "  width: 100% !important;",
      "}"
    ].join("\n");
    const cardCss = cards ? [
      `${ART_CARD} [data-testid='card.wrapper'] {`,
      "  max-height: calc(var(--xsm-h) + 64px) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'],`,
      `${ART_CARD} [data-testid='card.layoutSmall.media'] {`,
      "  max-height: var(--xsm-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='card.layoutSmall.media'] img:not([src*='/emoji/']) {`,
      `  object-fit: ${fit} !important;`,
      "  max-height: var(--xsm-h) !important;",
      "}",
      `${ART_CARD} [data-testid='card.layoutLarge.media'] img:not([src*='/emoji/']) {`,
      "  width: 100% !important;",
      `  height: ${fitMode ? "100%" : "var(--xsm-h)"} !important;`,
      "}",
      `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} [data-testid='card.wrapper'] div[style*='aspect-ratio'],`,
      `${ART_CARD} a[href*='/article/']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} a[href*='/i/article/']:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} a[href*='/article/'] div[style*='aspect-ratio'],`,
      `${ART_CARD} [data-testid='article-cover-image'],`,
      `${ART_CARD} [data-testid='articleCoverImage'] {`,
      "  max-height: var(--xsm-h) !important;",
      "  aspect-ratio: unset !important;",
      "  padding-bottom: 0 !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} [data-testid='card.wrapper'] a[href^='http']:not(:has([data-testid='card.layoutSmall.media'])) img:not([src*='/emoji/']):not([data-testid='card.layoutSmall.media'] img),`,
      `${ART_CARD} a[href*='/article/'] img:not([src*='/emoji/']),`,
      `${ART_CARD} a[href*='/i/article/'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='article-cover-image'] img:not([src*='/emoji/']),`,
      `${ART_CARD} [data-testid='articleCoverImage'] img:not([src*='/emoji/']) {`,
      "  max-height: var(--xsm-h) !important;",
      "  width: 100% !important;",
      `  height: ${fitMode ? "100%" : "var(--xsm-h)"} !important;`,
      `  object-fit: ${fit} !important;`,
      "}",
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])),`,
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) > div {`,
      "  aspect-ratio: unset !important;",
      "  max-height: var(--xsm-h) !important;",
      "  height: var(--xsm-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART_CARD} div[style*='--article-tone'] > div:has(img:not([src*='/emoji/'])) img:not([src*='/emoji/']) {`,
      "  max-height: var(--xsm-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      `  object-fit: ${fit} !important;`,
      "  object-position: center !important;",
      "}"
    ].join("\n") : "";
    const blocks = [
      `:root { --xsm-h: ${h}px; }`,
      ":fullscreen, :-webkit-full-screen { overflow: visible !important; }",
      ":fullscreen video, :-webkit-full-screen video { max-height: 100vh !important; height: 100% !important; width: 100% !important; object-fit: contain !important; }",
      ":fullscreen [data-testid='videoPlayer'], :fullscreen [data-testid='videoComponent'], :-webkit-full-screen [data-testid='videoPlayer'], :-webkit-full-screen [data-testid='videoComponent'] { max-height: 100vh !important; height: 100% !important; width: 100% !important; }",
      "html.xsm-on main article.xsm-fullscreen-host, html.xsm-on main article:has(:fullscreen), html.xsm-on main article:has(:-webkit-full-screen) { max-height: none !important; overflow: visible !important; }",
      `#layers [data-testid='videoPlayer'], #layers [data-testid='videoComponent'], #layers video, [role="dialog"] [data-testid='videoPlayer'], [role="dialog"] [data-testid='videoComponent'], [role="dialog"] video, [aria-modal="true"] [data-testid='videoPlayer'], [aria-modal="true"] [data-testid='videoComponent'], [aria-modal="true"] video { max-height: none !important; }`,
      `${ART} [data-testid='videoPlayer'],`,
      `${ART} [data-testid='videoComponent'],`,
      `${ART} [data-testid='videoPlayer'] > div,`,
      `${ART} [data-testid='videoComponent'] > div,`,
      `${ART} div[style*='aspect-ratio']:has(video) {`,
      "  max-height: var(--xsm-h) !important;",
      "  height: var(--xsm-h) !important;",
      "  padding-bottom: 0 !important;",
      "  aspect-ratio: unset !important;",
      "}",
      `${ART} div:has(> video) {`,
      "  max-height: var(--xsm-h) !important;",
      "  height: var(--xsm-h) !important;",
      "  padding-bottom: 0 !important;",
      "  aspect-ratio: unset !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} video {`,
      "  max-height: var(--xsm-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      "  object-fit: contain !important;",
      "  object-position: center !important;",
      "}",
      `${ART} div:has(> video) img {`,
      "  max-height: var(--xsm-h) !important;",
      "  height: 100% !important;",
      "  width: 100% !important;",
      `  object-fit: ${fit} !important;`,
      "  object-position: center !important;",
      "}",
      `${ART} div[style*='aspect-ratio']:has([data-testid='tweetPhoto']),`,
      `${ART} div[style*='aspect-ratio']:has(a[href*='/photo/']),`,
      `${ART} div:has(> a[href*='/photo/']),`,
      `${ART} div:has(> div > a[href*='/photo/']),`,
      `${ART} [data-testid='tweetPhoto'] {`,
      "  aspect-ratio: unset !important;",
      "  max-height: var(--xsm-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} a[href*='/photo/'] {`,
      "  max-height: var(--xsm-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} div[style*='padding-bottom']:has([data-testid='ScrollSnap-List']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='padding-bottom']:has([style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='padding-bottom']:has(video):not(:has([role='group'])):not(:has([lang])):not(:has(article)),`,
      `${ART} div[style*='padding-bottom']:has([data-testid='tweetPhoto']):not(:has([role='group'])):not(:has([lang])):not(:has(article)) {`,
      "  padding-bottom: 0 !important;",
      "  height: var(--xsm-h) !important;",
      "  max-height: var(--xsm-h) !important;",
      "  overflow: hidden !important;",
      "}",
      `${ART} div:has(> [data-testid='ScrollSnap-List']):not([data-testid='tweetPhoto']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div:has(> div[style*='--x-carousel-bleed-limit']):not(:has([role='group'])):not(:has([lang])),`,
      `${ART} div[style*='--x-carousel-bleed-limit'],`,
      `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']),`,
      `${ART} div[style*='--x-carousel-bleed-limit'] > div:has(video, a[href*='/photo/']) > div {`,
      "  padding-bottom: 0 !important;",
      "  height: var(--xsm-h) !important;",
      "  max-height: var(--xsm-h) !important;",
      "  overflow-y: hidden !important;",
      "}",
      `${ART} [data-testid='ScrollSnap-List'],`,
      `${ART} [data-testid='ScrollSnap-List'] > [role='presentation'],`,
      `${ART} [data-testid='ScrollSnap-List'] [data-testid='tweetPhoto'] {`,
      "  height: var(--xsm-h) !important;",
      "  max-height: var(--xsm-h) !important;",
      "}",
      photoImgCss
    ];
    if (cardCss) blocks.push(cardCss);
    return blocks.join("\n");
  }
  function loadState(store) {
    const next = { ...BAKED };
    const saved = store.getJson(
      STORAGE_KEYS.SM_STATE,
      null,
      (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v)
    );
    if (!saved) return next;
    if (typeof saved.height !== "undefined") next.height = clampH(saved.height);
    for (const k of BOOL_KEYS) {
      if (typeof saved[k] === "boolean") next[k] = saved[k];
    }
    next.enabled = typeof saved.enabled === "boolean" ? saved.enabled : true;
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
    function saveState() {
      store.setJson(STORAGE_KEYS.SM_STATE, state);
    }
    function applyHeightVar(height) {
      const root = doc?.documentElement;
      if (root?.style?.setProperty) {
        root.style.setProperty("--xsm-h", `${clampH(height)}px`);
      }
    }
    function apply() {
      const root = doc?.documentElement;
      if (!root) return;
      injectStyle(STYLE_ID, buildShortMediaCss(state), doc);
      applyHeightVar(state.height);
      root.classList?.toggle("xsm-on", !!state.enabled);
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
        root.classList.add("xsm-fullscreen-active");
        const art = fsEl.closest?.("article:not(article article)") || fsEl.closest?.("article");
        if (art) art.classList.add("xsm-fullscreen-host");
        if (fsEl.tagName === "VIDEO") allowVideo(fsEl);
        const vids = fsEl.querySelectorAll?.("video") || [];
        for (let i = 0; i < vids.length; i++) allowVideo(vids[i]);
      } else {
        root.classList.remove("xsm-fullscreen-active");
        const hosts = doc.querySelectorAll?.(".xsm-fullscreen-host") || [];
        for (let i = 0; i < hosts.length; i++) hosts[i].classList.remove("xsm-fullscreen-host");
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
      return PHOTO_ROUTE_RE2.test(getPathname());
    }
    function updateTweetStates() {
      if (!doc?.querySelectorAll) return;
      const articles = doc.querySelectorAll("main article:not(article article)");
      if (!state.enabled) {
        for (let i = 0; i < articles.length; i++) {
          articles[i].classList.remove("xsm-skip");
        }
        return;
      }
      const pathname = getPathname();
      const match = pathname.match(/\/status\/(\d+)/);
      const currentId = match ? match[1] : null;
      for (let i = 0; i < articles.length; i++) {
        const art = articles[i];
        if (art.closest?.(MODAL_SELECTOR)) {
          art.classList.remove("xsm-skip");
          continue;
        }
        if (!currentId) {
          art.classList.toggle("xsm-skip", !state.timeline);
          continue;
        }
        const isMain = isMainStatusArticle(art, currentId, i);
        const skip = isMain ? state.detailFull : !state.comments;
        art.classList.toggle("xsm-skip", skip);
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
        previewBox.id = "xsm-hover-preview";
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
      if (!art || art.classList?.contains("xsm-skip")) return null;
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
    function buildMenu(body) {
      body.innerHTML = "";
      buildSlider(body, {
        label: L("媒体高度", "Max height"),
        min: MIN_HEIGHT,
        max: MAX_HEIGHT,
        step: 4,
        get: () => state.height,
        onInput: (v) => {
          const h = clampH(v);
          state.height = h;
          applyHeightVar(h);
        },
        onCommit: (v) => {
          state.height = clampH(v);
          saveState();
          apply();
        },
        format: (v) => `${v}px`,
        presets: [
          { label: "120px", value: 120 },
          { label: "180px", value: 180 },
          { label: "240px", value: 240 }
        ]
      });
      buildChipGroup(body, L("压矮范围", "Apply to"), [
        {
          label: L("时间线", "Timeline"),
          checked: !!state.timeline,
          onChange: (v) => {
            state.timeline = v;
            commitSetting();
          }
        },
        {
          label: L("详情页主帖", "Main post"),
          checked: !state.detailFull,
          onChange: (v) => {
            state.detailFull = !v;
            commitSetting();
          }
        },
        {
          label: L("评论区", "Replies"),
          checked: !!state.comments,
          onChange: (v) => {
            state.comments = v;
            commitSetting();
          }
        },
        {
          label: L("链接与文章卡片", "Link & article cards"),
          checked: !!state.cards,
          onChange: (v) => {
            state.cards = v;
            commitSetting();
          }
        }
      ]);
      buildChipGroup(body, L("显示与行为", "Display & playback"), [
        {
          label: L("真实等比缩小", "Fit without crop"),
          checked: !!state.fitMode,
          tip: L("完整显示整张图，不裁切", "Show full image without cropping"),
          onChange: (v) => {
            state.fitMode = v;
            commitSetting();
          }
        },
        {
          label: L("禁止自动播放", "Disable autoplay"),
          checked: !!state.noAutoplay,
          tip: L("视频需手动点击才开始播放", "Play videos only on click"),
          onChange: (v) => {
            state.noAutoplay = v;
            commitSetting();
          }
        },
        {
          label: L("悬停预览大图", "Hover preview"),
          checked: !!state.hoverPreview,
          tip: L("鼠标停在缩略图上时在侧边浮出原比例大图", "Hover over shortened images to preview full size"),
          onChange: (v) => {
            state.hoverPreview = v;
            if (!v) hideHoverPreview();
            commitSetting();
          }
        }
      ]);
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
      doc?.documentElement?.classList?.remove("xsm-on", "xsm-fullscreen-active");
      earlyInited = false;
      inited = false;
    }
    return {
      id: "short",
      get name() {
        return L("媒体压缩", "Compact Media");
      },
      icon: ICONS.short,
      hasMenu: true,
      isEnabled: () => !!state.enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildMenu,
      onMenuToggle,
      destroy
    };
  }

  // src/modules/minimal/index.js
  var STYLE_ID2 = "xtk-minimal-styles";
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
    "xtk-app-page",
    "xtk-settings-page",
    "xtk-grok-page",
    "xtk-chat-page",
    "xtk-search-page",
    "xtk-userlist-page",
    "xtk-sb-collapsed"
  ];
  var TAG_ROW = "xtk-settings-row";
  var TAG_LIST = "xtk-settings-list";
  var TAG_DETAIL = "xtk-settings-detail";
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
      if (parsed.limitTimelineWidth === true && typeof parsed.timelineWidth !== "number") {
        result.timelineWidth = 800;
      }
    }
    result.timelineWidth = normalizeTimelineWidth(result.timelineWidth);
    return result;
  }
  function resolveMinimalEnabled(st = storage) {
    const saved = st.get(STORAGE_KEYS.MN_ENABLED, null);
    if (saved !== null) return saved !== "0";
    return st.has(STORAGE_KEYS.MN_SETTINGS) || st.has(STORAGE_KEYS.HUB);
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
    const zNav = Z_INDEX.MN_FIXED_NAV;
    const LEFT_COL = 'div:has(> div > div > div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
    const LEFT_STICKY = 'div:has(> div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
    const TOP_ASIDE = 'aside:not(main *):not([data-testid="sidebarColumn"] *):not(#layers *):not([role="dialog"] *)';
    const SB = '[data-testid="sidebarColumn"]:not(#layers *)';
    const NAV_SCOPE = 'nav:not(main nav):not([role="dialog"] *):not(.xtk-settings-list *)';
    const leftReserve = s.iconOnlyNav ? 190 : 310;
    const mainWidthExpr = s.hideRightSidebar ? `min(${tw}px, calc(100vw - ${leftReserve}px))` : `min(${tw}px, calc(100vw - ${leftReserve + RIGHT_SIDEBAR_RESERVE}px))`;
    const classicMainWithSidebarExpr = `min(calc(${tw}px + ${RIGHT_SIDEBAR_RESERVE}px), calc(100vw - ${leftReserve}px))`;
    if (s.iconOnlyNav) {
      css.push(`
      @media (min-width: 700px) {
        html:not(.xtk-chat-page) ${LEFT_STICKY} {
          position: fixed !important;
          left: 16px !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${zNav} !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY}::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtk-chat-page) ${LEFT_COL} {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} > div:first-child {
          justify-content: center !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} > div:first-child a[href="/home"] {
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav a,
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav button {
          width: 48px !important; min-width: 48px !important; max-width: 48px !important;
          height: 48px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav a > span,
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav button > span {
          justify-content: center !important; width: 48px !important; padding: 0 !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav a > span > span:nth-child(2),
        html:not(.xtk-chat-page) ${LEFT_STICKY} nav button > span > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtk-chat-page) #sidebar-compose-post,
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          width: 50px !important; min-width: 50px !important; max-width: 50px !important;
          height: 50px !important; min-height: 50px !important; padding: 0 !important; border-radius: 50% !important;
          background: transparent !important; background-color: transparent !important;
          border: 0 !important; box-shadow: none !important;
          color: #e7e9ea !important;
          display: grid !important; place-items: center !important;
          margin: 8px auto 0 !important;
        }
        html:not(.xtk-chat-page) #sidebar-compose-post:hover,
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(231, 233, 234, 0.1) !important;
        }
        html[data-xtk-theme="light"]:not(.xtk-chat-page) #sidebar-compose-post,
        html[data-xtk-theme="light"]:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          color: #0f1419 !important;
        }
        html[data-xtk-theme="light"]:not(.xtk-chat-page) #sidebar-compose-post:hover,
        html[data-xtk-theme="light"]:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(15, 20, 25, 0.1) !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] svg {
          color: currentColor !important; fill: currentColor !important;
        }
        html:not(.xtk-chat-page) #sidebar-compose-post > span:first-child {
          display: flex !important;
          opacity: 1 !important;
          align-items: center !important;
          justify-content: center !important;
          width: 24px !important;
          height: 24px !important;
        }
        html:not(.xtk-chat-page) #sidebar-compose-post > span:nth-child(2),
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] > div > span,
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg)) > div {
          display: none !important;
        }
        html:not(.xtk-chat-page) #sidebar-compose-post:not(:has(svg))::before,
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg))::before {
          content: ''; display: block; width: 22px; height: 22px; background-color: currentColor;
          -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
          mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} button:has(img) {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtk-chat-page) ${LEFT_STICKY} button:has(img) > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div {
          width: 0 !important; min-width: 0 !important;
          margin: 0 !important; padding: 0 !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div > div {
          position: fixed !important;
          left: 16px !important; right: auto !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${zNav} !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div > div::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div > div > div {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          padding-left: 0 !important; padding-right: 0 !important;
          align-items: center !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div > div > div > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] nav[role="navigation"] {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] nav[role="navigation"] > a,
        html:not(.xtk-chat-page) header[role="banner"] nav[role="navigation"] > button {
          width: auto !important;
          align-items: center !important;
          justify-content: center !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] nav[role="navigation"] > a > div > div:nth-child(2),
        html:not(.xtk-chat-page) header[role="banner"] nav[role="navigation"] > button > div > div:nth-child(2) {
          display: none !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] div:has(> [data-testid="SideNav_NewTweet_Button"]) {
          width: auto !important;
          align-items: center !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; align-items: center !important;
          border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] > div:nth-child(n+2) {
          display: none !important;
        }
        html.xtk-app-page div:has(> main) {
          margin-left: 96px !important;
          width: calc(100% - 96px) !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtk-app-page main {
          margin: 0 !important;
          width: 100% !important;
          max-width: none !important;
          flex: 1 1 auto !important;
        }
      }
      @media (min-width: 700px) and (max-width: 1019px) {
        html:not(.xtk-app-page):not(.xtk-chat-page) body > div:has(main) > div {
          width: 100% !important;
          justify-content: center !important;
        }
        html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main {
          width: min(${tw}px, calc(100vw - 190px)) !important;
          max-width: min(${tw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
        html.xtk-grok-page:not(.xtk-app-page) main {
          width: min(${gw}px, calc(100vw - 190px)) !important;
          max-width: min(${gw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
      }
    `);
    } else {
      css.push(`
      @media (min-width: 1020px) {
        html:not(.xtk-chat-page) header[role="banner"] {
          flex: 0 0 auto !important;
        }
        html:not(.xtk-chat-page) header[role="banner"] > div {
          margin-left: 0 !important;
        }
        html:not(.xtk-app-page):not(.xtk-chat-page) div:has(> header[role="banner"]):has(> main) {
          justify-content: center !important;
        }
        html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) header[role="banner"] + main {
          margin: 0 !important;
        }
        html.xtk-app-page div:has(> main) {
          width: 100% !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtk-app-page main {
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
      html:not(.xtk-app-page):not(.xtk-chat-page) body > div:has(main) {
        max-width: none !important;
        width: 100% !important;
      }
      html:not(.xtk-app-page):not(.xtk-chat-page) body > div:has(main) > div {
        width: 100% !important;
        justify-content: center !important;
      }
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main {
        width: ${mainWidthExpr} !important;
        max-width: ${mainWidthExpr} !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      ${!s.hideRightSidebar ? `
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main:has(${SB}) ${SB} {
        margin-left: 24px !important;
        margin-right: 0 !important;
      }
      ` : `
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page):not(.xtk-search-page) main [data-testid="primaryColumn"] {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtk-search-page:not(.xtk-app-page):not(.xtk-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html.xtk-search-page:not(.xtk-app-page):not(.xtk-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      `}
      html:not(.xtk-app-page):not(.xtk-grok-page):not(.xtk-chat-page) main [data-testid="primaryColumn"] > div > div:has(section) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtk-grok-page:not(.xtk-app-page) main {
        width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        max-width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      html:not(.xtk-app-page):not(.xtk-chat-page) main > div,
      html:not(.xtk-app-page):not(.xtk-chat-page) main > div > div,
      html:not(.xtk-app-page):not(.xtk-chat-page) main > div > div > div:has(> [data-testid="primaryColumn"]),
      html:not(.xtk-app-page):not(.xtk-chat-page) main section > div:has(> ul),
      html:not(.xtk-app-page):not(.xtk-chat-page) main section > div:has(ul),
      html:not(.xtk-app-page):not(.xtk-chat-page) main section > div:has(ul) > div:has(ul),
      html:not(.xtk-app-page):not(.xtk-chat-page) main section > div:has(ul) > div:has(ul) > div:has(ul) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html:not(.xtk-app-page):not(.xtk-chat-page) main > div > div,
      html:not(.xtk-app-page):not(.xtk-chat-page) main section,
      html:not(.xtk-app-page):not(.xtk-chat-page) main header,
      html:not(.xtk-app-page):not(.xtk-chat-page) main ul,
      html:not(.xtk-app-page):not(.xtk-chat-page) main li,
      html:not(.xtk-app-page):not(.xtk-chat-page) main article {
        max-width: 100% !important;
      }
    }
  `);
    if (s.hideRightSidebar) {
      const HIDE_SB_PREFIX = "html:not(.xtk-app-page):not(.xtk-chat-page):not(.xtk-search-page)";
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
          overflow: visible !important; pointer-events: none !important; z-index: ${zNav} !important;
          background: transparent !important; border: none !important; box-shadow: none !important;
          transition: width 0.22s cubic-bezier(.2, .8, .2, 1) 0.12s !important;
        }
        html:has([role="dialog"][aria-modal="true"]) ${TOP_ASIDE},
        html:has([role="dialog"][aria-modal="true"]) ${SB},
        html:has([role="dialog"] a[href^="/settings"]) ${TOP_ASIDE} {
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
        html.xtk-settings-page .${TAG_ROW} {
          justify-content: center !important;
          gap: 0 !important;
          column-gap: 0 !important;
        }
        html.xtk-settings-page .${TAG_LIST} {
          flex: 0 0 ${lw}px !important;
          width: ${lw}px !important;
          min-width: ${lw}px !important;
          max-width: ${lw}px !important;
          margin: 0 !important;
          border-right: 1px solid var(--xtk-border, rgba(113, 118, 123, .35)) !important;
        }
        html.xtk-settings-page .${TAG_LIST} > div,
        html.xtk-settings-page .${TAG_LIST} section {
          max-width: 100% !important;
        }
        html.xtk-settings-page .${TAG_DETAIL} {
          flex: 0 1 ${dw}px !important;
          width: ${dw}px !important;
          min-width: 0 !important;
          max-width: ${dw}px !important;
          margin: 0 !important;
        }
        html.xtk-settings-page .${TAG_ROW} > * { min-width: 240px !important; }
        html.xtk-settings-page .${TAG_ROW} > .${TAG_DETAIL} { min-width: 0 !important; }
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
      html:not(.xtk-userlist-page):not(.xtk-search-page) [data-testid="TopicsModule"] {
        display: none !important;
      }
      html:not(.xtk-chat-page):not(.xtk-userlist-page):not(.xtk-search-page) [data-testid="sidebarColumn"]:not(#layers *) article:has([data-testid="UserCell"]),
      html:not(.xtk-chat-page):not(.xtk-userlist-page):not(.xtk-search-page) [data-testid="primaryColumn"]:not(#layers *) article:has([data-testid="UserCell"]):not(:has([data-testid="tweetText"])):not(:has(time)) {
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
      html:not(.xtk-grok-page) a[href="/i/grok"],
      html:not(.xtk-grok-page) [data-testid="GrokDrawer"],
      html:not(.xtk-grok-page) [aria-label="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *),
      html:not(.xtk-grok-page) button[aria-label*="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *):not([aria-label*="Follow" i]):not([aria-label*="关注"]):not([aria-label*="追蹤"]) {
        display: none !important;
      }
    `);
    }
    if (s.hidePremium) {
      css.push(`
      ${NAV_SCOPE} a[href*="premium_sign_up"],
      ${NAV_SCOPE} a[href^="/i/premium"],
      ${NAV_SCOPE} a[href^="/premium"] {
        display: none !important;
      }
    `);
    }
    if (s.hideCalls) {
      css.push(`${NAV_SCOPE} a[href^="/i/call"] { display: none !important; }`);
    }
    if (s.hideCreatorStudio) {
      css.push(`${NAV_SCOPE} a[href*="/creators"] { display: none !important; }`);
    }
    css.push(`[data-xtk-mn-nav] { display: none !important; }`);
    return css.join("\n");
  }
  function createMinimalModule() {
    let enabled = resolveMinimalEnabled(storage);
    let settings = loadMinimalSettings(storage.get(STORAGE_KEYS.MN_SETTINGS, null));
    let hostRef = null;
    let lastTagged = null;
    let observer = null;
    let unsubRouter = null;
    let scheduledRaf = 0;
    let resizeRaf = 0;
    let settingsModalRaf = 0;
    const promotedSigCache = /* @__PURE__ */ new WeakMap();
    function saveSettings() {
      storage.setJson(STORAGE_KEYS.MN_SETTINGS, settings);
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
      const active = enabled && settings.compactSettings && window.innerWidth >= 900 && root && root.classList.contains("xtk-settings-page");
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
      if (isApp && !opts.fromDeferred && !root.classList.contains("xtk-app-page") && hasBody && document.querySelector('[data-testid="primaryColumn"]') && typeof requestAnimationFrame === "function") {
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
      root.classList.toggle("xtk-app-page", isApp);
      root.classList.toggle("xtk-settings-page", isApp);
      root.classList.toggle("xtk-grok-page", route.isGrok);
      root.classList.toggle("xtk-chat-page", isChat);
      root.classList.toggle("xtk-search-page", route.isSearch);
      root.classList.toggle("xtk-userlist-page", route.isUserList);
      root.classList.toggle("xtk-sb-collapsed", sbCollapsed);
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
          container.classList.add("xtk-hide-mn-ad");
        } else {
          container.classList.remove("xtk-hide-mn-ad");
        }
      }
      document.querySelectorAll(".xtk-hide-mn-ad").forEach((el) => {
        if (!activeAdContainers.has(el)) {
          el.classList.remove("xtk-hide-mn-ad");
        }
      });
    }
    function removeTopics() {
      if (typeof document === "undefined" || !document.body) return;
      const root = document.documentElement;
      if (root && (root.classList.contains("xtk-userlist-page") || root.classList.contains("xtk-search-page"))) {
        restoreClass("xtk-hide-mn-topic");
        return;
      }
      const activeTopicWraps = /* @__PURE__ */ new Set();
      document.querySelectorAll('[data-testid="TopicsModule"]').forEach((el) => {
        const wrap = el.closest('[data-testid="cellInnerDiv"]') || el.closest("article") || el.parentElement;
        if (wrap) {
          activeTopicWraps.add(wrap);
          wrap.classList.add("xtk-hide-mn-topic");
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
            target.classList.add("xtk-hide-mn-topic");
            break;
          }
        }
      });
      document.querySelectorAll(".xtk-hide-mn-topic").forEach((el) => {
        if (!activeTopicWraps.has(el)) {
          el.classList.remove("xtk-hide-mn-topic");
        }
      });
    }
    function restoreNavHide(tag) {
      if (typeof document === "undefined") return;
      const sel = tag ? `[data-xtk-mn-nav="${tag}"]` : "[data-xtk-mn-nav]";
      document.querySelectorAll(sel).forEach((el) => {
        el.removeAttribute("data-xtk-mn-nav");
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
          if (a.closest('main nav, [role="dialog"], .xtk-settings-list')) continue;
          const label = (a.getAttribute("aria-label") || a.textContent || "").trim();
          const href = a.getAttribute("href") || "";
          if (r.label.test(label) || r.href.test(href)) {
            a.setAttribute("data-xtk-mn-nav", r.tag);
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
        else restoreClass("xtk-hide-mn-ad");
      }
      if (key === "hideTopicsSuggestions") {
        if (settings.hideTopicsSuggestions) removeTopics();
        else restoreClass("xtk-hide-mn-topic");
      }
      if (NAV_RULES[key]) runNavHides();
      if (key === "compactSettings") {
        if (settings.compactSettings) tagSettingsLayout();
        else clearSettingsTags();
      }
      if (key === "timelineWidth" || key === "hideRightSidebar" || key === "iconOnlyNav") {
        hostRef?.repositionHub?.();
      }
    }
    function chip(label, key, tip) {
      return { label, checked: Boolean(settings[key]), tip, onChange: (v) => onSetting(key, v) };
    }
    function buildMenu(body) {
      body.innerHTML = "";
      buildChipGroup(body, L("布局", "Layout"), [
        chip(L("导航纯图标", "Icon-only nav"), "iconOnlyNav", L("左侧栏只留图标，账号只留头像，发帖只留图标", "Collapse left sidebar to icons only")),
        chip(L("精简右侧栏", "Collapse sidebar"), "hideRightSidebar", L("只保留右上角搜索框，点击后展开", "Hide right sidebar, keep compact search"))
      ]);
      buildRadioGroup(body, L("时间线宽度", "Feed width"), {
        value: normalizeTimelineWidth(settings.timelineWidth),
        items: ALLOWED_WIDTHS.map((w) => ({ label: `${w}px`, value: w })),
        onChange: (w) => onSetting("timelineWidth", w)
      });
      buildChipGroup(body, L("私信", "Messages"), [
        chip(L("保持原生双栏", "Native layout"), "chatNative", L("聊天/私信页不套用时间线宽度，保持双栏", "Keep native split view on chat page"))
      ]);
      buildChipGroup(body, L("隐藏内容", "Hide clutter"), [
        chip(L("广告推帖", "Promoted"), "hidePromotedPosts"),
        chip(L("话题与关注推荐", "Who to follow"), "hideTopicsSuggestions"),
        chip(L("浏览量", "View counts"), "hideViewCount"),
        chip("Grok", "hideGrok")
      ]);
      buildChipGroup(body, L("隐藏导航项", "Hide nav items"), [
        chip(L("呼叫", "Calls"), "hideCalls"),
        chip(L("创作者工作室", "Creator Studio"), "hideCreatorStudio"),
        chip("Premium", "hidePremium")
      ]);
      buildChipGroup(body, L("设置页", "Settings"), [
        chip(L("紧凑双栏", "Compact layout"), "compactSettings", L("设置页改为窄列表+紧贴详情，消除中间空白", "Compact two-column settings layout"))
      ]);
    }
    function setEnabled(v) {
      enabled = Boolean(v);
      storage.set(STORAGE_KEYS.MN_ENABLED, enabled ? "1" : "0");
      applyCSS();
      syncPageType();
      if (enabled) {
        startObserver();
        runHides();
      } else {
        stopObserver();
        restoreClass("xtk-hide-mn-ad");
        restoreClass("xtk-hide-mn-topic");
        restoreNavHide();
        clearSettingsTags();
      }
      hostRef?.repositionHub?.();
    }
    function initEarly() {
      applyCSS();
      if (enabled) syncPageType();
    }
    function init(host) {
      hostRef = host || null;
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
      clearHtmlStateClasses();
      clearSettingsTags();
      restoreClass("xtk-hide-mn-ad");
      restoreClass("xtk-hide-mn-topic");
      restoreNavHide();
      injectStyle(STYLE_ID2, "");
      hostRef = null;
    }
    return {
      id: "minimal",
      get name() {
        return L("极简模式", "Minimal Mode");
      },
      icon: ICONS.minimal,
      hasMenu: true,
      isEnabled: () => enabled,
      setEnabled,
      initEarly,
      init,
      tick,
      buildMenu,
      destroy,
      getTimelineWidth: () => normalizeTimelineWidth(settings.timelineWidth)
    };
  }

  // src/index.js
  var VERSION = true ? "4.6.0-beta.2" : "4.6.0-beta.2";
  var TICK_INTERVAL_MS = 2e3;
  function bootstrap() {
    if (!isTopFrame()) return;
    if (pageWindow.__xToolkit) return;
    pageWindow.__xToolkit = VERSION;
    if (pageWindow.__xShortMedia) {
      console.warn("[X Neat] Legacy standalone script detected; please disable old standalone scripts in Tampermonkey.");
    }
    pageWindow.__xShortMedia = 1;
    const mods = [
      createXBlockModule(),
      createViewerModule(),
      createShortMediaModule(),
      createMinimalModule()
    ];
    const hub = createHub(mods);
    ensureHideStyles();
    router.start();
    for (const mod of mods) {
      try {
        mod.initEarly?.();
      } catch (err) {
        console.error("[X Neat] initEarly failed:", mod.id, err);
      }
    }
    whenBody(() => {
      promoteStylesToHead();
      ensureHideStyles();
      hub.mount();
      for (const mod of mods) {
        try {
          mod.init?.(hub.host);
        } catch (err) {
          console.error("[X Neat] init failed:", mod.id, err);
        }
      }
      let tickTimer = null;
      const runTicks = () => {
        if (document.hidden) return;
        try {
          hub.tick?.();
        } catch (err) {
          console.error("[X Neat] hub.tick failed:", err);
        }
        for (const mod of mods) {
          try {
            mod.tick?.();
          } catch (err) {
            console.error("[X Neat] tick failed:", mod.id, err);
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
