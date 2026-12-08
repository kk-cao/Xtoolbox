import { L, STORAGE_KEYS, buildSection, createScope, createSvgEl, el, storage as defStore } from '../../core/shared.js';
import { router as defRouter } from '../../core/router.js';

const PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
const SNAP_EPS = .005, XF_KEYS = 'transform z-index transition';
const MO_SUB = { childList: true, subtree: true }, MO_CH = { childList: true };
const tid = (...a) => a.map((k) => `[data-testid="${k}"]`).join(',');
const MEDIA_SEL = 'img,div[style*="background-image"]', COMPOSE_SEL = tid('tweetTextarea_0'), CLOSE_SEL = tid('app-bar-back', 'app-bar-close');
const ACTION_CSS = 'background:rgba(15,20,25,.72);border:1px solid rgba(255,255,255,.15);border-radius:999px;box-shadow:0 4px 15px rgba(0,0,0,.3);padding:8px 18px;margin-bottom:10px';

const isFin = Number.isFinite, fin = (v, fb) => (isFin(v) ? v : fb), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const css = (n) => window.getComputedStyle(n), box = (n) => n.getBoundingClientRect(), vp = () => [window.innerWidth, window.innerHeight];
const q = (p, s) => p.querySelector(s), qa = (p, s) => p.querySelectorAll(s), attr = (n, k) => n.getAttribute?.(k);
const loc = () => (typeof location !== 'undefined' ? location : null), gp = (s, k) => s.getPropertyValue(k);
const setCss = (s, k, v, pri = '') => (v ? s.setProperty(k, v, pri) : s.removeProperty(k));
const stopEv = (e) => { e.preventDefault(); e.stopPropagation(); };
const touches = (a, b) => a && (b === a || b.contains(a) || a.contains(b));

