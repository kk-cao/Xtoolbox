// ==UserScript==
// @name               Xtoolbox
// @name:zh-CN         Xtoolbox · X 阅读与效率工具箱
// @namespace          https://github.com/kk-cao/Xtoolbox
// @version            1.1.0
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
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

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
  var GM_STORAGE_KEYS = Object.freeze({ WEBDAV_CONFIG: "xtb_webdav_v1" });
  var defDoc = () => typeof document !== "undefined" ? document : null;
  var fnOf = (f) => typeof f === "function" ? f : null;
  var BLOCK_D = '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>';
  var ICON_DEFS = {
    minimal: ['<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>', 1.75],
    media: ['<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>', 1.75],
    viewer: ['<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 1.75],
    block: [BLOCK_D, 1.75],
    quickBlock: [BLOCK_D],
    close: ['<path d="M18 6L6 18M6 6l12 12"/>'],
    scrollTop: ['<path d="M12 19V5M5 12l7-7 7 7"/>'],
    zoomOut: ['<path d="M5 12h14"/>'],
    zoomIn: ['<path d="M12 5v14M5 12h14"/>'],
    rotLeft: ['<path d="M3 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L3 10"/>'],
    rotRight: ['<path d="M21 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L21 10"/>'],
    reset: ['<path d="M4 9V4h5M20 15v5h-5M4 15v5h5M20 9V4h-5"/>'],
    trash: ['<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>']
  };
  var BRAND_MARK_SVG = '<svg class="xtb-mark" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle class="xtb-mark__dot" cx="17.25" cy="17.25" r="3.75"/></svg>';
  var ICONS = Object.freeze(Object.fromEntries(
    Object.entries(ICON_DEFS).map(([k, [d, w = 2]]) => [
      k,
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
    ])
  ));
  function createSvgEl(svg, cls, doc2) {
    const c = typeof cls === "string" ? cls.trim() : "";
    const d = doc2 || (cls?.createElement ? cls : defDoc());
    if (!d || !svg) return null;
    const t = d.createElement("template");
    t.innerHTML = (Object.hasOwn(ICONS, svg) ? ICONS[svg] : String(svg)).trim();
    const n = t.content?.firstElementChild || null;
    if (n && c) n.setAttribute("class", [...new Set(`${n.getAttribute("class") || ""} ${c}`.trim().split(/\s+/))].join(" "));
    return n;
  }
  var createBrandMark = (on = false, doc2 = defDoc()) => createSvgEl(BRAND_MARK_SVG, on ? "xtb-mark--on" : "", doc2);
  var getPageWindow = () => typeof unsafeWindow !== "undefined" && unsafeWindow || (typeof window !== "undefined" ? window : globalThis);
  var pageWindow = getPageWindow();
  var isTopFrame = (win = typeof window !== "undefined" ? window : null) => {
    try {
      return Boolean(win && win.top === win.self);
    } catch {
      return false;
    }
  };
  function whenBody(cb, doc2 = defDoc()) {
    if (!doc2 || !fnOf(cb)) return () => {
    };
    if (doc2.body) {
      cb(doc2.body);
      return () => {
      };
    }
    let done = false, mo = null;
    const stop = () => {
      try {
        mo?.disconnect();
      } catch {
      }
      mo = null;
      try {
        doc2.removeEventListener("DOMContentLoaded", onReady);
      } catch {
      }
    };
    const fire = () => {
      if (!done) {
        done = true;
        stop();
        if (doc2.body) cb(doc2.body);
      }
    };
    const onReady = () => doc2.body ? fire() : (done = true, stop());
    try {
      doc2.addEventListener("DOMContentLoaded", onReady, { once: true });
    } catch {
    }
    if (typeof MutationObserver === "function") {
      try {
        (mo = new MutationObserver(() => doc2.body && fire())).observe(doc2.documentElement || doc2, { childList: true, subtree: true });
      } catch {
        mo = null;
      }
    }
    return stop;
  }
  function patchPageMethod(obj, name, wrap) {
    const orig = fnOf(obj?.[name]);
    const fn = orig && fnOf(wrap) ? fnOf(wrap(orig)) : null;
    if (!fn) return () => {
    };
    let ok = false;
    if (typeof exportFunction === "function") {
      try {
        exportFunction(fn, obj, { defineAs: name });
        ok = true;
      } catch {
      }
    }
    if (!ok) {
      try {
        obj[name] = fn;
      } catch {
        return () => {
        };
      }
    }
    let off = false;
    return () => {
      if (!off) {
        off = true;
        try {
          obj[name] = orig;
        } catch {
        }
      }
    };
  }
  var styles = /* @__PURE__ */ new Map();
  var keeper = null;
  var promo = false;
  var winAt = 0;
  var repairs = 0;
  function upsertStyle(id, css2, toHead, doc2) {
    const t = toHead && doc2.head || doc2.head || doc2.documentElement;
    if (!t) return null;
    const n = doc2.getElementById(id) || Object.assign(doc2.createElement("style"), { id });
    if (n.textContent !== css2) n.textContent = css2;
    if (n.parentNode !== t) t.appendChild(n);
    return n;
  }
  function startKeeper(doc2) {
    if (keeper || !doc2 || typeof MutationObserver !== "function") return;
    const roots = [doc2.head, doc2.documentElement].filter((t, i, a) => t && a.indexOf(t) === i);
    if (!roots.length) return;
    keeper = new MutationObserver(() => {
      const p = doc2.head || doc2.documentElement;
      const miss = [...styles].filter(([id]) => {
        const n = doc2.getElementById(id);
        return !n || p && n.parentNode !== p;
      });
      if (!miss.length) return;
      const now = Date.now();
      if (now - winAt >= 1e3) {
        winAt = now;
        repairs = 0;
      }
      if (repairs >= 5) return;
      repairs += 1;
      miss.forEach(([id, css2]) => upsertStyle(id, css2, Boolean(doc2.head), doc2));
    });
    roots.forEach((t) => {
      try {
        keeper.observe(t, { childList: true });
      } catch {
      }
    });
  }
  function promoteStylesToHead(doc2 = defDoc()) {
    if (!doc2?.head) return;
    styles.forEach((css2, id) => upsertStyle(id, css2, true, doc2));
    startKeeper(doc2);
  }
  function injectStyle(id, css2, doc2 = defDoc()) {
    const s = String(css2 ?? "");
    styles.set(id, s);
    if (!doc2) return null;
    const n = upsertStyle(id, s, Boolean(doc2.head), doc2);
    if (doc2.head) startKeeper(doc2);
    else if (!promo) {
      promo = true;
      whenBody(() => {
        promo = false;
        promoteStylesToHead(doc2);
      }, doc2);
    }
    return n;
  }
  var HIDE_CSS = ".xtb-hide-filter, .xtb-hide-ad{height:1px!important;min-height:0!important;max-height:1px!important;overflow:hidden!important;visibility:hidden!important;pointer-events:none!important;padding:0!important;margin:0!important;border:0!important}\n.xtb-hide-topic{display:none!important}";
  var ensureHideStyles = (doc2 = defDoc()) => injectStyle("xtb-hide-css", HIDE_CSS, doc2);
  function resolveTweetContainer(art) {
    if (!art?.closest) return art || null;
    const li = art.closest("li");
    if (li) {
      let n = art;
      while (n?.parentElement && n.parentElement !== li) n = n.parentElement;
      return n?.parentElement === li ? n : li;
    }
    return art.closest('[data-testid="cellInnerDiv"]') || art;
  }
  var MISS = Symbol();
  function createStorage(store) {
    const mem = /* @__PURE__ */ new Map(), del = /* @__PURE__ */ new Set();
    const api = {
      get(k, fb = null) {
        k = String(k);
        if (del.has(k)) return fb;
        if (mem.has(k)) return mem.get(k);
        try {
          const v = store?.getItem(k);
          if (v != null) return v;
        } catch {
        }
        return fb;
      },
      set(k, v) {
        k = String(k);
        v = String(v);
        del.delete(k);
        if (store) {
          try {
            store.setItem(k, v);
            mem.delete(k);
            return true;
          } catch {
          }
        }
        mem.set(k, v);
        return false;
      },
      remove(k) {
        k = String(k);
        mem.delete(k);
        if (store) {
          try {
            store.removeItem(k);
            del.delete(k);
            return true;
          } catch {
          }
        }
        del.add(k);
        return false;
      },
      has: (k) => api.get(k, MISS) !== MISS,
      getJson(k, fb = null, check) {
        const r = api.get(k, null);
        if (r === null) return fb;
        try {
          const v = JSON.parse(r);
          return fnOf(check) && !check(v) ? fb : v;
        } catch {
          return fb;
        }
      },
      setJson: (k, v) => {
        try {
          return api.set(k, JSON.stringify(v));
        } catch {
          return false;
        }
      }
    };
    return api;
  }
  var storage = createStorage((() => {
    try {
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  })());
  function createGmStorage(gmApi) {
    const api = gmApi !== void 0 ? gmApi : typeof GM_getValue === "function" && typeof GM_setValue === "function" ? {
      getValue: (k, d) => GM_getValue(k, d),
      setValue: (k, v) => GM_setValue(k, v),
      deleteValue: typeof GM_deleteValue === "function" ? (k) => GM_deleteValue(k) : null
    } : null;
    const getFn = fnOf(api?.getValue) || fnOf(api?.GM_getValue);
    const setFn = fnOf(api?.setValue) || fnOf(api?.GM_setValue);
    const delFn = fnOf(api?.deleteValue) || fnOf(api?.GM_deleteValue);
    const available = Boolean(getFn && setFn), mem = /* @__PURE__ */ new Map();
    return {
      available,
      getJson(k, fb = null) {
        k = String(k);
        if (mem.has(k)) {
          try {
            return JSON.parse(mem.get(k));
          } catch {
            return fb;
          }
        }
        if (!available) return fb;
        try {
          const r = getFn(k, void 0);
          return r == null || r === "" ? fb : typeof r === "string" ? JSON.parse(r) : r;
        } catch {
          return fb;
        }
      },
      setJson(k, v) {
        k = String(k);
        let r;
        try {
          r = JSON.stringify(v);
        } catch {
          return false;
        }
        if (available) {
          try {
            setFn(k, r);
            mem.delete(k);
            return true;
          } catch {
          }
        }
        mem.set(k, r);
        return false;
      },
      remove(k) {
        k = String(k);
        mem.delete(k);
        if (!available) return false;
        try {
          delFn ? delFn(k) : setFn(k, "");
          return true;
        } catch {
          return false;
        }
      }
    };
  }
  var gmStorage = createGmStorage();
  function detectIsZh(nav = typeof navigator !== "undefined" ? navigator : null, doc2 = defDoc()) {
    const h = (doc2?.documentElement?.lang || doc2?.documentElement?.getAttribute?.("lang") || "").trim();
    return /^zh\b/i.test(h || (nav?.language || nav?.languages?.find((s) => typeof s === "string" && s.trim()) || "").trim());
  }
  var isZh = () => detectIsZh();
  var L = (zh, en) => isZh() ? zh : en;
  var BOOL_RE = /^(checked|disabled|hidden)$/;
  var PROP_RE = /^(id|type|value|min|max|step|title|placeholder)$/;
  function el(tag, props, ...children) {
    const isP = props && typeof props === "object" && !Array.isArray(props) && !("nodeType" in props) && !("tagName" in props);
    const p = isP ? props : null;
    const doc2 = p?.$doc?.createElement ? p.$doc : p?.$doc?.ownerDocument || defDoc();
    const n = doc2.createElement(tag);
    if (p) for (const [k, v] of Object.entries(p)) {
      if (k === "$doc" || v == null) continue;
      if (k === "class" || k === "className") {
        if (v) n.className = String(v);
      } else if (k === "text") n.textContent = String(v);
      else if (k === "html") n.innerHTML = String(v);
      else if (k === "style") {
        if (typeof v === "string") n.style ? n.style.cssText = v : n.setAttribute("style", v);
        else for (const [a, b] of Object.entries(v)) if (b != null && n.style) a[0] === "-" && n.style.setProperty ? n.style.setProperty(a, String(b)) : n.style[a] = b;
      } else if (k === "attrs") {
        for (const [a, b] of Object.entries(v)) if (b != null && b !== false) n.setAttribute(a, b === true ? "" : String(b));
      } else if (k.startsWith("on") && fnOf(v)) n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (BOOL_RE.test(k)) n[k] = Boolean(v);
      else if (PROP_RE.test(k)) {
        if (v !== false) n[k] = String(v);
      } else if (v !== false) n.setAttribute(k, v === true ? "" : String(v));
    }
    const add = (c) => {
      if (c == null || c === false || c === true) return;
      if (Array.isArray(c)) return c.forEach(add);
      if (typeof c === "string" || typeof c === "number") doc2.createTextNode ? n.appendChild(doc2.createTextNode(String(c))) : n.textContent += String(c);
      else n.appendChild(c);
    };
    (isP ? children : [props, ...children]).forEach(add);
    return n;
  }
  function createScope() {
    const set = /* @__PURE__ */ new Set();
    const add = (fn) => {
      if (!fnOf(fn)) return () => {
      };
      const off = () => {
        if (set.delete(off)) try {
          fn();
        } catch {
        }
      };
      set.add(off);
      return off;
    };
    return {
      add,
      on: (t, ev, fn, opts) => t?.addEventListener ? (t.addEventListener(ev, fn, opts), add(() => t.removeEventListener(ev, fn, opts))) : () => {
      },
      timer: (fn, ms) => {
        let off = () => {
        };
        const id = setTimeout(() => {
          set.delete(off);
          fn();
        }, ms);
        return off = add(() => clearTimeout(id));
      },
      raf(fn) {
        let off = () => {
        }, done = false;
        const req2 = fnOf(globalThis.requestAnimationFrame);
        const run = (t) => {
          done = true;
          set.delete(off);
          fn(t);
        };
        const id = req2 ? req2(run) : setTimeout(() => run(Date.now()), 16);
        if (!done) off = add(() => req2 ? globalThis.cancelAnimationFrame?.(id) : clearTimeout(id));
        return off;
      },
      dispose: () => [...set].forEach((off) => off())
    };
  }
  var mk = (d) => (t, p, ...c) => el(t, p ? { $doc: d, ...p } : { $doc: d }, ...c);
  var mount = (p, n) => (p?.appendChild(n), n);
  var rowText = (h, l, hint) => h(
    "div",
    { class: "xtb-row__text" },
    h("span", { class: "xtb-row__label", text: l ?? "" }),
    hint && h("span", { class: "xtb-row__hint", text: hint })
  );
  var buildSection = (p, title) => {
    const h = mk(p);
    return mount(p, h("div", { class: "xtb-section" }, title && h("h3", { class: "xtb-section__title", text: title })));
  };
  function buildSwitch({ checked = false, ariaLabel = "", small = false, disabled = false, onChange, doc: doc2 } = {}) {
    const h = mk(doc2);
    const input = h("input", {
      type: "checkbox",
      role: "switch",
      "aria-label": ariaLabel || null,
      checked,
      disabled,
      onChange: () => onChange?.(Boolean(input.checked))
    });
    return {
      el: h("label", { class: small ? "xtb-switch xtb-switch--sm" : "xtb-switch" }, input, h("span", { class: "xtb-switch__track" })),
      input,
      setChecked: (v) => {
        input.checked = Boolean(v);
      }
    };
  }
  function buildSwitchRow(p, { label = "", hint, checked = false, ariaLabel, disabled = false, onChange } = {}) {
    const h = mk(p), sw = buildSwitch({ checked, ariaLabel: ariaLabel || label, disabled, onChange, doc: p });
    return { el: mount(p, h("div", { class: "xtb-row" }, rowText(h, label, hint), sw.el)), input: sw.input, setChecked: sw.setChecked };
  }
  function buildSegmented(p, { ariaLabel = "", value, options = [], block = false, onChange, doc: doc2 } = {}) {
    let cur = value;
    const h = mk(doc2 || p);
    const items = options.map((o) => ({
      v: o.value,
      b: h("button", {
        type: "button",
        class: "xtb-seg__opt",
        role: "radio",
        "aria-checked": String(o.value === cur),
        text: o.label,
        onClick: () => {
          if (o.value !== cur) {
            cur = o.value;
            sync();
            onChange?.(cur);
          }
        }
      })
    }));
    const sync = () => items.forEach((x) => x.b.setAttribute("aria-checked", String(x.v === cur)));
    const wrap = h("div", { class: block ? "xtb-seg xtb-seg--block" : "xtb-seg", role: "radiogroup", "aria-label": ariaLabel || null }, items.map((x) => x.b));
    return { el: mount(p, wrap), setValue: (v) => {
      cur = v;
      sync();
    } };
  }
  function buildSegmentedRow(p, { label = "", hint, ariaLabel, value, options = [], onChange } = {}) {
    const h = mk(p), row = h("div", { class: "xtb-row" }, rowText(h, label, hint));
    const seg = buildSegmented(row, { ariaLabel: ariaLabel || label, value, options, onChange, doc: p });
    return { el: mount(p, row), setValue: seg.setValue };
  }
  function buildSliderRow(p, { label = "", min = 0, max = 100, step = 1, value = min, formatValue, onInput, onChange } = {}) {
    const h = mk(p), fmt = fnOf(formatValue) || String;
    const valEl = h("span", { class: "xtb-slider__value" });
    const apply = (raw) => {
      const n = Number(raw), v = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
      input.value = String(v);
      valEl.textContent = fmt(v);
      const pct = max > min ? `${Math.round(Math.min(100, Math.max(0, (v - min) / (max - min) * 100)) * 100) / 100}%` : "0%";
      input.style?.setProperty ? input.style.setProperty("--xtb-fill", pct) : input.style && (input.style["--xtb-fill"] = pct);
      return v;
    };
    const input = h("input", {
      type: "range",
      class: "xtb-range",
      min,
      max,
      step,
      "aria-label": label || null,
      onInput: () => onInput?.(apply(input.value)),
      onChange: () => onChange?.(apply(input.value))
    });
    apply(value);
    const head = h("div", { class: "xtb-slider__head" }, h("span", { class: "xtb-row__label", text: label }), valEl);
    return { el: mount(p, h("div", { class: "xtb-slider" }, head, input)), input, setValue: (v) => {
      apply(v);
    } };
  }

  // src/core/router.js
  function createRouter(pw = pageWindow, win = typeof window !== "undefined" ? window : null) {
    const listeners = /* @__PURE__ */ new Set();
    let started = false, destroyed = false, restores = [];
    const getHref = () => {
      try {
        return win?.location?.href ?? pw?.location?.href ?? "";
      } catch {
        return "";
      }
    };
    let lastHref = getHref();
    const notify = () => {
      const nextHref = getHref();
      if (nextHref === lastHref) return;
      const prevHref = lastHref;
      lastHref = nextHref;
      queueMicrotask(() => {
        if (destroyed) return;
        for (const fn of [...listeners]) {
          try {
            fn(nextHref, prevHref);
          } catch {
          }
        }
      });
    };
    return {
      getHref,
      start() {
        if (started) return;
        started = true;
        destroyed = false;
        lastHref = getHref();
        if (pw?.history) {
          for (const m of ["pushState", "replaceState"]) {
            restores.push(patchPageMethod(pw.history, m, (orig) => function(...args) {
              const res = orig.apply(this, args);
              notify();
              return res;
            }));
          }
        }
        try {
          win?.addEventListener?.("popstate", notify);
        } catch {
        }
        try {
          win?.addEventListener?.("hashchange", notify);
        } catch {
        }
      },
      onChange(fn) {
        if (typeof fn !== "function") return () => {
        };
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      destroy() {
        destroyed = true;
        if (started) {
          started = false;
          restores.forEach((r) => {
            try {
              r();
            } catch {
            }
          });
          restores = [];
          try {
            win?.removeEventListener?.("popstate", notify);
          } catch {
          }
          try {
            win?.removeEventListener?.("hashchange", notify);
          } catch {
          }
        }
        listeners.clear();
      }
    };
  }
  var router = createRouter();

  // src/ui/tokens.css.js
  var XTB_CSS = `:root{--xtb-g:rgb(22 24 28/.74);--xtb-s:#16181c;--xtb-tn:rgb(255 255 255/.035);--xtb-h:rgb(231 233 234/.08);--xtb-p:rgb(231 233 234/.14);--xtb-f:rgb(255 255 255/.055);--xtb-line:rgb(255 255 255/.1);--xtb-l:#2f3336;--xtb-t:#e7e9ea;--xtb-m:#8e9399;--xtb-a:#1d9bf0;--xtb-at:#4cb0f5;--xtb-as:rgb(29 155 240/.14);--xtb-al:rgb(29 155 240/.38);--xtb-oi:#0f1419;--xtb-i:#eff3f4;--xtb-st:#33373b;--xtb-o:#3e4144;--xtb-d:#f4212e;--xtb-ok:#00ba7c;--xtb-w:#ffd400;--xtb-rx:#a78bfa;--xtb-sc:rgb(0 0 0/.56);--xtb-sm:0 0 0 1px rgb(255 255 255/.07),0 24px 64px rgb(0 0 0/.62),0 4px 16px rgb(0 0 0/.42);--xtb-sf:0 0 0 1px rgb(255 255 255/.08),0 8px 24px rgb(0 0 0/.5);--xtb-hl:inset 0 1px 0 rgb(255 255 255/.06);--xtb-fn:TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;--xtb-e:cubic-bezier(.22,1,.36,1);--xtb-1:.14s var(--xtb-e);--xtb-2:.2s var(--xtb-e);--xtb-z-float:2147483600;--xtb-z-viewer:2147483640;--xtb-z-modal:2147483645}
:root[data-xtb-theme="dim"]{--xtb-g:rgb(30 39 50/.76);--xtb-s:#1e2732;--xtb-h:rgb(247 249 249/.08);--xtb-p:rgb(247 249 249/.14);--xtb-f:rgb(255 255 255/.06);--xtb-l:#38444d;--xtb-t:#f7f9f9;--xtb-m:#8b98a5;--xtb-as:rgb(29 155 240/.16);--xtb-al:rgb(29 155 240/.4);--xtb-i:#f7f9f9;--xtb-st:#3a4652;--xtb-o:#4b5866;--xtb-sc:rgb(5 10 15/.52);--xtb-sm:0 0 0 1px rgb(255 255 255/.07),0 24px 64px rgb(0 0 0/.5),0 4px 16px rgb(0 0 0/.3);--xtb-sf:0 0 0 1px rgb(255 255 255/.08),0 8px 24px rgb(0 0 0/.4)}
:root[data-xtb-theme="light"]{--xtb-g:rgb(255 255 255/.8);--xtb-s:#fff;--xtb-tn:rgb(15 20 25/.03);--xtb-h:rgb(15 20 25/.06);--xtb-p:rgb(15 20 25/.1);--xtb-f:rgb(15 20 25/.045);--xtb-line:rgb(15 20 25/.09);--xtb-l:#cfd9de;--xtb-t:#0f1419;--xtb-m:#536471;--xtb-a:#1478c8;--xtb-at:#1068b0;--xtb-as:rgb(20 120 200/.1);--xtb-al:rgb(20 120 200/.32);--xtb-oi:#fff;--xtb-i:#0f1419;--xtb-st:#fff;--xtb-o:#cfd9de;--xtb-d:#d3141f;--xtb-ok:#00875a;--xtb-w:#b25e00;--xtb-rx:#7c3aed;--xtb-sc:rgb(15 20 25/.3);--xtb-sm:0 0 0 1px rgb(15 20 25/.07),0 24px 64px rgb(15 20 25/.18),0 4px 16px rgb(15 20 25/.08);--xtb-sf:0 0 0 1px rgb(15 20 25/.08),0 8px 24px rgb(15 20 25/.14);--xtb-hl:inset 0 1px 0 rgb(255 255 255/.7)}
.xtb-ui,.xtb-nav,.xtb-viewerbar{font-family:var(--xtb-fn)}
.xtb-ui{color-scheme:dark;font-size:15px;line-height:1.4;color:var(--xtb-t);-webkit-font-smoothing:antialiased;text-align:left;&,& *,& *::before,& *::after{box-sizing:border-box}& svg{display:block;flex-shrink:0}& :focus{outline:none}}
:root[data-xtb-theme="light"] .xtb-ui{color-scheme:light;}
:where(.xtb-ui) :where(button,input,select){font:inherit;color:inherit;margin:0}
:where(.xtb-ui) :where(button){cursor:pointer;background:none;border:0;padding:0}
.xtb-ui :focus-visible,.xtb-nav:focus-visible,.xtb-switch input:focus-visible+.xtb-switch__track{outline:2px solid var(--xtb-a);outline-offset:2px}
.xtb-num,.xtb-seg__opt,.xtb-slider__value,.xtb-rules__count,.xtb-viewerbar__zoom{font-variant-numeric:tabular-nums}
.xtb-fab,.xtb-scrolltop,.xtb-modal,.xtb-viewerbar{-webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%)}
.xtb-nav,.xtb-modal__header,.xtb-brand,.xtb-sidenav__item,.xtb-row,.xtb-actions,.xtb-rules__meta,.xtb-rule,.xtb-banner,.xtb-toast,.xtb-viewerbar{display:flex;align-items:center}
.xtb-nav__inner,.xtb-kbd,.xtb-btn,.xtb-qb-btn{display:inline-flex;align-items:center}
.xtb-sidenav,.xtb-slider,.xtb-toast-host{display:flex;flex-direction:column}
.xtb-nav__icon,.xtb-fab,.xtb-scrolltop,.xtb-overlay,.xtb-iconbtn,.xtb-viewerbar__btn{display:grid;place-items:center}
.xtb-nav__inner,.xtb-fab,.xtb-scrolltop,.xtb-switch__track,.xtb-btn,.xtb-toast,.xtb-viewerbar,.xtb-qb-btn{border-radius:9999px}
.xtb-nav,.xtb-viewerbar__btn,.xtb-qb-btn{background:none;border:0;cursor:pointer}
.xtb-kbd,.xtb-pane__desc,.xtb-section__title,.xtb-row__hint,.xtb-seg__opt,.xtb-rules__count,.xtb-rule__type,.xtb-empty{font-size:13px;color:var(--xtb-m)}
.xtb-sidenav__label,.xtb-rule__text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xtb-sidenav__item::before,.xtb-toast,.xtb-viewerbar{transition:opacity var(--xtb-2),transform var(--xtb-2)}
.xtb-sidenav__item,.xtb-iconbtn{transition:background-color var(--xtb-1),color var(--xtb-1)}
.xtb-fab .xtb-mark,.xtb-scrolltop svg,.xtb-sidenav__icon,.xtb-iconbtn svg,.xtb-viewerbar__btn svg{width:18px;height:18px}
.xtb-sidenav__icon,.xtb-iconbtn svg,.xtb-viewerbar__btn svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.xtb-section,.xtb-actions{border-top:1px solid var(--xtb-line)}
.xtb-modal__header,.xtb-rule{border-bottom:1px solid var(--xtb-line)}
.xtb-toast-host,.xtb-viewerbar{position:fixed;left:50%;transform:translateX(-50%)}
.xtb-scrolltop,.xtb-btn:disabled,.xtb-toast-host,.xtb-qb-btn{pointer-events:none}
.xtb-field,.xtb-field__group{display:flex;align-items:stretch}
.xtb-input,.xtb-select,.xtb-field__group{border:1px solid transparent;border-radius:8px;background:var(--xtb-f)}
.xtb-mark{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}
.xtb-mark__dot{transition:fill var(--xtb-2),stroke var(--xtb-2)}
.xtb-mark--xtb-on .xtb-mark__dot,.xtb-nav[data-active="true"] .xtb-mark__dot{fill:var(--xtb-a);stroke:var(--xtb-a)}
.xtb-nav{width:100%;padding:4px 0;color:var(--xtb-t);text-decoration:none;-webkit-tap-highlight-color:transparent;&:hover .xtb-nav__inner{background:var(--xtb-h)}&:active .xtb-nav__inner{background:var(--xtb-p)}&[aria-expanded="true"] .xtb-nav__label{font-weight:700}}
.xtb-nav__inner{gap:20px;max-width:100%;padding:12px;transition:background-color var(--xtb-1)}
.xtb-nav__icon{width:26.25px;height:26.25px}
.xtb-nav__label{font-size:20px;font-weight:400;line-height:24px;white-space:nowrap;padding-right:16px}
.xtb-nav--xtb-compact{justify-content:center;& .xtb-nav__label{display:none}}
@media (max-width:1264px){.xtb-nav__label{display:none}.xtb-nav{justify-content:center}}
.xtb-fab,.xtb-scrolltop{position:fixed;right:24px;bottom:24px;z-index:var(--xtb-z-float);color:var(--xtb-t);background:var(--xtb-g);box-shadow:var(--xtb-sf);transition:opacity var(--xtb-2),transform var(--xtb-2),background-color var(--xtb-1)}
.xtb-fab{width:36px;height:36px;opacity:.55;&:hover,&:focus-visible{opacity:1}}
.xtb-scrolltop{width:40px;height:40px;opacity:0;transform:translateY(8px);&.is-visible{opacity:1;transform:none;pointer-events:auto}&:hover{background:var(--xtb-s)}}
:root[data-xtb-fab] .xtb-scrolltop{bottom:72px}
.xtb-overlay{position:fixed;inset:0;z-index:var(--xtb-z-modal);padding:12px;background:var(--xtb-sc);opacity:0;visibility:hidden;transition:opacity var(--xtb-2),visibility 0s linear .2s;&.is-open{opacity:1;visibility:visible;transition:opacity var(--xtb-2),visibility 0s;& .xtb-modal{opacity:1;transform:none}}}
.xtb-modal{position:relative;display:grid;grid-template-rows:52px minmax(0,1fr);width:min(640px,100vw - 24px);height:min(480px,100dvh - 24px);border-radius:20px;overflow:hidden;background:var(--xtb-g);box-shadow:var(--xtb-sm),var(--xtb-hl);opacity:0;transform:translateY(8px) scale(.98);transition:opacity .24s var(--xtb-e),transform .24s var(--xtb-e)}
@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){.xtb-modal,.xtb-fab,.xtb-scrolltop{background:var(--xtb-s)}}
.xtb-modal__header{gap:12px;padding:0 12px 0 20px}
.xtb-brand{gap:10px;margin-right:auto;min-width:0;& .xtb-mark{width:22px;height:22px}}
.xtb-brand__name{font-size:17px;font-weight:800;letter-spacing:-.02em}
.xtb-kbd{gap:4px;& kbd{font:inherit;font-weight:600;min-width:22px;height:22px;padding:0 6px;display:inline-grid;place-items:center;border:1px solid var(--xtb-l);border-bottom-width:2px;border-radius:6px;color:var(--xtb-t)}}
.xtb-modal__body{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:0}
.xtb-sidenav{gap:2px;padding:12px 8px;background:var(--xtb-tn);border-right:1px solid var(--xtb-line);overflow-y:auto}
.xtb-sidenav__item{position:relative;gap:12px;min-height:44px;padding:0 10px 0 12px;border-radius:8px;color:var(--xtb-m);cursor:pointer;user-select:none;&:hover,&[aria-selected="true"]{background:var(--xtb-h);color:var(--xtb-t)}&::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;background:var(--xtb-a);opacity:0;transform:scaleY(.4)}&[aria-selected="true"]::before{opacity:1;transform:none}&[data-enabled="false"] .xtb-sidenav__label{opacity:.6}}
.xtb-sidenav__icon{stroke-width:1.75}
.xtb-sidenav__label{font-weight:600}
.xtb-pane{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:20px 24px 24px;scrollbar-width:thin;scrollbar-color:var(--xtb-l) transparent}
.xtb-pane__head{display:flex;align-items:flex-start;gap:16px;padding-bottom:16px}
.xtb-pane__titles,.xtb-row__text{flex:1;min-width:0}
.xtb-pane__title{margin:0;font-size:17px;font-weight:700;line-height:1.3;letter-spacing:-.01em}
.xtb-pane__desc{margin:4px 0 0;max-width:52ch}
.xtb-pane[data-enabled="false"] :is(.xtb-section,.xtb-actions){opacity:.5;pointer-events:none;}
.xtb-section{padding:16px 0;transition:opacity var(--xtb-2)}
.xtb-section__title{margin:0 0 8px;font-weight:700}
.xtb-row{justify-content:space-between;gap:16px;min-height:44px;padding:6px 0}
.xtb-row__label{display:block;font-weight:500}
.xtb-row__hint{display:block;margin-top:2px}
.xtb-actions{justify-content:flex-end;gap:8px;padding-top:16px}
.xtb-actions__lead{margin-right:auto}
.xtb-switch{position:relative;display:inline-flex;flex-shrink:0;width:36px;height:20px;cursor:pointer;& input,& .xtb-switch__track{position:absolute;inset:0}& input{width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}& input:checked+.xtb-switch__track{background:var(--xtb-a)}& input:checked+.xtb-switch__track::after{transform:translateX(16px)}& input:disabled+.xtb-switch__track{opacity:.4}}
.xtb-switch--xtb-sm{width:28px;height:16px;& .xtb-switch__track::after{width:12px;height:12px}& input:checked+.xtb-switch__track::after{transform:translateX(12px)}}
.xtb-switch__track{background:var(--xtb-o);transition:background-color var(--xtb-2);&::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0/.3);transition:transform var(--xtb-2)}}
.xtb-seg{display:inline-flex;flex-shrink:0;padding:3px;gap:2px;border-radius:10px;background:var(--xtb-f)}
.xtb-seg--xtb-block{display:flex;width:100%}
.xtb-seg__opt{flex:1;min-width:56px;height:30px;padding:0 12px;border-radius:7px;font-weight:600;white-space:nowrap;transition:background-color var(--xtb-1),color var(--xtb-1),box-shadow var(--xtb-1);&:hover{color:var(--xtb-t)}&[aria-checked="true"]{background:var(--xtb-st);color:var(--xtb-t);box-shadow:0 1px 2px rgb(0 0 0/.18),0 0 0 .5px var(--xtb-line)}}
.xtb-slider{gap:10px;padding:6px 0}
.xtb-slider__head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.xtb-slider__value{font-weight:700;color:var(--xtb-t)}
.xtb-range{--xtb-fill:50%;--xtb-th:0 0 0 1px rgb(0 0 0/.08),0 1px 4px rgb(0 0 0/.35);-webkit-appearance:none;appearance:none;width:100%;height:20px;margin:0;background:transparent;cursor:pointer;&::-webkit-slider-runnable-track{height:4px;border-radius:9999px;background:linear-gradient(to right,var(--xtb-a) var(--xtb-fill),var(--xtb-o) var(--xtb-fill))}&::-moz-range-track{height:4px;border-radius:9999px;background:var(--xtb-o)}&::-moz-range-progress{height:4px;border-radius:9999px;background:var(--xtb-a)}&::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#fff;box-shadow:var(--xtb-th);transition:transform var(--xtb-1)}&::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#fff;box-shadow:var(--xtb-th)}&:active::-webkit-slider-thumb{transform:scale(1.15)}&:focus-visible{outline:none}&:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--xtb-al),0 1px 4px rgb(0 0 0/.35)}}
.xtb-input,.xtb-select{height:36px;min-width:0;padding:0 12px;color:var(--xtb-t);font-size:15px;transition:border-color var(--xtb-1),background-color var(--xtb-1);&:hover{border-color:var(--xtb-line)}&:focus-visible{outline:none;border-color:var(--xtb-a);background:transparent}}
.xtb-input::placeholder{color:var(--xtb-m)}
.xtb-select{-webkit-appearance:none;appearance:none;padding-right:28px;cursor:pointer;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;background-size:12px;& option{background:var(--xtb-s);color:var(--xtb-t)}}
.xtb-field{gap:8px}
.xtb-field__group{flex:1;min-width:0;transition:border-color var(--xtb-1);&:focus-within{border-color:var(--xtb-a)}& .xtb-select,& .xtb-input{border:0;border-radius:0;background-color:transparent;height:34px}& .xtb-select{flex-shrink:0;border-right:1px solid var(--xtb-line)}& .xtb-input{flex:1}& .xtb-input:focus-visible,& .xtb-select:focus-visible{border-color:var(--xtb-line)}}
.xtb-btn{justify-content:center;gap:6px;height:36px;padding:0 16px;flex-shrink:0;font-size:13px;font-weight:700;white-space:nowrap;transition:background-color var(--xtb-1),color var(--xtb-1),opacity var(--xtb-1),box-shadow var(--xtb-1);&:disabled{opacity:.4}}
.xtb-btn--xtb-sm{height:30px;padding:0 12px}
.xtb-btn--xtb-primary{background:var(--xtb-i);color:var(--xtb-oi);&:hover{opacity:.88}}
.xtb-btn--xtb-secondary{color:var(--xtb-t);box-shadow:inset 0 0 0 1px var(--xtb-l);&:hover{background:var(--xtb-h)}}
.xtb-btn--xtb-ghost{color:var(--xtb-at);padding:0 10px;&:hover{background:var(--xtb-as)}}
.xtb-btn--xtb-danger{color:var(--xtb-d);box-shadow:inset 0 0 0 1px currentColor;&:hover{background:var(--xtb-h)}}
.xtb-iconbtn{width:34px;height:34px;flex-shrink:0;border-radius:50%;color:var(--xtb-m);&:hover{background:var(--xtb-h);color:var(--xtb-t)}}
.xtb-rules__meta{justify-content:space-between;gap:12px;margin:12px 0 8px}
.xtb-rules{list-style:none;margin:0;padding:0}
.xtb-rule{gap:12px;min-height:40px;padding:0 4px 0 2px;&:last-child{border-bottom:0}&:hover .xtb-rule__del{opacity:1}}
.xtb-rule__type{width:40px;flex-shrink:0;font-weight:700;&[data-type="regex"]{color:var(--xtb-rx)}&[data-type="user"]{color:var(--xtb-at)}}
.xtb-rule__del{opacity:0;transition:opacity var(--xtb-1),background-color var(--xtb-1),color var(--xtb-1);&:focus-visible{opacity:1}&:hover{color:var(--xtb-d)}}
.xtb-empty{padding:24px 0;text-align:center}
.xtb-banner{gap:12px;margin-bottom:16px;padding:10px 10px 10px 14px;border-radius:12px;background:var(--xtb-as);box-shadow:inset 0 0 0 1px var(--xtb-al)}
.xtb-banner--xtb-warn{background:color-mix(in srgb,var(--xtb-w) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xtb-w) 40%,transparent)}
.xtb-banner__text{flex:1;min-width:0;font-size:13px}
.xtb-banner__actions{display:flex;gap:6px;flex-shrink:0}
.xtb-toast-host{top:24px;z-index:2147483646;align-items:center;gap:8px}
.xtb-toast{gap:10px;max-width:min(420px,100vw - 32px);padding:10px 16px;background:var(--xtb-i);color:var(--xtb-oi);font-size:13px;font-weight:600;box-shadow:var(--xtb-sf);pointer-events:auto;opacity:0;transform:translateY(-8px);&.is-in{opacity:1;transform:none}&::before{content:"";width:8px;height:8px;border-radius:50%;flex-shrink:0;background:var(--xtb-a)}}
.xtb-toast--xtb-ok::before{background:var(--xtb-ok)}
.xtb-toast--xtb-warn::before{background:var(--xtb-w)}
.xtb-toast--xtb-err::before{background:var(--xtb-d)}
.xtb-viewerbar{bottom:24px;z-index:var(--xtb-z-viewer);gap:2px;height:48px;padding:0 6px;color:#f7f9f9;background:rgb(15 20 25/.66);box-shadow:0 0 0 1px rgb(255 255 255/.1),0 12px 32px rgb(0 0 0/.45),inset 0 1px 0 rgb(255 255 255/.08);&[hidden]{display:none}}
.xtb-viewerbar__btn{width:36px;height:36px;border-radius:50%;color:inherit;transition:background-color var(--xtb-1),transform var(--xtb-1);&:hover{background:rgb(255 255 255/.12)}&:active{transform:scale(.92)}&:focus-visible{outline:2px solid #1d9bf0;outline-offset:1px}}
.xtb-viewerbar__zoom{min-width:56px;text-align:center;font-size:13px;font-weight:700}
.xtb-viewerbar__sep{width:1px;height:20px;margin:0 6px;background:rgb(255 255 255/.16)}
@media (max-width:560px){.xtb-modal{grid-template-rows:52px auto minmax(0,1fr)}.xtb-modal__body{display:contents}.xtb-kbd{display:none}.xtb-sidenav{flex-direction:row;gap:4px;padding:8px;overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid var(--xtb-line);scrollbar-width:none}.xtb-sidenav__item{flex-shrink:0;min-height:36px;gap:8px;padding:0 10px;&::before{left:12px;right:12px;top:auto;bottom:0;width:auto;height:2px;border-radius:2px 2px 0 0;transform:scaleX(.4)}&[aria-selected="true"]::before{transform:none}}.xtb-pane{padding:16px}.xtb-row,.xtb-field{flex-wrap:wrap}.xtb-viewerbar{bottom:16px}.xtb-fab,.xtb-scrolltop{right:16px}}
@media (prefers-reduced-motion:reduce){[class*="xtb-"],[class*="xtb-"]::before,[class*="xtb-"]::after{transition-duration:.01ms!important;transition-delay:0s!important;animation-duration:.01ms!important;animation-iteration-count:1!important}.xtb-modal,.xtb-scrolltop,.xtb-toast{transform:none!important}}
.xtb-qb-btn{justify-content:center;width:20px;height:20px;margin-left:4px;padding:0;color:var(--xtb-m);opacity:0;vertical-align:middle;flex-shrink:0;transition:opacity var(--xtb-1),color var(--xtb-1),background-color var(--xtb-1);& svg{width:14px;height:14px;display:block}}
article:not(article article):hover .xtb-qb-btn,article[data-testid="tweet"]:hover .xtb-qb-btn,.xtb-qb-btn:focus-visible{opacity:.6;pointer-events:auto}
.xtb-qb-btn:hover{opacity:1;color:var(--xtb-d);background:color-mix(in srgb,var(--xtb-d) 12%,transparent)}`;
  var tokens_css_default = XTB_CSS;

  // src/ui/shell.js
  var RGB_RE = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/;
  var HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  var PROF = 'a[data-testid="AppTabBar_Profile_Link"]';
  var TONES = { ok: " xtb-toast--ok", warn: " xtb-toast--warn", err: " xtb-toast--err" };
  var UI_KEY = STORAGE_KEYS.UI_STATE;
  var rm = (n) => n?.parentNode?.removeChild(n);
  var sa = (n, k, v) => v == null ? n?.removeAttribute(k) : n?.setAttribute(k, String(v));
  var safe = (fn) => {
    try {
      return fn();
    } catch {
    }
  };
  var isSpace = (k) => k === " " || k === "Spacebar";
  var EXP = "aria-expanded";
  function detectThemeFromRgb(raw) {
    if (typeof raw !== "string") return null;
    const s = raw.trim().toLowerCase();
    if (!s || s === "transparent") return null;
    let r, g, b;
    const m = RGB_RE.exec(s);
    if (m) {
      [r, g, b] = [+m[1], +m[2], +m[3]];
      if (!Number.isFinite(r + g + b)) return null;
      if (m[4]) {
        const a = parseFloat(m[4]) / (m[4].endsWith("%") ? 100 : 1);
        if (!Number.isFinite(a) || a <= 0) return null;
      }
    } else {
      const hx = HEX_RE.exec(s)?.[1];
      if (!hx) return null;
      const n = parseInt(hx.length === 3 ? hx.replace(/./g, "$&$&") : hx, 16);
      [r, g, b] = [n >> 16, n >> 8 & 255, n & 255];
    }
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    return luma >= 180 ? "light" : b - r >= 10 && g > r && luma > 10 && luma < 120 ? "dim" : "dark";
  }
  function isEditableTarget(t) {
    let cur = t?.nodeType === 3 ? t.parentElement : t;
    if (!cur || typeof cur !== "object") return false;
    if (/^(INPUT|TEXTAREA|SELECT)$/i.test(cur.tagName || "")) return true;
    for (; cur; cur = cur.parentElement) {
      if (cur.isContentEditable === true) return true;
      const a = cur.getAttribute?.("contenteditable");
      if (a != null) {
        const v = String(a).trim().toLowerCase();
        if (v === "false") return false;
        if (!v || v === "true" || v === "plaintext-only") return true;
      }
    }
    return false;
  }
  function createShell(mods = [], deps = {}) {
    const list = (Array.isArray(mods) ? mods : []).filter(Boolean);
    const { doc: doc2 = globalThis.document || null, win = globalThis.window || null, storage: store = storage, router: router2 = router } = deps;
    const scope = createScope();
    const h = (t, p, ...c) => el(t, typeof p === "string" ? { $doc: doc2, class: p } : { $doc: doc2, ...p }, ...c);
    const btn = (p, ...c) => h("button", { type: "button", ...p }, ...c);
    const mark = () => createBrandMark(false, doc2);
    const svg = (k, c = "") => createSvgEl(k, c, doc2);
    let mounted = false, dead = false, isOpen = false, curTab = null;
    let navEl = null, fabEl = null, fabMark = null, topBtn = null;
    let overlay = null, headMark = null, toasts = null, scrollRaf = null;
    const entries = [], byId = /* @__PURE__ */ new Map(), pending = /* @__PURE__ */ new Map();
    const isOn = (m) => Boolean(safe(() => m.isEnabled?.()));
    const getCs = (n) => n && win?.getComputedStyle ? safe(() => win.getComputedStyle(n)) : null;
    const narrow = (n, max) => Boolean(safe(() => {
      const w = n.getBoundingClientRect?.()?.width;
      return w > 0 && w < max;
    }));
    const mountBody = (n) => {
      if (n && doc2?.body && n.parentNode !== doc2.body) doc2.body.appendChild(n);
    };
    const raf = (fn) => {
      if (!win?.requestAnimationFrame) return scope.timer(() => !dead && fn(), 0);
      let done = false, off = () => {
      };
      const id = win.requestAnimationFrame(() => {
        done = true;
        off();
        if (!dead) fn();
      });
      if (!done) off = scope.add(() => !done && safe(() => win.cancelAnimationFrame?.(id)));
      return off;
    };
    function syncTheme() {
      const root = doc2?.documentElement;
      if (!root) return "dark";
      const cs = (v) => /^(light|dark)$/i.exec(String(v || "").trim())?.[0].toLowerCase();
      const theme = detectThemeFromRgb(getCs(doc2.body)?.backgroundColor) || detectThemeFromRgb(getCs(root)?.backgroundColor) || cs(root.style?.colorScheme) || cs(getCs(root)?.colorScheme) || "dark";
      root.dataset ? root.dataset.xtbTheme !== theme && (root.dataset.xtbTheme = theme) : sa(root, "data-xtb-theme", theme);
      return theme;
    }
    const findNav = () => doc2?.querySelector('header[role="banner"] nav[role="navigation"]') || doc2?.querySelector(PROF)?.closest('nav[role="navigation"]') || null;
    function isCompact(nav) {
      if (!nav) return false;
      if (narrow(nav, 120)) return true;
      const prof = nav.querySelector(PROF);
      const sib = (prof && prof !== navEl ? prof : null) || [...nav.querySelectorAll("a")].find((a) => a !== navEl);
      if (!sib) return false;
      if (!(sib.textContent || "").trim()) return true;
      const spans = [...sib.querySelectorAll("span")].filter((n) => (n.textContent || "").trim());
      const hidden = (n) => {
        if (safe(() => n.getClientRects?.().length === 0)) return true;
        for (let c = n; c; c = c === sib ? null : c.parentElement) {
          const s = getCs(c);
          if (s?.display === "none" || s?.visibility === "hidden") return true;
        }
        return false;
      };
      return spans.length > 0 && spans.every(hidden) || narrow(sib, 100);
    }
    const syncCompact = () => {
      const nav = !dead && (navEl?.isConnected ?? Boolean(navEl?.parentNode)) ? navEl.parentNode || findNav() : null;
      if (nav) navEl.classList.toggle("xtb-nav--compact", isCompact(nav));
    };
    function syncNavActive() {
      let any = false;
      for (const e of entries) {
        const on = isOn(e.mod);
        if (on) any = true;
        sa(e.navItem, "data-enabled", on);
        sa(e.pane, "data-enabled", on);
        e.sw.setChecked(on);
      }
      sa(navEl, "data-active", any);
      headMark?.classList.toggle("xtb-mark--on", any);
      fabMark?.classList.toggle("xtb-mark--on", any);
      return any;
    }
    function selectTab(tabId, persist = true) {
      if (!byId.has(tabId)) return;
      curTab = tabId;
      for (const { mod, navItem, pane } of entries) {
        const sel = mod.id === curTab;
        sa(navItem, "aria-selected", sel);
        pane.hidden = !sel;
        sa(pane, "hidden", sel ? null : "");
      }
      if (persist) {
        const prev = store.getJson(UI_KEY, null);
        store.setJson(UI_KEY, { ...prev && !Array.isArray(prev) ? prev : {}, activeTab: tabId });
      }
    }
    const toggle = () => isOpen ? closeModal() : openModal();
    function ensureEntry() {
      if (!doc2 || dead) return;
      const nav = findNav(), root = doc2.documentElement;
      if (nav) {
        rm(fabEl);
        sa(root, "data-xtb-fab", null);
        if (!navEl) {
          const act = (e) => {
            e.preventDefault();
            toggle();
          };
          navEl = h("a", {
            class: "xtb-nav",
            role: "button",
            href: "#",
            "data-active": "false",
            "aria-haspopup": "dialog",
            "aria-label": "Xtoolbox (Alt+X)",
            onClick: act,
            onKeydown: (e) => isSpace(e.key) && act(e)
          }, h("div", "xtb-nav__inner", h("span", "xtb-nav__icon", mark()), h("span", "xtb-nav__label", "Xtoolbox")));
        }
        let a = nav.querySelector(PROF);
        while (a?.parentNode && a.parentNode !== nav) a = a.parentNode;
        if (a?.parentNode === nav) {
          if (navEl.parentNode !== nav || a.nextSibling !== navEl) nav.insertBefore(navEl, a.nextSibling || null);
        } else if (navEl.parentNode !== nav) nav.appendChild(navEl);
        navEl.classList.toggle("xtb-nav--compact", isCompact(nav));
        return sa(navEl, EXP, isOpen);
      }
      rm(navEl);
      if (!doc2.body) return;
      fabEl ||= btn({
        class: "xtb-fab xtb-ui",
        "aria-haspopup": "dialog",
        "aria-label": L("打开 Xtoolbox (Alt+X)", "Open Xtoolbox (Alt+X)"),
        onClick: toggle
      }, fabMark = mark());
      mountBody(fabEl);
      sa(fabEl, EXP, isOpen);
      sa(root, "data-xtb-fab", "");
    }
    function buildModal() {
      const sidenav = h("nav", { class: "xtb-sidenav", role: "tablist", "aria-orientation": "vertical" });
      const body = h("div", "xtb-modal__body", sidenav);
      const inSw = (e) => e.target?.closest?.(".xtb-switch");
      for (const mod of list) {
        const on = isOn(mod), label = mod.name || mod.id;
        const sw = buildSwitch({
          checked: on,
          small: true,
          doc: doc2,
          ariaLabel: L(`启用${label}`, `Enable ${label}`),
          onChange: (v) => {
            try {
              mod.setEnabled?.(Boolean(v));
            } finally {
              syncNavActive();
              syncCompact();
              raf(syncCompact);
            }
          }
        });
        const navItem = h("div", {
          class: "xtb-sidenav__item",
          role: "tab",
          tabindex: "0",
          "data-tab": mod.id,
          "aria-selected": "false",
          "data-enabled": String(on),
          onClick: (e2) => !inSw(e2) && selectTab(mod.id),
          onKeydown: (e2) => {
            if (!inSw(e2) && (e2.key === "Enter" || isSpace(e2.key))) {
              e2.preventDefault();
              selectTab(mod.id);
            }
          }
        }, svg(mod.icon || mod.id, "xtb-sidenav__icon"), h("span", "xtb-sidenav__label", label), sw.el);
        sidenav.appendChild(navItem);
        const paneHead = h("div", "xtb-pane__head", h(
          "div",
          "xtb-pane__titles",
          h("h2", "xtb-pane__title", label),
          mod.desc && h("p", "xtb-pane__desc", mod.desc)
        ));
        const pane = h("div", { class: "xtb-pane", role: "tabpanel", "data-pane": mod.id, "data-enabled": String(on), attrs: { hidden: "" } }, paneHead);
        safe(() => mod.buildPane?.(pane));
        body.appendChild(pane);
        const e = { mod, navItem, sw, pane, paneHead, banners: /* @__PURE__ */ new Map() };
        entries.push(e);
        byId.set(mod.id, e);
      }
      return h(
        "div",
        { class: "xtb-overlay xtb-ui", onClick: (e) => e.target === overlay && closeModal() },
        h(
          "section",
          { class: "xtb-modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "xtb-title" },
          h(
            "header",
            "xtb-modal__header",
            h("div", "xtb-brand", headMark = mark(), h("span", { class: "xtb-brand__name", id: "xtb-title" }, "Xtoolbox")),
            h("span", "xtb-kbd", h("kbd", null, "Alt"), h("kbd", null, "X")),
            btn({ class: "xtb-iconbtn", "aria-label": L("关闭", "Close"), onClick: closeModal }, svg("close"))
          ),
          body
        )
      );
    }
    function showBanner(modId, spec = {}) {
      if (dead || !modId || !spec) return null;
      const id = spec.id ? String(spec.id) : "default", entry = byId.get(modId);
      if (!entry) {
        (pending.get(modId) || pending.set(modId, /* @__PURE__ */ new Map()).get(modId)).set(id, { ...spec, id });
        return null;
      }
      rm(entry.banners.get(id));
      const btns = [[spec.ghostLabel, "ghost", spec.onGhost], [spec.primaryLabel, "secondary", spec.onPrimary]].filter(([t]) => t).map(([t, v, fn]) => btn({ class: `xtb-btn xtb-btn--${v} xtb-btn--sm`, onClick: () => fn?.() }, t));
      const banner = h("div", {
        class: spec.tone === "warn" ? "xtb-banner xtb-banner--warn" : "xtb-banner",
        role: "status",
        "data-banner-id": id
      }, h("div", "xtb-banner__text", spec.text ?? ""), btns.length && h("div", "xtb-banner__actions", btns));
      let ref = entry.paneHead.nextSibling || null;
      while (ref?.classList?.contains("xtb-banner")) ref = ref.nextSibling || null;
      entry.pane.insertBefore(banner, ref);
      entry.banners.set(id, banner);
      return banner;
    }
    function clearBanner(modId, id) {
      if (!modId) return;
      const k = id === void 0 ? null : String(id), p = pending.get(modId), b = byId.get(modId)?.banners;
      if (p) k == null ? pending.delete(modId) : p.delete(k);
      if (b) k == null ? (b.forEach(rm), b.clear()) : (rm(b.get(k)), b.delete(k));
    }
    function showToast(msg, tone = "info") {
      if (dead || !doc2?.body) return null;
      mountBody(toasts ||= h("div", { class: "xtb-toast-host xtb-ui", "aria-live": "polite" }));
      const toast = h("div", `xtb-toast${TONES[tone] || ""}`, msg ?? "");
      toasts.appendChild(toast);
      raf(() => toast.classList.add("is-in"));
      scope.timer(() => {
        toast.classList.remove("is-in");
        scope.timer(() => rm(toast), 260);
      }, 1800);
      return toast;
    }
    const setOpen = (v) => {
      isOpen = v;
      overlay?.classList.toggle("is-open", v);
      sa(navEl, EXP, v);
      sa(fabEl, EXP, v);
      entries.forEach(({ mod }) => safe(() => mod.onMenuToggle?.(v)));
    };
    const closeModal = () => isOpen && setOpen(false);
    function openModal(tabId) {
      if (dead) return;
      if (!mounted) mount2();
      if (!overlay) return;
      syncTheme();
      mountBody(overlay);
      syncNavActive();
      byId.has(tabId) ? selectTab(tabId) : !curTab && selectTab(entries[0]?.mod.id, false);
      if (!isOpen) setOpen(true);
    }
    const updateScroll = () => {
      scrollRaf = null;
      topBtn && !dead && topBtn.classList.toggle("is-visible", (win?.scrollY ?? win?.pageYOffset ?? doc2?.documentElement?.scrollTop ?? 0) > 500);
    };
    const onScroll = () => {
      if (!scrollRaf && !dead) scrollRaf = win?.requestAnimationFrame ? raf(updateScroll) : (updateScroll(), null);
    };
    function onKeyDown(e) {
      if (dead || !e) return;
      const stop = () => {
        e.preventDefault?.();
        e.stopImmediatePropagation?.();
        e.stopPropagation?.();
      };
      if (e.key === "Escape" && isOpen) return stop(), closeModal();
      if (e.altKey && !(e.ctrlKey || e.metaKey || e.shiftKey) && (/^x$/i.test(e.key || "") || e.code === "KeyX") && !isEditableTarget(e.target)) {
        stop();
        toggle();
      }
    }
    const refresh = () => {
      syncTheme();
      ensureEntry();
      mountBody(overlay);
      mountBody(topBtn);
      syncNavActive();
    };
    function mount2() {
      if (dead || !doc2) return;
      if (mounted) return refresh();
      mounted = true;
      injectStyle("xtb-ui-styles", tokens_css_default, doc2);
      syncTheme();
      mountBody(overlay = buildModal());
      const tab = store.getJson(UI_KEY, null)?.activeTab;
      selectTab(byId.has(tab) ? tab : list[0]?.id, false);
      pending.forEach((m, id) => byId.has(id) && m.forEach((s) => showBanner(id, s)));
      pending.clear();
      mountBody(topBtn = btn({
        class: "xtb-scrolltop xtb-ui",
        "aria-label": L("回到顶部", "Back to top"),
        onClick: () => {
          try {
            win?.scrollTo?.({ top: 0, behavior: "smooth" });
          } catch {
            win?.scrollTo?.(0, 0);
          }
        }
      }, svg("scrollTop")));
      updateScroll();
      ensureEntry();
      syncNavActive();
      scope.on(doc2, "keydown", onKeyDown, true);
      scope.on(win, "scroll", onScroll, { passive: true });
      scope.add(router2?.onChange?.(() => !dead && (syncTheme(), ensureEntry(), syncNavActive())));
    }
    function destroy() {
      if (dead) return;
      if (isOpen) closeModal();
      dead = true;
      mounted = false;
      scrollRaf = null;
      scope.dispose();
      sa(doc2?.documentElement, "data-xtb-fab", null);
      [fabEl, navEl, topBtn, overlay, toasts].forEach(rm);
      navEl = fabEl = fabMark = topBtn = overlay = headMark = toasts = null;
      entries.length = 0;
      byId.clear();
      pending.clear();
    }
    const host = { showToast, showBanner, clearBanner, syncNavActive, openModal, closeModal };
    return { host, mount: mount2, tick: () => mounted && !dead && refresh(), openModal, closeModal, syncNavActive, destroy };
  }

  // src/modules/minimal/index.js
  var STYLE_ID = "xtb-minimal-styles";
  var NAV_Z = 500;
  var SRCH_N = 92;
  var SRCH_W = 370;
  var SB_RES = 374;
  var WIDTHS = [600, 800, 1e3];
  var BOOL_KEYS = [
    "hideRightSidebar",
    "iconOnlyNav",
    "hidePromotedPosts",
    "hideTopicsSuggestions",
    "hideCalls",
    "hideCreatorStudio",
    "hidePremium",
    "hideViewCount",
    "hideGrok",
    "compactSettings",
    "chatNative"
  ];
  var DEFAULTS = Object.freeze({
    timelineWidth: 600,
    ...Object.fromEntries(BOOL_KEYS.map((k) => [k, true]))
  });
  var STATE_CLS = "app-page settings-page grok-page chat-page search-page userlist-page sb-collapsed".split(" ").map((c) => `xtb-${c}`);
  var TAG_ROW = "xtb-settings-row";
  var TAG_LIST = "xtb-settings-list";
  var TAG_DETAIL = "xtb-settings-detail";
  var NAV_ATTR = "data-xtb-nav-hide";
  var DT = (v) => `[data-testid="${v}"]`;
  var DLG = '[role="dialog"]';
  var SET_LINK = 'a[href^="/settings"]';
  var PAID_SEL = 'a[href*="twclid="],a[href*="utm_medium=paid"]';
  var BODY_SEL = `${DT("tweetText")},${DT("card.wrapper")},div[dir="auto"]:not(a *)`;
  var RE_SETTINGS = /^\/settings(?:\/|$)/;
  var RE_GROK = /^\/i\/grok(?:\/|$)/;
  var RE_CHAT = /^\/(?:messages|i\/chat)(?:\/|$)/;
  var RE_SEARCH = /^\/search(?:\/|$)/;
  var RE_USER_LIST = /^\/(?:i\/connect_people(?:\/|$)|[^/]+\/(?:followers|following|verified_followers)(?:\/|$)|i\/lists\/\d+\/members(?:\/|$))/;
  var AD_LABELS = new Set("广告 廣告 推广 推廣 广告推广 Ad Promoted Sponsored 広告 プロモーション 광고".split(" "));
  var AD_PHRASE_RE = /^(来自\s+\S+\s*的?(?:广告|推广)|來自\s+\S+\s*的?(?:廣告|推廣)|(?:Ad|Promoted|Sponsored)\s+(?:by|from|·)\s+\S+|From\s+\S+\s+·?\s*(?:Ad|Promoted|Sponsored))/i;
  var TOPIC_RE = /^(推荐关注|推薦關注|Who to follow|Topics to follow|相关话题|你可能喜欢)$/i;
  var NAV_RULES = {
    hideCalls: { tag: "calls", label: /呼叫|通话|通話|\bcalls?\b/i, href: /^\/i\/calls?/i },
    hideCreatorStudio: { tag: "creator", label: /创作者|創作者|creator/i, href: /^\/i\/(jf\/)?creators?/i },
    hidePremium: { tag: "premium", label: /premium/i, href: /premium_sign_up|^\/i\/premium|^\/premium/i }
  };
  var COMPOSE_MASK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat`;
  var PANE_SWITCHES = [
    [["布局与侧栏", "Layout & Sidebars"], [
      ["iconOnlyNav", "精简图标侧栏", "Icon-only left sidebar", "左侧栏仅保留图标与头像", "Show only icons and avatar in the left sidebar"],
      ["hideRightSidebar", "隐藏右侧趋势栏", "Hide right sidebar", "保留搜索框，聚焦时展开", "Keep search box, expands on focus"],
      ["compactSettings", "设置页紧凑双栏", "Compact settings layout", "收拢设置列表与详情间距", "Tighten spacing between settings list and details"],
      ["chatNative", "私信页保持原生双栏", "Keep native Messages layout", "聊天与私信页不套用时间线宽度", "Skip timeline width override on Messages pages"]
    ]],
    [["隐藏内容", "Hide Clutter"], [
      ["hidePromotedPosts", "推广帖子", "Promoted posts"],
      ["hideTopicsSuggestions", "话题与推荐关注", "Topics & who to follow"],
      ["hideGrok", "Grok 入口", "Grok entries"],
      ["hidePremium", "Premium 入口", "Premium entry"],
      ["hideCreatorStudio", "创作者工作室", "Creator Studio"],
      ["hideViewCount", "帖子浏览量", "Post view counts"],
      ["hideCalls", "语音与视频呼叫", "Audio & video calls"]
    ]]
  ];
  var getDoc = () => typeof document !== "undefined" ? document : null;
  var getWin = () => typeof window !== "undefined" ? window : null;
  function normalizeTimelineWidth(v) {
    const n = Number(v);
    return !Number.isFinite(n) || n <= 600 ? 600 : n <= 800 ? 800 : 1e3;
  }
  function loadMinimalSettings(raw) {
    const res = { ...DEFAULTS };
    let p = raw;
    if (typeof raw === "string") {
      try {
        p = JSON.parse(raw);
      } catch {
        p = null;
      }
    }
    if (p && typeof p === "object" && !Array.isArray(p)) {
      if (Object.hasOwn(p, "timelineWidth")) res.timelineWidth = normalizeTimelineWidth(p.timelineWidth);
      for (const k of BOOL_KEYS) if (typeof p[k] === "boolean") res[k] = p[k];
    }
    return res;
  }
  var resolveMinimalEnabled = (st = storage) => st.get(STORAGE_KEYS.MINIMAL_ENABLED, null) === "1";
  function classifyRoute(pathname, search = "") {
    const path = typeof pathname === "string" ? pathname : "";
    const qs = typeof search === "string" ? search : "";
    const isSearch = RE_SEARCH.test(path);
    let isSearchUsers = false;
    if (isSearch && qs) {
      try {
        isSearchUsers = (new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : qs).get("f") || "").toLowerCase() === "user";
      } catch {
        isSearchUsers = /(?:^\?|&)f=user(?:&|$)/i.test(qs);
      }
    }
    return {
      isSettings: RE_SETTINGS.test(path),
      isGrok: RE_GROK.test(path),
      isChatPath: RE_CHAT.test(path),
      isSearch,
      isUserList: RE_USER_LIST.test(path) || isSearchUsers
    };
  }
  var LG = `:not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not(${DLG}):not(${DLG} *)`;
  var L_COL = `div:has(> div > div > div > nav)${LG}`;
  var L_STK = `div:has(> div > nav)${LG}`;
  var SB_B = DT("sidebarColumn");
  var SB = `${SB_B}:not(#layers *)`;
  var PC = DT("primaryColumn");
  var T_ASIDE = `aside:not(main *):not(${SB_B} *):not(#layers *):not(${DLG} *)`;
  var NAV_SC = `nav:not(main nav):not(${DLG} *):not(.${TAG_LIST} *)`;
  var HR = 'header[role="banner"]';
  var NC = "html:not(.xtb-chat-page)";
  var NCL = 'html[data-xtb-theme="light"]:not(.xtb-chat-page)';
  var NA = "html:not(.xtb-app-page):not(.xtb-chat-page)";
  var NAG = `${NA}:not(.xtb-grok-page)`;
  var NS = `${NA}:not(.xtb-search-page)`;
  var NG = "html:not(.xtb-grok-page)";
  var SP = "html.xtb-settings-page";
  var APP = "html.xtb-app-page";
  var G_MAIN = "html.xtb-grok-page:not(.xtb-app-page) main";
  var BM = `${NA} body > div:has(main)`;
  var HB = `${NC} ${HR}`;
  var HBD = `${HB} > div`;
  var HNV = `${HB} nav[role="navigation"]`;
  var NT_BTN = DT("SideNav_NewTweet_Button");
  var NT = `${HR} ${NT_BTN}`;
  var SC = `${NC} #sidebar-compose-post`;
  var AC = `${HB} ${DT("SideNav_AccountSwitcher_Button")}`;
  var LS = `${NC} ${L_STK}`;
  var LSN = `${LS} nav`;
  var F = 'form[role="search"]';
  var LB = '[role="listbox"]';
  var TA = '[data-testid^="typeahead"]';
  var KS = `${F},${LB},${TA}`;
  var VW40 = "calc(100vw - 40px)";
  var DUL = " > div:has(ul)";
  var JC = "justify-content:center";
  var AI = "align-items:center";
  var DF = "display:flex";
  var CTR = `${AI};${JC}`;
  var FCOL = `${DF};flex-direction:column;${AI}`;
  var Z0 = "margin:0;padding:0";
  var MAUTO = "flex:0 1 auto;margin:0 auto";
  var MWN = "max-width:none";
  var W100 = "width:100%;max-width:100%";
  var R50 = "border-radius:50%";
  var R = (sel, decls) => `${Array.isArray(sel) ? sel.join(",") : sel}{${decls.split(";").filter(Boolean).map((d) => `${d} !important;`).join("")}}`;
  var hide = (...sels) => R(sels, "display:none");
  var pref = (p, sels) => sels.map((s) => `${p}${s}`).join(",");
  var wBox = (n) => `width:${n};min-width:${n};max-width:${n}`;
  var sq = (n) => `${wBox(n)};height:${n};padding:0`;
  var wPair = (e) => `width:${e};max-width:${e}`;
  var minW = (w, r) => wPair(`min(${w}px, calc(100vw - ${r}px))`);
  var media = (cond, rules) => `@media ${cond} {
  ${rules.join("\n  ")}
}`;
  function buildMinimalCss(settings) {
    const s = loadMinimalSettings(settings);
    const css2 = [], desktop = [];
    const tw = s.timelineWidth, gw = 900, lw = 320, dw = 640, leftRes = s.iconOnlyNav ? 190 : 310;
    const mainW = minW(tw, s.hideRightSidebar ? leftRes : leftRes + SB_RES);
    const withSbW = wPair(`min(calc(${tw}px + ${SB_RES}px), calc(100vw - ${leftRes}px))`);
    const appMain = R(`${APP} main`, `margin:0;width:100%;${MWN};flex:1 1 auto`);
    const cp = (sfx = "") => `${SC}${sfx},${NC} ${NT}${sfx}`;
    const cpl = (sfx = "") => `${NCL} #sidebar-compose-post${sfx},${NCL} ${NT}${sfx}`;
    if (s.iconOnlyNav) {
      css2.push(media("(min-width: 700px)", [
        R([LS, `${HBD} > div`], `position:fixed;left:16px;right:auto;top:0;bottom:0;${wBox("72px")};height:100vh;z-index:${NAV_Z};overflow-y: auto;scrollbar-width: none`),
        R(LS, FCOL),
        hide(`${LS}::-webkit-scrollbar`, `${HBD} > div::-webkit-scrollbar`),
        R([`${NC} ${L_COL}`, HB], `${wBox("0")};flex:0 0 0;overflow:visible`),
        R([`${LS} > div`, `${HBD} > div > div > div`], `width:72px;${AI}`),
        R(`${LS} > div:first-child`, JC),
        R(`${LS} > div:first-child a[href="/home"]`, "margin-left:0;margin-right:0"),
        R(LSN, `${wBox("72px")};${FCOL}`),
        R(pref(`${LSN} `, ["a", "button"]), `${sq("48px")};${JC};${R50}`),
        R(pref(`${LSN} `, ["a > span", "button > span"]), `${JC};width:48px;padding:0`),
        R(cp(), `${sq("50px")};min-height:50px;${R50};background:transparent;background-color:transparent;border:0;box-shadow:none;color:#e7e9ea;display:grid;place-items:center;margin:8px auto 0`),
        R(cp(":hover"), "background-color:rgba(231,233,234,0.1)"),
        R(cpl(), "color:#0f1419"),
        R(cpl(":hover"), "background-color:rgba(15,20,25,0.1)"),
        R(`${NC} ${NT} svg`, "color:currentColor;fill:currentColor"),
        R(`${SC} > span:first-child`, `${DF};opacity:1;${CTR};width:24px;height:24px`),
        `${cp(":not(:has(svg))::before")}{content:'';display:block;width:22px;height:22px;background-color:currentColor;-webkit-mask:${COMPOSE_MASK};mask:${COMPOSE_MASK};}`,
        R([`${LS} button:has(img)`, AC], `${sq("56px")};${CTR};${R50};margin:0 auto`),
        R(HBD, `width:0;min-width:0;${Z0}`),
        R(`${HBD} > div > div`, `${wBox("72px")};padding-left:0;padding-right:0;${AI}`),
        R(HNV, `${wBox("72px")};${AI}`),
        R(pref(`${HNV} > `, ["a", "button"]), `width:auto;${CTR}`),
        R([`${LSN} .xtb-nav`, `${HNV} > .xtb-nav`], `${DF};${sq("48px")};${CTR}`),
        R([`${LSN} .xtb-nav__inner`, `${HNV} > .xtb-nav .xtb-nav__inner`], `padding:10px;gap:0;${JC}`),
        R(`${HB} div:has(> ${NT_BTN})`, `width:auto;${AI}`),
        hide(
          pref(`${LS} `, ["nav a > span > span:nth-child(2)", "nav button > span > span:nth-child(2)", "button:has(img) > span:nth-child(2)", "nav .xtb-nav__label"]),
          `${SC} > span:nth-child(2)`,
          `${NC} ${NT} > div > span`,
          `${NC} ${NT}:not(:has(svg)) > div`,
          `${AC} > div:nth-child(n+2)`,
          pref(`${HNV} > `, ["a > div > div:nth-child(2)", "button > div > div:nth-child(2)", ".xtb-nav .xtb-nav__label"])
        ),
        R(`${APP} div:has(> main)`, `margin-left:96px;width:calc(100% - 96px);${MWN};${DF};justify-content:flex-start`),
        appMain
      ]));
      css2.push(media("(min-width: 700px) and (max-width: 1019px)", [
        R(`${BM} > div`, `width:100%;${JC}`),
        R(`${NAG} main`, `${minW(tw, 190)};margin:0 auto`),
        R(G_MAIN, `${minW(gw, 190)};margin:0 auto`)
      ]));
    } else {
      desktop.push(
        R(HB, "flex:0 0 auto"),
        R(HBD, "margin-left:0"),
        R(`${NA} div:has(> ${HR}):has(> main)`, JC),
        R(`${NAG} ${HR} + main`, "margin:0"),
        R(`${APP} div:has(> main)`, `width:100%;${MWN};${DF};justify-content:flex-start`),
        appMain
      );
    }
    const sbMain = s.hideRightSidebar ? "html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page)" : NAG;
    desktop.push(
      R(BM, `${MWN};width:100%`),
      R(`${BM} > div`, `width:100%;${JC}`),
      R(`${NAG} main`, `${mainW};${MAUTO}`),
      R(`${sbMain} main:has(${SB})`, withSbW),
      R(`${sbMain} main:has(${SB}) ${PC}`, wPair(`min(${tw}px, calc(100% - ${SB_RES}px))`)),
      s.hideRightSidebar ? R(`${NAG}:not(.xtb-search-page) main ${PC}`, W100) : R(`${NAG} main:has(${SB}) ${SB}`, "margin-left:24px;margin-right:0"),
      R([`${NAG} main ${PC} > div > div:has(section)`, pref(`${NA} main `, [
        "> div",
        "> div > div",
        `> div > div > div:has(> ${PC})`,
        "section > div:has(> ul)",
        `section${DUL}`,
        `section${DUL}${DUL}`,
        `section${DUL}${DUL}${DUL}`
      ])], W100),
      R(G_MAIN, `${minW(gw, leftRes)};${MAUTO}`),
      R(pref(`${NA} main `, ["> div > div", "section", "header", "ul", "li", "article"]), "max-width:100%")
    );
    if (s.hideRightSidebar) {
      const A = `${NS} ${T_ASIDE}`, B = `${NS} ${SB}`, BF = `${B}:has(${F})`;
      const FI = `${F} input:not(:placeholder-shown)`, pair = (sfx) => `${A}${sfx},${B}${sfx}`;
      const mask = `html:has(${DLG}[aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open)`;
      desktop.push(
        R(`${NS} div:has(> main)`, `${DF};${JC};width:100%`),
        hide(
          pref(`${A} `, ["section", "nav", `> div > div:not(:has(${KS}))`]),
          `${B}:not(:has(${F}))`,
          pref(`${B} `, [`section:not(:has(${KS}))`, "aside", "nav", `:is(div,section,aside,nav):has(${F}):not(${F}):not(${F} *) > *:not(:has(${KS})):not(${F}):not(${LB}):not(${TA})`])
        ),
        R(
          [A, BF],
          `display:block;position:fixed;right:20px;left:auto;top:9px;width:${SRCH_N}px;min-width:0;max-width:${VW40};height:40px;min-height:40px;${Z0};overflow:visible;pointer-events:none;z-index:${NAV_Z};background:transparent;border:none;box-shadow:none;transition:width 0.22s cubic-bezier(.2,.8,.2,1) 0.12s`
        ),
        R(
          [`${mask} ${T_ASIDE}`, `${mask} ${SB}`, `html:has(${DLG}:not(.xtb-modal) ${SET_LINK}) ${T_ASIDE}`],
          "opacity:0;visibility:hidden;pointer-events:none"
        ),
        R(
          [`${A}:focus-within`, `${BF}:focus-within`, pair(`:has(${FI})`)],
          `width:min(${SRCH_W}px, ${VW40});max-width:${VW40};transition-delay:0s`
        ),
        R(
          [pref(`${A} `, ["> div", `> div > div:has(${F})`]), pair(` div:has(${F})`), pair(` ${F}`)],
          `display:block;${W100};min-width:0;height:auto;min-height:38px;${Z0};position:relative;inset:auto;transform:none;box-sizing:border-box;visibility:visible;opacity:1;pointer-events:auto`
        ),
        R(pair(` ${F} *`), "min-width:0;max-width:100%"),
        R(pair(` ${F}`), "height:38px"),
        R(pair(` ${F} input`), "font-size:13px"),
        R([pair(` ${LB}`), pair(` ${TA}`)], `pointer-events:auto;max-width:${VW40}`)
      );
    }
    css2.push(media("(min-width: 1020px)", desktop));
    if (s.compactSettings) {
      css2.push(media("(min-width: 900px)", [
        R(`${SP} .${TAG_ROW}`, `${JC};gap:0;column-gap:0`),
        R(`${SP} .${TAG_LIST}`, `flex:0 0 ${lw}px;${wBox(`${lw}px`)};margin:0;border-right:1px solid var(--xtb-line, rgba(113, 118, 123, .35))`),
        R(pref(`${SP} .${TAG_LIST} `, ["> div", "section"]), "max-width:100%"),
        R(`${SP} .${TAG_DETAIL}`, `flex:0 1 ${dw}px;width:${dw}px;min-width:0;max-width:${dw}px;margin:0`),
        R(`${SP} .${TAG_ROW} > *`, "min-width:240px"),
        R(`${SP} .${TAG_ROW} > .${TAG_DETAIL}`, "min-width:0")
      ]));
    }
    const actBar = `article div[role="group"]:has(${DT("reply")}, ${DT("like")}, ${DT("unlike")})`;
    css2.push(R(actBar, `${W100};justify-content:space-between`), R(`${actBar} > div`, MWN));
    if (s.hideTopicsSuggestions) {
      const nu = "html:not(.xtb-chat-page):not(.xtb-userlist-page):not(.xtb-search-page)", uc = DT("UserCell");
      css2.push(hide(
        `html:not(.xtb-userlist-page):not(.xtb-search-page) ${DT("TopicsModule")}`,
        `${nu} ${SB} article:has(${uc})`,
        `${nu} ${PC}:not(#layers *) article:has(${uc}):not(:has(${DT("tweetText")})):not(:has(time))`
      ));
    }
    if (s.hideViewCount) {
      css2.push(hide(pref('article [role="group"]', [`:not(:has(${DLG},[aria-modal="true"])) > div:has(a[href*="/analytics"])`, ' a[href*="/analytics"]'])));
    }
    if (s.hideGrok) {
      const gf = `:not([data-testid*="follow"]):not(${DT("UserCell")} *)`;
      css2.push(hide(pref(`${NG} `, [
        'a[href="/i/grok"]',
        DT("GrokDrawer"),
        `[aria-label="Grok"]${gf}`,
        `button[aria-label*="Grok"]${gf}:not([aria-label*="Follow" i]):not([aria-label*="关注"]):not([aria-label*="追蹤"])`
      ])));
    }
    const navHides = [
      s.hidePremium && ['[href*="premium_sign_up"]', '[href^="/i/premium"]', '[href^="/premium"]'],
      s.hideCalls && ['[href^="/i/call"]'],
      s.hideCreatorStudio && ['[href*="/creators"]']
    ].filter(Boolean).flat();
    if (navHides.length) css2.push(hide(pref(`${NAV_SC} a:not(.xtb-nav)`, navHides)));
    css2.push(hide(`[${NAV_ATTR}]:not(.xtb-nav)`));
    return css2.join("\n");
  }
  function createMinimalModule() {
    let enabled = resolveMinimalEnabled(storage);
    let settings = loadMinimalSettings(storage.get(STORAGE_KEYS.MINIMAL_SETTINGS, null));
    let lastTagged = null, observer = null, bound = false, paneNodes = [];
    const scope = createScope(), obsScope = createScope();
    const sigCache = /* @__PURE__ */ new WeakMap();
    const rafGate = (sc, fn) => {
      let off = null;
      return {
        go: () => {
          if (!off && typeof requestAnimationFrame === "function") off = sc.raf(() => {
            off = null;
            fn();
          });
        },
        stop: () => {
          const c = off;
          off = null;
          c?.();
        }
      };
    };
    const bodyDoc = () => {
      const d = getDoc();
      return d?.body ? d : null;
    };
    const rect = (n) => n.getBoundingClientRect();
    const qa2 = (sel, root = getDoc()) => root ? root.querySelectorAll(sel) : [];
    const hasCls = (n, c) => Boolean(n?.classList?.contains(c));
    const applyCSS = () => injectStyle(STYLE_ID, enabled ? buildMinimalCss(settings) : "");
    const stripTags = (n) => n?.classList?.remove(TAG_ROW, TAG_LIST, TAG_DETAIL);
    const hasAllTags = (t) => Boolean(t && hasCls(t.row, TAG_ROW) && hasCls(t.list, TAG_LIST) && hasCls(t.detail, TAG_DETAIL));
    const rmCls = (cls) => qa2(`.${cls}`).forEach((n) => n.classList.remove(cls));
    const syncActive = (doc2, cls, active) => qa2(`.${cls}`, doc2).forEach((n) => {
      if (!active.has(n)) n.classList.remove(cls);
    });
    const restoreNavHide = (tag) => qa2(tag ? `[${NAV_ATTR}="${tag}"]` : `[${NAV_ATTR}]`).forEach((n) => n.removeAttribute(NAV_ATTR));
    function clearTags() {
      qa2(`.${TAG_ROW},.${TAG_LIST},.${TAG_DETAIL}`).forEach(stripTags);
      if (lastTagged) {
        Object.values(lastTagged).forEach(stripTags);
        lastTagged = null;
      }
    }
    function findSettingsRow(main, anchor) {
      const win = getWin(), mainW = rect(main).width || win.innerWidth;
      for (let d = 0, row = anchor.parentElement; row && row !== main && d < 16; d++, row = row.parentElement) {
        const kids = row.children;
        if (kids.length < 2 || kids.length > 4) continue;
        const cs = win.getComputedStyle(row), rr = rect(row);
        if (cs.display !== "flex" || cs.flexDirection !== "row" || rr.width < 720 || rr.height < 240 || rr.width < mainW * 0.55) continue;
        const big = [...kids].filter((k) => {
          const rk = rect(k);
          return rk.width >= 200 && rk.height >= 120;
        });
        if (big.length < 2) continue;
        const [a, b] = big;
        const list = a.contains(anchor) ? a : b.contains(anchor) ? b : null;
        const detail = list === a ? b : a;
        if (list && qa2(SET_LINK, list).length >= 3 && Math.abs(rect(a).top - rect(b).top) <= 160) return { row, list, detail };
      }
      return null;
    }
    function tagSettingsLayout() {
      const doc2 = getDoc(), win = getWin();
      if (!doc2 || !win) return;
      if (!(enabled && settings.compactSettings && win.innerWidth >= 900 && hasCls(doc2.documentElement, "xtb-settings-page"))) return clearTags();
      const main = doc2.querySelector('main,main[role="main"]');
      if (!main) return;
      const lt = lastTagged;
      if (lt && [lt.row, lt.list, lt.detail].every((n) => n?.isConnected) && hasAllTags(lt)) {
        const rr = rect(lt.row);
        if (rr.width >= 720 && rr.height >= 200 && lt.list.querySelector(SET_LINK)) return;
      }
      if (lt?.row?.isConnected && hasCls(lt.row, TAG_ROW) && rect(lt.row).width >= 720 && lt.row.children.length >= 2) {
        const vis = [...lt.row.children].filter((k) => {
          const rk = rect(k);
          return rk.width > 0 || rk.height > 0;
        });
        const listEl = vis.find((k) => k.querySelector(SET_LINK));
        const detailEl = vis.find((k) => !k.querySelector(SET_LINK));
        if (listEl && detailEl && listEl !== detailEl) {
          for (const k of lt.row.children) k.classList.remove(TAG_LIST, TAG_DETAIL);
          listEl.classList.add(TAG_LIST);
          detailEl.classList.add(TAG_DETAIL);
          lastTagged = { row: lt.row, list: listEl, detail: detailEl };
          return;
        }
      }
      const anchor = [...qa2(SET_LINK, main)].slice(0, 40).find((a) => {
        const r = a.isConnected ? rect(a) : null;
        return r && r.width > 2 && r.height > 2;
      });
      const found = anchor ? findSettingsRow(main, anchor) : null;
      if (!found) return clearTags();
      if (!hasAllTags(found)) {
        clearTags();
        found.row.classList.add(TAG_ROW);
        found.list.classList.add(TAG_LIST);
        found.detail.classList.add(TAG_DETAIL);
      }
      lastTagged = found;
    }
    function hasXchatEmbed() {
      const embed = bodyDoc()?.querySelector(`main ${DT("xchatEmbedRoot")}`);
      if (!embed || embed.closest(`#layers,${DLG}`)) return false;
      const r = rect(embed);
      return r.width > 400 && r.height > 300;
    }
    const modalRaf = rafGate(scope, () => syncPageType({ fromDeferred: true }));
    const resizeRaf = rafGate(scope, () => {
      if (enabled) tagSettingsLayout();
    });
    const mutRaf = rafGate(obsScope, () => {
      if (enabled) {
        syncPageType();
        runHides();
      }
    });
    function syncPageType(opts = {}) {
      const doc2 = getDoc(), win = getWin(), root = doc2?.documentElement;
      if (!root || !win) return;
      if (!enabled) {
        modalRaf.stop();
        root.classList.remove(...STATE_CLS);
        clearTags();
        return;
      }
      const route = classifyRoute(win.location.pathname, win.location.search);
      const hasBody = Boolean(doc2.body);
      const isModal = route.isSettings && hasBody && Boolean(doc2.querySelector(`${DLG} ${SET_LINK}`));
      const isChat = (route.isChatPath || hasXchatEmbed()) && Boolean(settings.chatNative);
      let isApp = route.isSettings && !isModal;
      if (isApp && !opts.fromDeferred && !hasCls(root, "xtb-app-page") && hasBody && doc2.querySelector(PC) && typeof requestAnimationFrame === "function") {
        isApp = false;
        modalRaf.go();
      } else if (!route.isSettings || isModal) {
        modalRaf.stop();
      }
      const flags = [isApp, isApp, route.isGrok, isChat, route.isSearch, route.isUserList, Boolean(settings.hideRightSidebar) && !isApp && !isChat && !route.isSearch];
      STATE_CLS.forEach((cls, i) => root.classList.toggle(cls, flags[i]));
      if (hasBody) tagSettingsLayout();
    }
    function articleSig(art) {
      const href = (sel) => art.querySelector(sel)?.getAttribute("href") || "";
      const head = (art.querySelector(DT("tweetText"))?.textContent || "").slice(0, 32);
      const spans = art.getElementsByTagName ? art.getElementsByTagName("span").length : 0;
      return `${href('a[href*="/status/"]')}|${href(`${DT("User-Name")} a[href^="/"]`)}|${href(PAID_SEL)}|${spans}|${head}`;
    }
    function isPromoted(art) {
      for (const a of qa2(PAID_SEL, art)) if (a.closest("article") === art && !a.closest(BODY_SEL)) return true;
      for (const n of qa2("span, a, div", art)) {
        if (n.childElementCount || n.closest("article") !== art || n.closest(`${DT("User-Name")},${BODY_SEL},[role="group"]`)) continue;
        const txt = (n.textContent || "").trim();
        if (txt && (AD_LABELS.has(txt) || AD_PHRASE_RE.test(txt))) return true;
      }
      return false;
    }
    function removePromoted() {
      const doc2 = bodyDoc();
      if (!doc2) return;
      const active = /* @__PURE__ */ new Set();
      for (const art of qa2("article:not(article article)", doc2)) {
        const box2 = resolveTweetContainer(art);
        if (!box2) continue;
        const sig = articleSig(art), cached = sigCache.get(art);
        const hit = cached && cached.slice(2) === sig;
        const promoted = hit ? cached[0] === "1" : isPromoted(art);
        if (!hit) sigCache.set(art, `${promoted ? "1" : "0"}:${sig}`);
        if (promoted) {
          active.add(box2);
          box2.classList.add("xtb-hide-ad");
        } else box2.classList.remove("xtb-hide-ad");
      }
      syncActive(doc2, "xtb-hide-ad", active);
    }
    function removeTopics() {
      const doc2 = bodyDoc();
      if (!doc2) return;
      const root = doc2.documentElement;
      if (hasCls(root, "xtb-userlist-page") || hasCls(root, "xtb-search-page")) return rmCls("xtb-hide-topic");
      const active = /* @__PURE__ */ new Set();
      const mark = (n) => {
        if (n) {
          active.add(n);
          n.classList.add("xtb-hide-topic");
        }
      };
      qa2(DT("TopicsModule"), doc2).forEach((n) => mark(n.closest(DT("cellInnerDiv")) || n.closest("article") || n.parentElement));
      qa2("main ul > li", doc2).forEach((li) => {
        if (li.querySelector("article")) return;
        for (const h of qa2('h1,h2,h3,[role="heading"]', li)) {
          if (TOPIC_RE.test((h.textContent || "").trim())) {
            mark(li.firstElementChild || li);
            break;
          }
        }
      });
      syncActive(doc2, "xtb-hide-topic", active);
    }
    function runNavHides() {
      const doc2 = bodyDoc();
      if (!doc2) return;
      const links = qa2('nav a, header[role="banner"] a', doc2);
      for (const [key, r] of Object.entries(NAV_RULES)) {
        if (!enabled || !settings[key]) {
          restoreNavHide(r.tag);
          continue;
        }
        for (const a of links) {
          if (hasCls(a, "xtb-nav") || a.closest?.(`.xtb-nav,main nav,${DLG},.${TAG_LIST}`)) continue;
          const label = (a.getAttribute("aria-label") || a.textContent || "").trim();
          if (r.label.test(label) || r.href.test(a.getAttribute("href") || "")) a.setAttribute(NAV_ATTR, r.tag);
        }
      }
    }
    const runHides = () => {
      if (!enabled) return;
      if (settings.hidePromotedPosts) removePromoted();
      if (settings.hideTopicsSuggestions) removeTopics();
      runNavHides();
    };
    const clearAllHides = () => {
      rmCls("xtb-hide-ad");
      rmCls("xtb-hide-topic");
      restoreNavHide();
      clearTags();
    };
    function startObserver() {
      const doc2 = bodyDoc();
      if (observer || !doc2 || typeof MutationObserver !== "function") return;
      observer = new MutationObserver(() => {
        if (enabled) mutRaf.go();
      });
      observer.observe(doc2.body, { childList: true, subtree: true });
      obsScope.add(() => {
        observer?.disconnect();
        observer = null;
      });
    }
    const stopObserver = () => {
      mutRaf.stop();
      obsScope.dispose();
    };
    const syncRuntime = () => {
      applyCSS();
      syncPageType();
      if (enabled) {
        startObserver();
        runHides();
      }
    };
    function onSetting(key, v) {
      settings[key] = key === "timelineWidth" ? normalizeTimelineWidth(v) : Boolean(v);
      storage.setJson(STORAGE_KEYS.MINIMAL_SETTINGS, settings);
      if (!enabled) return;
      applyCSS();
      syncPageType();
      if (key === "hidePromotedPosts") settings[key] ? removePromoted() : rmCls("xtb-hide-ad");
      else if (key === "hideTopicsSuggestions") settings[key] ? removeTopics() : rmCls("xtb-hide-topic");
      else if (NAV_RULES[key]) runNavHides();
      else if (key === "compactSettings") settings[key] ? tagSettingsLayout() : clearTags();
    }
    const clearPane = () => {
      paneNodes.forEach((n) => n?.remove ? n.remove() : n?.parentNode?.removeChild?.(n));
      paneNodes = [];
    };
    function buildPane2(paneBody) {
      if (!paneBody) return;
      clearPane();
      const widthSec = buildSection(paneBody);
      buildSegmentedRow(widthSec, {
        label: L("时间线宽度", "Timeline width"),
        hint: L("单位 px，窄屏自动回落", "In px, falls back automatically on narrow screens"),
        value: settings.timelineWidth,
        options: WIDTHS.map((w) => ({ label: String(w), value: w })),
        onChange: (w) => onSetting("timelineWidth", w)
      });
      paneNodes.push(widthSec);
      for (const [title, rows] of PANE_SWITCHES) {
        const sec = buildSection(paneBody, L(title[0], title[1]));
        for (const [key, zh, en, hZh, hEn] of rows) {
          buildSwitchRow(sec, {
            label: L(zh, en),
            hint: hZh ? L(hZh, hEn) : void 0,
            checked: Boolean(settings[key]),
            onChange: (v) => onSetting(key, v)
          });
        }
        paneNodes.push(sec);
      }
    }
    function setEnabled(v) {
      enabled = Boolean(v);
      storage.set(STORAGE_KEYS.MINIMAL_ENABLED, enabled ? "1" : "0");
      if (enabled) ensureHideStyles();
      syncRuntime();
      if (!enabled) {
        stopObserver();
        clearAllHides();
      }
    }
    function init() {
      ensureHideStyles();
      syncRuntime();
      if (!bound) {
        bound = true;
        scope.add(router.onChange(() => {
          if (enabled) {
            syncPageType();
            runHides();
          }
        }));
        scope.on(getWin(), "resize", () => {
          if (enabled) resizeRaf.go();
        }, { passive: true });
        scope.add(() => {
          bound = false;
        });
      }
    }
    function destroy() {
      stopObserver();
      modalRaf.stop();
      resizeRaf.stop();
      scope.dispose();
      clearPane();
      getDoc()?.documentElement?.classList.remove(...STATE_CLS);
      clearAllHides();
      injectStyle(STYLE_ID, "");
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
      initEarly: () => {
        applyCSS();
        if (enabled) syncPageType();
      },
      init,
      tick: () => {
        if (enabled) syncPageType();
      },
      buildPane: buildPane2,
      destroy,
      getTimelineWidth: () => settings.timelineWidth
    };
  }

  // src/modules/short-media/index.js
  var KEY = STORAGE_KEYS.MEDIA_STATE;
  var H_VAR = "--xtb-media-h";
  var C_SKIP = "xtb-media-skip";
  var C_FS = "xtb-media-fs";
  var DEF_H = 180;
  var MIN_H = 72;
  var MAX_H = 360;
  var dt = (k) => `[data-testid='${k}']`;
  var [VP, VC, TP, CW, CL, CS, AC1, AC2, SS] = "videoPlayer,videoComponent,tweetPhoto,card.wrapper,card.layoutLarge.media,card.layoutSmall.media,article-cover-image,articleCoverImage,ScrollSnap-List".split(",").map(dt);
  var PH = "a[href*='/photo/']";
  var ART_L = ["a[href*='/article/']", "a[href*='/i/article/']"];
  var ART_SEL = ART_L.join(", ");
  var TONE = "div[style*='--article-tone']";
  var MAIN_ART = "main article:not(article article)";
  var MODALS = ["#layers", '[role="dialog"]', '[aria-modal="true"]'];
  var FS = [":fullscreen", ":-webkit-full-screen"];
  var VIDEO_SEL = `${VP}, ${VC}`;
  var MODAL_SEL = MODALS.join(", ");
  var COVER_SEL = `${CL}, ${AC1}, ${AC2}, ${TONE}`;
  var PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var BAKED = Object.freeze({
    height: DEF_H,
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
    if (v == null || v === "" || typeof v === "boolean" || typeof v === "symbol") return DEF_H;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(MIN_H, Math.min(MAX_H, Math.round(n))) : DEF_H;
  }
  function createAutoplayBlockedError(pw = pageWindow) {
    const D = pw?.DOMException || (typeof DOMException === "function" ? DOMException : null);
    if (typeof D === "function") try {
      return new D("Autoplay blocked", "NotAllowedError");
    } catch {
    }
    return Object.assign(new (pw?.Error || Error)("Autoplay blocked"), { name: "NotAllowedError" });
  }
  function buildShortMediaCss(state = BAKED) {
    const h = clampH(state?.height), fitMode = state?.fitMode !== false;
    const fit = fitMode ? "contain" : "cover", H = `var(${H_VAR})`, fitH = `height: ${fitMode ? "auto" : H}`;
    const ON = "html.xtb-media-on", S = (k) => `[style*='${k}']`, dh = (x) => `div:has(> ${x})`;
    const ART_CARD = `${ON}:not(.${C_FS}-active) ${MAIN_ART}:not(.${C_SKIP}):not(.${C_FS})${MODALS.map((m) => `:not(${m} *)`).join("")}`;
    const ART = `${ART_CARD}${FS.map((f) => `:not(:has(${f}))`).join("")}`;
    const G2 = ":not(:has([role='group'])):not(:has([lang]))", G3 = `${G2}:not(:has(article))`;
    const IMG = "img:not([src*='/emoji/'])", PB = `div${S("padding-bottom")}`;
    const SAR = S("aspect-ratio"), AR = `div${SAR}`, NAR = `:not(${SAR})${G3}`;
    const BL = S("--x-carousel-bleed-limit"), CB = `div${BL}`, CBH = `${CB} > div:has(video, ${PH})`;
    const [MH, EH, OH, W1, H1, PB0, AR0, OC, OF, AS, OV, MN, FC, MW] = [
      `max-height: ${H}`,
      `height: ${H}`,
      "overflow: hidden",
      "width: 100%",
      "height: 100%",
      "padding-bottom: 0",
      "aspect-ratio: unset",
      "object-position: center",
      `object-fit: ${fit}`,
      "align-self: stretch",
      "overflow: visible",
      "max-height: none",
      "object-fit: contain",
      "max-width: 100%"
    ];
    const VH = ["max-height: 100vh", H1, W1], H_WH = [MH, H1, W1], MO = [MH, OH], HM = [EH, MH];
    const VB = [MH, EH, W1, PB0, AR0], V2 = [VP, VC];
    const r = (pre, list, sep = ",\n") => list.map(
      ([s, d]) => `${(Array.isArray(s) ? s : [s]).map((x) => `${pre} ${x}`).join(sep)} { ${d.map((v) => `${v} !important;`).join(" ")} }`
    );
    const blocks = [
      `:root { ${H_VAR}: ${h}px; }`,
      ...r(ON, [
        [FS, [OV]],
        [FS.map((f) => `${f} video`), [...VH, FC]],
        [FS.flatMap((f) => V2.map((v) => `${f} ${v}`)), VH],
        [[`main article.${C_FS}`, ...FS.map((f) => `main article:has(${f})`)], [MN, OV]],
        [MODALS.flatMap((m) => [...V2, "video"].map((v) => `${m} ${v}`)), [MN]]
      ], ", "),
      ...r(ART, [
        [[...V2, `${VP} > div`, `${VC} > div`], VB],
        [`${AR}:has(video)${G3}`, [...HM, MW, PB0]],
        [dh("video"), [...VB, OH]],
        ["video", [...H_WH, FC, OC]],
        [`${dh("video")} img`, [...H_WH, OF, OC]],
        [`${AR}:has(${PH})${G3}`, [...HM, MW, OH]],
        [[`${dh(PH)}${NAR}`, `${dh(`div > ${PH}`)}${NAR}`, `div:has(${PH})${NAR}:not(:has(a:not([href*='/photo/'])))`], MO],
        [[PH, TP], MO],
        [["", "div > "].flatMap((d) => [PH, "video"].map((t) => `${dh(`${d}${PB} ${t}`)}${G3}`)), [AS, W1]],
        [[`${PB}:has(${SS})${G2}`, `${PB}:has(${BL})${G2}`, `${PB}:has(video)${G3}`, `${PB}:has(${PH})${G3}`], [PB0, AS, W1, ...HM, OH]],
        [[`${dh(SS)}:not(${TP})${G2}`, `${dh(CB)}${G2}`, CB, CBH, `${CBH} > div`], [PB0, ...HM, "overflow-y: hidden"]],
        [[SS, `${SS} > [role='presentation']`, `${SS} ${TP}`], HM],
        [[`${TP} img`, `${PH} img`], [OF, OC, MH, W1, fitH]],
        [`${TP} div${S("background-image")}`, [`background-size: ${fit}`, "background-position: center", "background-repeat: no-repeat"]]
      ])
    ];
    if (state?.cards !== false) {
      const AT = `${TONE} > div:has(${IMG})`, aImg = (s) => `${s} ${IMG}`, CWA = `${CW} a[href^='http']`;
      blocks.push(...r(ART_CARD, [
        [CW, [`max-height: calc(${H} + 64px)`, OH]],
        [[CL, CS], MO],
        [[aImg(CL), aImg(CS)], [OF, MH]],
        [aImg(CL), [W1, fitH]],
        [[`${CWA}:has(${IMG})`, `${CW} ${AR}`, ...ART_L.map((a) => `${a}:has(${IMG})`), `${ART_L[0]} ${AR}`, AC1, AC2], [MH, AR0, PB0, OH]],
        [[`${CWA}:not(:has(${CS})) ${IMG}:not(${CS} img)`, ...[...ART_L, AC1, AC2].map(aImg)], [MH, W1, fitH, OF]],
        [[AT, `${AT} > div`], [AR0, MH, EH, OH]],
        [aImg(AT), [...H_WH, OF, OC]]
      ]));
    }
    return blocks.join("\n");
  }
  function loadState(store) {
    const next = { ...BAKED }, saved = store.getJson(KEY, null, (v) => v && typeof v === "object" && !Array.isArray(v));
    if (!saved) return next;
    if (saved.height !== void 0) next.height = clampH(saved.height);
    for (const k in BAKED) if (k !== "height" && typeof saved[k] === "boolean") next[k] = saved[k];
    return next;
  }
  function isGif(v) {
    if (!v) return false;
    if (v.loop || v.hasAttribute?.("loop")) return true;
    const h = v.closest?.(VIDEO_SEL);
    return Boolean(h?.querySelector && (h.querySelector("[aria-label*='GIF'], [data-testid*='gif']") || [...h.querySelectorAll("span")].some((s) => (s.textContent || "").trim() === "GIF")));
  }
  function isMainArt(art, id, idx) {
    const q3 = (s) => art.querySelector(s), qa2 = (s) => [...art.querySelectorAll(s)];
    const own = (n) => n.closest("article") === art && !n.closest(`${dt("quoteTweet")}, div[role='link']`);
    const has = (a, s) => (a?.getAttribute("href") || "").includes(s);
    if (qa2("time").some((t) => own(t) && has(t.closest("a"), `/status/${id}`))) return true;
    if (qa2(`a[href*='/status/${id}']`).some(own)) return true;
    if (idx !== 0) return false;
    const ft = q3("time"), fa = ft && own(ft) ? ft.closest("a") : null;
    if (fa) return has(fa, id);
    const any = q3("a[href*='/status/']");
    return !any || has(any, id);
  }
  var hasMedia = (recs) => recs.some(
    (r) => [...r.addedNodes || []].some((n) => n?.nodeType === 1 && (n.matches?.("article, video") || n.querySelector?.("article, video")))
  );
  function createShortMediaModule(deps = {}) {
    const store = deps.storage || storage, pw = deps.pageWindow || pageWindow, route = deps.router || router;
    const { doc: doc2 = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null } = deps;
    const st = loadState(store), scope = createScope(), allow = /* @__PURE__ */ new WeakMap(), bound = /* @__PURE__ */ new WeakSet();
    let early = false, ready = false, obs = null, oMain = null, offR = null;
    let pBox = null, pImg = null, offH = null, hImg = null, hHost = null, reqSeq = 0, nodes = [];
    const rt = () => doc2?.documentElement;
    const qAll3 = (s) => doc2?.querySelectorAll(s) || [];
    const save = () => store.setJson(KEY, st);
    const fsEl = () => doc2?.fullscreenElement || doc2?.webkitFullscreenElement || null;
    const inFs = (n) => {
      const f = fsEl();
      return Boolean(f && (f === n || f.contains?.(n)));
    };
    const setHVar = (h) => rt()?.style.setProperty(H_VAR, `${clampH(h)}px`);
    const path = () => {
      try {
        return win?.location?.pathname || pw?.location?.pathname || "";
      } catch {
        return "";
      }
    };
    const canPrev = () => st.enabled && st.hoverPreview && !PHOTO_ROUTE_RE.test(path());
    const stopObs = () => {
      try {
        obs?.disconnect();
      } catch {
      }
      obs = oMain = null;
    };
    const stopRun = () => {
      hidePrev();
      offR?.();
      offR = null;
      stopObs();
    };
    function apply() {
      const r = rt();
      if (!r) return;
      injectStyle("xtb-media-styles", st.enabled ? buildShortMediaCss(st) : "", doc2);
      st.enabled ? setHVar(st.height) : r.style.removeProperty(H_VAR);
      r.classList.toggle("xtb-media-on", !!st.enabled);
    }
    function allowVideo(v, ms = 1500) {
      if (!v) return;
      allow.set(v, Math.max(allow.get(v) || 0, Date.now() + ms));
      if (bound.has(v) || typeof v.addEventListener !== "function") return;
      bound.add(v);
      const evs = ["emptied", "loadstart"], off = () => {
        allow.delete(v);
        bound.delete(v);
        evs.forEach((e) => {
          try {
            v.removeEventListener(e, off);
          } catch {
          }
        });
      };
      try {
        evs.forEach((e) => v.addEventListener(e, off));
      } catch {
        bound.delete(v);
      }
    }
    const allowTree = (n) => {
      if (!n) return;
      if (n.tagName === "VIDEO") allowVideo(n);
      for (const v of n.querySelectorAll?.("video") || []) allowVideo(v);
    };
    function canPlay(v, touch) {
      if (v?.closest?.(MODAL_SEL)) return true;
      const fs = inFs(v), playing = Number(v?.currentTime) > 0.3;
      if (fs || playing) {
        if (touch) allowVideo(v);
        return true;
      }
      return isGif(v) || Boolean(v) && (allow.get(v) || 0) >= Date.now();
    }
    function syncFs() {
      const r = rt();
      if (!r) return;
      const fs = fsEl();
      r.classList.toggle(`${C_FS}-active`, Boolean(fs));
      if (fs) {
        (fs.closest?.("article:not(article article)") || fs.closest?.("article"))?.classList.add(C_FS);
        allowTree(fs);
      } else for (const n of qAll3(`.${C_FS}`)) n.classList.remove(C_FS);
    }
    function decorate() {
      const arts = qAll3(MAIN_ART);
      if (!st.enabled) {
        for (const a of arts) a.classList.remove(C_SKIP);
        return;
      }
      const id = path().match(/\/status\/(\d+)/)?.[1] || null;
      for (let i = 0; i < arts.length; i++) {
        const a = arts[i];
        if (a.closest?.(MODAL_SEL)) {
          a.classList.remove(C_SKIP);
          continue;
        }
        a.classList.toggle(C_SKIP, !id ? !st.timeline : isMainArt(a, id, i) ? st.detailFull : !st.comments);
      }
      if (!st.noAutoplay) return;
      for (const v of qAll3("main video")) {
        if (canPlay(v, false)) continue;
        v.autoplay = false;
        try {
          v.removeAttribute("autoplay");
        } catch {
        }
        if (!v.paused) try {
          v.pause();
        } catch {
        }
      }
    }
    const schedule = () => {
      if (offR) return;
      typeof requestAnimationFrame === "function" ? offR = scope.raf(() => {
        offR = null;
        decorate();
      }) : decorate();
    };
    function connectObs() {
      const main = st.enabled && typeof MutationObserver === "function" ? doc2?.querySelector("main") : null;
      if (!main) {
        stopObs();
        return;
      }
      if (obs && oMain === main && oMain.isConnected) return;
      stopObs();
      oMain = main;
      obs = new MutationObserver((recs) => st.enabled && hasMedia(recs) && schedule());
      try {
        obs.observe(main, { childList: true, subtree: true });
      } catch {
        stopObs();
        return;
      }
      schedule();
    }
    const refresh = (persist) => {
      if (persist) save();
      apply();
      if (st.enabled) {
        connectObs();
        schedule();
      }
    };
    function hidePrev() {
      offH?.();
      offH = null;
      reqSeq += 1;
      hImg = hHost = null;
      if (pBox) pBox.style.opacity = "0";
    }
    function showPreview(img) {
      const { naturalWidth: nw, naturalHeight: nh } = img || {};
      if (!canPrev() || !doc2 || !img?.isConnected || !nw || !nh) return;
      if (!pBox) {
        pImg = el("img", { $doc: doc2, style: "display:block;width:100%;height:100%;object-fit:contain" });
        pBox = el("div", {
          $doc: doc2,
          id: "xtb-hover-preview",
          style: `position:fixed;left:0;top:0;z-index:${Z_INDEX.SM_HOVER_PREVIEW};pointer-events:none;border-radius:12px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.18);background:#000;opacity:0;transition:opacity .14s ease`
        }, pImg);
      }
      if (!pBox.isConnected) {
        const m = doc2.body || rt();
        if (!m) return;
        m.appendChild(pBox);
      }
      const { round: rd, min, max } = Math, r = img.getBoundingClientRect(), s = pBox.style;
      const vw = rt()?.clientWidth || win?.innerWidth || 1280, vh = win?.innerHeight || 800;
      const sc = min(min(720, rd(vw * 0.56)) / nw, rd(vh * 0.84) / nh, 1.4), w = rd(nw * sc), h = rd(nh * sc);
      const mr = (doc2.querySelector(dt("primaryColumn")) || doc2.querySelector("main") || img).getBoundingClientRect();
      const px = (a, b, p, g) => vw - b >= w + p ? b + g : a >= w + p ? a - w - g : null;
      const left = px(mr.left, mr.right, 28, 16) ?? px(r.left, r.right, 20, 14) ?? max(12, rd((vw - w) / 2));
      const top = max(12, min(vh - h - 12, rd(r.top + r.height / 2 - h / 2)));
      Object.assign(s, { width: `${w}px`, height: `${h}px`, left: `${left}px`, top: `${top}px` });
      const src = img.currentSrc || img.src;
      if (!src) return;
      const id = ++reqSeq;
      if (pImg.src === src && pImg.complete && pImg.naturalWidth) {
        pImg.onload = null;
        s.opacity = "1";
        return;
      }
      s.opacity = "0";
      pImg.onload = () => {
        if (id === reqSeq && hImg === img && canPrev() && pBox?.isConnected) s.opacity = "1";
      };
      pImg.src = src;
    }
    function resolvePreview(t) {
      const cl = (n, s) => n?.closest?.(s);
      if (!t || t.nodeType !== 1 || cl(t, MODAL_SEL)) return null;
      const host = cl(t, `${TP}, ${COVER_SEL}`);
      const img = t.tagName === "IMG" ? t : host?.querySelector?.("img") || cl(t, `${PH}, ${ART_SEL}`)?.querySelector?.("img");
      if (!img || img.tagName !== "IMG" || cl(img, MODAL_SEL) || (img.getAttribute?.("src") || img.src || "").includes("/emoji/")) return null;
      const art = cl(img, MAIN_ART);
      if (!art || art.classList.contains(C_SKIP)) return null;
      const ok = cl(img, `${TP}, ${PH}`) || st.cards && cl(img, `${CW}, ${COVER_SEL}, ${ART_SEL}`);
      return ok ? [img, host || img] : null;
    }
    function onOver(e) {
      if (!canPrev()) {
        if (hImg) hidePrev();
        return;
      }
      const hit = resolvePreview(e?.target);
      if (!hit) {
        if (hImg && (!hHost?.isConnected || !hHost.contains?.(e?.target))) hidePrev();
        return;
      }
      const [img, host] = hit, r = img.getBoundingClientRect();
      if (r.width < 40 || r.height < 36 || hImg === img) return;
      hidePrev();
      hImg = img;
      hHost = host;
      offH = scope.timer(() => {
        offH = null;
        if (hImg === img) showPreview(img);
      }, 240);
    }
    function onOut(e) {
      if (!hImg) return;
      const rel = e?.relatedTarget;
      if (!hHost?.contains?.(rel) && (!rel || e?.target === hImg || e?.target && hHost?.contains?.(e.target))) hidePrev();
    }
    function initEarly() {
      if (early) return;
      early = true;
      const proto = pw?.HTMLMediaElement?.prototype || pw?.HTMLVideoElement?.prototype;
      if (typeof proto?.play === "function") {
        scope.add(patchPageMethod(proto, "play", (orig) => function(...args) {
          if (!st.enabled || !st.noAutoplay) return orig.apply(this, args);
          const tag = typeof this?.tagName === "string" ? this.tagName.toUpperCase() : "";
          if (tag && tag !== "VIDEO" || canPlay(this, true)) return orig.apply(this, args);
          return (pw?.Promise || Promise).reject(createAutoplayBlockedError(pw));
        }));
      }
      apply();
    }
    function init() {
      initEarly();
      if (ready) return;
      ready = true;
      const onAct = (e) => st.enabled && st.noAutoplay && allowTree(e?.target?.closest?.(VIDEO_SEL));
      for (const a of [
        ["click", onAct, true],
        ["pointerdown", onAct, true],
        ["fullscreenchange", syncFs],
        ["webkitfullscreenchange", syncFs],
        ["pointerover", onOver, true],
        ["pointerout", onOut, true],
        ["pointerdown", hidePrev, true]
      ]) scope.on(doc2, ...a);
      scope.on(win, "scroll", hidePrev, { capture: true, passive: true });
      scope.on(win, "blur", hidePrev);
      scope.add(route?.onChange?.(() => {
        hidePrev();
        refresh();
      }));
      if (st.enabled) {
        connectObs();
        schedule();
      }
    }
    function buildPane2(body) {
      if (!body) return;
      nodes.splice(0).forEach((n) => n.parentNode === body && body.removeChild(n));
      const addSec = (t) => {
        const s = buildSection(body, t);
        nodes.push(s);
        return s;
      };
      const setH = (v) => {
        st.height = clampH(v);
        save();
        apply();
      };
      const sizeSec = addSec();
      const slider = buildSliderRow(sizeSec, {
        label: L("最大媒体高度", "Max media height"),
        min: MIN_H,
        max: MAX_H,
        step: 4,
        value: st.height,
        formatValue: (v) => `${v} px`,
        onInput: (v) => {
          st.height = clampH(v);
          setHVar(st.height);
        },
        onChange: setH
      });
      buildSegmentedRow(sizeSec, {
        label: L("图片填充模式", "Image fit mode"),
        hint: L("完整适应保留全图，铺满裁切填满容器", "Contain keeps the full image; cover fills the frame"),
        value: st.fitMode ? "contain" : "cover",
        options: [{ label: L("完整适应", "Contain"), value: "contain" }, { label: L("铺满裁切", "Cover"), value: "cover" }],
        onChange: (v) => {
          st.fitMode = v === "contain";
          refresh(1);
        }
      });
      for (const [title, rows] of [
        [L("行为与交互", "Playback & preview"), [
          ["noAutoplay", L("禁止视频自动播放", "Disable video autoplay"), L("视频需手动点击才开始播放", "Play timeline videos only on click")],
          ["hoverPreview", L("悬停原图预览", "Hover preview"), L("鼠标停在缩略图上时在侧边浮出原图", "Hover shortened images to preview full size")]
        ]],
        [L("生效范围", "Apply to"), [
          ["timeline", L("时间线", "Timeline")],
          ["comments", L("评论区", "Replies")],
          ["cards", L("压缩外链卡片与文章封面", "Compact link cards and article covers")],
          ["!detailFull", L("压缩详情页主帖媒体", "Compact main post on detail page"), L("关闭时详情页主帖保持原始高度", "Keep full height for the main post when off")]
        ]]
      ]) {
        const sec = addSec(title);
        for (const [raw, label, hint] of rows) {
          const inv = raw[0] === "!", k = inv ? raw.slice(1) : raw;
          buildSwitchRow(sec, {
            label,
            hint,
            checked: inv ? !st[k] : !!st[k],
            onChange: (v) => {
              st[k] = inv ? !v : v;
              if (k === "hoverPreview" && !v) hidePrev();
              refresh(1);
            }
          });
        }
      }
      const d = body.ownerDocument || doc2;
      if (d) {
        nodes.push(body.appendChild(el("div", { $doc: d, class: "xtb-actions" }, el("button", {
          $doc: d,
          type: "button",
          class: "xtb-btn xtb-btn--ghost xtb-btn--sm",
          text: L("恢复默认高度", "Reset default height"),
          onClick: () => {
            slider.setValue(DEF_H);
            setH(DEF_H);
          }
        }))));
      }
    }
    function setEnabled(v) {
      st.enabled = !!v;
      if (st.enabled) return refresh(1);
      save();
      apply();
      stopRun();
      decorate();
    }
    function destroy() {
      stopRun();
      scope.dispose();
      try {
        pBox?.parentNode?.removeChild(pBox);
      } catch {
      }
      pBox = pImg = null;
      for (const n of qAll3(`.${C_SKIP}, .${C_FS}`)) n.classList.remove(C_SKIP, C_FS);
      injectStyle("xtb-media-styles", "", doc2);
      const r = rt();
      if (r) {
        r.style.removeProperty(H_VAR);
        r.classList.remove("xtb-media-on", `${C_FS}-active`);
      }
      nodes = [];
      early = ready = false;
    }
    return {
      id: "media",
      get name() {
        return L("媒体压缩", "Compact Media");
      },
      get desc() {
        return L("限制时间线图片、视频与文章封面高度，避免长图霸屏。", "Cap media height in timelines and block video autoplay.");
      },
      icon: "media",
      isEnabled: () => !!st.enabled,
      setEnabled,
      initEarly,
      init,
      buildPane: buildPane2,
      destroy,
      tick: () => {
        if (!st.enabled) stopObs();
        else if (!oMain?.isConnected) connectObs();
      },
      onMenuToggle: (open) => {
        if (open) hidePrev();
      }
    };
  }

  // src/modules/viewer/index.js
  var PHOTO_ROUTE_RE2 = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
  var SNAP_EPS = 5e-3;
  var XF_KEYS = "transform z-index transition";
  var MO_SUB = { childList: true, subtree: true };
  var MO_CH = { childList: true };
  var tid = (...a) => a.map((k) => `[data-testid="${k}"]`).join(",");
  var MEDIA_SEL = 'img,div[style*="background-image"]';
  var COMPOSE_SEL = tid("tweetTextarea_0");
  var CLOSE_SEL = tid("app-bar-back", "app-bar-close");
  var ACTION_CSS = "background:rgba(0,0,0,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.15);border-radius:999px;box-shadow:0 4px 15px rgba(0,0,0,.3);padding:8px 18px;margin-bottom:10px";
  var isFin = Number.isFinite;
  var fin = (v, fb) => isFin(v) ? v : fb;
  var clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  var css = (n) => window.getComputedStyle(n);
  var box = (n) => n.getBoundingClientRect();
  var vp = () => [window.innerWidth, window.innerHeight];
  var q = (p, s) => p.querySelector(s);
  var qa = (p, s) => p.querySelectorAll(s);
  var attr = (n, k) => n.getAttribute?.(k);
  var loc = () => typeof location !== "undefined" ? location : null;
  var gp = (s, k) => s.getPropertyValue(k);
  var setCss = (s, k, v, pri = "") => v ? s.setProperty(k, v, pri) : s.removeProperty(k);
  var stopEv = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  var touches = (a, b) => a && (b === a || b.contains(a) || a.contains(b));
  var isPhotoRoute = (p) => typeof p === "string" && PHOTO_ROUTE_RE2.test(p.split(/[?#]/, 1)[0]);
  var computeDragMoved = (sx, sy, cx, cy, threshold = 4) => [sx, sy, cx, cy].every(isFin) && Math.hypot(cx - sx, cy - sy) > fin(threshold, 4);
  function computeNextScale(cur, dy, opts = 0) {
    const o = typeof opts === "object" && opts || { deltaMode: typeof opts === "number" ? opts : 0 };
    const step = fin(o.maxStepPx, 240), raw = fin(dy, 0), dm = o.deltaMode ?? 0;
    const px = dm === 1 ? raw * 16 : dm === 2 ? raw * step : raw;
    const next = clamp((isFin(cur) && cur > 0 ? cur : 1) * Math.exp(-clamp(px, -step, step) * fin(o.sensitivity, 2e-3)), fin(o.min, 0.1), fin(o.max, 8));
    return Math.abs(next - 1) <= fin(o.snapEpsilon, SNAP_EPS) ? 1 : next;
  }
  var isTransformedState = (s) => Boolean(s && typeof s === "object" && (Math.abs(fin(s.scale, 1) - 1) > SNAP_EPS || fin(s.x, 0) !== 0 || fin(s.y, 0) !== 0 || fin(s.rotate, 0) % 360 !== 0));
  var isXf = isTransformedState;
  var formatZoomPercent = (s) => `${Math.round((isFin(s) && s > 0 ? s : 1) * 100)}%`;
  var initState = () => ({ scale: 1, rotate: 0, x: 0, y: 0, drag: 0, moved: 0, ox: 0, oy: 0, sx: 0, sy: 0, pid: null });
  function opaqueBg(n) {
    for (; n?.nodeType === 1; n = n.parentElement) {
      const c = css(n).backgroundColor;
      if (c && c !== "transparent" && !/,\s*0(?:\.0+)?\)$/.test(c)) return c;
    }
    return "#000";
  }
  function scrollable(n, bound) {
    const { body, documentElement: root } = document;
    for (; n && n !== bound && n !== body && n !== root; n = n.parentElement)
      if (/^(auto|scroll)$/.test(css(n).overflowY) && n.scrollHeight > n.clientHeight) return 1;
  }
  function isEditable(n) {
    if (n?.nodeType !== 1) return;
    const ce = attr(n, "contenteditable");
    return /^(INPUT|TEXTAREA|SELECT)$/i.test(n.tagName) || n.isContentEditable || ["", "true", "plaintext-only"].includes(ce) || attr(n, "role") === "textbox" || n.closest?.('[contenteditable="true"],[contenteditable=""],[role="textbox"]');
  }
  function sidebar(m, ex) {
    const { left: ml, width: mw } = box(m);
    const ok = (c) => {
      if (c === m || ex && c.contains(ex)) return;
      const r = box(c);
      return r.width > 120 && r.width < mw * 0.6 && r.left >= ml + mw * 0.35;
    };
    for (const h of qa(m, `${tid("sidebarColumn")},[role="complementary"],[data-viewportview="true"]`)) if (ok(h)) return h;
    const kids = m.firstElementChild?.children;
    if (kids?.length >= 2) {
      for (const c of kids) if (ok(c) && (q(c, "article") || box(c).left > ml + mw * 0.4)) return c;
    }
  }
  function getDialog(ex) {
    if (typeof document === "undefined" || typeof window === "undefined") return [null, 0];
    const [vw, vh] = vp(), upper = [];
    for (const d of [...qa(document, '[role="dialog"]')].reverse()) {
      const r = box(d);
      if (d.closest(".xtb-overlay,.xtb-ui") || r.width <= 0 || r.height <= 0) continue;
      if (r.width >= vw * 0.6 && r.height >= vh * 0.6 && q(d, 'img[src*="twimg.com"],div[style*="background-image"][style*="twimg.com"]')) {
        const sb = sidebar(d, ex);
        if ([...qa(d, COMPOSE_SEL)].every((c) => sb?.contains(c))) {
          return [d, upper.some(([s, sr]) => !d.contains(s) && (attr(s, "aria-modal") === "true" || q(s, COMPOSE_SEL) || sr.width >= vw * 0.35 && sr.height >= vh * 0.25))];
        }
      }
      upper.push([d, r]);
    }
    return [null, 0];
  }
  function actionGrp(m, sb) {
    const g0 = q(m, tid("like", "unlike", "reply", "retweet"))?.closest('[role="group"]');
    if (g0 && !sb?.contains(g0)) return g0;
    const vh = vp()[1];
    for (const g of qa(m, '[role="group"]')) {
      if (g.closest("article") || sb?.contains(g)) continue;
      const r = box(g);
      if (r.width > 100 && r.height > 20 && r.top > vh * 0.45) return g;
    }
  }
  function anchorX(sb, g) {
    const gr = g && box(g), sr = sb && box(sb);
    return gr?.width > 0 && gr.height > 0 ? gr.left + gr.width / 2 : sr?.left > 200 ? sr.left / 2 : null;
  }
  function centerEl(m, ex) {
    const sb = sidebar(m, ex), [vw, vh] = vp(), cx = anchorX(sb, actionGrp(m, sb)) ?? vw / 2, cy = vh / 2;
    let best = null, minD = 650;
    for (const n of qa(m, MEDIA_SEL)) {
      const s = css(n);
      if (s.opacity === "0" || s.visibility === "hidden" || s.display === "none") continue;
      const r = box(n);
      if (r.width < 50 || r.height < 50 || sb?.contains(n) || n.closest("article")) continue;
      const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
      if (d < minD) {
        minD = d;
        best = n;
      }
    }
    if (!best) return;
    let cur = best;
    const { offsetWidth: bw, offsetHeight: bh } = best;
    for (let i = 0, p; i < 4 && (p = cur.parentElement) && p !== m && p.tagName === "DIV"; i++) {
      if (Math.abs(p.offsetWidth - bw) >= 50 || Math.abs(p.offsetHeight - bh) >= 50) break;
      cur = p;
    }
    return cur;
  }
  function addObs(scope, isRO, cb, targets) {
    const C = globalThis[isRO ? "ResizeObserver" : "MutationObserver"];
    if (typeof C !== "function") return;
    const o = new C(cb);
    scope.add(() => o.disconnect());
    let ok;
    for (const [t, opts] of targets) if (t) try {
      o.observe(t, opts);
      ok = 1;
    } catch {
    }
    return ok;
  }
  function buildPane(pane) {
    if (!pane) return;
    const R2 = "xtb-row", sec = buildSection(pane, L("交互说明", "Controls")), h = (t, c, ...k) => el(t, { $doc: pane, class: c }, ...k);
    for (const [zl, elab, zh, eh] of [
      ["滚轮缩放", "Scroll to zoom", "滚轮缩放图片。", "Scroll to zoom."],
      ["左键拖拽平移", "Drag to pan", "左键拖动平移。", "Drag to pan."],
      ["双击或点重置复原", "Double-click or reset", "双击、Esc 或重置。", "Double-click, Esc, reset."],
      ["左右旋转 90°", "Rotate 90°", "工具栏旋转 90°。", "Rotate via bar."]
    ]) sec.appendChild(h("div", R2, h("div", `${R2}__text`, h("span", `${R2}__label`, L(zl, elab)), h("span", `${R2}__hint`, L(zh, eh)))));
  }
  function createViewerModule({ storage: store = storage, router: routeBus = router } = {}) {
    const [mSc, sSc, wSc, dSc] = [0, 0, 0, 0].map(createScope);
    let enabled = store.get(STORAGE_KEYS.VIEWER_ENABLED) !== "0";
    let inited, dead, active, menuOpen, paused, waiting, noClick, modEl, curEl, dragEl, bar, zoomEl;
    let st = initState(), lastHref = loc()?.href || "", timers = {}, baseXf = /* @__PURE__ */ new WeakMap();
    const saved = /* @__PURE__ */ new Map(), hidSibs = /* @__PURE__ */ new Set();
    const canAct = () => enabled && active && !paused && !menuOpen;
    const onPhoto = () => isPhotoRoute(loc()?.pathname);
    const syncZoom = () => {
      if (zoomEl) zoomEl.textContent = formatZoomPercent(st.scale);
    };
    const syncBar = () => {
      if (bar) bar.hidden = !canAct();
    };
    const badPtr = (e) => e && st.pid != null && e.pointerId !== st.pid;
    const defer = (k, ms, fn) => {
      timers[k]?.();
      timers[k] = fn ? sSc.timer(() => {
        timers[k] = null;
        fn();
      }, ms) : null;
    };
    const curModal = () => {
      if (modEl?.isConnected) return modEl;
      const [m, b] = getDialog(curEl);
      return b ? null : m;
    };
    const layers = () => document.getElementById("layers");
    const stopWait = () => {
      waiting = 0;
      wSc.dispose();
    };
    const clrSes = () => {
      noClick = 0;
      timers = {};
      sSc.dispose();
    };
    const leave = () => {
      stopWait();
      active && detach();
    };
    const showSibs = () => {
      hidSibs.forEach((s) => restore(s, "opacity visibility pointer-events"));
      hidSibs.clear();
    };
    const putPos = (n, d) => {
      put(n, d, 1);
      css(n).position === "static" && put(n, "position:relative", 1);
    };
    function put(n, decls, imp) {
      const s = n?.style;
      if (!s) return;
      const rec = saved.get(n) || saved.set(n, /* @__PURE__ */ new Map()).get(n), pri = imp ? "important" : "";
      for (const p of decls.split(";")) {
        const [k, v] = p.split(":");
        rec.has(k) || rec.set(k, [gp(s, k), s.getPropertyPriority(k)]);
        setCss(s, k, v, pri);
      }
    }
    function restore(n, keys) {
      const rec = saved.get(n), s = n?.style;
      if (!rec) return;
      for (const k of keys ? keys.split(" ") : rec.keys()) {
        const o = rec.get(k);
        if (o) {
          s && setCss(s, k, o[0], o[1]);
          rec.delete(k);
        }
      }
      rec.size || saved.delete(n);
    }
    function pickEl(m) {
      const reuse = curEl?.isConnected && m?.contains(curEl);
      if (reuse && (isXf(st) || st.drag)) return curEl;
      const found = centerEl(m, curEl);
      if (found && found !== curEl) {
        curEl && restore(curEl, "cursor");
        dragEl = null;
        curEl = found;
      } else if (!reuse) return null;
      if (curEl && dragEl !== curEl) {
        dSc.dispose();
        dragEl = curEl;
        put(curEl, "cursor:grab");
        dSc.on(curEl, "pointerdown", (e) => {
          if (!canAct() || e.button !== 0) return;
          stopEv(e);
          st = { ...st, drag: 1, moved: 0, ox: e.clientX, oy: e.clientY, sx: e.clientX - st.x, sy: e.clientY - st.y, pid: e.pointerId };
          put(curEl, "cursor:grabbing");
          try {
            curEl.setPointerCapture?.(e.pointerId);
          } catch {
          }
        });
        dSc.on(curEl, "dblclick", (e) => {
          if (canAct() && isXf(st)) {
            stopEv(e);
            reset();
          }
        });
      }
      return curEl;
    }
    function liftUI(m, sb, grp) {
      const ZC = "z-index:20000", row = m.firstElementChild, lift = (p, n, pos) => {
        for (let i = 0; i < n && p && p !== m && p !== row; i++, p = p.parentElement) {
          if (sb && p.parentElement === sb.parentElement || touches(curEl, p)) break;
          pos ? putPos(p, ZC) : put(p, ZC, 1);
        }
      };
      if (sb) {
        putPos(sb, "z-index:30000");
        const h = box(sb).height;
        h > 0 && h < vp()[1] * 4 ? put(sb, `background-color:${opaqueBg(sb)}`, 1) : restore(sb, "background-color");
      }
      if (grp) {
        lift(grp, 3, 1);
        put(grp, ACTION_CSS, 1);
      }
      for (const b of qa(m, `${CLOSE_SEL},${tid("SideSheet_CloseButton")},button`)) {
        if (touches(curEl, b) || sb?.contains(b) || b.closest("article") || grp?.contains(b)) continue;
        const r = box(b);
        if (!r.width || !r.height || r.width > 90) continue;
        putPos(b, `background-color:rgba(0,0,0,.5);border-radius:9999px;${ZC}`);
        lift(b.parentElement, 2);
      }
    }
    function hideSibs(t, m) {
      const sb = sidebar(m, curEl), grp = actionGrp(m, sb);
      for (let n = t; n && n !== m && n !== document.body; n = n.parentElement) {
        for (const s of n.parentElement?.children || []) {
          if (s === n || touches(sb, s) || touches(grp, s) || s.tagName === "BUTTON" || q(s, `${CLOSE_SEL},button[aria-label]`) || s.tagName !== "IMG" && !q(s, MEDIA_SEL)) continue;
          hidSibs.add(s);
          put(s, "opacity:0;visibility:hidden;pointer-events:none", 1);
        }
      }
    }
    function placeBar(sb, grp) {
      if (!bar) return;
      const [vw, vh] = vp(), tx = anchorX(sb, grp) ?? vw / 2, bs = bar.style;
      const set = (k, v) => gp(bs, k) !== v && setCss(bs, k, v);
      set("left", Math.abs(tx - vw / 2) > 4 ? `${Math.round(tx)}px` : "");
      const r = grp && box(grp), rb = r && fin(r.bottom, r.top + r.height);
      set("bottom", r?.width > 0 && r.height > 0 && rb > vh - 84 ? `${Math.max(24, Math.round(vh - r.top + 12))}px` : "");
    }
    function applyXf() {
      syncZoom();
      const m = curModal(), t = m && pickEl(m);
      if (!t) return;
      if (!baseXf.has(t)) {
        const v = gp(t.style, "transform").trim();
        baseXf.set(t, v !== "none" ? v : "");
      }
      if (!isXf(st) && !st.drag) {
        showSibs();
        return restore(t, XF_KEYS);
      }
      for (let i = 0, n = t; i < 9 && n && n !== m && n !== document.body; i++, n = n.parentElement) {
        const s = n.style && css(n);
        if (!s) continue;
        if ([s.overflow, s.overflowX, s.overflowY].some((v) => v !== "visible")) put(n, "overflow:visible", 1);
        if ([s.maskImage, s.webkitMaskImage, s.webkitMask].some((v) => v && v !== "none")) put(n, "mask:none;-webkit-mask:none");
      }
      const base = baseXf.get(t), d = `translate(${st.x}px,${st.y}px) rotate(${st.rotate}deg) scale(${st.scale})`;
      put(t, `transform:${base ? base + " " : ""}${d};transition:${st.drag ? "none" : "transform .1s linear"};z-index:10000`);
      isXf(st) ? hideSibs(t, m) : showSibs();
      if (t.tagName === "DIV" && t.style.backgroundImage) put(t, "background-size:contain");
    }
    function cleanup() {
      dSc.dispose();
      dragEl = null;
      saved.forEach((_, n) => restore(n));
      hidSibs.clear();
      baseXf = /* @__PURE__ */ new WeakMap();
      st = initState();
      syncZoom();
    }
    function reset() {
      st = initState();
      syncZoom();
      showSibs();
      if (curEl) {
        restore(curEl, XF_KEYS);
        put(curEl, "cursor:grab");
      }
    }
    const step = (fn) => {
      if (!isXf(st) && !st.drag) {
        const m = curModal();
        m && pickEl(m);
      }
      fn();
      applyXf();
    };
    const zoomBy = (d) => step(() => {
      const n = clamp(Math.round((st.scale + d) * 1e4) / 1e4, 0.1, 8);
      st.scale = Math.abs(n - 1) <= SNAP_EPS ? 1 : n;
    });
    const rotBy = (d) => step(() => {
      st.rotate += d;
    });
    function endDrag(e, suppress) {
      if (!st.drag || badPtr(e)) return;
      const { moved, pid } = st;
      st.drag = 0;
      st.pid = null;
      if (dragEl) {
        if (pid != null) try {
          dragEl.releasePointerCapture?.(pid);
        } catch {
        }
        put(dragEl, "cursor:grab");
      }
      if (suppress && moved) {
        noClick = 1;
        defer("sup", 0, () => {
          noClick = 0;
        });
      }
      applyXf();
    }
    function ensureBar() {
      if (bar?.isConnected) return;
      const B = "xtb-viewerbar", doc2 = document, old = q(doc2, `.${B}`);
      if (old && old !== bar) try {
        old.remove();
      } catch {
      }
      const stop = (e) => e.stopPropagation();
      const btn = (ic, zh, en, fn) => {
        const t = L(zh, en);
        return el("button", { type: "button", class: `${B}__btn`, "aria-label": t, title: t, onClick: (e) => (stop(e), fn()) }, createSvgEl(ic, "", doc2));
      };
      const sep = () => el("span", { class: `${B}__sep`, "aria-hidden": "true" });
      zoomEl = el("span", { class: `${B}__zoom` });
      bar = el(
        "div",
        { class: B, role: "toolbar", "aria-label": L("看图增强工具栏", "Image viewer toolbar"), hidden: true, onClick: stop },
        btn("zoomOut", "缩小", "Zoom out", () => zoomBy(-0.2)),
        zoomEl,
        btn("zoomIn", "放大", "Zoom in", () => zoomBy(0.2)),
        sep(),
        btn("rotLeft", "逆时针旋转 90°", "Rotate left 90°", () => rotBy(-90)),
        btn("rotRight", "顺时针旋转 90°", "Rotate right 90°", () => rotBy(90)),
        sep(),
        btn("reset", "重置", "Reset", reset)
      );
      (doc2.body || doc2.documentElement).appendChild(bar);
    }
    const syncUI = (m) => {
      pickEl(m);
      const sb = sidebar(m, curEl), grp = actionGrp(m, sb);
      liftUI(m, sb, grp);
      placeBar(sb, grp);
    };
    function sync() {
      if (!enabled || dead) return;
      if (!onPhoto()) return leave();
      const [m, blocked] = getDialog(curEl);
      if (!m) {
        active && detach();
        return waitModal();
      }
      stopWait();
      if (!active || modEl !== m) return activate(m, blocked);
      if ((paused = blocked) && st.drag) endDrag();
      syncBar();
      paused || syncUI(m);
    }
    const onResize = () => {
      if (!active || timers.raf) return;
      typeof requestAnimationFrame === "function" ? timers.raf = sSc.raf(() => {
        timers.raf = null;
        active && sync();
      }) : sync();
    };
    function waitModal() {
      if (waiting || !enabled || dead) return;
      const ly = layers(), target = ly || document.body;
      if (!target) return;
      waiting = 1;
      const ok = addObs(wSc, 0, () => {
        if (!enabled || dead || !onPhoto()) return stopWait();
        const [m, b] = getDialog(curEl);
        m && activate(m, b);
      }, [[target, ly ? MO_SUB : MO_CH]]);
      ok ? wSc.timer(stopWait, 3e3) : stopWait();
    }
    function activate(m, blocked = 0) {
      stopWait();
      active && modEl !== m && (cleanup(), curEl = null);
      clrSes();
      active = 1;
      modEl = m;
      paused = blocked;
      ensureBar();
      for (const [ev, fn, opts] of [
        ["wheel", (e) => {
          const cur = canAct() && onPhoto() && !bar?.contains(e.target) && curModal();
          if (!cur || sidebar(cur, curEl)?.contains(e.target) || scrollable(e.target, cur) || !pickEl(cur)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          st.scale = computeNextScale(st.scale, e.deltaY, e.deltaMode);
          applyXf();
        }, { passive: false }],
        ["pointermove", (e) => {
          if (!st.drag || badPtr(e)) return;
          if (!st.moved && computeDragMoved(st.ox, st.oy, e.clientX, e.clientY)) st.moved = 1;
          st.x = e.clientX - st.sx;
          st.y = e.clientY - st.sy;
          applyXf();
        }],
        ["pointerup", (e) => endDrag(e, 1)],
        ["pointercancel", endDrag],
        ["blur", () => endDrag()],
        ["click", (e) => {
          if (noClick) {
            noClick = 0;
            defer("sup");
            stopEv(e);
          }
        }, true],
        ["keydown", (e) => {
          if (canAct() && e.key === "Escape" && !isEditable(e.target) && isXf(st)) {
            stopEv(e);
            e.stopImmediatePropagation?.();
            reset();
          }
        }, true],
        ["resize", onResize]
      ]) sSc.on(window, ev, fn, opts);
      const ly = layers();
      addObs(sSc, 0, () => active && !timers.mo && defer("mo", 120, () => active && sync()), [[m, MO_SUB], ly !== m ? [ly, MO_CH] : []]);
      addObs(sSc, 1, onResize, [[m]]);
      paused || syncUI(m);
      syncZoom();
      syncBar();
    }
    function detach() {
      active = paused = 0;
      clrSes();
      bar && (bar.hidden = true, bar.style.cssText = "");
      cleanup();
      curEl = modEl = null;
    }
    function onRoute() {
      if (dead) return;
      const href = loc()?.href || "";
      if (!enabled || !onPhoto()) return lastHref = href, leave();
      const changed = href !== lastHref;
      lastHref = href;
      changed && active && (cleanup(), curEl = null);
      sync();
      if (changed && active) defer("recheck", 360, () => {
        if (canAct() && onPhoto() && loc().href === href && !isXf(st) && !st.drag) {
          const m = curModal();
          m && syncUI(m);
        }
      });
    }
    return {
      id: "viewer",
      get name() {
        return L("看图增强", "Image Viewer");
      },
      get desc() {
        return L("在 X 大图弹窗中支持滚轮缩放、自由拖拽与 90° 旋转。", "Zoom, pan, and rotate images smoothly inside X photo modals.");
      },
      icon: "viewer",
      isEnabled: () => enabled,
      setEnabled(v) {
        store.set(STORAGE_KEYS.VIEWER_ENABLED, (enabled = Boolean(v)) ? "1" : "0");
        enabled ? onRoute() : leave();
      },
      buildPane,
      init() {
        if (!inited && !dead) {
          inited = 1;
          mSc.add(routeBus.onChange(onRoute));
          onRoute();
        }
      },
      tick() {
        if (enabled && !dead) !onPhoto() ? (active || waiting) && leave() : (!active || !modEl?.isConnected) && sync();
      },
      onMenuToggle(open) {
        if ((menuOpen = Boolean(open)) && st.drag) endDrag();
        syncBar();
      },
      destroy() {
        dead = 1;
        leave();
        mSc.dispose();
        try {
          bar?.remove();
        } catch {
        }
        bar = zoomEl = null;
      }
    };
  }

  // src/modules/xblock/rules.js
  var MAX_RULE_LENGTH = 200;
  var MAX_MATCH_TEXT_LENGTH = 4e3;
  var FLAGS = ["i", "m", "s", "u"];
  var RE_LIT = /^\/(.+)\/([dgimsuvy]*)$/;
  var EMPTY_RE = /^\/+\s*([dgimsuvy]*)$/;
  var SEL_USER = '[data-testid="User-Name"]';
  var SEL_LINK = 'a[href^="/"]';
  var SEL_AUTO = 'div[dir="auto"]';
  var SKIP_AUTO = ['[data-testid="socialContext"]', SEL_USER, "time", "a"];
  var TYPE_MAP = { name: "name", user: "name", content: "content", text: "content", regex: "content" };
  var arr = (x) => Array.isArray(x) ? x : [];
  var fail = (error) => ({ ok: false, error });
  var tagOf = (n) => String(n.tagName || "").toUpperCase();
  var q2 = (n, s) => n.querySelector?.(s);
  var qAll = (n, s) => n.querySelectorAll(s);
  var textOf = (n) => nodeText(n).trim();
  var hasAnc = (n, stop, fn) => {
    for (let p = n?.parentElement; p && p !== stop; p = p.parentElement) if (fn(p)) return true;
    return false;
  };
  var isRegexRuleValue = (v) => typeof v === "string" && RE_LIT.test(v);
  var isShortDisplayName = (s) => Array.from(String(s ?? "").trim()).length <= 1;
  var getRuleDisplayType = (r) => !r || typeof r !== "object" ? "text" : r.type === "name" || r.type === "user" ? "user" : isRegexRuleValue(r.value) ? "regex" : "text";
  var dedupKey = (r) => `${r.type}::${isRegexRuleValue(r.value) ? r.value : r.value.toLowerCase()}`;
  function normRule(raw) {
    let type, forceRe = false, val = raw;
    if (typeof raw !== "string") {
      if (!raw || typeof raw !== "object") return fail("invalid-input");
      if (!(type = TYPE_MAP[raw.type])) return fail("invalid-type");
      if (typeof raw.value !== "string") return fail("invalid-value");
      forceRe = raw.type === "regex";
      val = raw.value;
    }
    let s = val.trim();
    if (!s) return fail("empty");
    if (EMPTY_RE.test(s)) return fail("empty-regex");
    if (forceRe && !RE_LIT.test(s)) s = `/${s}/i`;
    const m = s.match(RE_LIT);
    if ((m ? m[1] : s).length > MAX_RULE_LENGTH) return fail("too-long");
    if (!m) return { ok: true, value: s, isRegex: false, ...type && { type } };
    const [, pattern, rawF = ""] = m, flags = FLAGS.filter((f) => rawF.includes(f)).join("");
    try {
      new RegExp(pattern, flags);
    } catch (e) {
      return fail(e?.message || "invalid-regex");
    }
    return { ok: true, value: `/${pattern}/${flags}`, isRegex: true, pattern, flags, ...type && { type } };
  }
  function mergeRuleLists(base, incoming) {
    const rules = [], seen = /* @__PURE__ */ new Set();
    const push = (x) => {
      const r = normRule(x);
      if (!r.ok || !r.type) return 0;
      const rule = { type: r.type, value: r.value }, k = dedupKey(rule);
      if (seen.has(k)) return -1;
      seen.add(k);
      rules.push(rule);
      return 1;
    };
    arr(base).forEach(push);
    let added = 0, skippedDup = 0, skippedInvalid = 0;
    for (const x of arr(incoming)) {
      const c = push(x);
      c > 0 ? added += 1 : c < 0 ? skippedDup += 1 : skippedInvalid += 1;
    }
    return { rules, added, skippedDup, skippedInvalid };
  }
  var sanitize = (list) => mergeRuleLists(list, []).rules;
  var loadStoredRules = (st = storage) => sanitize(st.getJson(STORAGE_KEYS.FILTER_RULES, [], Array.isArray));
  function applyRulePatch(disk, patch = {}) {
    let rules = sanitize(disk);
    const rm2 = new Set(arr(patch.remove).map((x) => {
      const r = normRule(x), t = r.ok ? r.type : TYPE_MAP[x?.type], v = r.ok ? r.value : x?.value;
      return t && typeof v === "string" ? dedupKey({ type: t, value: v }) : "";
    }));
    if (rm2.size) rules = rules.filter((r) => !rm2.has(dedupKey(r)));
    return arr(patch.add).length ? mergeRuleLists(rules, patch.add) : { rules, added: 0, skippedDup: 0, skippedInvalid: 0 };
  }
  function compileRules(rules) {
    const out = { name: [], content: [] };
    for (const x of arr(rules)) {
      const r = normRule(x);
      if (!r.ok || !r.type) continue;
      try {
        out[r.type].push(r.isRegex ? { isRegex: true, re: new RegExp(r.pattern, r.flags) } : { isRegex: false, kw: r.value.toLowerCase() });
      } catch {
      }
    }
    return { nameMatchers: out.name, contentMatchers: out.content };
  }
  function matchList(list, raw) {
    if (!raw || !list.length) return false;
    const text = raw.length > MAX_MATCH_TEXT_LENGTH ? raw.slice(0, MAX_MATCH_TEXT_LENGTH) : raw;
    let low = null;
    for (const m of list) {
      if (m.isRegex) {
        try {
          if (m.re.test(text)) return true;
        } catch {
        }
      } else if ((low ??= text.toLowerCase()).includes(m.kw)) return true;
    }
    return false;
  }
  var matchTweet = (c, name, content) => Boolean(c && (matchList(c.nameMatchers, name) || matchList(c.contentMatchers, content)));
  function parseImportText(text, defType = "content") {
    const fb = { name: "name", user: "name", regex: "regex" }[defType] || "content", s = String(text ?? "").trim();
    if (!s) return [];
    try {
      const p = JSON.parse(s);
      if (Array.isArray(p)) return p.filter((r) => r && typeof r.value === "string" && TYPE_MAP[r.type]).map((r) => ({ type: r.type, value: r.value.trim() })).filter((r) => r.value);
    } catch {
    }
    return s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => ({ type: /^\/.*\/[dgimsuvy]*$/.test(line) ? "content" : fb, value: line }));
  }
  function nodeText(n) {
    if (!n) return "";
    if (n.nodeType === 3) return n.nodeValue || "";
    if (n.nodeType !== 1) return "";
    const t = tagOf(n);
    if (t === "TIME" || t === "SVG" || n.classList?.contains?.("xtb-qb-btn")) return "";
    return t === "IMG" ? n.getAttribute?.("alt") || n.alt || "" : [...n.childNodes || []].map(nodeText).join("");
  }
  var inQuote = (n, art) => hasAnc(
    n,
    art,
    (p) => tagOf(p) === "ARTICLE" || p.getAttribute?.("role") === "link" && (q2(p, SEL_USER) || q2(p, '[data-testid="Tweet-User-Avatar"]'))
  );
  var ownNode = (n, art) => Boolean(n && art && (!n.closest || n.closest("article") === art) && !inQuote(n, art));
  var profileLinks = (art) => [...qAll(art, SEL_LINK)].filter(
    (a) => ownNode(a, art) && !a.closest?.(SEL_AUTO) && /^\/[A-Za-z0-9_]{1,30}$/.test(a.getAttribute("href") || "")
  );
  function extractDisplayName(art) {
    if (!art?.querySelector) return null;
    const blk = q2(art, SEL_USER);
    if (blk && ownNode(blk, art)) {
      let first = "";
      for (const a of qAll(blk, SEL_LINK)) {
        if (q2(a, "time")) continue;
        const txt = textOf(a);
        if (!txt) continue;
        first ||= txt;
        const h = (a.getAttribute("href") || "").slice(1).split("/")[0].toLowerCase();
        if (!h || txt.toLowerCase() !== "@" + h) return { host: blk, name: txt };
      }
      return { host: blk, name: first || textOf(q2(blk, "div:first-child") || blk) };
    }
    for (const a of profileLinks(art)) {
      const name = textOf(q2(a, SEL_AUTO));
      if (name) return { host: a.parentElement?.parentElement || a.parentElement, name };
    }
    return null;
  }
  function collectTweetTexts(art) {
    if (!art?.querySelectorAll) return { nameText: "", contentText: "" };
    const names = [], contents = [];
    const grab = (sel, out) => {
      let hit = 0;
      for (const b of qAll(art, sel)) if (ownNode(b, art)) {
        hit = 1;
        const t = textOf(b);
        if (t) out.push(t);
      }
      return hit;
    };
    if (!grab(SEL_USER, names)) {
      for (const a of profileLinks(art)) {
        const dn = q2(a, SEL_AUTO);
        if (dn) names.push(nodeText(dn));
        for (const sp of qAll(a, "span")) if (!sp.children?.length && (sp.textContent || "").trim().startsWith("@")) names.push(sp.textContent.trim());
      }
    }
    if (!grab('[data-testid="tweetText"]', contents)) {
      const seen = /* @__PURE__ */ new Set();
      for (const b of qAll(art, SEL_AUTO)) {
        if (!ownNode(b, art) || SKIP_AUTO.some((s) => b.closest?.(s)) || hasAnc(b, art, (p) => seen.has(p))) continue;
        seen.add(b);
        const t = textOf(b);
        if (t) contents.push(t);
      }
    }
    return { nameText: names.join(" ").trim(), contentText: contents.join(" ").trim() };
  }

  // src/modules/xblock/webdav.js
  var webdav_exports = {};
  __export(webdav_exports, {
    CLOUD_CHECK_INTERVAL: () => CLOUD_CHECK_INTERVAL,
    DEFAULT_WEBDAV_TIMEOUT: () => DEFAULT_WEBDAV_TIMEOUT,
    WEBDAV_FIXED_SUBPATH: () => WEBDAV_FIXED_SUBPATH,
    backupRulesToWebdav: () => backupRulesToWebdav,
    buildFullWebdavUrl: () => fullUrl,
    checkCloudRulesUpdate: () => checkCloudRulesUpdate,
    diffRuleSets: () => diffRuleSets,
    encodeWebdavSubpath: () => encodeWebdavSubpath,
    ensureRemoteDirectories: () => ensureRemoteDirectories,
    hashRules: () => hashRules,
    loadWebdavConfig: () => loadWebdavConfig,
    normalizeWebdavConfig: () => normalizeWebdavConfig,
    restoreRulesFromWebdav: () => restoreRulesFromWebdav,
    saveWebdavConfig: () => saveWebdavConfig,
    stripUrlCredentials: () => stripCreds,
    testWebdavConnection: () => testWebdavConnection,
    validateWebdavUrl: () => valUrl,
    webdavRequest: () => req
  });
  var WEBDAV_FIXED_SUBPATH = "Xtoolbox/rules.json";
  var CLOUD_CHECK_INTERVAL = 5 * 60 * 1e3;
  var DEFAULT_WEBDAV_TIMEOUT = 15e3;
  var K_DAV = GM_STORAGE_KEYS.WEBDAV_CONFIG;
  var errWith = (m, p) => Object.assign(new Error(m), p);
  var lanOpt = (c) => ({ allowInsecureLan: Boolean(c?.allowInsecureLan) });
  var parseArr = (s) => {
    try {
      const v = JSON.parse(s);
      return Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  };
  var basicAuth = (u, p) => "Basic " + btoa(String.fromCharCode(...new TextEncoder().encode(`${u || ""}:${p || ""}`)));
  var str = (v) => String(v || "");
  var encodeWebdavSubpath = (p = WEBDAV_FIXED_SUBPATH) => String(p).split("/").filter(Boolean).map(encodeURIComponent).join("/");
  function stripCreds(raw) {
    if (!raw) return "";
    try {
      const u = new URL(String(raw));
      u.username = u.password = "";
      return u.href;
    } catch {
      return String(raw).replace(/\/\/[^/@\s]+@/g, "//***@");
    }
  }
  function valUrl(raw, { allowInsecureLan: allowLan = false } = {}) {
    const thr = (m, code) => {
      throw errWith(m, { code });
    };
    let u;
    try {
      u = new URL(str(raw).trim());
    } catch {
      thr(L("地址错误", "Invalid URL"), "INVALID_URL");
    }
    if (u.protocol === "https:") return u;
    if (u.protocol !== "http:") thr(L("仅支持 HTTP/HTTPS", "HTTP/HTTPS only"), "UNSUPPORTED_PROTOCOL");
    const h = str(u.hostname).toLowerCase().replace(/^\[|\]$/g, "");
    if (/^(localhost|127\.0\.0\.1|::1)$/.test(h)) return u;
    const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)?.slice(1).map(Number);
    const lan = h.endsWith(".local") || ip?.every((x) => x <= 255) && (ip[0] === 10 || ip[0] === 192 && ip[1] === 168 || ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31);
    if (lan) {
      if (allowLan) return u;
      thr(L("局域网 HTTP 需确认", "Confirm LAN HTTP"), "INSECURE_LAN");
    }
    thr(L("仅允许 HTTPS", "HTTPS required"), "INSECURE_HTTP");
  }
  function fullUrl(base, opts = {}) {
    const s = str(base).trim();
    if (!s) return "";
    const u = valUrl(s, opts);
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}/${encodeWebdavSubpath()}`;
  }
  function normalizeWebdavConfig(raw) {
    const s = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    return {
      base: str(s.base).trim(),
      username: str(s.username),
      password: str(s.password),
      autoBackup: Boolean(s.autoBackup),
      allowInsecureLan: Boolean(s.allowInsecureLan),
      lastSyncedHash: typeof s.lastSyncedHash === "string" ? s.lastSyncedHash : ""
    };
  }
  var loadWebdavConfig = ({ gmStorage: gmStorage2 = gmStorage } = {}) => normalizeWebdavConfig(gmStorage2.getJson(K_DAV, null));
  var saveWebdavConfig = (cfg, { gmStorage: gmStorage2 = gmStorage } = {}) => {
    const config = normalizeWebdavConfig(cfg);
    return { config, saved: gmStorage2.setJson(K_DAV, config), ephemeral: !gmStorage2.available };
  };
  function req({ method, url, user = "", pass = "", data, headers, timeout = DEFAULT_WEBDAV_TIMEOUT, allowInsecureLan: allowLan = false }, deps = {}) {
    const fn = deps.requestFn || (typeof GM_xmlhttpRequest === "function" ? GM_xmlhttpRequest : null);
    return new Promise((resolve, reject) => {
      const fail2 = (m, p) => reject(errWith(m, p));
      if (typeof fn !== "function") return fail2(L("不支持跨域", "No CORS"));
      let u0;
      try {
        u0 = valUrl(url, { allowInsecureLan: allowLan });
      } catch (e) {
        return reject(e);
      }
      const safe2 = stripCreds(url);
      fn({
        method,
        url,
        data,
        timeout,
        anonymous: true,
        headers: { ...headers, ...(user || pass) && { Authorization: basicAuth(user, pass) } },
        onload: (r) => {
          if (r?.finalUrl) {
            try {
              const d = valUrl(r.finalUrl, { allowInsecureLan: allowLan });
              if (u0.protocol === "https:" && d.protocol !== "https:") throw 0;
            } catch {
              return fail2(L(`拦截重定向：${stripCreds(r.finalUrl)}`, "Blocked redirect"), { code: "INSECURE_REDIRECT" });
            }
          }
          if (r?.status >= 200 && r.status < 300) return resolve(r);
          const status = r?.status ?? 0, tip = str(r?.responseText).trim().slice(0, 200);
          fail2(tip ? `HTTP ${status}: ${tip}` : `HTTP ${status}`, { status, url: safe2 });
        },
        onerror: () => fail2(L(`网络错误（${safe2}）`, `Network (${safe2})`), { code: "NETWORK_ERROR" }),
        ontimeout: () => fail2(L("超时", "Timeout"), { code: "TIMEOUT" }),
        onabort: () => fail2(L("中止", "Aborted"), { code: "ABORTED" })
      });
    });
  }
  var dav = (cfg, deps) => (method, url, extra) => req({ method, url, user: cfg.username, pass: cfg.password, ...lanOpt(cfg), ...extra }, deps);
  var needUrl = (cfg) => {
    const u = fullUrl(cfg?.base, lanOpt(cfg));
    if (!u) throw errWith(L("请填 WebDAV 地址", "Enter URL"), { code: "MISSING_BASE" });
    return u;
  };
  var saveHash = (cfg, rules, deps) => {
    const h = hashRules(rules), cur = loadWebdavConfig(deps);
    if (cur.base === cfg.base) saveWebdavConfig({ ...cur, lastSyncedHash: h }, deps);
    return h;
  };
  async function ensureRemoteDirectories(fileUrl, user, pass, opts = {}, deps = {}) {
    const dirs = WEBDAV_FIXED_SUBPATH.split("/").filter(Boolean).slice(0, -1);
    if (!dirs.length) return;
    const u = valUrl(fileUrl, opts), segs = u.pathname.split("/").filter(Boolean).slice(0, -1);
    let acc = segs.length > dirs.length ? "/" + segs.slice(0, segs.length - dirs.length).join("/") : "";
    for (const seg of dirs) {
      acc += "/" + encodeURIComponent(seg);
      try {
        await req({ method: "MKCOL", url: `${u.origin}${acc}/`, user, pass, ...lanOpt(opts) }, deps);
      } catch (e) {
        if (e?.status === 401 || e?.status === 403 || e?.code === "INSECURE_REDIRECT") throw e;
      }
    }
  }
  async function testWebdavConnection({ cfg }, deps = {}) {
    const url = needUrl(cfg), send = dav(cfg, deps), u = new URL(cfg.base.trim());
    try {
      return { ok: true, status: (await send("PROPFIND", `${u.origin}${u.pathname.replace(/\/+$/, "")}/`, { headers: { Depth: "0" } })).status };
    } catch (e) {
      if (e?.status !== 405) throw e;
      try {
        return { ok: true, status: (await send("GET", url)).status };
      } catch (ge) {
        if (ge?.status === 404) return { ok: true, status: 404 };
        throw ge;
      }
    }
  }
  function hashRules(rules) {
    const s = sanitize(rules).map(dedupKey).sort().join("\n");
    let h1 = 2166136261, h2 = 16777619;
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ c + i & 255, 2246822507) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }
  function diffRuleSets(local, remote) {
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
  async function backupRulesToWebdav({ cfg, localRules, silent = false, force = false }, deps = {}) {
    const clean = sanitize(localRules);
    if (!clean.length && !force) return { status: "skipped-empty", hash: hashRules(clean) };
    const url = needUrl(cfg), send = dav(cfg, deps);
    if (!force) {
      let res = null;
      try {
        res = await send("GET", url);
      } catch (e) {
        if (e?.status !== 404) throw e;
      }
      const diff = res && cloudDiff(clean, res.responseText);
      if (diff && (!cfg.lastSyncedHash || diff.remoteHash !== cfg.lastSyncedHash) && diff.remoteOnly.length) return { status: "conflict", ...diff, silent };
    }
    await ensureRemoteDirectories(url, cfg.username, cfg.password, lanOpt(cfg), deps);
    await send("PUT", url, { data: JSON.stringify(clean), headers: { "Content-Type": "application/json" } });
    return { status: "uploaded", hash: saveHash(cfg, clean, deps) };
  }
  async function restoreRulesFromWebdav({ cfg }, deps = {}) {
    const parsed = parseArr((await dav(cfg, deps)("GET", needUrl(cfg))).responseText);
    if (!parsed) throw new Error(L("云端文件格式错误", "Invalid cloud file"));
    const rules = sanitize(parsed);
    return { rules, hash: saveHash(cfg, rules, deps) };
  }
  async function checkCloudRulesUpdate({ cfg, localRules, dismissedHash = "" }, deps = {}) {
    const url = fullUrl(cfg.base, lanOpt(cfg));
    if (!url) return { hasUpdate: false };
    const diff = cloudDiff(localRules, (await dav(cfg, deps)("GET", url)).responseText);
    if (!diff) return { hasUpdate: false };
    return !diff.remoteOnly.length || dismissedHash && diff.remoteHash === dismissedHash ? { hasUpdate: false, remoteHash: diff.remoteHash } : { hasUpdate: true, ...diff };
  }

  // src/modules/xblock/index.js
  var { FILTER_ENABLED: K_EN, FILTER_RULES: K_RULES, FILTER_STATS: K_STATS } = STORAGE_KEYS;
  var { loadWebdavConfig: getDav, saveWebdavConfig: setDav } = webdav_exports;
  var MOD_ID = "block";
  var HIDE_CLS = "xtb-hide-filter";
  var QB_CLS = "xtb-qb-btn";
  var BN_UPD = "block-cloud-update";
  var BN_CNF = "block-cloud-conflict";
  var MAX_IDS = 3e3;
  var SCAN_MS = 80;
  var SCAN_MAX_MS = 200;
  var AUTO_BAK_MS = 6e4;
  var TYPES = [["text", "关键词", "Keyword"], ["regex", "正则", "Regex"], ["user", "用户", "User"]];
  var doc = () => typeof document !== "undefined" ? document : null;
  var qAll2 = (s, r = doc()) => r?.querySelectorAll ? [...r.querySelectorAll(s)] : [];
  var getMain = () => doc()?.querySelector('main, main[role="main"]') || null;
  var isQbNode = (n) => Boolean(n?.nodeType === 1 && (n.classList?.contains(QB_CLS) || n.closest?.(`.${QB_CLS}`)));
  var isOwnQbMut = (m) => isQbNode(m.target) || [...m.addedNodes || [], ...m.removedNodes || []].every(isQbNode);
  var posNum = (v, int) => (int ? Number.isInteger(v) : Number.isFinite(v)) && v >= 0 ? v : 0;
  var fmtErr = (c) => c === "empty" || c === "empty-regex" ? L("规则不能为空", "Empty rule") : c === "too-long" ? L("最多 200 字", "Max 200 chars") : L(`正则有误：${c}`, `Bad regex: ${c}`);
  function tweetIdOf(art) {
    const s = 'a[href*="/status/"]', own = (n) => n?.closest?.("article") === art && !inQuote(n, art);
    const idOf = (a) => own(a) && (a.getAttribute("href") || "").match(/\/status\/(\d+)/)?.[1];
    for (const a of [...qAll2("time", art).map((t) => own(t) && t.closest?.(s)), ...qAll2(s, art)]) {
      const id = idOf(a);
      if (id) return id;
    }
    return null;
  }
  function createXBlockModule() {
    let on = storage.get(K_EN) === "1", rules = [], ver = 0, comp = compileRules([]), filter = "all";
    let pane = null, ownNodes = [], cntEl = null, ulEl = null, empEl = null, seg = null, davBtns = [];
    let host = null, started = false, bound = false, obsMain = null, obs = null;
    let stTimer = null, offScan = null, offMax = null, offBak = null;
    let davBusy = false, dimHash = "", warnEph = false, cache = /* @__PURE__ */ new WeakMap();
    const rtScope = createScope(), actScope = createScope(), seenEls = /* @__PURE__ */ new WeakSet();
    const rawSt = storage.getJson(K_STATS, null) || {};
    let hidden = posNum(rawSt.total, true), lastCheck = posNum(rawSt.lastCloudCheck, false);
    const seenIds = new Set(rawSt.countedIds?.filter?.((s) => typeof s === "string" && s).slice(-MAX_IDS));
    const curDoc = () => pane?.ownerDocument || doc();
    const h = (t, p, ...c) => el(t, typeof p === "string" ? { $doc: curDoc(), class: p } : { $doc: curDoc(), ...p }, ...c);
    const addTo = (p, ...ns) => ns.forEach((n) => p.appendChild(n));
    const toast = (m, t = "info") => host?.showToast?.(m, t);
    const clrBn = (id) => host?.clearBanner?.(MOD_ID, id);
    const clrAllBn = () => {
      clrBn(BN_UPD);
      clrBn(BN_CNF);
    };
    const showBn = (id, tone, text, primaryLabel, ghostLabel, onPrimary, onGhost) => host?.showBanner?.(MOD_ID, { id, tone, text, primaryLabel, ghostLabel, onPrimary, onGhost });
    const setDavDis = (d) => davBtns.forEach((b) => {
      b.disabled = Boolean(d);
    });
    const saveSt = () => storage.setJson(K_STATS, { total: hidden, countedIds: [...seenIds].slice(-MAX_IDS), lastCloudCheck: lastCheck });
    const schedSt = () => stTimer ||= setTimeout(() => {
      stTimer = null;
      saveSt();
    }, 1e3);
    const flushSt = () => {
      if (stTimer) {
        clearTimeout(stTimer);
        stTimer = null;
        saveSt();
      }
    };
    const setRules = (next) => {
      rules = next;
      ver += 1;
      comp = compileRules(next);
    };
    const sync = () => setRules(loadStoredRules(storage));
    const mutate = (patch) => {
      const r = applyRulePatch(loadStoredRules(storage), patch);
      storage.setJson(K_RULES, r.rules);
      setRules(r.rules);
      return r;
    };
    const unhide = () => qAll2(`.${HIDE_CLS}`).forEach((n) => n.classList.remove(HIDE_CLS));
    const refresh = (clr = false) => {
      if (pane) render();
      if (on) {
        if (clr) unhide();
        scan();
      }
    };
    const updCount = () => {
      if (cntEl) cntEl.textContent = L(`共 ${rules.length} 条 · 已屏蔽 ${hidden}`, `${rules.length} rules · ${hidden} hidden`);
    };
    function countOnce(art) {
      const id = tweetIdOf(art), key = id || art, set = id ? seenIds : seenEls;
      if (set.has(key)) return;
      set.add(key);
      if (id) while (seenIds.size > MAX_IDS) seenIds.delete(seenIds.values().next().value);
      hidden += 1;
      schedSt();
      updCount();
    }
    function addRule(type, rawVal, syncFilter, okMsg) {
      const v = normRule({ type, value: rawVal });
      if (!v.ok) return toast(fmtErr(v.error), "err"), false;
      if (v.type === "name" && isShortDisplayName(v.value) && !confirm(L(`「${v.value}」仅 1 字，添加？`, `Add 1-char "${v.value}"?`))) return false;
      const rule = { type: v.type, value: v.value }, { added } = mutate({ add: [rule] });
      if (added) {
        const dt2 = getRuleDisplayType(rule);
        if (syncFilter && filter !== "all" && filter !== dt2) {
          filter = dt2;
          seg?.setValue(dt2);
        }
        if (pane) render();
        schedBak();
      }
      scan();
      toast(added ? okMsg ? okMsg(v.value) : L("已添加", "Added") : L(`「${v.value}」已存在`, `"${v.value}" exists`), added ? "ok" : "info");
      return true;
    }
    function schedBak() {
      offBak?.();
      offBak = null;
      const cfg = getDav();
      if (!cfg.autoBackup || !cfg.base) return;
      offBak = actScope.timer(() => {
        offBak = null;
        sync();
        const c = getDav();
        if (on && c.autoBackup && c.base && rules.length) runBackup({ silent: true });
      }, AUTO_BAK_MS);
    }
    async function runDav(task, opts = {}) {
      const { silent = false, fail: fail2 = "", prepare } = opts;
      if (davBusy) return !silent && toast(L("同步中…", "Syncing..."));
      const cfg = getDav();
      if (!cfg.base) return !silent && toast(L("请填 WebDAV 地址", "Enter URL"), "err");
      if (prepare && prepare(cfg) === false) return;
      let retry = false;
      davBusy = true;
      setDavDis(true);
      try {
        await task(cfg);
      } catch (err) {
        if (err?.code === "INSECURE_LAN" && !silent && confirm(L("允许局域网 HTTP？", "Allow LAN HTTP?"))) {
          setDav({ ...cfg, allowInsecureLan: true });
          retry = true;
        } else toast(silent ? L("自动备份失败", "Auto-sync failed") : fail2 + (err?.message || String(err)), "err");
      } finally {
        davBusy = false;
        setDavDis(false);
      }
      if (retry) return runDav(task, opts);
    }
    const newMsg = (n) => L(`云端有 ${n} 条新规则`, `Cloud has ${n} new`);
    const mergeCloud = (id, remoteRules, hash, base, msg) => {
      clrBn(id);
      const m = mutate({ add: remoteRules });
      if (hash) {
        const cur = getDav();
        if (cur.base === base) setDav({ ...cur, lastSyncedHash: hash });
      }
      refresh();
      toast(msg(m.added), hash ? "ok" : "info");
    };
    function runBackup({ silent = false, force = false } = {}) {
      return runDav(async (cfg) => {
        const res = await backupRulesToWebdav({ cfg, localRules: rules, silent, force });
        if (res.status === "skipped-empty") return;
        if (res.status === "conflict") {
          const msg = newMsg(res.remoteOnly.length), forceUp = () => runBackup({ force: true });
          if (host?.showBanner) {
            const b = showBn(
              BN_CNF,
              "warn",
              msg,
              L("合并后上传", "Merge & Upload"),
              L("覆盖云端", "Overwrite"),
              () => {
                mergeCloud(BN_CNF, res.remoteRules, "", "", (a) => L(`合并 ${a} 条，上传中…`, `Merged ${a}...`));
                forceUp();
              },
              () => {
                clrBn(BN_CNF);
                forceUp();
              }
            );
            if (!silent) {
              b?.scrollIntoView?.({ block: "nearest" });
              toast(msg + L("，请顶部确认", "; confirm at top"), "warn");
            }
          } else if (!silent) toast(msg, "warn");
          return;
        }
        clrBn(BN_CNF);
        toast(silent ? L("已自动备份", "Auto-synced") : L("已备份", "Backed up"), "ok");
      }, {
        silent,
        fail: L("备份失败：", "Failed: "),
        // 备份前同步磁盘规则，防止旧闭包击穿跨 Tab lastSyncedHash
        prepare: () => (sync(), Boolean(rules.length || force || !silent && confirm(L("本地为空，覆盖云端？", "Overwrite cloud with empty?")) && (force = true)))
      });
    }
    function checkCloud() {
      const cfg = getDav();
      if (!on || !cfg.base || Date.now() - lastCheck < CLOUD_CHECK_INTERVAL) return;
      const mark = () => {
        lastCheck = Date.now();
        schedSt();
      };
      checkCloudRulesUpdate({ cfg, localRules: rules, dismissedHash: dimHash }).then((res) => {
        mark();
        if (!on || !res.hasUpdate) return;
        showBn(
          BN_UPD,
          "info",
          newMsg(res.remoteOnly.length),
          L("合并到本地", "Merge"),
          L("忽略", "Ignore"),
          () => mergeCloud(BN_UPD, res.remoteRules, res.remoteHash, cfg.base, (a) => L(`已合并 ${a} 条`, `Merged ${a}`)),
          () => {
            dimHash = res.remoteHash || "";
            clrBn(BN_UPD);
          }
        );
      }).catch(mark);
    }
    function attachQb(art, dn) {
      if (!dn?.host || dn.host.querySelector(`.${QB_CLS}`)) return;
      const d = dn.host.ownerDocument || doc(), label = L("屏蔽此用户", "Filter user");
      const stop = (e) => (e.preventDefault(), e.stopPropagation());
      dn.host.appendChild(el("button", {
        $doc: d,
        type: "button",
        class: QB_CLS,
        title: label,
        "aria-label": label,
        onPointerdown: stop,
        onMousedown: stop,
        onClick: (e) => {
          stop(e);
          const name = extractDisplayName(art)?.name?.trim() || "";
          if (!name) return toast(L("未提取到用户名", "No name"), "err");
          addRule("name", name, false, (v) => L(`已屏蔽「${v}」`, `Filtered "${v}"`));
        }
      }, createSvgEl("quickBlock", d)));
    }
    function scan() {
      if (!on || !doc()) return;
      for (const n of qAll2(`.${HIDE_CLS}`)) if (!n.matches?.("article") && !n.querySelector?.("article")) n.classList.remove(HIDE_CLS);
      for (const art of qAll2("article:not(article article)", getMain() || doc())) {
        const box2 = resolveTweetContainer(art);
        if (!box2) continue;
        const dn = extractDisplayName(art);
        if (dn) attachQb(art, dn);
        if (!rules.length) {
          box2.classList.remove(HIDE_CLS);
          cache.set(art, { ver, sig: "" });
          continue;
        }
        const { nameText, contentText } = collectTweetTexts(art), sig = nameText + "\0" + contentText, hit = cache.get(art);
        if (hit?.ver === ver && hit.sig === sig) continue;
        const hide2 = matchTweet(comp, nameText, contentText);
        cache.set(art, { ver, sig });
        if (hide2) {
          if (!box2.classList.contains(HIDE_CLS)) {
            box2.classList.add(HIDE_CLS);
            countOnce(art);
          }
        } else box2.classList.remove(HIDE_CLS);
      }
    }
    function schedScan() {
      if (!on) return;
      offScan?.();
      const run = () => {
        offScan?.();
        offMax?.();
        offScan = offMax = null;
        scan();
      };
      offScan = actScope.timer(run, SCAN_MS);
      offMax ||= actScope.timer(run, SCAN_MAX_MS);
    }
    function ensureObs(rescan = false) {
      if (!on || !doc()) return;
      const t = getMain() || doc().body;
      if (!t) return;
      if (!obs && typeof MutationObserver === "function") obs = new MutationObserver((ms) => {
        if (on && ms.some((m) => !isOwnQbMut(m))) schedScan();
      });
      if (!obs) return scan();
      if (obsMain === t && t.isConnected) {
        if (rescan) schedScan();
        return;
      }
      obs.disconnect();
      obs.observe(t, { childList: true, subtree: true });
      obsMain = t;
      scan();
    }
    function deactivate() {
      actScope.dispose();
      offScan = offMax = offBak = null;
      if (obs) try {
        obs.disconnect();
      } catch {
      }
      obsMain = null;
      flushSt();
      qAll2(`.${QB_CLS}`).forEach((b) => b.remove());
      clrAllBn();
      unhide();
      cache = /* @__PURE__ */ new WeakMap();
    }
    function render() {
      if (!ulEl || !empEl) return;
      const lbl = { regex: L("正则", "Regex"), user: L("用户", "User"), text: L("词", "Word") };
      updCount();
      const list = filter === "all" ? rules : rules.filter((r) => getRuleDisplayType(r) === filter);
      ulEl.textContent = "";
      ulEl.hidden = !list.length;
      empEl.hidden = Boolean(list.length);
      if (!list.length) {
        empEl.textContent = rules.length ? L("当前分类暂无规则", "No rules here") : L("暂无屏蔽规则，在上方添加或导入规则", "No rules yet");
        return;
      }
      for (const r of list) {
        const dt2 = getRuleDisplayType(r);
        ulEl.appendChild(h(
          "li",
          "xtb-rule",
          h("span", { class: "xtb-rule__type", "data-type": dt2, text: lbl[dt2] || lbl.text }),
          h("span", { class: "xtb-rule__text", text: r.value, title: r.value }),
          h("button", {
            type: "button",
            class: "xtb-iconbtn xtb-rule__del",
            "aria-label": L(`删除 ${r.value}`, `Remove ${r.value}`),
            onClick: () => {
              mutate({ remove: [r] });
              refresh(true);
              schedBak();
            }
          }, createSvgEl("close", curDoc()))
        ));
      }
    }
    function importText(text) {
      const items = parseImportText(text, { user: "name", regex: "regex" }[filter] || "content");
      if (!items.length) return toast(L("无有效规则", "No valid rules"), "err"), false;
      const { added, skippedDup: d, skippedInvalid: inv } = mutate({ add: items });
      if (on) scan();
      if (added) schedBak();
      const p = [L(`新增 ${added}`, `Added ${added}`), d && L(`重复 ${d}`, `${d} dup`), inv && L(`无效 ${inv}`, `${inv} invalid`)].filter(Boolean);
      toast(p.join(L("，", ", ")), added ? "ok" : inv ? "err" : "info");
      return added > 0 || d > 0;
    }
    function buildPane2(body) {
      ownNodes.forEach((n) => n.parentNode === body && body.removeChild(n));
      ownNodes = [];
      pane = body;
      const btn = (v, text, onClick, ex) => h("button", { type: "button", class: `xtb-btn xtb-btn--${v}`, text, onClick, ...ex });
      const smBtn = (v, text, onClick, ex) => btn(`${v} xtb-btn--sm`, text, onClick, ex);
      const subActs = (...c) => h("div", { class: "xtb-actions", style: { borderTop: "0", paddingTop: "12px" } }, ...c);
      const track = (n) => (ownNodes.push(n), n);
      const mkSec = (title) => {
        const s = track(buildSection(body, title));
        s.hidden = true;
        return s;
      };
      const setFold = (trig, sec, open, f) => {
        sec.hidden = !open;
        trig.setAttribute("aria-expanded", String(open));
        if (open) f?.focus();
      };
      const rulesSec = track(buildSection(body));
      const ph = { text: L("屏蔽关键词", "Keyword"), regex: L("正则，如 广告|推广", "Regex"), user: L("用户名或 @handle", "User") };
      const sel = h(
        "select",
        { class: "xtb-select", "aria-label": L("类型", "Type"), onChange: () => {
          inp.placeholder = ph[sel.value] || ph.text;
        } },
        TYPES.map(([v, z, e]) => h("option", { value: v, text: L(z, e) }))
      );
      const onAdd = () => {
        if (inp.value.trim() && addRule(sel.value, inp.value, true)) inp.value = "";
      };
      const inp = h("input", {
        class: "xtb-input",
        type: "text",
        autocomplete: "off",
        spellcheck: "false",
        placeholder: ph.text,
        "aria-label": L("规则", "Rule"),
        onKeydown: (e) => {
          if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            onAdd();
          }
        }
      });
      const meta = h("div", "xtb-rules__meta");
      seg = buildSegmented(meta, {
        ariaLabel: L("筛选", "Filter"),
        value: filter,
        doc: curDoc(),
        options: [["all", "全部", "All"], ...TYPES].map(([value, z, e]) => ({ value, label: L(z, e) })),
        onChange: (next) => {
          filter = next;
          render();
        }
      });
      cntEl = meta.appendChild(h("span", "xtb-rules__count"));
      ulEl = h("ul", "xtb-rules");
      empEl = h("div", "xtb-empty");
      addTo(rulesSec, h("div", "xtb-field", h("div", "xtb-field__group", sel, inp), btn("primary", L("添加", "Add"), onAdd)), meta, ulEl, empEl);
      const impTrig = smBtn("secondary", L("导入规则", "Import"), () => setFold(impTrig, impSec, impSec.hidden, impTa), { "aria-expanded": "false" });
      const davTrig = smBtn("secondary", L("WebDAV 同步", "WebDAV"), () => setFold(davTrig, davSec, davSec.hidden, dav2.base), { "aria-expanded": "false" });
      body.appendChild(track(h(
        "div",
        "xtb-actions",
        smBtn("ghost xtb-actions__lead", L("导出规则", "Export"), () => {
          sync();
          render();
          const t = JSON.stringify(rules);
          (globalThis.navigator?.clipboard?.writeText ? globalThis.navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(L("已复制", "Copied"), "ok")).catch(() => prompt(L("复制：", "Copy:"), t));
        }),
        impTrig,
        davTrig,
        smBtn("danger", L("清空规则", "Clear"), () => {
          if (!rules.length) return toast(L("暂无规则", "No rules"));
          if (!confirm(L("清空全部规则？", "Clear all?"))) return;
          storage.setJson(K_RULES, []);
          setRules([]);
          filter = "all";
          seg?.setValue("all");
          refresh(true);
          toast(L("已清空", "Cleared"), "ok");
        })
      )));
      const impSec = mkSec(L("批量导入", "Import"));
      const impTa = h("textarea", {
        class: "xtb-input",
        rows: "4",
        style: "width:100%;height:auto;min-height:88px;padding:8px 12px;resize:vertical;font:inherit",
        placeholder: L("每行一条关键词或 /正则/，或 JSON", "One rule/line or JSON"),
        "aria-label": L("导入", "Import")
      });
      const closeImp = () => {
        setFold(impTrig, impSec, false);
        impTa.value = "";
      };
      addTo(impSec, impTa, subActs(
        smBtn("ghost", L("取消", "Cancel"), closeImp),
        smBtn("secondary", L("确认导入", "Import"), () => {
          if (importText(impTa.value)) {
            closeImp();
            render();
          }
        })
      ));
      const davSec = mkSec(L("WebDAV 同步", "WebDAV Sync"));
      const cfg = getDav(), dav2 = {};
      const saveCfg = () => {
        const prev = getDav(), base = dav2.base.value.trim(), same = base === prev.base;
        const res = setDav({
          base,
          username: dav2.user.value.trim(),
          password: dav2.pass.value,
          autoBackup: autoRow.input.checked,
          allowInsecureLan: same && prev.allowInsecureLan,
          lastSyncedHash: same ? prev.lastSyncedHash : ""
        });
        if (res.ephemeral && !warnEph) {
          warnEph = true;
          toast(L("无 GM 存储，凭据仅本次有效", "Session only"), "warn");
        }
      };
      for (const [k, type, value, placeholder] of [
        ["base", "url", cfg.base, "https://dav.example.com/"],
        ["user", "text", cfg.username, L("用户名", "Username")],
        ["pass", "password", cfg.password, L("密码或授权码", "Password")]
      ]) dav2[k] = h("input", {
        class: "xtb-input",
        type,
        autocomplete: k === "pass" ? "new-password" : "off",
        value,
        placeholder,
        "aria-label": placeholder,
        style: { flex: "1" },
        onChange: saveCfg
      });
      addTo(davSec, h("div", "xtb-field", dav2.base), h("div", { class: "xtb-field", style: { marginTop: "8px" } }, dav2.user, dav2.pass));
      const autoRow = buildSwitchRow(davSec, {
        label: L("自动备份", "Auto-backup"),
        hint: L("编辑后 1 分钟同步", "Sync 1m after edit"),
        checked: Boolean(cfg.autoBackup),
        onChange: saveCfg
      });
      if (!gmStorage.available) davSec.appendChild(h("span", { class: "xtb-row__hint", text: L("无 GM 存储，仅本次有效。", "Session only.") }));
      davBtns = [
        ["ghost xtb-actions__lead", L("测试连接", "Test"), () => runDav(async (c) => {
          await testWebdavConnection({ cfg: c });
          toast(L("连接正常", "Connected"), "ok");
        }, { fail: L("连接失败：", "Failed: ") })],
        ["secondary", L("从云端恢复", "Restore"), () => runDav(async (c) => {
          const { rules: clean } = await restoreRulesFromWebdav({ cfg: c });
          storage.setJson(K_RULES, clean);
          setRules(clean);
          refresh(true);
          clrAllBn();
          toast(L("已恢复", "Restored"), "ok");
        }, { fail: L("恢复失败：", "Failed: "), prepare: () => confirm(L("用云端覆盖本地？", "Overwrite local?")) })],
        ["secondary", L("备份到云端", "Backup"), () => runBackup()]
      ].map(([v, txt, fn]) => smBtn(v, txt, () => {
        saveCfg();
        fn();
      }));
      davSec.appendChild(subActs(davBtns));
      setDavDis(davBusy);
      render();
    }
    return {
      id: MOD_ID,
      get name() {
        return L("关键词屏蔽", "Keyword Filter");
      },
      get desc() {
        return L("命中关键词、正则或用户名的帖子将被自动折叠。", "Collapse posts matching your keywords, regex rules, or usernames.");
      },
      icon: "block",
      isEnabled: () => on,
      setEnabled(v) {
        on = Boolean(v);
        storage.set(K_EN, on ? "1" : "0");
        if (on) {
          if (started) {
            ensureObs();
            checkCloud();
          }
        } else deactivate();
      },
      initEarly: () => ensureHideStyles(),
      init(hApi) {
        host = hApi || null;
        ensureHideStyles();
        sync();
        if (pane) render();
        started = true;
        if (!bound) {
          bound = true;
          if (typeof window !== "undefined") rtScope.on(window, "storage", (e) => {
            if (e && (e.key === K_RULES || e.key === null)) {
              sync();
              refresh(true);
            }
          });
          rtScope.add(router.onChange(() => ensureObs(true)));
        }
        if (on) {
          ensureObs();
          checkCloud();
        }
      },
      tick: () => {
        if (started) ensureObs(false);
      },
      buildPane: buildPane2,
      destroy() {
        started = bound = false;
        rtScope.dispose();
        deactivate();
      }
    };
  }

  // src/index.js
  var VERSION = true ? "1.1.0" : "1.1.0";
  var TICK_MS = 2e3;
  var safeCall = (label, fn) => {
    try {
      fn?.();
    } catch (err) {
      console.error("[Xtoolbox]", label, err);
    }
  };
  function bootstrap() {
    if (!isTopFrame() || pageWindow.__xtoolbox) return;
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
    mods.forEach((m) => safeCall(m.id, () => m.initEarly?.()));
    whenBody(() => {
      promoteStylesToHead();
      ensureHideStyles();
      shell.mount();
      mods.forEach((m) => safeCall(m.id, () => m.init?.(shell.host)));
      shell.syncNavActive();
      let tickTimer = null;
      const runTicks = () => {
        if (document.hidden) return;
        safeCall("shell.tick", () => shell.tick?.());
        mods.forEach((m) => safeCall(m.id, () => m.tick?.()));
      };
      const startTicker = () => {
        if (!document.hidden && tickTimer === null) tickTimer = setInterval(runTicks, TICK_MS);
      };
      const stopTicker = () => {
        if (tickTimer !== null) {
          clearInterval(tickTimer);
          tickTimer = null;
        }
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopTicker();
        else {
          runTicks();
          startTicker();
        }
      });
      startTicker();
    });
  }
  bootstrap();
})();
