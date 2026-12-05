import {
  STORAGE_KEYS,
  ICONS,
  injectStyle,
  storage,
  isZh,
  L
} from '../core/shared.js';
import { router } from '../core/router.js';
import HUB_CSS from './hub.css.js';
import {
  HUB_W,
  PANEL_W,
  getHubLogicalHeight,
  computeHubPos,
  computeMenuPos,
  computeToastPos,
  detectThemeFromRgb,
  computeTopBtnPos
} from './layout.js';

const PHOTO_PATH_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;

const ONBOARDING_LEGACY_KEYS = [
  STORAGE_KEYS.HUB,
  STORAGE_KEYS.MN_SETTINGS,
  STORAGE_KEYS.SM_STATE,
  STORAGE_KEYS.XB_RULES
];

export function shouldShowOnboarding(st = storage) {
  if (!st || st.has(STORAGE_KEYS.ONBOARDED)) return false;
  return ONBOARDING_LEGACY_KEYS.every((k) => !st.has(k));
}

function isPhotoPathname(pathname) {
  return typeof pathname === 'string' && PHOTO_PATH_RE.test(pathname);
}

export function createHub(mods = []) {
  const MODS = Array.isArray(mods) ? mods : [];
  const hub = { left: null, top: null, expanded: false, menu: null, dockRight: true };
  const panels = Object.create(null);
  const subBtns = Object.create(null);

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
      (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
    );
    if (!p) return;
    if (Number.isFinite(p.left)) hub.left = p.left;
    if (Number.isFinite(p.top)) hub.top = p.top;
    if (typeof p.expanded === 'boolean') hub.expanded = p.expanded;
    if (typeof p.menu === 'string') hub.menu = p.menu;
    if (typeof p.dockRight === 'boolean') hub.dockRight = p.dockRight;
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
    if (rootEl && rootEl.getAttribute('data-theme') !== t) {
      rootEl.setAttribute('data-theme', t);
    }
  }

  function updateTheme() {
    if (!rootEl) return;
    let detected = null;
    if (document.body) {
      detected = detectThemeFromRgb(getComputedStyle(document.body).backgroundColor || '');
    }
    if (!detected && document.documentElement) {
      detected = detectThemeFromRgb(getComputedStyle(document.documentElement).backgroundColor || '');
    }
    if (detected) applyTheme(detected);
  }

  function placeFloating(el) {
    if (!el || !hubEl) return;
    // Reset position before measuring so wrapped elements near the right edge report true dimensions
    el.style.left = '0px';
    el.style.top = '0px';
    const pos = computeToastPos({
      vw: getViewportWidth(),
      vh: window.innerHeight,
      hubRect: hubEl.getBoundingClientRect(),
      elW: el.offsetWidth,
      elH: el.offsetHeight
    });
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  function showToast(message, isError = false, duration = 2200) {
    if (!rootEl) return;
    let toast = rootEl.querySelector('.xtk-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'xtk-toast';
      rootEl.appendChild(toast);
    }
    toast.textContent = String(message ?? '');
    toast.style.color = isError ? 'var(--xtk-danger)' : 'var(--xtk-text)';
    placeFloating(toast);
    toast.style.opacity = '1';
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.opacity = '0';
    }, duration || 2200);
  }

  function clearBanner(id) {
    if (!rootEl) return;
    const banners = rootEl.querySelectorAll('.xtk-banner');
    banners.forEach((b) => {
      if (id === undefined || id === null || b.dataset.bannerId === String(id)) {
        b.remove();
      }
    });
  }

  function showBanner({ id, text, primaryLabel, secondaryLabel, onPrimary, onSecondary } = {}) {
    if (!rootEl) return null;
    clearBanner(id);

    const banner = document.createElement('div');
    banner.className = 'xtk-banner';
    if (id !== undefined && id !== null) banner.dataset.bannerId = String(id);

    const msgEl = document.createElement('div');
    msgEl.textContent = String(text ?? '');
    banner.appendChild(msgEl);

    if (primaryLabel || secondaryLabel) {
      const btns = document.createElement('div');
      btns.className = 'xtk-banner-btns';

      if (primaryLabel) {
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'xtk-bbtn xtk-bbtn-primary';
        okBtn.textContent = String(primaryLabel);
        okBtn.addEventListener('click', () => {
          banner.remove();
          onPrimary?.();
        });
        btns.appendChild(okBtn);
      }

      if (secondaryLabel) {
        const noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.className = 'xtk-bbtn';
        noBtn.textContent = String(secondaryLabel);
        noBtn.addEventListener('click', () => {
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
    const onPhoto = isPhotoPathname(window.location?.pathname || '');
    const hr = hubEl ? hubEl.getBoundingClientRect() : null;

    for (const el of modals) {
      if (el.closest('#xtk-root')) continue;
      // Do not hide Hub on the photo viewer lightbox itself
      if (onPhoto && (el.querySelector('[data-testid="swipe-to-dismiss"]') || !el.querySelector('[data-testid="tweetTextarea_0"]'))) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 280 || r.height < 180) continue;

      const isLargeOverlay = r.width >= vw * 0.7 && r.height >= vh * 0.6;
      const overlapsHub = Boolean(
        hr &&
        r.right > hr.left &&
        r.left < hr.right &&
        r.bottom > hr.top &&
        r.top < hr.bottom
      );
      if (isLargeOverlay || overlapsHub) return true;
    }
    return false;
  }

  function searchCoversHub() {
    if (!hubEl || !document.documentElement?.classList.contains('xtk-sb-collapsed')) return false;
    const cols = document.querySelectorAll('aside, [data-testid="sidebarColumn"]');
    let activeCol = null;
    for (const col of cols) {
      if (col.matches(':focus-within') || col.querySelector('input:not(:placeholder-shown)')) {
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
    rootEl.classList.toggle('xtk-evade', shouldEvade);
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
    hubEl?.classList.remove('anim-pos');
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
    hubEl.style.top = pos.top + 'px';
    if (pos.dockRight) {
      hubEl.style.left = 'auto';
      hubEl.style.right = pos.right + 'px';
    } else {
      hubEl.style.right = 'auto';
      hubEl.style.left = pos.left + 'px';
    }
  }

  function ensureFits() {
    if (!hubEl) return;
    const need = getHubLogicalHeight(true, MODS.length, HUB_W);
    const r = hubEl.getBoundingClientRect();
    if (r.top + need > window.innerHeight - 8) {
      cancelAnimPos();
      const nt = Math.max(4, window.innerHeight - need - 8);
      hubEl.classList.add('anim-pos');
      hubEl.style.top = nt + 'px';
      hub.top = nt;
      animPosTimer = setTimeout(() => {
        animPosTimer = null;
        hubEl?.classList.remove('anim-pos');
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
        btn.classList.toggle('on', on);
        btn.classList.toggle('open', hub.menu === mod.id);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.title = mod.name + (zh ? '：' : ': ') + (on ? L('已开启', 'On') : L('已关闭', 'Off')) +
          (mod.hasMenu ? L('（点击打开菜单，右键快速开关）', ' (Click: settings · Right-click: toggle)') : L('（点击开关）', ' (Click to toggle)'));
      }
      const p = panels[mod.id];
      if (p) {
        p.classList.toggle('is-off', !on);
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
    const clampedW = Math.max(0, Math.min(PANEL_W, Math.max(0, vw - 20))) + 'px';
    if (panel.style.width !== clampedW) panel.style.width = clampedW;

    const pos = computeMenuPos({
      vw,
      vh: window.innerHeight,
      hubRect: hubEl.getBoundingClientRect(),
      btnRect: btn ? btn.getBoundingClientRect() : null,
      panelW: PANEL_W,
      panelH: panel.offsetHeight || 0
    });

    panel.classList.toggle('side-left', pos.openLeft);
    panel.classList.toggle('side-right', !pos.openLeft);
    const widthPx = pos.width + 'px';
    if (panel.style.width !== widthPx) panel.style.width = widthPx;
    panel.style.left = pos.left + 'px';
    panel.style.top = pos.top + 'px';
    panel.style.setProperty('--ay', pos.ay + 'px');
  }

  function ensurePanel(mod) {
    if (panels[mod.id]) return panels[mod.id];
    const p = document.createElement('div');
    p.className = 'xtk-panel side-left';
    p.dataset.id = mod.id;
    p.style.width = PANEL_W + 'px';
    p.innerHTML = `
      <div class="xtk-phead">
        <span class="xtk-picon"></span>
        <div class="xtk-ptitles"><div class="xtk-ptitle"></div></div>
        <label class="xtk-switch"><input type="checkbox" data-r="master" /><span class="xtk-track"><span class="xtk-thumb"></span></span></label>
        <button class="xtk-pclose" type="button">✕</button>
      </div>
      <div class="xtk-pbody"></div>`;

    p.querySelector('.xtk-picon').innerHTML = mod.icon || '';
    p.querySelector('.xtk-ptitle').textContent = mod.name || mod.id;
    p.querySelector('.xtk-switch').title = L('开关此工具', 'Toggle tool');
    p.querySelector('.xtk-pclose').title = L('关闭菜单', 'Close');

    rootEl.appendChild(p);
    panels[mod.id] = p;

    mod.buildMenu?.(p.querySelector('.xtk-pbody'));

    p.querySelector('[data-r="master"]').addEventListener('change', (e) => {
      mod.setEnabled?.(e.target.checked);
      syncAll();
    });
    p.querySelector('.xtk-pclose').addEventListener('click', () => closeMenu());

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
    }, 5000);
  }

  function notifyMenuToggle(open) {
    MODS.forEach((m) => {
      try {
        m.onMenuToggle?.(open);
      } catch {}
    });
  }

  function openMenu(id) {
    const mod = MODS.find((m) => m.id === id);
    if (!mod || !mod.hasMenu) return;
    ensurePanel(mod);
    hub.menu = id;
    clearAutoCollapse();
    positionMenu();
    Object.keys(panels).forEach((pid) => panels[pid].classList.toggle('show', pid === id));
    syncAll();
    saveHub();
    notifyMenuToggle(true);
  }

  function closeMenu() {
    if (!hub.menu) return;
    hub.menu = null;
    Object.keys(panels).forEach((pid) => panels[pid].classList.remove('show'));
    syncAll();
    saveHub();
    scheduleAutoCollapse();
    notifyMenuToggle(false);
  }

  function setExpanded(v) {
    hub.expanded = Boolean(v);
    hubEl?.classList.toggle('expanded', hub.expanded);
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
    showToast(mod.name + (next ? L(' 已开启', ' On') : L(' 已关闭', ' Off')), false);
    scheduleAutoCollapse();
  }

  function getFallbackTimelineWidth() {
    const mn = MODS.find((m) => m.id === 'minimal');
    if (mn && typeof mn.getTimelineWidth === 'function') {
      const w = mn.getTimelineWidth();
      if (Number.isFinite(w) && w > 0) return w;
    }
    return 600;
  }

  function positionTopButton() {
    if (!topBtnEl) return;
    const col = document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main');
    const colRect = col ? col.getBoundingClientRect() : null;
    const pos = computeTopBtnPos({
      vw: getViewportWidth(),
      colRect: colRect && colRect.width > 0 ? colRect : null,
      fallbackTimelineWidth: getFallbackTimelineWidth()
    });
    topBtnEl.style.left = pos.left + 'px';
    topBtnEl.style.bottom = pos.bottom + 'px';
  }

  function updateTopButtonVisibility() {
    if (!topBtnEl) return;
    const scrolled = (window.scrollY || document.documentElement?.scrollTop || 0) > 400;
    topBtnEl.classList.toggle('show', scrolled);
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

    injectStyle('xtk-style', HUB_CSS);

    rootEl = document.createElement('div');
    rootEl.id = 'xtk-root';
    applyTheme('dark');

    hubEl = document.createElement('div');
    hubEl.className = 'xtk-hub' + (hub.expanded ? ' expanded' : '');
    hubEl.style.setProperty('--n', String(MODS.length));
    hubEl.innerHTML = `
      <button class="xtk-main" type="button" aria-label="${L('X 轻净工具箱', 'X Neat')}">${ICONS.x}</button>
      <div class="xtk-subs-wrap"><div class="xtk-subs"><div class="xtk-subs-in"></div></div></div>`;
    rootEl.appendChild(hubEl);

    const main = hubEl.querySelector('.xtk-main');
    function updateMainTitle() {
      main.title = hub.dockRight
        ? L('X 轻净工具箱（点击展开，上下拖动调高度，右键切换自由拖动）', 'X Neat (Click: expand · Drag vertically · Right-click: free drag)')
        : L('X 轻净工具箱（点击展开，拖动可移动，右键开启始终吸附右侧）', 'X Neat (Click: expand · Drag anywhere · Right-click: dock right)');
    }
    updateMainTitle();

    topBtnEl = document.createElement('button');
    topBtnEl.type = 'button';
    topBtnEl.className = 'xtk-top-btn';
    topBtnEl.title = L('回到顶部（不刷新推文）', 'Back to top (no refresh)');
    topBtnEl.setAttribute('aria-label', L('回到顶部', 'Back to top'));
    topBtnEl.innerHTML = ICONS.top;
    topBtnEl.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    rootEl.appendChild(topBtnEl);

    const subsIn = hubEl.querySelector('.xtk-subs-in');
    MODS.forEach((mod, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xtk-sub';
      btn.style.setProperty('--i', String(i));
      btn.innerHTML = mod.icon || '';
      btn.addEventListener('click', () => {
        if (mod.hasMenu) {
          if (hub.menu === mod.id) closeMenu();
          else openMenu(mod.id);
        } else {
          toggleModule(mod);
        }
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleModule(mod);
      });
      subsIn.appendChild(btn);
      subBtns[mod.id] = btn;
    });

    if (typeof ResizeObserver !== 'undefined') {
      panelRO = new ResizeObserver(() => {
        if (hub.menu) positionMenu();
      });
    }

    document.documentElement.appendChild(rootEl);
    updateTheme();
    setHubPos(hub.left, hub.top);
    if (hub.expanded) ensureFits();
    syncAll();

    // Pointer-locked drag handling
    let activePointerId = null;
    let dragging = false;
    let moved = false;
    let sx = 0;
    let sy = 0;
    let il = 0;
    let it = 0;

    function releaseDrag(pointerId) {
      if (pointerId !== null && pointerId !== undefined) {
        try { main.releasePointerCapture(pointerId); } catch {}
      }
      dragging = false;
      activePointerId = null;
    }

    main.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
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
      try { main.setPointerCapture(e.pointerId); } catch {}
    });

    main.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) > 4) moved = true;
      if (moved) {
        setHubPos(il + dx, it + dy);
        positionMenu();
      }
    });

    main.addEventListener('pointerup', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const wasMoved = moved;
      releaseDrag(e.pointerId);
      if (wasMoved) saveHub();
      else setExpanded(!hub.expanded);
    });

    main.addEventListener('pointercancel', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const wasMoved = moved;
      releaseDrag(e.pointerId);
      if (wasMoved) saveHub();
    });

    main.addEventListener('contextmenu', (e) => {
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
        hub.dockRight
          ? L('已开启：始终吸附右侧', 'Docked to right edge')
          : L('已切换：自由拖动位置', 'Free-drag mode'),
        false
      );
    });

    // Only track hover for mouse pointers to prevent sticky hover on touch devices
    hubEl.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      hubHovered = true;
      clearAutoCollapse();
    });
    hubEl.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      hubHovered = false;
      scheduleAutoCollapse();
    });

    addListener(window, 'resize', repositionHub);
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
    addListener(window, 'scroll', onScroll, { passive: true });

    addListener(document, 'focusin', scheduleEvadeCheck, true);
    addListener(document, 'focusout', scheduleEvadeCheck, true);
    addListener(document, 'input', scheduleEvadeCheck, true);

    addListener(document, 'pointerdown', (e) => {
      if (!hub.menu || rootEl?.classList.contains('xtk-evade')) return;
      if (rootEl && rootEl.contains(e.target)) return;
      closeMenu();
    }, true);

    addListener(window, 'keydown', (e) => {
      if (
        e.key === 'Escape' &&
        hub.menu &&
        !rootEl?.classList.contains('xtk-evade') &&
        !isPhotoPathname(window.location?.pathname || '')
      ) {
        closeMenu();
      }
    });

    if (typeof MutationObserver === 'function') {
      themeMO = new MutationObserver(updateTheme);
      if (document.body) {
        themeMO.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      if (document.documentElement) {
        themeMO.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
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
      storage.set(STORAGE_KEYS.ONBOARDED, '1');
      onboardTimer = setTimeout(() => {
        onboardTimer = null;
        showToast(
          L(
            'X 轻净工具箱已就绪：点击右侧 X 图标可开启极简 / 压缩 / 屏蔽',
            'X Neat ready: click the X icon on the right for Minimal UI, Compact Media & Filter'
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
    if (evadeTimer) { clearTimeout(evadeTimer); evadeTimer = null; }
    if (onboardTimer) { clearTimeout(onboardTimer); onboardTimer = null; }
    if (scrollRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
    themeMO?.disconnect();
    themeMO = null;
    panelRO?.disconnect();
    panelRO = null;
    cleanups.forEach((fn) => { try { fn(); } catch {} });
    cleanups = [];
    const toast = rootEl?.querySelector('.xtk-toast');
    if (toast?._hideTimer) { clearTimeout(toast._hideTimer); toast._hideTimer = null; }
    rootEl?.remove();
    rootEl = null;
    hubEl = null;
    topBtnEl = null;
    Object.keys(panels).forEach((k) => { delete panels[k]; });
    Object.keys(subBtns).forEach((k) => { delete subBtns[k]; });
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
