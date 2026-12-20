import XTB_CSS from './tokens.css.js';
import {
  STORAGE_KEYS, createSvgEl, createBrandMark, injectStyle, isMediaModalPath,
  storage as defStore, isZh, setLang, syncLangCache, L, el, createScope, buildSwitch, buildSegmented
} from '../core/shared.js';
import { router as defRouter } from '../core/router.js';

const RGB_RE = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const PROF = 'a[data-testid="AppTabBar_Profile_Link"]';
const TONES = { ok: ' xtb-toast--ok', warn: ' xtb-toast--warn', err: ' xtb-toast--err' };
const UI_KEY = STORAGE_KEYS.UI_STATE;
const rm = (n) => n?.parentNode?.removeChild(n);
const sa = (n, k, v) => (v == null ? n?.removeAttribute(k) : n?.setAttribute(k, String(v)));
const safe = (fn) => { try { return fn(); } catch {} };
const isSpace = (k) => k === ' ' || k === 'Spacebar';
const EXP = 'aria-expanded';

export function detectThemeFromRgb(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === 'transparent') return null;
  let r, g, b;
  const m = RGB_RE.exec(s);
  if (m) {
    [r, g, b] = [+m[1], +m[2], +m[3]];
    if (!Number.isFinite(r + g + b)) return null;
    if (m[4]) {
      const a = parseFloat(m[4]) / (m[4].endsWith('%') ? 100 : 1);
      if (!Number.isFinite(a) || a <= 0) return null;
    }
  } else {
    const hx = HEX_RE.exec(s)?.[1];
    if (!hx) return null;
    const n = parseInt(hx.length === 3 ? hx.replace(/./g, '$&$&') : hx, 16);
    [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  }
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma >= 180 ? 'light' : b - r >= 10 && g > r && luma > 10 && luma < 120 ? 'dim' : 'dark';
}

export function isEditableTarget(t) {
  let cur = t?.nodeType === 3 ? t.parentElement : t;
  if (!cur || typeof cur !== 'object') return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/i.test(cur.tagName || '')) return true;
  for (; cur; cur = cur.parentElement) {
    if (cur.isContentEditable === true) return true;
    const a = cur.getAttribute?.('contenteditable');
    if (a != null) {
      const v = String(a).trim().toLowerCase();
      if (v === 'false') return false;
      if (!v || v === 'true' || v === 'plaintext-only') return true;
    }
  }
  return false;
}

