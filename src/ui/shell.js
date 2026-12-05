import XTB_CSS from './tokens.css.js';
import {
  STORAGE_KEYS,
  ICONS,
  createSvgEl,
  createBrandMark,
  injectStyle,
  storage as defaultStorage,
  L,
  buildSwitch
} from '../core/shared.js';
import { router as defaultRouter } from '../core/router.js';

const STYLE_ID = 'xtb-ui-styles';
const SCROLL_TOP_THRESHOLD = 500;
const TOAST_DURATION_MS = 1800;
const TOAST_EXIT_MS = 260;
const NAV_COMPACT_MAX_WIDTH = 120;

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const RGB_RE = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseColorRgb(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === 'transparent') return null;

  const rgbMatch = RGB_RE.exec(s);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    if (rgbMatch[4] !== undefined) {
      const aStr = rgbMatch[4];
      const alpha = aStr.endsWith('%') ? parseFloat(aStr) / 100 : parseFloat(aStr);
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

export function detectThemeFromRgb(rgbStr) {
  const rgb = parseColorRgb(rgbStr);
  if (!rgb) return null;

  const [r, g, b] = rgb;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luma >= 180) return 'light';
  if (b - r >= 10 && g > r && luma > 10 && luma < 120) return 'dim';
  return 'dark';
}

export function isEditableTarget(el) {
  if (!el || typeof el !== 'object') return false;

  let cur = el.nodeType === 3 ? el.parentElement : el;
  if (!cur || typeof cur !== 'object') return false;

  const tag = typeof cur.tagName === 'string' ? cur.tagName.toUpperCase() : '';
  if (EDITABLE_TAGS.has(tag)) return true;
  if (cur.isContentEditable === true) return true;

  while (cur && typeof cur === 'object') {
    if (cur.isContentEditable === true) return true;
    const attr = typeof cur.getAttribute === 'function' ? cur.getAttribute('contenteditable') : null;
    if (attr !== null && attr !== undefined) {
      const val = String(attr).trim().toLowerCase();
      if (val === 'false') return false;
      if (val === '' || val === 'true' || val === 'plaintext-only') return true;
    }
    cur = cur.parentElement || null;
  }

  return false;
}

function getComputedBg(win, el) {
  if (!el || typeof win?.getComputedStyle !== 'function') return '';
  try {
    return win.getComputedStyle(el)?.backgroundColor || '';
  } catch {
    return '';
  }
}

function detectThemeFromColorScheme(doc, win) {
  const inline = String(doc?.documentElement?.style?.colorScheme || '').trim().toLowerCase();
  if (inline === 'light') return 'light';
  if (inline === 'dark') return 'dark';
  if (typeof win?.getComputedStyle === 'function' && doc?.documentElement) {
    try {
      const cs = String(win.getComputedStyle(doc.documentElement)?.colorScheme || '').trim().toLowerCase();
      if (cs === 'light') return 'light';
      if (cs === 'dark') return 'dark';
    } catch {}
  }
  return null;
}

function isSpanHidden(sp, stopAt, win) {
  if (typeof sp.getClientRects === 'function') {
    try {
      if (sp.getClientRects().length === 0) return true;
    } catch {}
  }
  if (typeof win?.getComputedStyle === 'function') {
    let cur = sp;
    while (cur) {
      try {
        const cs = win.getComputedStyle(cur);
        if (cs?.display === 'none' || cs?.visibility === 'hidden') return true;
      } catch {}
      if (cur === stopAt) break;
      cur = cur.parentElement || null;
    }
  }
  return false;
}

function findPrimaryNav(doc) {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  const bannerNav = doc.querySelector('header[role="banner"] nav[role="navigation"]');
  if (bannerNav) return bannerNav;
  const profileLink = doc.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
  if (profileLink && typeof profileLink.closest === 'function') {
    return profileLink.closest('nav[role="navigation"]');
  }
  return null;
}