export const isPhotoRoute = (p) => typeof p === 'string' && PHOTO_ROUTE_RE.test(p.split(/[?#]/, 1)[0]);
export const computeDragMoved = (sx, sy, cx, cy, threshold = 4) =>
  [sx, sy, cx, cy].every(isFin) && Math.hypot(cx - sx, cy - sy) > fin(threshold, 4);
export function computeNextScale(cur, dy, opts = 0) {
  const o = (typeof opts === 'object' && opts) || { deltaMode: typeof opts === 'number' ? opts : 0 };
  const step = fin(o.maxStepPx, 240), raw = fin(dy, 0), dm = o.deltaMode ?? 0;
  const px = dm === 1 ? raw * 16 : dm === 2 ? raw * step : raw;
  const next = clamp((isFin(cur) && cur > 0 ? cur : 1) * Math.exp(-clamp(px, -step, step) * fin(o.sensitivity, .002)), fin(o.min, .1), fin(o.max, 8));
  return Math.abs(next - 1) <= fin(o.snapEpsilon, SNAP_EPS) ? 1 : next;
}
export const isTransformedState = (s) => Boolean(s && typeof s === 'object' && (
  Math.abs(fin(s.scale, 1) - 1) > SNAP_EPS || fin(s.x, 0) !== 0 || fin(s.y, 0) !== 0 || fin(s.rotate, 0) % 360 !== 0
));
const isXf = isTransformedState;
export const formatZoomPercent = (s) => `${Math.round((isFin(s) && s > 0 ? s : 1) * 100)}%`;

const initState = () => ({ scale: 1, rotate: 0, x: 0, y: 0, drag: 0, moved: 0, ox: 0, oy: 0, sx: 0, sy: 0, pid: null });

function opaqueBg(n) {
  for (; n?.nodeType === 1; n = n.parentElement) {
    const c = css(n).backgroundColor;
    if (c && c !== 'transparent' && !/,\s*0(?:\.0+)?\)$/.test(c)) return c;
  }
  return '#000';
}
function scrollable(n, bound) {
  const { body, documentElement: root } = document;
  for (; n && n !== bound && n !== body && n !== root; n = n.parentElement)
    if (/^(auto|scroll)$/.test(css(n).overflowY) && n.scrollHeight > n.clientHeight) return 1;
}
function isEditable(n) {
  if (n?.nodeType !== 1) return;
  const ce = attr(n, 'contenteditable');
  return /^(INPUT|TEXTAREA|SELECT)$/i.test(n.tagName) || n.isContentEditable ||
    ['', 'true', 'plaintext-only'].includes(ce) || attr(n, 'role') === 'textbox' ||
    n.closest?.('[contenteditable="true"],[contenteditable=""],[role="textbox"]');
}

function sidebar(m, ex) {
  const { left: ml, width: mw } = box(m);
  const ok = (c) => {
    if (c === m || (ex && c.contains(ex))) return;
    const r = box(c);
    return r.width > 120 && r.width < mw * .6 && r.left >= ml + mw * .35;
  };
  for (const h of qa(m, `${tid('sidebarColumn')},[role="complementary"],[data-viewportview="true"]`)) if (ok(h)) return h;
  const kids = m.firstElementChild?.children;
  if (kids?.length >= 2) for (const c of kids) if (ok(c) && (q(c, 'article') || box(c).left > ml + mw * .4)) return c;
  return null;
}
function getDialog(ex) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [null, 0];
  const [vw, vh] = vp(), upper = [];
  for (const d of [...qa(document, '[role="dialog"]')].reverse()) {
    const r = box(d);
    if (d.closest('.xtb-overlay,.xtb-ui') || r.width <= 0 || r.height <= 0) continue;
    if (r.width >= vw * .6 && r.height >= vh * .6 && q(d, 'img[src*="twimg.com"],div[style*="background-image"][style*="twimg.com"]')) {
      const sb = sidebar(d, ex);
      if ([...qa(d, COMPOSE_SEL)].every((c) => sb?.contains(c))) {
        return [d, upper.some(([s, sr]) => !d.contains(s) && (
          attr(s, 'aria-modal') === 'true' || q(s, COMPOSE_SEL) || (sr.width >= vw * .35 && sr.height >= vh * .25)
        ))];
      }
    }
    upper.push([d, r]);
  }
  return [null, 0];
}
function actionGrp(m, sb) {
  const g0 = q(m, tid('like', 'unlike', 'reply', 'retweet'))?.closest('[role="group"]');
  if (g0 && !sb?.contains(g0)) return g0;
  const vh = vp()[1];
  for (const g of qa(m, '[role="group"]')) {
    if (g.closest('article') || sb?.contains(g)) continue;
    const r = box(g);
    if (r.width > 100 && r.height > 20 && r.top > vh * .45) return g;
  }
  return null;
}
function anchorX(sb, g) {
  const gr = g && box(g), sr = sb && box(sb);
  return gr?.width > 0 && gr.height > 0 ? gr.left + gr.width / 2 : sr?.left > 200 ? sr.left / 2 : null;
}
function centerEl(m, ex, sb = sidebar(m, ex), grp = actionGrp(m, sb)) {
  const [vw, vh] = vp(), cx = anchorX(sb, grp) ?? vw / 2, cy = vh / 2;
  let best = null, minD = 650;
  for (const n of qa(m, MEDIA_SEL)) {
    const s = css(n);
    if (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none') continue;
    const r = box(n);
    if (r.width < 50 || r.height < 50 || sb?.contains(n) || n.closest('article')) continue;
    const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    if (d < minD) { minD = d; best = n; }
  }
  if (!best) return;
  let cur = best;
  const { offsetWidth: bw, offsetHeight: bh } = best;
  for (let i = 0, p; i < 4 && (p = cur.parentElement) && p !== m && p.tagName === 'DIV'; i++) {
    if (Math.abs(p.offsetWidth - bw) >= 50 || Math.abs(p.offsetHeight - bh) >= 50) break;
    cur = p;
  }
  return cur;
}
function addObs(scope, isRO, cb, targets) {
  const C = globalThis[isRO ? 'ResizeObserver' : 'MutationObserver'];
  if (typeof C !== 'function') return;
  const o = new C(cb);
  scope.add(() => o.disconnect());
  let ok;
  for (const [t, opts] of targets) if (t) try { o.observe(t, opts); ok = 1; } catch {}
  return ok;
}
function buildPane(pane) {
  if (!pane) return;
  for (const s of [...(pane.querySelectorAll?.('.xtb-section') || [])]) s.parentNode?.removeChild(s);
  const R = 'xtb-row', sec = buildSection(pane, L('交互说明', 'Controls')), h = (t, c, ...k) => el(t, { $doc: pane, class: c }, ...k);
  for (const [zl, elab, zh, eh] of [
    ['滚轮缩放', 'Scroll to zoom', '滚轮缩放图片。', 'Scroll to zoom.'],
    ['左键拖拽平移', 'Drag to pan', '左键拖动平移。', 'Drag to pan.'],
    ['双击或点重置复原', 'Double-click or reset', '双击、Esc 或重置。', 'Double-click, Esc, reset.'],
    ['左右旋转 90°', 'Rotate 90°', '工具栏旋转 90°。', 'Rotate via bar.']
  ]) sec.appendChild(h('div', R, h('div', `${R}__text`, h('span', `${R}__label`, L(zl, elab)), h('span', `${R}__hint`, L(zh, eh)))));
}

export function createViewerModule({ storage: store = defStore, router: routeBus = defRouter } = {}) {
  const [mSc, sSc, wSc, dSc] = [0, 0, 0, 0].map(createScope);
  let enabled = store.get(STORAGE_KEYS.VIEWER_ENABLED) !== '0';
  let inited, dead, active, menuOpen, paused, waiting, noClick, modEl, curEl, dragEl, xfEl, dragRaf, bar, zoomEl, barBtns = [];
  let st = initState(), lastHref = loc()?.href || '', timers = {}, baseXf = new WeakMap(), lifted = new WeakSet(), sbBg = new WeakMap();
  const saved = new Map(), hidSibs = new Set(), ovNodes = new Set();

  const canAct = () => enabled && active && !paused && !menuOpen;
  const onPhoto = () => isPhotoRoute(loc()?.pathname);
  const syncZoom = () => { if (zoomEl) zoomEl.textContent = formatZoomPercent(st.scale); };
  const syncBar = () => { if (bar) bar.hidden = !canAct(); };
  const badPtr = (e) => e && st.pid != null && e.pointerId !== st.pid;
  const defer = (k, ms, fn) => { timers[k]?.(); timers[k] = fn ? sSc.timer(() => { timers[k] = null; fn(); }, ms) : null; };
  const curModal = () => { if (modEl?.isConnected) return modEl; const [m, b] = getDialog(curEl); return b ? null : m; };
  const layers = () => document.getElementById('layers');
  const stopWait = () => { waiting = 0; wSc.dispose(); };
  const clrSes = () => { noClick = 0; dragRaf = null; timers = {}; sSc.dispose(); };
  const leave = () => { stopWait(); active && detach(); };
  const showSibs = () => { if (!hidSibs.size) return; hidSibs.forEach((s) => restore(s, 'opacity visibility pointer-events')); hidSibs.clear(); };

  function put(n, decls, imp) {
    const s = n?.style;
    if (!s) return;
    const rec = saved.get(n) || saved.set(n, new Map()).get(n), pri = imp ? 'important' : '';
    for (const p of decls.split(';')) {
      const [k, v] = p.split(':');
      rec.has(k) || rec.set(k, [gp(s, k), s.getPropertyPriority(k)]);
      setCss(s, k, v, pri);
    }
  }
  function restore(n, keys) {
    const rec = saved.get(n), s = n?.style;
    if (!rec) return;
    for (const k of keys ? keys.split(' ') : rec.keys()) {
      const o = rec.get(k);
      if (o) { s && setCss(s, k, o[0], o[1]); rec.delete(k); }
    }
    rec.size || saved.delete(n);
  }
  function pickEl(m, sb, grp) {
    const reuse = curEl?.isConnected && m?.contains(curEl);
    if (reuse && (isXf(st) || st.drag)) return curEl;
    const found = centerEl(m, curEl, sb, grp);
    if (found && found !== curEl) { curEl && restore(curEl, 'cursor'); dragEl = null; curEl = found; }
    else if (!reuse) return null;
    if (curEl && dragEl !== curEl) {
      dSc.dispose(); dragEl = curEl; put(curEl, 'cursor:grab');
      dSc.on(curEl, 'pointerdown', (e) => {
        if (!canAct() || e.button !== 0) return;
        stopEv(e);
        st = { ...st, drag: 1, moved: 0, ox: e.clientX, oy: e.clientY, sx: e.clientX - st.x, sy: e.clientY - st.y, pid: e.pointerId };
        put(curEl, 'cursor:grabbing');
        try { curEl.setPointerCapture?.(e.pointerId); } catch {}
      });
      dSc.on(curEl, 'dblclick', (e) => { if (canAct() && isXf(st)) { stopEv(e); reset(); } });
    }
    return curEl;
  }

  // 弹窗分层 10000/20000/30000（低于 --xtb-z-*）；先批量读取后批量写入避免强制同步回流
  function liftUI(m, sb, grp) {
    const ZC = 'z-index:20000', row = m.firstElementChild;
    const anc = (p, n) => {
      const out = [];
      for (let i = 0; i < n && p && p !== m && p !== row; i++, p = p.parentElement) {
        if ((sb && p.parentElement === sb.parentElement) || touches(curEl, p)) break;
        out.push(p);
      }
      return out;
    };

    // Batch Read
    let sbNew = false, sbStat = false, sbWantBg = false, bg = '';
    if (sb) {
      sbNew = !lifted.has(sb);
      if (sbNew) sbStat = css(sb).position === 'static';
      const h = box(sb).height;
      sbWantBg = h > 0 && h < vp()[1] * 4;
      if (sbWantBg) {
        bg = sbBg.get(sb) || '';
        if (!bg) { bg = opaqueBg(sb); sbBg.set(sb, bg); }
      }
    }
    const grpNew = Boolean(grp && !lifted.has(grp));
    const grpItems = grpNew ? anc(grp, 3).map((p) => [p, css(p).position === 'static']) : null;
    const btns = [];
    for (const b of qa(m, `${CLOSE_SEL},${tid('SideSheet_CloseButton')},button`)) {
      if (lifted.has(b) || touches(curEl, b) || sb?.contains(b) || b.closest('article') || grp?.contains(b)) continue;
      const r = box(b);
      if (!(r.width > 0 && r.height > 0 && r.width <= 90)) continue;
      btns.push([b, css(b).position === 'static', anc(b.parentElement, 2)]);
    }

    // Batch Write
    if (sb) {
      if (sbNew) { put(sb, sbStat ? 'z-index:30000;position:relative' : 'z-index:30000', 1); lifted.add(sb); }
      sbWantBg ? (!saved.get(sb)?.has('background-color') && put(sb, `background-color:${bg}`, 1)) : restore(sb, 'background-color');
    }
    if (grpNew) {
      for (const [p, stc] of grpItems) put(p, stc ? `${ZC};position:relative` : ZC, 1);
      put(grp, ACTION_CSS, 1);
      lifted.add(grp);
    }
    for (const [b, stc, ps] of btns) {
      put(b, `background-color:rgba(0,0,0,.5);border-radius:9999px;${ZC}${stc ? ';position:relative' : ''}`, 1);
      for (const p of ps) put(p, ZC, 1);
      lifted.add(b);
    }
  }
  function hideSibs(t, m, sb = sidebar(m, curEl), grp = actionGrp(m, sb)) {
    for (let n = t; n && n !== m && n !== document.body; n = n.parentElement) {
      for (const s of n.parentElement?.children || []) {
        if (s === n || touches(sb, s) || touches(grp, s) || s.tagName === 'BUTTON' || q(s, `${CLOSE_SEL},button[aria-label]`) || (s.tagName !== 'IMG' && !q(s, MEDIA_SEL))) continue;
        hidSibs.add(s); put(s, 'opacity:0;visibility:hidden;pointer-events:none', 1);
      }
    }
  }
  function placeBar(sb, grp) {
    if (!bar) return;
    const [vw, vh] = vp(), tx = anchorX(sb, grp) ?? vw / 2, bs = bar.style;
    const set = (k, v) => gp(bs, k) !== v && setCss(bs, k, v);
    set('left', Math.abs(tx - vw / 2) > 4 ? `${Math.round(tx)}px` : '');
    const r = grp && box(grp), rb = r && fin(r.bottom, r.top + r.height);
    set('bottom', r?.width > 0 && r.height > 0 && rb > vh - 84 ? `${Math.max(24, Math.round(vh - r.top + 12))}px` : '');
  }

  function writeXf(t, smooth) {
    const base = baseXf.get(t) || '', d = `translate3d(${st.x}px,${st.y}px,0) rotate(${st.rotate}deg) scale(${st.scale})`;
    put(t, `transform:${base ? base + ' ' : ''}${d};transition:${smooth ? 'transform .14s cubic-bezier(.22,1,.36,1)' : 'none'}`);
  }
  function applyXf(smooth = 0) {
    syncZoom();
    const m = curModal(), t = m && pickEl(m);
    if (!t) return;
    if (!baseXf.has(t)) { const v = gp(t.style, 'transform').trim(); baseXf.set(t, v !== 'none' ? v : ''); }
    if (!isXf(st) && !st.drag) { xfEl = null; showSibs(); return restore(t, XF_KEYS); }
    if (xfEl !== t) {
      const sb = sidebar(m, curEl), grp = actionGrp(m, sb), ovOps = [];
      for (let i = 0, n = t; i < 9 && n && n !== m && n !== document.body; i++, n = n.parentElement) {
        const s = n.style && css(n);
        if (!s) continue;
        const ov = [s.overflow, s.overflowX, s.overflowY].some((v) => v !== 'visible');
        const mk = [s.maskImage, s.webkitMaskImage, s.webkitMask].some((v) => v && v !== 'none');
        if (ov || mk) ovOps.push([n, ov, mk]);
      }
      for (const [n, ov, mk] of ovOps) {
        ovNodes.add(n);
        if (ov) put(n, 'overflow:visible', 1);
        if (mk) put(n, 'mask:none;-webkit-mask:none');
      }
      put(t, 'will-change:transform;z-index:10000');
      if (t.tagName === 'DIV' && t.style.backgroundImage) put(t, 'background-size:contain');
      hideSibs(t, m, sb, grp);
      xfEl = t;
    }
    writeXf(t, smooth && !st.drag);
  }
  function resetMedia() {
    dSc.dispose(); dragRaf?.(); dragRaf = null; dragEl = xfEl = null;
    showSibs();
    ovNodes.forEach((n) => restore(n, 'overflow overflow-x overflow-y mask -webkit-mask'));
    ovNodes.clear();
    curEl && restore(curEl, 'transform z-index transition will-change cursor background-size');
    curEl = null; baseXf = new WeakMap(); st = initState(); syncZoom();
  }
  function cleanup() {
    dSc.dispose(); dragRaf?.(); dragRaf = null; dragEl = xfEl = null;
    saved.forEach((_, n) => restore(n));
    hidSibs.clear(); ovNodes.clear(); baseXf = new WeakMap(); lifted = new WeakSet(); sbBg = new WeakMap(); st = initState(); syncZoom();
  }
  function reset() {
    st = initState(); xfEl = null; syncZoom(); showSibs();
    if (curEl) { restore(curEl, XF_KEYS); put(curEl, 'cursor:grab'); }
  }

  const step = (fn) => { if (!isXf(st) && !st.drag) { const m = curModal(); m && pickEl(m); } fn(); applyXf(1); };
  const zoomBy = (d) => step(() => { const n = clamp(Math.round((st.scale + d) * 1e4) / 1e4, .1, 8); st.scale = Math.abs(n - 1) <= SNAP_EPS ? 1 : n; });
  const rotBy = (d) => step(() => { st.rotate += d; });
  function endDrag(e, suppress) {
    if (!st.drag || badPtr(e)) return;
    const { moved, pid } = st;
    dragRaf?.(); dragRaf = null;
    st.drag = 0; st.pid = null;
    if (dragEl) { if (pid != null) try { dragEl.releasePointerCapture?.(pid); } catch {} put(dragEl, 'cursor:grab'); }
    if (suppress && moved) { noClick = 1; defer('sup', 0, () => { noClick = 0; }); }
    applyXf(0);
  }

  function syncBarLang() {
    if (!bar) return;
    bar.setAttribute('aria-label', L('看图增强工具栏', 'Image viewer toolbar'));
    for (const [b, zh, en] of barBtns) {
      const t = L(zh, en);
      b.setAttribute('aria-label', t);
      b.title = t;
    }
  }
  function ensureBar() {
    if (bar?.isConnected) return;
    const B = 'xtb-viewerbar', doc = document, old = q(doc, `.${B}`);
    if (old && old !== bar) try { old.remove(); } catch {}
    const stop = (e) => e.stopPropagation();
    barBtns = [];
    const btn = (ic, zh, en, fn) => {
      const t = L(zh, en);
      const b = el('button', { type: 'button', class: `${B}__btn`, 'aria-label': t, title: t, onClick: (e) => (stop(e), fn()) }, createSvgEl(ic, '', doc));
      barBtns.push([b, zh, en]);
      return b;
    };
    const sep = () => el('span', { class: `${B}__sep`, 'aria-hidden': 'true' });
    zoomEl = el('span', { class: `${B}__zoom` });
    bar = el('div', { class: B, role: 'toolbar', 'aria-label': L('看图增强工具栏', 'Image viewer toolbar'), hidden: true, onClick: stop },
      btn('zoomOut', '缩小', 'Zoom out', () => zoomBy(-.2)), zoomEl, btn('zoomIn', '放大', 'Zoom in', () => zoomBy(.2)), sep(),
      btn('rotLeft', '逆时针旋转 90°', 'Rotate left 90°', () => rotBy(-90)), btn('rotRight', '顺时针旋转 90°', 'Rotate right 90°', () => rotBy(90)), sep(),
      btn('reset', '重置', 'Reset', reset)
    );
    (doc.body || doc.documentElement).appendChild(bar);
  }

  const syncUI = (m) => { const sb = sidebar(m, curEl), grp = actionGrp(m, sb); pickEl(m, sb, grp); liftUI(m, sb, grp); placeBar(sb, grp); };
  function sync() {
    if (!enabled || dead) return;
    if (!onPhoto()) return leave();
    const [m, blocked] = getDialog(curEl);
    if (!m) { active && detach(); return waitModal(); }
    stopWait();
    if (!active || modEl !== m) return activate(m, blocked);
    if ((paused = blocked) && st.drag) endDrag();
    syncBar();
    paused || syncUI(m);
  }
  const onResize = () => {
    if (!active || timers.raf) return;
    typeof requestAnimationFrame === 'function' ? (timers.raf = sSc.raf(() => { timers.raf = null; active && sync(); })) : sync();
  };
  function waitModal() {
    if (waiting || !enabled || dead) return;
    const ly = layers(), target = ly || document.body;
    if (!target) return;
    waiting = 1;
    const ok = addObs(wSc, 0, () => {
      if (!enabled || dead || !onPhoto()) return stopWait();
      const [m, b] = getDialog(curEl); m && activate(m, b);
    }, [[target, ly ? MO_SUB : MO_CH]]);
    ok ? wSc.timer(stopWait, 3000) : stopWait();
  }
  function activate(m, blocked = 0) {
    stopWait();
    active && modEl !== m && (cleanup(), curEl = null);
    clrSes(); active = 1; modEl = m; paused = blocked;
    ensureBar();
    for (const [ev, fn, opts] of [
      ['wheel', (e) => {
        const cur = canAct() && onPhoto() && !bar?.contains(e.target) && curModal();
        if (!cur) return;
        const onCur = curEl?.isConnected && curEl.contains(e.target);
        if (!onCur && (sidebar(cur, curEl)?.contains(e.target) || scrollable(e.target, cur))) return;
        if (!onCur && !pickEl(cur)) return;
        e.preventDefault(); e.stopImmediatePropagation();
        st.scale = computeNextScale(st.scale, e.deltaY, e.deltaMode); applyXf(0);
      }, { passive: false }],
      ['pointermove', (e) => {
        if (!st.drag || badPtr(e)) return;
        if (!st.moved && computeDragMoved(st.ox, st.oy, e.clientX, e.clientY)) st.moved = 1;
        st.x = e.clientX - st.sx; st.y = e.clientY - st.sy;
        if (!dragRaf) {
          const flush = () => { dragRaf = null; if (!st.drag) return; xfEl === curEl ? writeXf(curEl, 0) : applyXf(0); };
          dragRaf = typeof requestAnimationFrame === 'function' ? sSc.raf(flush) : (flush(), null);
        }
      }],
      ['pointerup', (e) => endDrag(e, 1)], ['pointercancel', endDrag], ['blur', () => endDrag()],
      ['click', (e) => { if (noClick) { noClick = 0; defer('sup'); stopEv(e); } }, true],
      ['keydown', (e) => { if (canAct() && e.key === 'Escape' && !isEditable(e.target) && isXf(st)) { stopEv(e); e.stopImmediatePropagation?.(); reset(); } }, true],
      ['resize', onResize]
    ]) sSc.on(window, ev, fn, opts);
    const ly = layers();
    addObs(sSc, 0, () => active && !timers.mo && defer('mo', 200, () => active && sync()), [[m, MO_SUB], ly !== m ? [ly, MO_CH] : []]);
    addObs(sSc, 1, onResize, [[m]]);
    paused || syncUI(m);
    syncZoom(); syncBar();
  }
  function detach() {
    active = paused = 0; clrSes();
    bar && (bar.hidden = true, bar.style.cssText = '');
    cleanup(); curEl = modEl = null;
  }
  function onRoute() {
    if (dead) return;
    const href = loc()?.href || '';
    if (!enabled || !onPhoto()) return (lastHref = href, leave());
    const changed = href !== lastHref; lastHref = href;
    if (changed && active) modEl?.isConnected ? resetMedia() : (cleanup(), curEl = null);
    sync();
    if (changed && active) defer('recheck', 360, () => {
      if (canAct() && onPhoto() && loc().href === href && !isXf(st) && !st.drag) { const m = curModal(); m && syncUI(m); }
    });
  }

  return {
    id: 'viewer',
    get name() { return L('看图增强', 'Image Viewer'); },
    get desc() { return L('在 X 大图弹窗中支持滚轮缩放、自由拖拽与 90° 旋转。', 'Zoom, pan, and rotate images smoothly inside X photo modals.'); },
    icon: 'viewer',
    isEnabled: () => enabled,
    setEnabled(v) { store.set(STORAGE_KEYS.VIEWER_ENABLED, (enabled = Boolean(v)) ? '1' : '0'); enabled ? onRoute() : leave(); },
    buildPane,
    init() { if (!inited && !dead) { inited = 1; mSc.add(routeBus.onChange(onRoute)); onRoute(); } },
    tick() { if (enabled && !dead) !onPhoto() ? (active || waiting) && leave() : (!active || !modEl?.isConnected) && sync(); },
    onMenuToggle(open) { if ((menuOpen = Boolean(open)) && st.drag) endDrag(); syncBar(); },
    onLangChange: syncBarLang,
    destroy() { dead = 1; leave(); mSc.dispose(); try { bar?.remove(); } catch {} bar = zoomEl = null; barBtns = []; }
  };
}
