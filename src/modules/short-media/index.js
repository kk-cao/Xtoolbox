import {
  L, STORAGE_KEYS, Z_INDEX, buildSection, buildSegmentedRow, buildSliderRow, buildSwitchRow,
  createScope, el, injectStyle, pageWindow, patchPageMethod, storage
} from '../../core/shared.js';
import { router } from '../../core/router.js';

const KEY = STORAGE_KEYS.MEDIA_STATE, H_VAR = '--xtb-media-h', C_SKIP = 'xtb-media-skip', C_FS = 'xtb-media-fs';
const DEF_H = 180, MIN_H = 72, MAX_H = 360;
const dt = (k) => `[data-testid='${k}']`;
const [VP, VC, TP, CW, CL, CS, AC1, AC2, SS] =
  'videoPlayer,videoComponent,tweetPhoto,card.wrapper,card.layoutLarge.media,card.layoutSmall.media,article-cover-image,articleCoverImage,ScrollSnap-List'.split(',').map(dt);
const PH = "a[href*='/photo/']", ART_L = ["a[href*='/article/']", "a[href*='/i/article/']"], ART_SEL = ART_L.join(', ');
const TONE = "div[style*='--article-tone']", MAIN_ART = 'main article:not(article article)';
const MODALS = ['#layers', '[role="dialog"]', '[aria-modal="true"]'], FS = [':fullscreen', ':-webkit-full-screen'];
const VIDEO_SEL = `${VP}, ${VC}`, MODAL_SEL = MODALS.join(', '), COVER_SEL = `${CL}, ${AC1}, ${AC2}, ${TONE}`;
const PHOTO_ROUTE_RE = /^\/[^/]+\/(?:status\/\d+\/photo(?:\/\d+)?|photo|header_photo)\/?$/;
const BAKED = Object.freeze({
  height: DEF_H, fitMode: true, timeline: true, comments: true,
  noAutoplay: true, detailFull: true, cards: true, hoverPreview: true, enabled: false
});

export function clampH(v) {
  if (v == null || v === '' || typeof v === 'boolean' || typeof v === 'symbol') return DEF_H;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(MIN_H, Math.min(MAX_H, Math.round(n))) : DEF_H;
}

export function createAutoplayBlockedError(pw = pageWindow) {
  const D = pw?.DOMException || (typeof DOMException === 'function' ? DOMException : null);
  if (typeof D === 'function') try { return new D('Autoplay blocked', 'NotAllowedError'); } catch {}
  return Object.assign(new (pw?.Error || Error)('Autoplay blocked'), { name: 'NotAllowedError' });
}