export function createShell(mods = [], deps = {}) {
  const list = (Array.isArray(mods) ? mods : []).filter(Boolean);
  const { doc = globalThis.document || null, win = globalThis.window || null, storage: store = defStore, router = defRouter } = deps;
  const scope = createScope();
  const h = (t, p, ...c) => el(t, typeof p === 'string' ? { $doc: doc, class: p } : { $doc: doc, ...p }, ...c);
  const btn = (p, ...c) => h('button', { type: 'button', ...p }, ...c);
  const mark = () => createBrandMark(false, doc);
  const svg = (k, c = '') => createSvgEl(k, c, doc);

  let mounted = false, dead = false, isOpen = false, curTab = null;
  let navEl = null, fabEl = null, fabMark = null, topBtn = null;
  let overlay = null, headMark = null, closeBtn = null, langSeg = null, toasts = null, scrollRaf = null;
  const entries = [], byId = new Map(), pending = new Map();

  const isOn = (m) => Boolean(safe(() => m.isEnabled?.()));
  const getCs = (n) => (n && win?.getComputedStyle ? safe(() => win.getComputedStyle(n)) : null);
  const narrow = (n, max) => Boolean(safe(() => { const w = n.getBoundingClientRect?.()?.width; return w > 0 && w < max; }));
  const mountBody = (n) => { if (n && doc?.body && n.parentNode !== doc.body) doc.body.appendChild(n); };
  const raf = (fn) => {
    if (!win?.requestAnimationFrame) return scope.timer(() => !dead && fn(), 0);
    let done = false, off = () => {};
    const id = win.requestAnimationFrame(() => { done = true; off(); if (!dead) fn(); });
    if (!done) off = scope.add(() => !done && safe(() => win.cancelAnimationFrame?.(id)));
    return off;
  };

  function syncTheme() {
    const root = doc?.documentElement;
    if (!root) return 'dark';
    const cs = (v) => /^(light|dark)$/i.exec(String(v || '').trim())?.[0].toLowerCase();
    const theme = detectThemeFromRgb(getCs(doc.body)?.backgroundColor)
      || detectThemeFromRgb(getCs(root)?.backgroundColor)
      || cs(root.style?.colorScheme) || cs(getCs(root)?.colorScheme) || 'dark';
    root.dataset ? (root.dataset.xtbTheme !== theme && (root.dataset.xtbTheme = theme)) : sa(root, 'data-xtb-theme', theme);
    return theme;
  }

  const findNav = () => {
    const direct = doc?.querySelector('header[role="banner"] nav[role="navigation"]')
      || doc?.querySelector(PROF)?.closest('nav');
    if (direct) return direct;
    // 兼容 X 新版无 header[role="banner"] / 无 role="navigation" 的左侧栏 <nav>
    for (const nav of doc?.querySelectorAll?.('nav') || []) {
      if (nav.closest?.('main,header,aside,[role="dialog"]')) continue;
      if (nav.querySelector?.('a[href="/home"],a[href="/explore"],a[href="/notifications"]')) return nav;
    }
    return null;
  };

  function isCompact(nav) {
    if (!nav) return false;
    if (narrow(nav, 120)) return true;
    const prof = nav.querySelector(PROF);
    const sib = (prof && prof !== navEl ? prof : null) || [...nav.querySelectorAll('a')].find((a) => a !== navEl);
    if (!sib) return false;
    if (!(sib.textContent || '').trim()) return true;
    const spans = [...sib.querySelectorAll('span')].filter((n) => (n.textContent || '').trim());
    const hidden = (n) => {
      if (safe(() => n.getClientRects?.().length === 0)) return true;
      for (let c = n; c; c = c === sib ? null : c.parentElement) {
        const s = getCs(c);
        if (s?.display === 'none' || s?.visibility === 'hidden') return true;
      }
      return false;
    };
    return (spans.length > 0 && spans.every(hidden)) || narrow(sib, 100);
  }

  const syncCompact = () => {
    const nav = !dead && (navEl?.isConnected ?? Boolean(navEl?.parentNode)) ? (navEl.parentNode || findNav()) : null;
    if (nav) navEl.classList.toggle('xtb-nav--compact', isCompact(nav));
  };

  function syncNavActive() {
    let any = false;
    for (const e of entries) {
      const on = isOn(e.mod);
      if (on) any = true;
      sa(e.navItem, 'data-enabled', on);
      sa(e.pane, 'data-enabled', on);
      e.sw.setChecked(on);
    }
    sa(navEl, 'data-active', any);
    headMark?.classList.toggle('xtb-mark--on', any);
    fabMark?.classList.toggle('xtb-mark--on', any);
    return any;
  }

  function selectTab(tabId, persist = true) {
    if (!byId.has(tabId)) return;
    curTab = tabId;
    for (const { mod, navItem, pane } of entries) {
      const sel = mod.id === curTab;
      sa(navItem, 'aria-selected', sel);
      pane.hidden = !sel;
      sa(pane, 'hidden', sel ? null : '');
    }
    if (persist) {
      const prev = store.getJson(UI_KEY, null);
      store.setJson(UI_KEY, { ...(prev && !Array.isArray(prev) ? prev : {}), activeTab: tabId });
    }
  }

  const toggle = () => (isOpen ? closeModal() : openModal());

  function ensureEntry() {
    if (!doc || dead) return;
    const nav = findNav(), root = doc.documentElement;
    if (nav) {
      rm(fabEl);
      sa(root, 'data-xtb-fab', null);
      if (!navEl) {
        const act = (e) => { e.preventDefault(); toggle(); };
        navEl = h('a', {
          class: 'xtb-nav', role: 'button', href: '#', 'data-active': 'false', 'aria-haspopup': 'dialog',
          'aria-label': 'Xtoolbox (Alt+X)', onClick: act, onKeydown: (e) => isSpace(e.key) && act(e)
        }, h('div', 'xtb-nav__inner', h('span', 'xtb-nav__icon', mark()), h('span', 'xtb-nav__label', 'Xtoolbox')));
      }
      let a = nav.querySelector(PROF);
      while (a?.parentNode && a.parentNode !== nav) a = a.parentNode;
      if (a?.parentNode === nav) {
        if (navEl.parentNode !== nav || a.nextSibling !== navEl) nav.insertBefore(navEl, a.nextSibling || null);
      } else if (navEl.parentNode !== nav) nav.appendChild(navEl);
      navEl.classList.toggle('xtb-nav--compact', isCompact(nav));
      return sa(navEl, EXP, isOpen);
    }
    rm(navEl);
    if (!doc.body) return;
    fabEl ||= btn({
      class: 'xtb-fab xtb-ui', 'aria-haspopup': 'dialog',
      'aria-label': L('打开 Xtoolbox (Alt+X)', 'Open Xtoolbox (Alt+X)'), onClick: toggle
    }, fabMark = mark());
    mountBody(fabEl);
    sa(fabEl, EXP, isOpen);
    sa(root, 'data-xtb-fab', '');
  }

  const syncLangSeg = () => {
    if (!langSeg) return;
    langSeg.setValue(isZh(win?.navigator, doc) ? 'zh' : 'en');
    sa(langSeg.el, 'aria-label', L('界面语言', 'Language'));
  };

  function applyLang() {
    syncLangSeg();
    sa(closeBtn, 'aria-label', L('关闭', 'Close'));
    sa(topBtn, 'aria-label', L('回到顶部', 'Back to top'));
    sa(fabEl, 'aria-label', L('打开 Xtoolbox (Alt+X)', 'Open Xtoolbox (Alt+X)'));
    for (const { mod, navItem, sw, pane, paneHead } of entries) {
      const label = mod.name || mod.id;
      const lblEl = navItem.querySelector('.xtb-sidenav__label');
      if (lblEl) lblEl.textContent = label;
      sa(sw.input, 'aria-label', L(`启用${label}`, `Enable ${label}`));
      const titleEl = paneHead.querySelector('.xtb-pane__title');
      if (titleEl) titleEl.textContent = label;
      const desc = mod.desc;
      const descEl = paneHead.querySelector('.xtb-pane__desc');
      if (desc) {
        if (descEl) descEl.textContent = desc;
        else paneHead.querySelector('.xtb-pane__titles')?.appendChild(h('p', 'xtb-pane__desc', desc));
      } else if (descEl) rm(descEl);
      safe(() => mod.buildPane?.(pane));
      safe(() => mod.onLangChange?.());
    }
  }

  function buildModal() {
    const sidenav = h('nav', { class: 'xtb-sidenav', role: 'tablist', 'aria-orientation': 'vertical' });
    const body = h('div', 'xtb-modal__body', sidenav);
    const inSw = (e) => e.target?.closest?.('.xtb-switch');

    for (const mod of list) {
      const on = isOn(mod), label = mod.name || mod.id;
      const sw = buildSwitch({
        checked: on, small: true, doc, ariaLabel: L(`启用${label}`, `Enable ${label}`),
        onChange: (v) => { try { mod.setEnabled?.(Boolean(v)); } finally { syncNavActive(); syncCompact(); raf(syncCompact); } }
      });
      const navItem = h('div', {
        class: 'xtb-sidenav__item', role: 'tab', tabindex: '0', 'data-tab': mod.id, 'aria-selected': 'false', 'data-enabled': String(on),
        onClick: (e) => !inSw(e) && selectTab(mod.id),
        onKeydown: (e) => { if (!inSw(e) && (e.key === 'Enter' || isSpace(e.key))) { e.preventDefault(); selectTab(mod.id); } }
      }, svg(mod.icon || mod.id, 'xtb-sidenav__icon'), h('span', 'xtb-sidenav__label', label), sw.el);
      sidenav.appendChild(navItem);

      const paneHead = h('div', 'xtb-pane__head', h('div', 'xtb-pane__titles',
        h('h2', 'xtb-pane__title', label), mod.desc && h('p', 'xtb-pane__desc', mod.desc)
      ));
      const pane = h('div', { class: 'xtb-pane', role: 'tabpanel', 'data-pane': mod.id, 'data-enabled': String(on), attrs: { hidden: '' } }, paneHead);
      safe(() => mod.buildPane?.(pane));
      body.appendChild(pane);
      const e = { mod, navItem, sw, pane, paneHead, banners: new Map() };
      entries.push(e); byId.set(mod.id, e);
    }

    langSeg = buildSegmented(null, {
      ariaLabel: L('界面语言', 'Language'),
      value: isZh(win?.navigator, doc) ? 'zh' : 'en',
      options: [{ label: '中文', value: 'zh' }, { label: 'EN', value: 'en' }],
      doc,
      onChange: (next) => { setLang(next, store); applyLang(); }
    });
    langSeg.el.classList.add('xtb-lang');
    closeBtn = btn({ class: 'xtb-iconbtn', 'aria-label': L('关闭', 'Close'), onClick: closeModal }, svg('close'));

    return h('div', { class: 'xtb-overlay xtb-ui', onClick: (e) => e.target === overlay && closeModal() },
      h('section', { class: 'xtb-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'xtb-title' },
        h('header', 'xtb-modal__header',
          h('div', 'xtb-brand', headMark = mark(), h('span', { class: 'xtb-brand__name', id: 'xtb-title' }, 'Xtoolbox')),
          langSeg.el,
          h('span', 'xtb-kbd', h('kbd', null, 'Alt'), h('kbd', null, 'X')),
          closeBtn
        ), body
      )
    );
  }

  function showBanner(modId, spec = {}) {
    if (dead || !modId || !spec) return null;
    const id = spec.id ? String(spec.id) : 'default', entry = byId.get(modId);
    if (!entry) {
      (pending.get(modId) || pending.set(modId, new Map()).get(modId)).set(id, { ...spec, id });
      return null;
    }
    rm(entry.banners.get(id));
    const btns = [[spec.ghostLabel, 'ghost', spec.onGhost], [spec.primaryLabel, 'secondary', spec.onPrimary]]
      .filter(([t]) => t).map(([t, v, fn]) => btn({ class: `xtb-btn xtb-btn--${v} xtb-btn--sm`, onClick: () => fn?.() }, t));
    const banner = h('div', {
      class: spec.tone === 'warn' ? 'xtb-banner xtb-banner--warn' : 'xtb-banner', role: 'status', 'data-banner-id': id
    }, h('div', 'xtb-banner__text', spec.text ?? ''), btns.length && h('div', 'xtb-banner__actions', btns));
    // 紧跟 paneHead 与已有 banner，保证位于设置分组上方
    let ref = entry.paneHead.nextSibling || null;
    while (ref?.classList?.contains('xtb-banner')) ref = ref.nextSibling || null;
    entry.pane.insertBefore(banner, ref);
    entry.banners.set(id, banner);
    return banner;
  }

  function clearBanner(modId, id) {
    if (!modId) return;
    const k = id === undefined ? null : String(id), p = pending.get(modId), b = byId.get(modId)?.banners;
    if (p) k == null ? pending.delete(modId) : p.delete(k);
    if (b) k == null ? (b.forEach(rm), b.clear()) : (rm(b.get(k)), b.delete(k));
  }

  function showToast(msg, tone = 'info') {
    if (dead || !doc?.body) return null;
    mountBody(toasts ||= h('div', { class: 'xtb-toast-host xtb-ui', 'aria-live': 'polite' }));
    const toast = h('div', `xtb-toast${TONES[tone] || ''}`, msg ?? '');
    toasts.appendChild(toast);
    raf(() => toast.classList.add('is-in'));
    scope.timer(() => { toast.classList.remove('is-in'); scope.timer(() => rm(toast), 260); }, 1800);
    return toast;
  }

  const setOpen = (v) => {
    isOpen = v;
    overlay?.classList.toggle('is-open', v);
    sa(navEl, EXP, v); sa(fabEl, EXP, v);
    entries.forEach(({ mod }) => safe(() => mod.onMenuToggle?.(v)));
  };
  const closeModal = () => isOpen && setOpen(false);
  function openModal(tabId) {
    if (dead) return;
    if (!mounted) mount();
    if (!overlay) return;
    syncTheme(); mountBody(overlay); syncNavActive(); syncLangSeg();
    byId.has(tabId) ? selectTab(tabId) : !curTab && selectTab(entries[0]?.mod.id, false);
    if (!isOpen) setOpen(true);
  }

  const updateScroll = () => {
    scrollRaf = null;
    topBtn && !dead && topBtn.classList.toggle('is-visible', (win?.scrollY ?? win?.pageYOffset ?? doc?.documentElement?.scrollTop ?? 0) > 500);
  };
  const onScroll = () => { if (!scrollRaf && !dead) scrollRaf = win?.requestAnimationFrame ? raf(updateScroll) : (updateScroll(), null); };

  function onKeyDown(e) {
    if (dead || !e) return;
    const stop = () => { e.preventDefault?.(); e.stopImmediatePropagation?.(); e.stopPropagation?.(); };
    if (e.key === 'Escape' && isOpen) return stop(), closeModal();
    if (e.altKey && !(e.ctrlKey || e.metaKey || e.shiftKey) && (/^x$/i.test(e.key || '') || e.code === 'KeyX') && !isEditableTarget(e.target)) {
      stop(); toggle();
    }
  }

  const refresh = () => { syncTheme(); ensureEntry(); mountBody(overlay); mountBody(topBtn); syncNavActive(); };

  function mount() {
    if (dead || !doc) return;
    if (mounted) return refresh();
    mounted = true;
    syncLangCache(store);
    injectStyle('xtb-ui-styles', XTB_CSS, doc);
    syncTheme();
    mountBody(overlay = buildModal());

    const tab = store.getJson(UI_KEY, null)?.activeTab;
    selectTab(byId.has(tab) ? tab : list[0]?.id, false);
    pending.forEach((m, id) => byId.has(id) && m.forEach((s) => showBanner(id, s)));
    pending.clear();

    mountBody(topBtn = btn({
      class: 'xtb-scrolltop xtb-ui', 'aria-label': L('回到顶部', 'Back to top'),
      onClick: () => { try { win?.scrollTo?.({ top: 0, behavior: 'smooth' }); } catch { win?.scrollTo?.(0, 0); } }
    }, svg('scrollTop')));
    updateScroll(); ensureEntry(); syncNavActive();

    scope.on(doc, 'keydown', onKeyDown, true);
    scope.on(win, 'scroll', onScroll, { passive: true });
    scope.add(router?.onChange?.(() => {
      if (dead || (navEl?.isConnected && isMediaModalPath(win?.location?.pathname))) return;
      syncTheme(); ensureEntry(); syncNavActive();
    }));
  }

  function destroy() {
    if (dead) return;
    if (isOpen) closeModal();
    dead = true; mounted = false; scrollRaf = null;
    scope.dispose();
    if (store !== defStore) syncLangCache(defStore);
    sa(doc?.documentElement, 'data-xtb-fab', null);
    [fabEl, navEl, topBtn, overlay, toasts].forEach(rm);
    navEl = fabEl = fabMark = topBtn = overlay = headMark = closeBtn = langSeg = toasts = null;
    entries.length = 0; byId.clear(); pending.clear();
  }

  const host = { showToast, showBanner, clearBanner, syncNavActive, openModal, closeModal };
  return { host, mount, tick: () => mounted && !dead && refresh(), openModal, closeModal, syncNavActive, destroy };
}
