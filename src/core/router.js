import { pageWindow as defaultPageWindow, patchPageMethod } from './shared.js';

export function createRouter(
  pw = defaultPageWindow,
  win = typeof window !== 'undefined' ? window : null
) {
  const listeners = new Set();
  let started = false;
  let destroyed = false;
  let restorePush = null;
  let restoreReplace = null;

  function getHref() {
    try {
      return win?.location?.href ?? pw?.location?.href ?? '';
    } catch {
      return '';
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
          // Isolate callback errors so one module never breaks others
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
      restorePush = patchPageMethod(pw.history, 'pushState', (orig) => function (...args) {
        const res = orig.apply(this, args);
        notifyIfChanged();
        return res;
      });
      restoreReplace = patchPageMethod(pw.history, 'replaceState', (orig) => function (...args) {
        const res = orig.apply(this, args);
        notifyIfChanged();
        return res;
      });
    }

    try { win?.addEventListener?.('popstate', notifyIfChanged); } catch {}
    try { win?.addEventListener?.('hashchange', notifyIfChanged); } catch {}
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  function destroy() {
    destroyed = true;
    if (started) {
      started = false;
      try { restorePush?.(); } catch {}
      try { restoreReplace?.(); } catch {}
      restorePush = null;
      restoreReplace = null;
      try { win?.removeEventListener?.('popstate', notifyIfChanged); } catch {}
      try { win?.removeEventListener?.('hashchange', notifyIfChanged); } catch {}
    }
    listeners.clear();
  }

  return { getHref, start, onChange, destroy };
}

export const router = createRouter();