function detectNavCompact(nav, navEl, win) {
  if (!nav) return false;

  if (typeof nav.getBoundingClientRect === 'function') {
    try {
      const rect = nav.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.width < NAV_COMPACT_MAX_WIDTH) {
        return true;
      }
    } catch {}
  }

  let sibling = null;
  if (typeof nav.querySelector === 'function') {
    const profile = nav.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (profile && profile !== navEl) {
      sibling = profile;
    } else {
      const links = typeof nav.querySelectorAll === 'function' ? nav.querySelectorAll('a') : [];
      for (const link of links) {
        if (link !== navEl) {
          sibling = link;
          break;
        }
      }
    }
  }

  if (!sibling) return false;

  const text = (sibling.textContent || '').trim();
  if (!text) return true;

  if (typeof sibling.querySelectorAll === 'function') {
    const spans = Array.from(sibling.querySelectorAll('span')).filter(
      (sp) => (sp.textContent || '').trim().length > 0
    );
    if (spans.length > 0) {
      const anyVisible = spans.some((sp) => !isSpanHidden(sp, sibling, win));
      if (!anyVisible) return true;
    }
  }

  if (typeof sibling.getBoundingClientRect === 'function') {
    try {
      const rect = sibling.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.width < 100) return true;
    } catch {}
  }

  return false;
}

