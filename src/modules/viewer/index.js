import { ICONS, L, STORAGE_KEYS, Z_INDEX, storage as defaultStorage } from '../../core/shared.js';
import { router as defaultRouter } from '../../core/router.js';

const PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
const SCALE_MIN = 0.1;
const SCALE_MAX = 8;
const SCALE_SNAP_EPSILON = 0.005;
const MAX_WHEEL_STEP_PX = 240;
const WHEEL_SENSITIVITY = 0.002;
const WAIT_MODAL_TIMEOUT_MS = 3000;
const MODAL_MO_THROTTLE_MS = 120;
const ROUTE_RECHECK_DELAY_MS = 360;

export function isPhotoRoute(pathname) {
  if (typeof pathname !== 'string' || !pathname) return false;
  const cleanPath = pathname.split(/[?#]/, 1)[0];
  return PHOTO_ROUTE_RE.test(cleanPath);
}

export function computeDragMoved(startX, startY, curX, curY, threshold = 4) {
  if (
    !Number.isFinite(startX) ||
    !Number.isFinite(startY) ||
    !Number.isFinite(curX) ||
    !Number.isFinite(curY)
  ) {
    return false;
  }
  const limit = Number.isFinite(threshold) ? threshold : 4;
  return Math.hypot(curX - startX, curY - startY) > limit;
}

export function computeNextScale(curScale, deltaY, opts = 0) {
  const isObj = opts !== null && typeof opts === 'object';
  const deltaMode = isObj ? (opts.deltaMode ?? 0) : (typeof opts === 'number' ? opts : 0);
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

export function isTransformedState(state) {
  if (!state || typeof state !== 'object') return false;
  const scale = Number.isFinite(state.scale) ? state.scale : 1;
  const x = Number.isFinite(state.x) ? state.x : 0;
  const y = Number.isFinite(state.y) ? state.y : 0;
  const rotate = Number.isFinite(state.rotate) ? state.rotate : 0;
  return (
    Math.abs(scale - 1) > SCALE_SNAP_EPSILON ||
    x !== 0 ||
    y !== 0 ||
    (rotate % 360 !== 0)
  );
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
  if (!color || color === 'transparent') return true;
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
  const bodyBg = document.body ? window.getComputedStyle(document.body).backgroundColor : '';
  if (!isTransparentColor(bodyBg)) return bodyBg;
  const htmlBg = document.documentElement ? window.getComputedStyle(document.documentElement).backgroundColor : '';
  if (!isTransparentColor(htmlBg)) return htmlBg;
  return '#000';
}

export function createViewerModule(deps = {}) {
  const store = deps.storage || defaultStorage;
  const routeBus = deps.router || defaultRouter;

  let enabled = store.get(STORAGE_KEYS.VW_ENABLED) !== '0';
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
  let lastHref = typeof location !== 'undefined' ? location.href : '';

  let unsubRouter = null;
  let waitObserver = null;
  let waitTimer = 0;
  let modalObserver = null;
  let modalResizeObserver = null;
  let modalMoTimer = 0;
  let routeRecheckTimer = 0;
  let layoutRafId = 0;
  let windowListenersBound = false;

  const touchedElements = new Set();
  const savedStyles = new Map();
  let baseTransforms = new WeakMap();

  function track(el) {
    if (el) touchedElements.add(el);
  }

  function put(el, prop, val, pri) {
    if (!el || !el.style) return;
    let rec = savedStyles.get(el);
    if (!rec) {
      rec = new Map();
      savedStyles.set(el, rec);
    }
    if (!rec.has(prop)) {
      rec.set(prop, [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
    }
    if (val === '' || val == null) el.style.removeProperty(prop);
    else el.style.setProperty(prop, val, pri || '');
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
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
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
    if (dialog.getAttribute('aria-modal') === 'true') return true;
    if (dialog.querySelector('[data-testid="tweetTextarea_0"]')) return true;
    return rect.width >= window.innerWidth * 0.35 && rect.height >= window.innerHeight * 0.25;
  }

  function inspectDialogs() {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return { photoModal: null, obstructedBySubDialog: false };
    }
    const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="dialog"]');
    const upperDialogs = [];
    const seen = new Set();

    for (let i = dialogs.length - 1; i >= 0; i--) {
      const d = dialogs[i];
      if (seen.has(d)) continue;
      seen.add(d);
      if (d.closest('#xtk-root')) continue;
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
        if (col.querySelector('article') || r.left > modalRect.left + modalRect.width * 0.4) {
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
      if (g.closest('article')) continue;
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
      return style.opacity !== '0' && style.visibility !== 'hidden' && style.display !== 'none';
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
      if (el.closest('article')) continue;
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
      if (
        parent &&
        parent !== modal &&
        parent.tagName === 'DIV' &&
        Math.abs(parent.offsetWidth - bestCandidate.offsetWidth) < 50 &&
        Math.abs(parent.offsetHeight - bestCandidate.offsetHeight) < 50
      ) {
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
      if (activeElement) restoreProp(activeElement, 'cursor');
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
    toolbar.style.left = targetX + 'px';
    toolbar.style.bottom = targetY + 'px';
    lastToolbarX = targetX;
    lastToolbarY = targetY;
  }

  function syncToolbarVisibility() {
    if (!toolbar) return;
    const visible = active && enabled && !pausedForSubDialog && !menuOpen;
    toolbar.style.opacity = visible ? '1' : '0';
    toolbar.style.pointerEvents = visible ? 'auto' : 'none';
  }

  function elevateUI(modal) {
    if (!modal) return;
    const sidebar = getSidebar(modal);
    const layoutRow = modal.firstElementChild;

    if (sidebar) {
      put(sidebar, 'z-index', String(Z_INDEX.VW_MODAL_SIDEBAR), 'important');
      if (window.getComputedStyle(sidebar).position === 'static') {
        put(sidebar, 'position', 'relative', 'important');
      }
      const rect = sidebar.getBoundingClientRect();
      const looksLikeRealPanel = rect.height > 0 && rect.height < window.innerHeight * 4;
      if (looksLikeRealPanel) {
        put(sidebar, 'background-color', findOpaqueBackground(sidebar), 'important');
      } else {
        restoreProp(sidebar, 'background-color');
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
        put(p, 'z-index', String(Z_INDEX.VW_MODAL_CONTROLS), 'important');
        if (window.getComputedStyle(p).position === 'static') {
          put(p, 'position', 'relative', 'important');
        }
        track(p);
        p = p.parentElement;
      }
      put(actionGroup, 'background', 'rgba(0,0,0,0.45)', 'important');
      put(actionGroup, 'backdrop-filter', 'blur(8px)', 'important');
      put(actionGroup, '-webkit-backdrop-filter', 'blur(8px)', 'important');
      put(actionGroup, 'border', '1px solid rgba(255,255,255,0.15)', 'important');
      put(actionGroup, 'border-radius', '999px', 'important');
      put(actionGroup, 'box-shadow', '0 4px 15px rgba(0,0,0,0.3)', 'important');
      put(actionGroup, 'padding', '8px 18px', 'important');
      put(actionGroup, 'margin-bottom', '10px', 'important');
      track(actionGroup);
    }

    const btns = modal.querySelectorAll(
      '[data-testid="app-bar-back"], [data-testid="app-bar-close"], [data-testid="SideSheet_CloseButton"], button'
    );
    btns.forEach((el) => {
      if (activeElement && (el === activeElement || activeElement.contains(el))) return;
      if (sidebar && sidebar.contains(el)) return;
      if (el.closest('article')) return;
      if (actionGroup && actionGroup.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.width > 90) return;
      put(el, 'background-color', 'rgba(0,0,0,0.5)', 'important');
      put(el, 'border-radius', '9999px', 'important');
      put(el, 'z-index', String(Z_INDEX.VW_MODAL_CONTROLS), 'important');
      if (window.getComputedStyle(el).position === 'static') {
        put(el, 'position', 'relative', 'important');
      }
      track(el);
      let p = el.parentElement;
      for (let i = 0; i < 2; i++) {
        if (!p || !p.style || p === modal || p === layoutRow) break;
        if (sidebar && p.parentElement === sidebar.parentElement) break;
        if (activeElement && (p === activeElement || p.contains(activeElement))) break;
        put(p, 'z-index', String(Z_INDEX.VW_MODAL_CONTROLS), 'important');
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
        if (style.overflow !== 'visible' || style.overflowX !== 'visible' || style.overflowY !== 'visible') {
          put(node, 'overflow', 'visible', 'important');
        }
        const hasMask =
          (style.maskImage && style.maskImage !== 'none') ||
          (style.webkitMaskImage && style.webkitMaskImage !== 'none') ||
          (style.webkitMask && style.webkitMask !== 'none');
        if (hasMask) {
          put(node, 'mask', 'none');
          put(node, '-webkit-mask', 'none');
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
        if (
          sibling.tagName === 'BUTTON' ||
          sibling.querySelector('[data-testid="app-bar-back"], [data-testid="app-bar-close"], button[aria-label]')
        ) {
          continue;
        }
        if (
          sibling.tagName === 'IMG' ||
          sibling.querySelector('img') ||
          sibling.querySelector('div[style*="background-image"]')
        ) {
          if (transformed) {
            sibling.dataset.fusionHidden = 'true';
            put(sibling, 'opacity', '0', 'important');
            put(sibling, 'visibility', 'hidden', 'important');
            put(sibling, 'pointer-events', 'none', 'important');
            track(sibling);
          } else if (sibling.dataset.fusionHidden) {
            restoreProp(sibling, 'opacity');
            restoreProp(sibling, 'visibility');
            restoreProp(sibling, 'pointer-events');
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
      const inlineTransform = target.style.getPropertyValue('transform').trim();
      baseTransforms.set(target, inlineTransform && inlineTransform !== 'none' ? inlineTransform : '');
    }

    unclipParents(target, modal);

    if (!isTransformedState(state) && !state.isDragging) {
      hideSiblings(target, modal);
      restoreProp(target, 'transform');
      restoreProp(target, 'z-index');
      restoreProp(target, 'transition');
      return;
    }

    const base = baseTransforms.get(target);
    const deltaTransform = `translate(${state.x}px, ${state.y}px) rotate(${state.rotate}deg) scale(${state.scale})`;
    const combined = base ? `${base} ${deltaTransform}` : deltaTransform;

    put(target, 'transform', combined);
    put(target, 'transition', state.isDragging ? 'none' : 'transform 0.1s linear');
    put(target, 'z-index', String(Z_INDEX.VW_ACTIVE_MEDIA));
    track(target);
    hideSiblings(target, modal);
    if (target.tagName === 'DIV' && target.style.backgroundImage) {
      put(target, 'background-size', 'contain');
    }
  }

  function forceCleanup() {
    unbindDrag();
    restoreAllStyles();
    touchedElements.forEach((el) => {
      if (el && el.dataset) delete el.dataset.fusionHidden;
    });
    touchedElements.clear();
    baseTransforms = new WeakMap();
    state = createInitialState();
  }

  function reset() {
    state = createInitialState();
    const modal = activeModal && activeModal.isConnected ? activeModal : getModalContainer();
    if (activeElement) {
      if (modal) hideSiblings(activeElement, modal);
      restoreProp(activeElement, 'transform');
      restoreProp(activeElement, 'z-index');
      restoreProp(activeElement, 'transition');
      put(activeElement, 'cursor', 'grab');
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
      put(dragTarget, 'cursor', 'grabbing');
      try {
        dragTarget.setPointerCapture?.(e.pointerId);
      } catch {}
    }
  }

  function bindDrag(el) {
    if (!el || dragTarget === el) return;
    unbindDrag();
    dragTarget = el;
    put(el, 'cursor', 'grab');
    track(el);
    el.addEventListener('pointerdown', onPointerDown);
  }

  function unbindDrag() {
    if (!dragTarget) return;
    try {
      dragTarget.removeEventListener('pointerdown', onPointerDown);
    } catch {}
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
        } catch {}
      }
      put(dragTarget, 'cursor', 'grab');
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
    if (e.key === 'Escape') reset();
  }

  function bindWindowListeners() {
    if (windowListenersBound) return;
    windowListenersBound = true;
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('click', onWindowClickCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', scheduleLayoutUpdate);
  }

  function unbindWindowListeners() {
    if (!windowListenersBound) return;
    windowListenersBound = false;
    window.removeEventListener('wheel', onWheel, { passive: false });
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('click', onWindowClickCapture, true);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', scheduleLayoutUpdate);
  }

  function createToolbar() {
    if (toolbar && toolbar.isConnected) return toolbar;
    const existing = document.getElementById('x-fusion-toolbar');
    if (existing) {
      toolbar = existing;
      toolbar.style.zIndex = String(Z_INDEX.VW_TOOLBAR);
      return toolbar;
    }

    toolbar = document.createElement('div');
    toolbar.id = 'x-fusion-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', L('看图增强工具栏', 'Image viewer toolbar'));
    toolbar.style.cssText =
      `position: fixed; transform: translateX(-50%); z-index: ${Z_INDEX.VW_TOOLBAR}; ` +
      'background: rgba(0, 0, 0, 0.45); padding: 8px 25px; border-radius: 50px; ' +
      'display: flex; gap: 25px; align-items: center; backdrop-filter: blur(8px); ' +
      '-webkit-backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,0.15); ' +
      'opacity: 0; pointer-events: none; transition: opacity 0.2s;';

    const btns = [
      {
        t: '⟲',
        label: L('逆时针旋转 90°', 'Rotate left 90°'),
        f: () => applyStepRotate(-90)
      },
      {
        t: '－',
        label: L('缩小', 'Zoom out'),
        f: () => applyStepZoom(-0.2)
      },
      {
        t: 'RESET',
        label: L('重置', 'Reset'),
        f: reset,
        s: 'font-size: 11px; font-weight: bold;'
      },
      {
        t: '＋',
        label: L('放大', 'Zoom in'),
        f: () => applyStepZoom(0.2)
      },
      {
        t: '⟳',
        label: L('顺时针旋转 90°', 'Rotate right 90°'),
        f: () => applyStepRotate(90)
      }
    ];

    btns.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = b.t;
      btn.setAttribute('aria-label', b.label);
      btn.title = b.label;
      btn.style.cssText =
        'background: transparent; border: 0; padding: 0; line-height: 1; ' +
        `color: rgba(255, 255, 255, 0.9); cursor: pointer; font-size: 22px; user-select: none; ${b.s || ''}`;
      btn.addEventListener('click', (e) => {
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
    if (typeof requestAnimationFrame === 'function') {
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
      try { modalObserver.disconnect(); } catch {}
      modalObserver = null;
    }
    if (modalResizeObserver) {
      try { modalResizeObserver.disconnect(); } catch {}
      modalResizeObserver = null;
    }
    if (modalMoTimer) {
      clearTimeout(modalMoTimer);
      modalMoTimer = 0;
    }
    if (layoutRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(layoutRafId);
      layoutRafId = 0;
    }
  }

  function attachModalObservers(modal) {
    disconnectModalObservers();

    if (typeof MutationObserver === 'function') {
      modalObserver = new MutationObserver(() => {
        scheduleModalRefresh();
      });
      try {
        modalObserver.observe(modal, { childList: true, subtree: true });
      } catch {}
      const layers = document.getElementById('layers');
      if (layers && layers !== modal) {
        try {
          modalObserver.observe(layers, { childList: true });
        } catch {}
      }
    }

    if (typeof ResizeObserver === 'function') {
      modalResizeObserver = new ResizeObserver(() => {
        scheduleLayoutUpdate();
      });
      try {
        modalResizeObserver.observe(modal);
      } catch {}
    }
  }

  function stopWaitObserver() {
    if (waitObserver) {
      try { waitObserver.disconnect(); } catch {}
      waitObserver = null;
    }
    if (waitTimer) {
      clearTimeout(waitTimer);
      waitTimer = 0;
    }
  }

  function startWaitObserver() {
    if (waitObserver || !enabled || destroyed || typeof MutationObserver !== 'function') return;
    const layers = document.getElementById('layers');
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
      toolbar.style.opacity = '0';
      toolbar.style.pointerEvents = 'none';
    }
    lastToolbarX = 0;
    lastToolbarY = 0;

    forceCleanup();
    activeElement = null;
    activeModal = null;
  }

  function syncRoute() {
    if (destroyed) return;
    const currentHref = typeof location !== 'undefined' ? location.href : '';
    const currentPath = typeof location !== 'undefined' ? location.pathname : '';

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
          if (typeof location === 'undefined' || location.href !== expectedHref || !isPhotoRoute(location.pathname)) {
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
    store.set(STORAGE_KEYS.VW_ENABLED, enabled ? '1' : '0');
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
    const onPhoto = typeof location !== 'undefined' && isPhotoRoute(location.pathname);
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
      try { unsubRouter(); } catch {}
      unsubRouter = null;
    }
    if (toolbar) {
      try { toolbar.remove(); } catch {}
      toolbar = null;
    }
  }

  return {
    id: 'viewer',
    get name() {
      return L('看图增强', 'Image Viewer');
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