export function buildShortMediaCss(state = BAKED) {
  const h = clampH(state?.height), fitMode = state?.fitMode !== false;
  const fit = fitMode ? 'contain' : 'cover', H = `var(${H_VAR})`, fitH = `height: ${fitMode ? 'auto' : H}`;
  const ON = 'html.xtb-media-on', S = (k) => `[style*='${k}']`, dh = (x) => `div:has(> ${x})`;
  const ART_CARD = `${ON}:not(.${C_FS}-active) ${MAIN_ART}:not(.${C_SKIP}):not(.${C_FS})${MODALS.map((m) => `:not(${m} *)`).join('')}`;
  const ART = `${ART_CARD}${FS.map((f) => `:not(:has(${f}))`).join('')}`;
  const G2 = ":not(:has([role='group'])):not(:has([lang]))", G3 = `${G2}:not(:has(article))`;
  const IMG = "img:not([src*='/emoji/'])", PB = `div${S('padding-bottom')}`;
  const SAR = S('aspect-ratio'), AR = `div${SAR}`, NAR = `:not(${SAR})${G3}`;
  const BL = S('--x-carousel-bleed-limit'), CB = `div${BL}`, CBH = `${CB} > div:has(video, ${PH})`;
  const [MH, EH, OH, W1, H1, PB0, AR0, OC, OF, AS, OV, MN, FC, MW] = [
    `max-height: ${H}`, `height: ${H}`, 'overflow: hidden', 'width: 100%', 'height: 100%',
    'padding-bottom: 0', 'aspect-ratio: unset', 'object-position: center', `object-fit: ${fit}`,
    'align-self: stretch', 'overflow: visible', 'max-height: none', 'object-fit: contain', 'max-width: 100%'
  ];
  const VH = ['max-height: 100vh', H1, W1], H_WH = [MH, H1, W1], MO = [MH, OH], HM = [EH, MH];
  const VB = [MH, EH, W1, PB0, AR0], V2 = [VP, VC];

  const r = (pre, list, sep = ',\n') => list.map(([s, d]) =>
    `${(Array.isArray(s) ? s : [s]).map((x) => `${pre} ${x}`).join(sep)} { ${d.map((v) => `${v} !important;`).join(' ')} }`
  );

  // 保留 aspect-ratio，仅拉宽 padding-bottom 外层（单层 :has()），不碰内部 spacer
  const blocks = [
    `:root { ${H_VAR}: ${h}px; }`,
    ...r(ON, [
      [FS, [OV]],
      [FS.map((f) => `${f} video`), [...VH, FC]],
      [FS.flatMap((f) => V2.map((v) => `${f} ${v}`)), VH],
      [[`main article.${C_FS}`, ...FS.map((f) => `main article:has(${f})`)], [MN, OV]],
      [MODALS.flatMap((m) => [...V2, 'video'].map((v) => `${m} ${v}`)), [MN]]
    ], ', '),
    ...r(ART, [
      [[...V2, `${VP} > div`, `${VC} > div`], VB],
      [`${AR}:has(video)${G3}`, [...HM, MW, PB0]],
      [dh('video'), [...VB, OH]],
      ['video', [...H_WH, FC, OC]],
      [`${dh('video')} img`, [...H_WH, OF, OC]],
      [`${AR}:has(${PH})${G3}`, [...HM, MW, OH]],
      [[`${dh(PH)}${NAR}`, `${dh(`div > ${PH}`)}${NAR}`, `div:has(${PH})${NAR}:not(:has(a:not([href*='/photo/'])))`], MO],
      [[PH, TP], MO],
      [['', 'div > '].flatMap((d) => [PH, 'video'].map((t) => `${dh(`${d}${PB} ${t}`)}${G3}`)), [AS, W1]],
      [[`${PB}:has(${SS})${G2}`, `${PB}:has(${BL})${G2}`, `${PB}:has(video)${G3}`, `${PB}:has(${PH})${G3}`], [PB0, AS, W1, ...HM, OH]],
      [[`${dh(SS)}:not(${TP})${G2}`, `${dh(CB)}${G2}`, CB, CBH, `${CBH} > div`], [PB0, ...HM, 'overflow-y: hidden']],
      [[SS, `${SS} > [role='presentation']`, `${SS} ${TP}`], HM],
      [[`${TP} img`, `${PH} img`], [OF, OC, MH, W1, fitH]],
      [`${TP} div${S('background-image')}`, [`background-size: ${fit}`, 'background-position: center', 'background-repeat: no-repeat']]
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
  return blocks.join('\n');
}

function loadState(store) {
  const next = { ...BAKED }, saved = store.getJson(KEY, null, (v) => v && typeof v === 'object' && !Array.isArray(v));
  if (!saved) return next;
  if (saved.height !== undefined) next.height = clampH(saved.height);
  for (const k in BAKED) if (k !== 'height' && typeof saved[k] === 'boolean') next[k] = saved[k];
  return next;
}

function isGif(v) {
  if (!v) return false;
  if (v.loop || v.hasAttribute?.('loop')) return true;
  const h = v.closest?.(VIDEO_SEL);
  return Boolean(h?.querySelector && (h.querySelector("[aria-label*='GIF'], [data-testid*='gif']") || [...h.querySelectorAll('span')].some((s) => (s.textContent || '').trim() === 'GIF')));
}

function isMainArt(art, id, idx) {
  const q = (s) => art.querySelector(s), qa = (s) => [...art.querySelectorAll(s)];
  const own = (n) => n.closest('article') === art && !n.closest(`${dt('quoteTweet')}, div[role='link']`);
  const has = (a, s) => (a?.getAttribute('href') || '').includes(s);
  if (qa('time').some((t) => own(t) && has(t.closest('a'), `/status/${id}`))) return true;
  if (qa(`a[href*='/status/${id}']`).some(own)) return true;
  if (idx !== 0) return false;
  const ft = q('time'), fa = ft && own(ft) ? ft.closest('a') : null;
  if (fa) return has(fa, id);
  const any = q("a[href*='/status/']");
  return !any || has(any, id);
}

const hasMedia = (recs) => recs.some((r) =>
  [...(r.addedNodes || [])].some((n) => n?.nodeType === 1 && (n.matches?.('article, video') || n.querySelector?.('article, video')))
);

export function createShortMediaModule(deps = {}) {
  const store = deps.storage || storage, pw = deps.pageWindow || pageWindow, route = deps.router || router;
  const { doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null } = deps;

  const st = loadState(store), scope = createScope(), allow = new WeakMap(), bound = new WeakSet();
  let early = false, ready = false, obs = null, oMain = null, offR = null, lastPath = '';
  let pBox = null, pImg = null, offH = null, hImg = null, hHost = null, reqSeq = 0, nodes = [];

  const rt = () => doc?.documentElement;
  const qAll = (s) => doc?.querySelectorAll(s) || [];
  const save = () => store.setJson(KEY, st);
  const fsEl = () => doc?.fullscreenElement || doc?.webkitFullscreenElement || null;
  const inFs = (n) => { const f = fsEl(); return Boolean(f && (f === n || f.contains?.(n))); };
  const setHVar = (h) => rt()?.style.setProperty(H_VAR, `${clampH(h)}px`);
  const path = () => { try { return win?.location?.pathname || pw?.location?.pathname || ''; } catch { return ''; } };
  const canPrev = () => st.enabled && st.hoverPreview && !PHOTO_ROUTE_RE.test(path());
  const stopObs = () => { try { obs?.disconnect(); } catch {} obs = oMain = null; };
  const stopRun = () => { hidePrev(); offR?.(); offR = null; stopObs(); };

  function apply() {
    const r = rt();
    if (!r) return;
    injectStyle('xtb-media-styles', st.enabled ? buildShortMediaCss(st) : '', doc);
    st.enabled ? setHVar(st.height) : r.style.removeProperty(H_VAR);
    r.classList.toggle('xtb-media-on', !!st.enabled);
  }

  function allowVideo(v, ms = 1500) {
    if (!v) return;
    allow.set(v, Math.max(allow.get(v) || 0, Date.now() + ms));
    if (bound.has(v) || typeof v.addEventListener !== 'function') return;
    bound.add(v);
    const evs = ['emptied', 'loadstart'], off = () => {
      allow.delete(v); bound.delete(v);
      evs.forEach((e) => { try { v.removeEventListener(e, off); } catch {} });
    };
    try { evs.forEach((e) => v.addEventListener(e, off)); } catch { bound.delete(v); }
  }

  const allowTree = (n) => {
    if (!n) return;
    if (n.tagName === 'VIDEO') allowVideo(n);
    for (const v of n.querySelectorAll?.('video') || []) allowVideo(v);
  };

  function canPlay(v, touch) {
    if (v?.closest?.(MODAL_SEL)) return true;
    const fs = inFs(v), playing = Number(v?.currentTime) > 0.3;
    if (fs || playing) { if (touch) allowVideo(v); return true; }
    return isGif(v) || (Boolean(v) && (allow.get(v) || 0) >= Date.now());
  }

  function syncFs() {
    const r = rt();
    if (!r) return;
    const fs = fsEl();
    r.classList.toggle(`${C_FS}-active`, Boolean(fs));
    if (fs) {
      (fs.closest?.('article:not(article article)') || fs.closest?.('article'))?.classList.add(C_FS);
      allowTree(fs);
    } else for (const n of qAll(`.${C_FS}`)) n.classList.remove(C_FS);
  }

  function decorate() {
    const arts = qAll(MAIN_ART);
    if (!st.enabled) { for (const a of arts) a.classList.remove(C_SKIP); return; }
    const p = path();
    if (PHOTO_ROUTE_RE.test(p)) return;
    lastPath = p;
    const id = p.match(/\/status\/(\d+)/)?.[1] || null;
    for (let i = 0; i < arts.length; i++) {
      const a = arts[i];
      if (a.closest?.(MODAL_SEL)) { a.classList.remove(C_SKIP); continue; }
      a.classList.toggle(C_SKIP, !id ? !st.timeline : (isMainArt(a, id, i) ? st.detailFull : !st.comments));
    }
    if (!st.noAutoplay) return;
    for (const v of qAll('main video')) {
      if (canPlay(v, false)) continue;
      v.autoplay = false;
      try { v.removeAttribute('autoplay'); } catch {}
      if (!v.paused) try { v.pause(); } catch {}
    }
  }

  const schedule = () => {
    if (offR) return;
    typeof requestAnimationFrame === 'function' ? (offR = scope.raf(() => { offR = null; decorate(); })) : decorate();
  };

  function connectObs() {
    const main = st.enabled && typeof MutationObserver === 'function' ? doc?.querySelector('main') : null;
    if (!main) { stopObs(); return; }
    if (obs && oMain === main && oMain.isConnected) return;
    stopObs();
    oMain = main;
    obs = new MutationObserver((recs) => st.enabled && hasMedia(recs) && schedule());
    try { obs.observe(main, { childList: true, subtree: true }); } catch { stopObs(); return; }
    schedule();
  }

  const refresh = (persist) => { if (persist) save(); apply(); if (st.enabled) { connectObs(); schedule(); } };

  function hidePrev() {
    offH?.(); offH = null; reqSeq += 1; hImg = hHost = null;
    if (pBox) pBox.style.opacity = '0';
  }

  function showPreview(img) {
    const { naturalWidth: nw, naturalHeight: nh } = img || {};
    if (!canPrev() || !doc || !img?.isConnected || !nw || !nh) return;
    if (!pBox) {
      pImg = el('img', { $doc: doc, style: 'display:block;width:100%;height:100%;object-fit:contain' });
      pBox = el('div', {
        $doc: doc, id: 'xtb-hover-preview',
        style: `position:fixed;left:0;top:0;z-index:${Z_INDEX.SM_HOVER_PREVIEW};pointer-events:none;border-radius:12px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.18);background:#000;opacity:0;transition:opacity .14s ease`
      }, pImg);
    }
    if (!pBox.isConnected) { const m = doc.body || rt(); if (!m) return; m.appendChild(pBox); }

    const { round: rd, min, max } = Math, r = img.getBoundingClientRect(), s = pBox.style;
    const vw = rt()?.clientWidth || win?.innerWidth || 1280, vh = win?.innerHeight || 800;
    const sc = min(min(720, rd(vw * 0.56)) / nw, rd(vh * 0.84) / nh, 1.4), w = rd(nw * sc), h = rd(nh * sc);
    const mr = (doc.querySelector(dt('primaryColumn')) || doc.querySelector('main') || img).getBoundingClientRect();
    const px = (a, b, p, g) => vw - b >= w + p ? b + g : a >= w + p ? a - w - g : null;
    const left = px(mr.left, mr.right, 28, 16) ?? px(r.left, r.right, 20, 14) ?? max(12, rd((vw - w) / 2));
    const top = max(12, min(vh - h - 12, rd(r.top + r.height / 2 - h / 2)));

    Object.assign(s, { width: `${w}px`, height: `${h}px`, left: `${left}px`, top: `${top}px` });
    const src = img.currentSrc || img.src;
    if (!src) return;
    const id = ++reqSeq;
    if (pImg.src === src && pImg.complete && pImg.naturalWidth) { pImg.onload = null; s.opacity = '1'; return; }
    s.opacity = '0';
    pImg.onload = () => { if (id === reqSeq && hImg === img && canPrev() && pBox?.isConnected) s.opacity = '1'; };
    pImg.src = src;
  }

  function resolvePreview(t) {
    const cl = (n, s) => n?.closest?.(s);
    if (!t || t.nodeType !== 1 || cl(t, MODAL_SEL)) return null;
    const host = cl(t, `${TP}, ${COVER_SEL}`);
    const img = t.tagName === 'IMG' ? t : host?.querySelector?.('img') || cl(t, `${PH}, ${ART_SEL}`)?.querySelector?.('img');
    if (!img || img.tagName !== 'IMG' || cl(img, MODAL_SEL) || (img.getAttribute?.('src') || img.src || '').includes('/emoji/')) return null;
    const art = cl(img, MAIN_ART);
    if (!art || art.classList.contains(C_SKIP)) return null;
    const ok = cl(img, `${TP}, ${PH}`) || (st.cards && cl(img, `${CW}, ${COVER_SEL}, ${ART_SEL}`));
    return ok ? [img, host || img] : null;
  }

  function onOver(e) {
    if (!canPrev()) { if (hImg) hidePrev(); return; }
    const hit = resolvePreview(e?.target);
    if (!hit) { if (hImg && (!hHost?.isConnected || !hHost.contains?.(e?.target))) hidePrev(); return; }
    const [img, host] = hit, r = img.getBoundingClientRect();
    if (r.width < 40 || r.height < 36 || hImg === img) return;
    hidePrev(); hImg = img; hHost = host;
    offH = scope.timer(() => { offH = null; if (hImg === img) showPreview(img); }, 240);
  }

  function onOut(e) {
    if (!hImg) return;
    const rel = e?.relatedTarget;
    if (!hHost?.contains?.(rel) && (!rel || e?.target === hImg || (e?.target && hHost?.contains?.(e.target)))) hidePrev();
  }

  function initEarly() {
    if (early) return;
    early = true;
    const proto = pw?.HTMLMediaElement?.prototype || pw?.HTMLVideoElement?.prototype;
    if (typeof proto?.play === 'function') {
      scope.add(patchPageMethod(proto, 'play', (orig) => function (...args) {
        if (!st.enabled || !st.noAutoplay) return orig.apply(this, args);
        const tag = typeof this?.tagName === 'string' ? this.tagName.toUpperCase() : '';
        if ((tag && tag !== 'VIDEO') || canPlay(this, true)) return orig.apply(this, args);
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
      ['click', onAct, true], ['pointerdown', onAct, true], ['fullscreenchange', syncFs], ['webkitfullscreenchange', syncFs],
      ['pointerover', onOver, true], ['pointerout', onOut, true], ['pointerdown', hidePrev, true]
    ]) scope.on(doc, ...a);
    scope.on(win, 'scroll', hidePrev, { capture: true, passive: true });
    scope.on(win, 'blur', hidePrev);
    scope.add(route?.onChange?.(() => {
      hidePrev();
      if (!st.enabled) return;
      const p = path();
      if (PHOTO_ROUTE_RE.test(p)) return;
      if (p !== lastPath) { lastPath = p; connectObs(); schedule(); }
    }));
    if (st.enabled) { connectObs(); schedule(); }
  }

  function buildPane(body) {
    if (!body) return;
    nodes.splice(0).forEach((n) => n.parentNode === body && body.removeChild(n));
    const addSec = (t) => { const s = buildSection(body, t); nodes.push(s); return s; };
    const setH = (v) => { st.height = clampH(v); save(); apply(); };

    const sizeSec = addSec();
    const slider = buildSliderRow(sizeSec, {
      label: L('最大媒体高度', 'Max media height'), min: MIN_H, max: MAX_H, step: 4, value: st.height,
      formatValue: (v) => `${v} px`,
      onInput: (v) => { st.height = clampH(v); setHVar(st.height); }, onChange: setH
    });
    buildSegmentedRow(sizeSec, {
      label: L('图片填充模式', 'Image fit mode'),
      hint: L('完整适应保留全图，铺满裁切填满容器', 'Contain keeps the full image; cover fills the frame'),
      value: st.fitMode ? 'contain' : 'cover',
      options: [{ label: L('完整适应', 'Contain'), value: 'contain' }, { label: L('铺满裁切', 'Cover'), value: 'cover' }],
      onChange: (v) => { st.fitMode = v === 'contain'; refresh(1); }
    });

    for (const [title, rows] of [
      [L('行为与交互', 'Playback & preview'), [
        ['noAutoplay', L('禁止视频自动播放', 'Disable video autoplay'), L('视频需手动点击才开始播放', 'Play timeline videos only on click')],
        ['hoverPreview', L('悬停原图预览', 'Hover preview'), L('鼠标停在缩略图上时在侧边浮出原图', 'Hover shortened images to preview full size')]
      ]],
      [L('生效范围', 'Apply to'), [
        ['timeline', L('时间线', 'Timeline')],
        ['comments', L('评论区', 'Replies')],
        ['cards', L('压缩外链卡片与文章封面', 'Compact link cards and article covers')],
        ['!detailFull', L('压缩详情页主帖媒体', 'Compact main post on detail page'), L('关闭时详情页主帖保持原始高度', 'Keep full height for the main post when off')]
      ]]
    ]) {
      const sec = addSec(title);
      for (const [raw, label, hint] of rows) {
        const inv = raw[0] === '!', k = inv ? raw.slice(1) : raw;
        buildSwitchRow(sec, {
          label, hint, checked: inv ? !st[k] : !!st[k],
          onChange: (v) => { st[k] = inv ? !v : v; if (k === 'hoverPreview' && !v) hidePrev(); refresh(1); }
        });
      }
    }

    const d = body.ownerDocument || doc;
    if (d) {
      nodes.push(body.appendChild(el('div', { $doc: d, class: 'xtb-actions' }, el('button', {
        $doc: d, type: 'button', class: 'xtb-btn xtb-btn--ghost xtb-btn--sm',
        text: L('恢复默认高度', 'Reset default height'),
        onClick: () => { slider.setValue(DEF_H); setH(DEF_H); }
      }))));
    }
  }

  function setEnabled(v) {
    st.enabled = !!v;
    if (st.enabled) return refresh(1);
    save(); apply(); stopRun(); decorate();
  }

  function destroy() {
    stopRun(); scope.dispose();
    try { pBox?.parentNode?.removeChild(pBox); } catch {}
    pBox = pImg = null;
    for (const n of qAll(`.${C_SKIP}, .${C_FS}`)) n.classList.remove(C_SKIP, C_FS);
    injectStyle('xtb-media-styles', '', doc);
    const r = rt();
    if (r) { r.style.removeProperty(H_VAR); r.classList.remove('xtb-media-on', `${C_FS}-active`); }
    nodes = []; early = ready = false; lastPath = '';
  }

  return {
    id: 'media',
    get name() { return L('媒体压缩', 'Compact Media'); },
    get desc() { return L('限制时间线图片、视频与文章封面高度，避免长图霸屏。', 'Cap media height in timelines and block video autoplay.'); },
    icon: 'media',
    isEnabled: () => !!st.enabled,
    setEnabled, initEarly, init, buildPane, destroy,
    tick: () => { if (!st.enabled) stopObs(); else if (!oMain?.isConnected) connectObs(); },
    onMenuToggle: (open) => { if (open) hidePrev(); }
  };
}
