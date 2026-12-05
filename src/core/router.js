import { pageWindow as defaultPageWindow, patchPageMethod } from './shared.js';

export function createRouter(pw = defaultPageWindow, win = typeof window !== 'undefined' ? window : null) {
  const listeners = new Set();
  let started = false, destroyed = false, restores = [];

  const getHref = () => {
    try { return win?.location?.href ?? pw?.location?.href ?? ''; } catch { return ''; }
  };
  let lastHref = getHref();

  const notify = () => {
    const nextHref = getHref();
    if (nextHref === lastHref) return;
    const prevHref = lastHref;
    lastHref = nextHref;
    queueMicrotask(() => {
      if (destroyed) return;
      for (const fn of [...listeners]) { try { fn(nextHref, prevHref); } catch {} }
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
        for (const m of ['pushState', 'replaceState']) {
          restores.push(patchPageMethod(pw.history, m, (orig) => function (...args) {
            const res = orig.apply(this, args);
            notify();
            return res;
          }));
        }
      }
      try { win?.addEventListener?.('popstate', notify); } catch {}
      try { win?.addEventListener?.('hashchange', notify); } catch {}
    },
    onChange(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    destroy() {
      destroyed = true;
      if (started) {
        started = false;
        restores.forEach((r) => { try { r(); } catch {} });
        restores = [];
        try { win?.removeEventListener?.('popstate', notify); } catch {}
        try { win?.removeEventListener?.('hashchange', notify); } catch {}
      }
      listeners.clear();
    }
  };
}

export const router = createRouter();
