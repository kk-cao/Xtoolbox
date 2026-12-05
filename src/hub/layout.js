export const HUB_W = 40;
export const PANEL_W = 312;

export function getHubLogicalHeight(expanded, modCount = 4, hubW = HUB_W) {
  const w = Number.isFinite(hubW) && hubW > 0 ? hubW : HUB_W;
  const count = Number.isFinite(modCount) && modCount > 0 ? modCount : 0;
  return expanded ? w + 10 + count * 46 : w;
}

export function computeHubPos({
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
  const h = Number.isFinite(hubH) && hubH > 0
    ? hubH
    : (typeof expanded === 'boolean' ? getHubLogicalHeight(expanded, modCount, w) : w);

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

  const rawLeft = Number.isFinite(left) ? left : (safeVw - w - dockOffset);
  const maxLeft = Math.max(margin, safeVw - w - margin);
  const clampedLeft = Math.max(margin, Math.min(maxLeft, rawLeft));
  return {
    left: clampedLeft,
    top: clampedTop,
    right: null,
    dockRight: false
  };
}

export function computeMenuPos({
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
  const openLeft = (hr.left + hr.width / 2) > safeVw / 2;

  const rawLeft = openLeft ? (hr.left - gap - effectiveW) : (hr.right + gap);
  const maxLeft = Math.max(margin, safeVw - effectiveW - margin);
  const left = Math.max(margin, Math.min(maxLeft, rawLeft));

  const maxTop = Math.max(margin, safeVh - effectiveH - margin);
  const top = Math.max(margin, Math.min(maxTop, Number.isFinite(hr.top) ? hr.top : margin));

  let rawAy = 26;
  if (btnRect && Number.isFinite(btnRect.top) && Number.isFinite(btnRect.height)) {
    rawAy = btnRect.top + btnRect.height / 2 - top;
  }
  const ay = effectiveH >= 44
    ? Math.max(22, Math.min(effectiveH - 22, rawAy))
    : effectiveH / 2;

  return { left, top, ay, openLeft, width: effectiveW };
}

export function computeToastPos({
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

  const hubOnRight = (hr.left + hr.width / 2) > safeVw / 2;
  const rawLeft = hubOnRight ? (hr.right - w) : hr.left;
  const maxLeft = Math.max(margin, safeVw - w - margin);
  const left = Math.max(margin, Math.min(maxLeft, rawLeft));

  return { left, top };
}

export function detectThemeFromRgb(bgString) {
  if (typeof bgString !== 'string') return null;
  const trimmed = bgString.trim();
  if (!trimmed || trimmed.toLowerCase() === 'transparent') return null;

  const match = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
  );
  if (!match) return null;

  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;

  if (match[4] !== undefined) {
    const alpha = match[4].endsWith('%') ? parseFloat(match[4]) / 100 : Number(match[4]);
    if (!Number.isFinite(alpha) || alpha <= 0) return null;
  }

  if (Math.round(r) === 21 && Math.round(g) === 32 && Math.round(b) === 43) return 'dim';
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness < 128 ? 'dark' : 'light';
}

export function computeTopBtnPos({
  vw,
  colRect = null,
  fallbackTimelineWidth = 600
}) {
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1024;
  const maxLeft = Math.max(16, safeVw - 50);

  let targetLeft;
  if (
    colRect &&
    Number.isFinite(colRect.right) &&
    (colRect.width === undefined || colRect.width > 0)
  ) {
    targetLeft = Math.max(16, Math.min(maxLeft, colRect.right + 12));
  } else {
    const tw = Number.isFinite(fallbackTimelineWidth) && fallbackTimelineWidth > 0 ? fallbackTimelineWidth : 600;
    targetLeft = Math.max(16, Math.min(maxLeft, (safeVw / 2) + (tw / 2) + 12));
  }

  return {
    left: targetLeft,
    bottom: targetLeft > safeVw - 135 ? 86 : 28
  };
}