export function createShell(mods = [], opts = {}) {
  const modList = Array.isArray(mods) ? mods.filter(Boolean) : [];
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const store = opts.storage || defaultStorage;
  const routeBus = opts.router || defaultRouter;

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
  const entryById = new Map();
  const pendingBanners = new Map();
  const activeTimers = new Set();
  const activeRafs = new Set();

  function trackTimeout(fn, delay) {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      if (!destroyed) fn();
    }, delay);
    activeTimers.add(id);
    return id;
  }

  function trackRaf(fn) {
    if (typeof win?.requestAnimationFrame === 'function') {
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
    if (saved && typeof saved === 'object' && typeof saved.activeTab === 'string') {
      if (modList.some((m) => m.id === saved.activeTab)) {
        return saved.activeTab;
      }
    }
    return modList[0]?.id ?? null;
  }

  function persistActiveTab(tabId) {
    const prev = store.getJson(STORAGE_KEYS.UI_STATE, null);
    const base = prev && typeof prev === 'object' && !Array.isArray(prev) ? prev : {};
    store.setJson(STORAGE_KEYS.UI_STATE, { ...base, activeTab: tabId });
  }

  function syncTheme() {
    if (!doc?.documentElement) return 'dark';
    const bodyTheme = detectThemeFromRgb(getComputedBg(win, doc.body));
    const htmlTheme = bodyTheme || detectThemeFromRgb(getComputedBg(win, doc.documentElement));
    const schemeTheme = htmlTheme || detectThemeFromColorScheme(doc, win);
    const theme = schemeTheme || 'dark';

    const root = doc.documentElement;
    if (root.dataset) {
      if (root.dataset.xtbTheme !== theme) root.dataset.xtbTheme = theme;
    } else if (typeof root.setAttribute === 'function') {
      root.setAttribute('data-xtb-theme', theme);
    }
    return theme;
  }

  function syncNavCompact() {
    if (destroyed || !navEl) return;
    const connected = navEl.isConnected !== undefined ? navEl.isConnected : Boolean(navEl.parentNode);
    if (!connected) return;
    const nav = navEl.parentNode || findPrimaryNav(doc);
    if (!nav) return;
    navEl.classList.toggle('xtb-nav--compact', detectNavCompact(nav, navEl, win));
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
      const str = enabled ? 'true' : 'false';
      entry.navItem?.setAttribute('data-enabled', str);
      entry.pane?.setAttribute('data-enabled', str);
      entry.switchCtrl?.setChecked(enabled);
    }

    const activeStr = anyActive ? 'true' : 'false';
    navEl?.setAttribute('data-active', activeStr);
    headerMarkEl?.classList.toggle('xtb-mark--on', anyActive);
    fabMarkEl?.classList.toggle('xtb-mark--on', anyActive);
    return anyActive;
  }

  function selectTab(tabId, persist = true) {
    if (!entryById.has(tabId)) return;
    activeTab = tabId;
    for (const entry of modEntries) {
      const selected = entry.mod.id === activeTab;
      entry.navItem?.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (entry.pane) {
        entry.pane.hidden = !selected;
        if (selected) {
          entry.pane.removeAttribute?.('hidden');
        } else {
          entry.pane.setAttribute?.('hidden', '');
        }
      }
    }
    if (persist) persistActiveTab(tabId);
  }

  function buildNavEl() {
    const a = doc.createElement('a');
    a.className = 'xtb-nav';
    a.setAttribute('role', 'button');
    a.setAttribute('href', '#');
    a.setAttribute('data-active', 'false');
    a.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    a.setAttribute('aria-haspopup', 'dialog');
    a.setAttribute('aria-label', 'Xtoolbox (Alt+X)');

    const inner = doc.createElement('div');
    inner.className = 'xtb-nav__inner';

    const iconWrap = doc.createElement('span');
    iconWrap.className = 'xtb-nav__icon';
    const mark = createBrandMark(false, doc);
    if (mark) iconWrap.appendChild(mark);

    const label = doc.createElement('span');
    label.className = 'xtb-nav__label';
    label.textContent = 'Xtoolbox';

    inner.appendChild(iconWrap);
    inner.appendChild(label);
    a.appendChild(inner);

    a.addEventListener('click', (e) => {
      e.preventDefault?.();
      if (isOpen) closeModal();
      else openModal();
    });
    a.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault?.();
        if (isOpen) closeModal();
        else openModal();
      }
    });

    return a;
  }

  function buildFabEl() {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'xtb-fab xtb-ui';
    btn.setAttribute('aria-label', L('打开 Xtoolbox (Alt+X)', 'Open Xtoolbox (Alt+X)'));
    btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    btn.setAttribute('aria-haspopup', 'dialog');

    fabMarkEl = createBrandMark(false, doc);
    if (fabMarkEl) btn.appendChild(fabMarkEl);

    btn.addEventListener('click', () => {
      if (isOpen) closeModal();
      else openModal();
    });

    return btn;
  }

  function buildScrollTopEl() {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'xtb-scrolltop xtb-ui';
    btn.setAttribute('aria-label', L('回到顶部', 'Back to top'));

    const icon = createSvgEl(ICONS.scrollTop, '', doc);
    if (icon) btn.appendChild(icon);

    btn.addEventListener('click', () => {
      try {
        win?.scrollTo?.({ top: 0, behavior: 'smooth' });
      } catch {
        win?.scrollTo?.(0, 0);
      }
    });

    return btn;
  }

  function removeFab() {
    if (fabEl?.parentNode) fabEl.parentNode.removeChild(fabEl);
    doc?.documentElement?.removeAttribute?.('data-xtb-fab');
  }

  function ensureEntry() {
    if (!doc || destroyed) return;
    const nav = findPrimaryNav(doc);

    if (nav) {
      removeFab();
      if (!navEl) navEl = buildNavEl();

      const profileLink = typeof nav.querySelector === 'function'
        ? nav.querySelector('a[data-testid="AppTabBar_Profile_Link"]')
        : null;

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
      navEl.classList.toggle('xtb-nav--compact', compact);
      navEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    } else {
      if (navEl?.parentNode) navEl.parentNode.removeChild(navEl);
      if (doc.body) {
        if (!fabEl) fabEl = buildFabEl();
        if (fabEl.parentNode !== doc.body) {
          doc.body.appendChild(fabEl);
        }
        fabEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        doc.documentElement?.setAttribute?.('data-xtb-fab', '');
      }
    }
  }

  function ensureBodyNode(el) {
    if (el && doc?.body && el.parentNode !== doc.body) {
      doc.body.appendChild(el);
    }
  }

  function buildModalDom() {
    const overlay = doc.createElement('div');
    overlay.className = 'xtb-overlay xtb-ui';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });

    const modal = doc.createElement('section');
    modal.className = 'xtb-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'xtb-title');

    const header = doc.createElement('header');
    header.className = 'xtb-modal__header';

    const brand = doc.createElement('div');
    brand.className = 'xtb-brand';
    headerMarkEl = createBrandMark(false, doc);
    if (headerMarkEl) brand.appendChild(headerMarkEl);

    const brandName = doc.createElement('span');
    brandName.className = 'xtb-brand__name';
    brandName.id = 'xtb-title';
    brandName.textContent = 'Xtoolbox';
    brand.appendChild(brandName);

    const kbdWrap = doc.createElement('span');
    kbdWrap.className = 'xtb-kbd';
    const kbdAlt = doc.createElement('kbd');
    kbdAlt.textContent = 'Alt';
    const kbdX = doc.createElement('kbd');
    kbdX.textContent = 'X';
    kbdWrap.appendChild(kbdAlt);
    kbdWrap.appendChild(kbdX);

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'xtb-iconbtn';
    closeBtn.setAttribute('aria-label', L('关闭', 'Close'));
    const closeIcon = createSvgEl(ICONS.close, '', doc);
    if (closeIcon) closeBtn.appendChild(closeIcon);
    closeBtn.addEventListener('click', () => closeModal());

    header.appendChild(brand);
    header.appendChild(kbdWrap);
    header.appendChild(closeBtn);

    const body = doc.createElement('div');
    body.className = 'xtb-modal__body';

    const sidenav = doc.createElement('nav');
    sidenav.className = 'xtb-sidenav';
    sidenav.setAttribute('role', 'tablist');
    sidenav.setAttribute('aria-orientation', 'vertical');
    body.appendChild(sidenav);

    for (const mod of modList) {
      let enabled = false;
      try {
        enabled = Boolean(mod.isEnabled?.());
      } catch {
        enabled = false;
      }

      const navItem = doc.createElement('div');
      navItem.className = 'xtb-sidenav__item';
      navItem.setAttribute('role', 'tab');
      navItem.setAttribute('tabindex', '0');
      navItem.setAttribute('data-tab', mod.id);
      navItem.setAttribute('aria-selected', 'false');
      navItem.setAttribute('data-enabled', enabled ? 'true' : 'false');

      const iconEl = createSvgEl(mod.icon || mod.id, 'xtb-sidenav__icon', doc);
      if (iconEl) navItem.appendChild(iconEl);

      const labelEl = doc.createElement('span');
      labelEl.className = 'xtb-sidenav__label';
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

      navItem.addEventListener('click', (e) => {
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('.xtb-switch')) {
          return;
        }
        selectTab(mod.id);
      });

      navItem.addEventListener('keydown', (e) => {
        if (e.target && typeof e.target.closest === 'function' && e.target.closest('.xtb-switch')) {
          return;
        }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault?.();
          selectTab(mod.id);
        }
      });

      sidenav.appendChild(navItem);

      const pane = doc.createElement('div');
      pane.className = 'xtb-pane';
      pane.setAttribute('role', 'tabpanel');
      pane.setAttribute('data-pane', mod.id);
      pane.setAttribute('data-enabled', enabled ? 'true' : 'false');
      pane.hidden = true;
      pane.setAttribute('hidden', '');

      const paneHead = doc.createElement('div');
      paneHead.className = 'xtb-pane__head';

      const titles = doc.createElement('div');
      titles.className = 'xtb-pane__titles';

      const h2 = doc.createElement('h2');
      h2.className = 'xtb-pane__title';
      h2.textContent = mod.name || mod.id;
      titles.appendChild(h2);

      if (mod.desc) {
        const desc = doc.createElement('p');
        desc.className = 'xtb-pane__desc';
        desc.textContent = mod.desc;
        titles.appendChild(desc);
      }

      paneHead.appendChild(titles);
      pane.appendChild(paneHead);

      try {
        mod.buildPane?.(pane);
      } catch {}

      body.appendChild(pane);

      const entry = {
        mod,
        navItem,
        switchCtrl,
        pane,
        paneHead,
        banners: new Map()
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
    const id = spec.id ? String(spec.id) : 'default';
    const existing = entry.banners.get(id);
    if (existing?.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    entry.banners.delete(id);

    const banner = doc.createElement('div');
    banner.className = spec.tone === 'warn' ? 'xtb-banner xtb-banner--warn' : 'xtb-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('data-banner-id', id);

    const textEl = doc.createElement('div');
    textEl.className = 'xtb-banner__text';
    textEl.textContent = String(spec.text ?? '');
    banner.appendChild(textEl);

    if (spec.ghostLabel || spec.primaryLabel) {
      const actions = doc.createElement('div');
      actions.className = 'xtb-banner__actions';

      if (spec.ghostLabel) {
        const ghostBtn = doc.createElement('button');
        ghostBtn.type = 'button';
        ghostBtn.className = 'xtb-btn xtb-btn--ghost xtb-btn--sm';
        ghostBtn.textContent = String(spec.ghostLabel);
        ghostBtn.addEventListener('click', () => {
          spec.onGhost?.();
        });
        actions.appendChild(ghostBtn);
      }

      if (spec.primaryLabel) {
        const primaryBtn = doc.createElement('button');
        primaryBtn.type = 'button';
        primaryBtn.className = 'xtb-btn xtb-btn--secondary xtb-btn--sm';
        primaryBtn.textContent = String(spec.primaryLabel);
        primaryBtn.addEventListener('click', () => {
          spec.onPrimary?.();
        });
        actions.appendChild(primaryBtn);
      }

      banner.appendChild(actions);
    }

    // Insert directly after paneHead and any existing banners so banners always sit above sections
    let insertRef = entry.paneHead.nextSibling || null;
    while (insertRef && insertRef.classList?.contains('xtb-banner')) {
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
      const id = spec.id ? String(spec.id) : 'default';
      if (!pendingBanners.has(modId)) pendingBanners.set(modId, new Map());
      pendingBanners.get(modId).set(id, { ...spec, id });
      return null;
    }
    return renderBannerOnEntry(entry, spec);
  }

  function clearBanner(modId, id) {
    if (!modId) return;
    if (pendingBanners.has(modId)) {
      if (id === undefined) pendingBanners.delete(modId);
      else pendingBanners.get(modId).delete(String(id));
    }
    const entry = entryById.get(modId);
    if (!entry) return;

    if (id === undefined) {
      for (const el of entry.banners.values()) {
        if (el.parentNode) el.parentNode.removeChild(el);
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

  function showToast(msg, tone = 'info') {
    if (destroyed || !doc?.body) return null;
    if (!toastHostEl) {
      toastHostEl = doc.createElement('div');
      toastHostEl.className = 'xtb-toast-host xtb-ui';
      toastHostEl.setAttribute('aria-live', 'polite');
    }
    ensureBodyNode(toastHostEl);

    const toast = doc.createElement('div');
    let cls = 'xtb-toast';
    if (tone === 'ok') cls += ' xtb-toast--ok';
    else if (tone === 'warn') cls += ' xtb-toast--warn';
    else if (tone === 'err') cls += ' xtb-toast--err';
    toast.className = cls;
    toast.textContent = String(msg ?? '');

    toastHostEl.appendChild(toast);

    trackRaf(() => {
      toast.classList.add('is-in');
    });

    trackTimeout(() => {
      toast.classList.remove('is-in');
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
    overlayEl.classList.add('is-open');
    navEl?.setAttribute('aria-expanded', 'true');
    fabEl?.setAttribute('aria-expanded', 'true');

    for (const entry of modEntries) {
      try {
        entry.mod.onMenuToggle?.(true);
      } catch {}
    }
  }

  function closeModal() {
    if (!isOpen) return;
    isOpen = false;
    overlayEl?.classList.remove('is-open');
    navEl?.setAttribute('aria-expanded', 'false');
    fabEl?.setAttribute('aria-expanded', 'false');

    for (const entry of modEntries) {
      try {
        entry.mod.onMenuToggle?.(false);
      } catch {}
    }
  }

  function updateScrollTop() {
    scrollRaf = 0;
    if (!scrollTopEl || destroyed) return;
    const y = win?.scrollY ?? win?.pageYOffset ?? doc?.documentElement?.scrollTop ?? 0;
    scrollTopEl.classList.toggle('is-visible', y > SCROLL_TOP_THRESHOLD);
  }

  function onScroll() {
    if (scrollRaf || destroyed) return;
    if (typeof win?.requestAnimationFrame === 'function') {
      scrollRaf = win.requestAnimationFrame(updateScrollTop);
    } else {
      updateScrollTop();
    }
  }

  function onKeyDown(e) {
    if (destroyed || !e) return;
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
      e.stopPropagation?.();
      closeModal();
      return;
    }

    const isAltX = Boolean(
      e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      (e.key === 'x' || e.key === 'X' || e.code === 'KeyX')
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
    injectStyle(STYLE_ID, XTB_CSS, doc);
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

    doc.addEventListener?.('keydown', onKeyDown, true);
    win?.addEventListener?.('scroll', onScroll, { passive: true });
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

    try { unsubRouter?.(); } catch {}
    unsubRouter = null;

    doc?.removeEventListener?.('keydown', onKeyDown, true);
    win?.removeEventListener?.('scroll', onScroll);

    if (scrollRaf && typeof win?.cancelAnimationFrame === 'function') {
      try { win.cancelAnimationFrame(scrollRaf); } catch {}
    }
    scrollRaf = 0;

    for (const id of activeTimers) clearTimeout(id);
    activeTimers.clear();

    if (typeof win?.cancelAnimationFrame === 'function') {
      for (const id of activeRafs) {
        try { win.cancelAnimationFrame(id); } catch {}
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
