function maybeThrow(spec) {
  if (!spec) return;
  if (typeof spec === 'function') throw spec();
  throw spec;
}

export function createMockStorage(initial = {}, opts = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
  return {
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
    getItem(k) {
      maybeThrow(opts.throwOnGet);
      const key = String(k);
      return store.has(key) ? store.get(key) : null;
    },
    setItem(k, v) {
      maybeThrow(opts.throwOnSet);
      store.set(String(k), String(v));
    },
    removeItem(k) {
      maybeThrow(opts.throwOnRemove);
      store.delete(String(k));
    },
    clear() {
      store.clear();
    },
    dump() {
      return Object.fromEntries(store);
    }
  };
}

export function createMockGmApi(initial = {}, opts = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getValue(k, def) {
      maybeThrow(opts.throwOnGet);
      return store.has(k) ? store.get(k) : def;
    },
    setValue(k, v) {
      maybeThrow(opts.throwOnSet);
      store.set(k, v);
    },
    deleteValue(k) {
      maybeThrow(opts.throwOnDelete);
      store.delete(k);
    },
    dump() {
      return Object.fromEntries(store);
    }
  };
}

export function createMockHistoryEnv(initialUrl = 'https://x.com/home') {
  const location = { href: initialUrl };
  const listeners = new Map();

  function updateUrl(url) {
    if (url !== undefined && url !== null) {
      location.href = new URL(String(url), location.href).href;
    }
  }

  const history = {
    pushState(_state, _title, url) {
      updateUrl(url);
      return 'pushed';
    },
    replaceState(_state, _title, url) {
      updateUrl(url);
      return 'replaced';
    }
  };

  const win = {
    location,
    history,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(type) {
      for (const fn of Array.from(listeners.get(type) || [])) {
        fn({ type });
      }
    }
  };

  return {
    pageWindow: { location, history },
    win,
    location,
    history,
    setHref(url) {
      updateUrl(url);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    }
  };
}
