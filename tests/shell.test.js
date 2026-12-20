import test from 'node:test';
import assert from 'node:assert/strict';

import { detectThemeFromRgb, isEditableTarget, createShell } from '../src/ui/shell.js';
import XTB_CSS from '../src/ui/tokens.css.js';
import { STORAGE_KEYS, createStorage } from '../src/core/shared.js';
import { createRouter } from '../src/core/router.js';
import { createMinimalModule } from '../src/modules/minimal/index.js';
import { createShortMediaModule } from '../src/modules/short-media/index.js';
import { createViewerModule } from '../src/modules/viewer/index.js';
import { createXBlockModule } from '../src/modules/xblock/index.js';
import { createMockStorage, createMockHistoryEnv } from './helpers/mem-env.js';

function createClassList(el) {
  const getSet = () => new Set(String(el._className || '').trim().split(/\s+/).filter(Boolean));
  const write = (set) => {
    el._className = Array.from(set).join(' ');
    if (el._className) el._attrs.set('class', el._className);
    else el._attrs.delete('class');
  };
  return {
    add(...names) {
      const set = getSet();
      for (const n of names) if (n) set.add(n);
      write(set);
    },
    remove(...names) {
      const set = getSet();
      for (const n of names) set.delete(n);
      write(set);
    },
    toggle(name, force) {
      const set = getSet();
      const shouldAdd = force === undefined ? !set.has(name) : Boolean(force);
      if (shouldAdd) set.add(name);
      else set.delete(name);
      write(set);
      return shouldAdd;
    },
    contains(name) {
      return getSet().has(name);
    }
  };
}

function matchesSimpleSelector(el, selector) {
  if (!el || el.nodeType !== 1) return false;
  const sel = selector.trim();
  if (!sel) return false;

  // Handle tag, .class, [attr], [attr="val"] combined in one simple selector
  let rest = sel;
  const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }

  while (rest.length > 0) {
    if (rest[0] === '.') {
      const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m) return false;
      if (!el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest[0] === '#') {
      const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
      if (!m) return false;
      if (el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest[0] === '[') {
      const m = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/.exec(rest);
      if (!m) return false;
      const actual = el.getAttribute(m[1]);
      if (actual === null) return false;
      if (m[2] !== undefined && actual !== m[2]) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function matchesSelector(el, selector) {
  const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const chain = part.split(/\s+/).filter(Boolean);
    if (chain.length === 0) continue;
    if (!matchesSimpleSelector(el, chain[chain.length - 1])) continue;
    if (chain.length === 1) return true;

    let cur = el.parentElement;
    let idx = chain.length - 2;
    while (cur && idx >= 0) {
      if (matchesSimpleSelector(cur, chain[idx])) idx -= 1;
      cur = cur.parentElement;
    }
    if (idx < 0) return true;
  }
  return false;
}

function createFakeDom(opts = {}) {
  const computedMap = new WeakMap();
  const rectMap = new WeakMap();
  const clientRectsMap = new WeakMap();
  const docCaptureListeners = new Map();
  const docBubbleListeners = new Map();
  const winListeners = new Map();
  const rafQueue = [];
  let nextRafId = 1;
  let scrollY = 0;
  let lastScrollTo = null;

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.children = [];
      this._attrs = new Map();
      this._className = '';
      this._textContent = '';
      this._innerHTML = '';
      this._listeners = new Map();
      this.style = {};
      this.hidden = false;
      this.checked = false;
      this.disabled = false;
      this.type = '';
      this.value = '';
      this.min = '';
      this.max = '';
      this.step = '';
      this.placeholder = '';
      this.classList = createClassList(this);
      this.dataset = new Proxy({}, {
        get: (_, prop) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          return this._attrs.has(attr) ? this._attrs.get(attr) : undefined;
        },
        set: (_, prop, val) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          this._attrs.set(attr, String(val));
          return true;
        },
        deleteProperty: (_, prop) => {
          const attr = 'data-' + String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          this._attrs.delete(attr);
          return true;
        }
      });

      if (this.tagName === 'TEMPLATE') {
        this.content = { firstElementChild: null };
      }
    }

    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }

    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length
        ? this.parentNode.children[idx + 1]
        : null;
    }

    get firstElementChild() {
      return this.children[0] || null;
    }

    get id() {
      return this._attrs.get('id') || '';
    }

    set id(v) {
      this._attrs.set('id', String(v));
    }

    get className() {
      return this._className;
    }

    set className(v) {
      this._className = String(v || '');
      if (this._className) this._attrs.set('class', this._className);
      else this._attrs.delete('class');
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }

    set textContent(v) {
      this.children = [];
      this._textContent = String(v ?? '');
    }

    get innerHTML() {
      return this._innerHTML;
    }

    set innerHTML(v) {
      this._innerHTML = String(v ?? '');
      if (this.tagName === 'TEMPLATE') {
        const m = /^<([a-zA-Z0-9_-]+)([^>]*)>/.exec(this._innerHTML.trim());
        if (m) {
          const child = new FakeElement(m[1], this.ownerDocument);
          const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
          let am;
          while ((am = attrRe.exec(m[2])) !== null) {
            child.setAttribute(am[1], am[2]);
          }
          child._innerHTML = this._innerHTML;
          this.content.firstElementChild = child;
        } else {
          this.content.firstElementChild = null;
        }
      }
    }

    setAttribute(k, v) {
      const key = String(k);
      const val = String(v);
      this._attrs.set(key, val);
      if (key === 'class') this._className = val;
      if (key === 'hidden') this.hidden = true;
    }

    getAttribute(k) {
      const key = String(k);
      return this._attrs.has(key) ? this._attrs.get(key) : null;
    }

    hasAttribute(k) {
      return this._attrs.has(String(k));
    }

    removeAttribute(k) {
      const key = String(k);
      this._attrs.delete(key);
      if (key === 'class') this._className = '';
      if (key === 'hidden') this.hidden = false;
    }

    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      if (!ref) return this.appendChild(child);
      const idx = this.children.indexOf(ref);
      if (idx < 0) return this.appendChild(child);
      child.parentNode = this;
      this.children.splice(idx, 0, child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (matchesSelector(ch, selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }

    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }

    getBoundingClientRect() {
      return rectMap.get(this) || { width: 0, height: 0, top: 0, left: 0 };
    }

    getClientRects() {
      if (clientRectsMap.has(this)) return clientRectsMap.get(this);
      return [{ width: 40, height: 20 }];
    }

    focus() {}

    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }

    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }

    dispatchEvent(evt) {
      const e = typeof evt === 'string' ? { type: evt } : { ...evt };
      e.target = e.target || this;
      e.defaultPrevented = false;
      e.propagationStopped = false;
      e.immediatePropagationStopped = false;
      e.preventDefault = () => { e.defaultPrevented = true; };
      e.stopPropagation = () => { e.propagationStopped = true; };
      e.stopImmediatePropagation = () => {
        e.propagationStopped = true;
        e.immediatePropagationStopped = true;
      };
      if (this.ownerDocument) {
        for (const fn of Array.from(docCaptureListeners.get(e.type) || [])) {
          if (e.immediatePropagationStopped) break;
          fn(e);
        }
        if (e.propagationStopped) return e;
      }
      let cur = this;
      while (cur && !e.propagationStopped) {
        e.currentTarget = cur;
        for (const fn of Array.from(cur._listeners.get(e.type) || [])) {
          if (e.immediatePropagationStopped) break;
          fn(e);
        }
        cur = cur.parentElement;
      }
      if (this.ownerDocument && !e.propagationStopped) {
        for (const fn of Array.from(docBubbleListeners.get(e.type) || [])) {
          if (e.immediatePropagationStopped) break;
          fn(e);
        }
      }
      return e;
    }

    click() {
      return this.dispatchEvent({ type: 'click' });
    }
  }

  const doc = {
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    getElementById(id) {
      const found = doc.documentElement.querySelector(`#${id}`);
      return found || null;
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    addEventListener(type, fn, capture = false) {
      const useCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
      const map = useCapture ? docCaptureListeners : docBubbleListeners;
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    },
    removeEventListener(type, fn, capture = false) {
      const useCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture);
      const map = useCapture ? docCaptureListeners : docBubbleListeners;
      map.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      const e = typeof evt === 'string' ? { type: evt } : { ...evt };
      e.defaultPrevented = false;
      e.propagationStopped = false;
      e.immediatePropagationStopped = false;
      e.preventDefault = () => { e.defaultPrevented = true; };
      e.stopPropagation = () => { e.propagationStopped = true; };
      e.stopImmediatePropagation = () => {
        e.propagationStopped = true;
        e.immediatePropagationStopped = true;
      };
      for (const fn of Array.from(docCaptureListeners.get(e.type) || [])) {
        if (e.immediatePropagationStopped) break;
        fn(e);
      }
      if (!e.propagationStopped) {
        for (const fn of Array.from(docBubbleListeners.get(e.type) || [])) {
          if (e.immediatePropagationStopped) break;
          fn(e);
        }
      }
      return e;
    }
  };

  doc.documentElement = new FakeElement('html', doc);
  doc.head = new FakeElement('head', doc);
  doc.body = new FakeElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  computedMap.set(doc.body, { backgroundColor: opts.bodyBg ?? 'rgb(0, 0, 0)' });
  computedMap.set(doc.documentElement, { backgroundColor: opts.htmlBg ?? 'rgb(0, 0, 0)' });

  const win = {
    get scrollY() {
      return scrollY;
    },
    set scrollY(v) {
      scrollY = v;
    },
    getComputedStyle(el) {
      return computedMap.get(el) || { backgroundColor: 'rgba(0, 0, 0, 0)', display: 'block', visibility: 'visible' };
    },
    scrollTo(arg) {
      lastScrollTo = arg;
      if (arg && typeof arg.top === 'number') scrollY = arg.top;
    },
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.push({ id, cb, cancelled: false });
      return id;
    },
    cancelAnimationFrame(id) {
      const item = rafQueue.find((q) => q.id === id);
      if (item) item.cancelled = true;
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(evt) {
      const e = typeof evt === 'string' ? { type: evt } : { ...evt };
      for (const fn of Array.from(winListeners.get(e.type) || [])) {
        fn(e);
      }
      return e;
    }
  };

  function flushRaf() {
    const batch = rafQueue.splice(0, rafQueue.length);
    for (const item of batch) {
      if (!item.cancelled) item.cb(0);
    }
  }

  function addPrimaryNav(navOpts = {}) {
    const header = doc.createElement('header');
    header.setAttribute('role', 'banner');
    const nav = doc.createElement('nav');
    nav.setAttribute('role', 'navigation');

    if (navOpts.width) {
      rectMap.set(nav, { width: navOpts.width, height: 600, top: 0, left: 0 });
    }

    if (navOpts.withProfile !== false) {
      const profile = doc.createElement('a');
      profile.setAttribute('data-testid', 'AppTabBar_Profile_Link');
      if (navOpts.profileLabel !== null) {
        const span = doc.createElement('span');
        span.textContent = navOpts.profileLabel ?? '个人资料';
        if (navOpts.labelHidden) {
          computedMap.set(span, { display: 'none', visibility: 'visible' });
        }
        profile.appendChild(span);
      }
      nav.appendChild(profile);
    }

    const postBtn = doc.createElement('a');
    postBtn.setAttribute('data-testid', 'SideNav_NewTweet_Button');
    nav.appendChild(postBtn);

    header.appendChild(nav);
    doc.body.appendChild(header);
    return { header, nav, postBtn };
  }

  return {
    doc,
    win,
    computedMap,
    rectMap,
    clientRectsMap,
    flushRaf,
    addPrimaryNav,
    getLastScrollTo: () => lastScrollTo,
    docListenerCount: (type) => (docCaptureListeners.get(type)?.size || 0) + (docBubbleListeners.get(type)?.size || 0),
    docCaptureListenerCount: (type) => docCaptureListeners.get(type)?.size || 0,
    winListenerCount: (type) => winListeners.get(type)?.size || 0
  };
}

function createFakeMods(initialEnabled = {}) {
  const defs = [
    { id: 'minimal', name: '极简布局', desc: '精简页面与导航', icon: 'minimal' },
    { id: 'media', name: '媒体压缩', desc: '收拢多图与视频高度', icon: 'media' },
    { id: 'viewer', name: '看图增强', desc: '滚轮缩放与旋转', icon: 'viewer' },
    { id: 'block', name: '关键词屏蔽', desc: '按词正则用户屏蔽', icon: 'block' }
  ];

  const menuCalls = [];
  const builtPanes = [];

  const mods = defs.map((d) => {
    let enabled = initialEnabled[d.id] ?? false;
    return {
      ...d,
      isEnabled: () => enabled,
      setEnabled: (v) => { enabled = Boolean(v); },
      buildPane: (paneBody) => {
        builtPanes.push(d.id);
        const sec = paneBody.ownerDocument.createElement('div');
        sec.className = 'xtb-section';
        sec.textContent = `section-${d.id}`;
        paneBody.appendChild(sec);
      },
      onMenuToggle: (open) => {
        menuCalls.push({ id: d.id, open });
      }
    };
  });

  return { mods, menuCalls, builtPanes };
}

test('detectThemeFromRgb 识别 dark/dim/light 与透明色', () => {
  assert.equal(detectThemeFromRgb('rgb(0, 0, 0)'), 'dark');
  assert.equal(detectThemeFromRgb('rgba(0, 0, 0, 1)'), 'dark');
  assert.equal(detectThemeFromRgb('#000000'), 'dark');

  assert.equal(detectThemeFromRgb('rgb(21, 32, 43)'), 'dim');
  assert.equal(detectThemeFromRgb('rgba(21, 32, 43, 1)'), 'dim');
  assert.equal(detectThemeFromRgb('#15202b'), 'dim');

  assert.equal(detectThemeFromRgb('rgb(255, 255, 255)'), 'light');
  assert.equal(detectThemeFromRgb('rgba(255, 255, 255, 1)'), 'light');
  assert.equal(detectThemeFromRgb('#ffffff'), 'light');

  assert.equal(detectThemeFromRgb('rgba(0, 0, 0, 0)'), null);
  assert.equal(detectThemeFromRgb('rgba(255, 255, 255, 0)'), null);
  assert.equal(detectThemeFromRgb('rgb(0 0 0 / 0%)'), null);
  assert.equal(detectThemeFromRgb('transparent'), null);
  assert.equal(detectThemeFromRgb(''), null);
  assert.equal(detectThemeFromRgb(null), null);
});

test('isEditableTarget 正确识别表单控件与 contentEditable 元素', () => {
  const { doc } = createFakeDom();
  const input = doc.createElement('input');
  const textarea = doc.createElement('textarea');
  const select = doc.createElement('select');
  const div = doc.createElement('div');

  assert.equal(isEditableTarget(input), true);
  assert.equal(isEditableTarget(textarea), true);
  assert.equal(isEditableTarget(select), true);
  assert.equal(isEditableTarget(div), false);
  assert.equal(isEditableTarget(null), false);

  const editableHost = doc.createElement('div');
  editableHost.setAttribute('contenteditable', 'true');
  const nestedSpan = doc.createElement('span');
  editableHost.appendChild(nestedSpan);
  assert.equal(isEditableTarget(editableHost), true);
  assert.equal(isEditableTarget(nestedSpan), true);

  const lockedChild = doc.createElement('div');
  lockedChild.setAttribute('contenteditable', 'false');
  editableHost.appendChild(lockedChild);
  assert.equal(isEditableTarget(lockedChild), false);

  const directProp = { tagName: 'DIV', isContentEditable: true };
  assert.equal(isEditableTarget(directProp), true);
});

test('createShell 主题同步、左侧导航挂载、紧凑模式与兜底浮钮互斥切换', async () => {
  const env = createFakeDom({ bodyBg: 'rgba(0, 0, 0, 0)', htmlBg: 'rgb(21, 32, 43)' });
  const histEnv = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(histEnv.pageWindow, histEnv.win);
  routeBus.start();
  const store = createStorage(createMockStorage());
  const { mods, builtPanes } = createFakeMods({ minimal: true });

  const shell = createShell(mods, { doc: env.doc, win: env.win, storage: store, router: routeBus });
  shell.mount();

  // 样式注入 + 主题回退 htmlBg -> dim
  assert.ok(env.doc.getElementById('xtb-ui-styles'));
  assert.equal(env.doc.documentElement.dataset.xtbTheme, 'dim');
  assert.deepEqual(builtPanes, ['minimal', 'media', 'viewer', 'block']);

  // 无 nav 时挂载兜底浮钮并设置 data-xtb-fab
  const fab = env.doc.querySelector('.xtb-fab');
  assert.ok(fab);
  assert.equal(env.doc.documentElement.hasAttribute('data-xtb-fab'), true);
  assert.equal(env.doc.querySelector('.xtb-nav'), null);
  assert.equal(fab.querySelector('.xtb-mark')?.classList.contains('xtb-mark--on'), true);

  // 左侧导航出现后，路由切换自动切回 .xtb-nav 并移除 .xtb-fab 和 data-xtb-fab
  const { nav } = env.addPrimaryNav({ width: 250 });
  env.computedMap.set(env.doc.body, { backgroundColor: 'rgb(255, 255, 255)' });
  histEnv.history.pushState({}, '', '/explore');
  await Promise.resolve();

  assert.equal(env.doc.documentElement.dataset.xtbTheme, 'light');
  assert.equal(env.doc.querySelector('.xtb-fab'), null);
  assert.equal(env.doc.documentElement.hasAttribute('data-xtb-fab'), false);

  const navEntry = env.doc.querySelector('.xtb-nav');
  assert.ok(navEntry);
  assert.equal(navEntry.getAttribute('data-active'), 'true');
  assert.equal(navEntry.classList.contains('xtb-nav--compact'), false);
  // 位于 AppTabBar_Profile_Link 之后、发帖按钮之前
  assert.equal(nav.children[0].getAttribute('data-testid'), 'AppTabBar_Profile_Link');
  assert.equal(nav.children[1], navEntry);
  assert.equal(nav.children[2].getAttribute('data-testid'), 'SideNav_NewTweet_Button');

  // 变窄触发 .xtb-nav--compact；入口脱离 DOM 后 tick() 自动重挂
  env.rectMap.set(nav, { width: 72, height: 600, top: 0, left: 0 });
  nav.removeChild(navEntry);
  assert.equal(navEntry.parentNode, null);
  shell.tick();
  assert.equal(navEntry.parentNode, nav);
  assert.equal(navEntry.classList.contains('xtb-nav--compact'), true);

  // nav 消失后 tick() 自动回退为 .xtb-fab 并恢复 data-xtb-fab
  const bannerHeader = nav.parentNode;
  bannerHeader.parentNode.removeChild(bannerHeader);
  shell.tick();
  assert.equal(env.doc.querySelector('.xtb-nav'), null);
  assert.ok(env.doc.querySelector('.xtb-fab'));
  assert.equal(env.doc.documentElement.hasAttribute('data-xtb-fab'), true);

  shell.destroy();
  routeBus.destroy();
});

test('createShell 控制中心 Alt+X / Esc / 遮罩关闭、Tab 记忆、开关隔离与状态圆点同步', () => {
  const env = createFakeDom({ bodyBg: 'rgb(0, 0, 0)' });
  env.addPrimaryNav({ width: 250 });
  const mockRaw = createMockStorage({
    [STORAGE_KEYS.UI_STATE]: JSON.stringify({ activeTab: 'viewer' })
  });
  const store = createStorage(mockRaw);
  const { mods, menuCalls } = createFakeMods({ viewer: true });

  const shell = createShell(mods, { doc: env.doc, win: env.win, storage: store });
  shell.mount();

  const overlay = env.doc.querySelector('.xtb-overlay');
  const navEntry = env.doc.querySelector('.xtb-nav');
  const headerMark = env.doc.querySelector('.xtb-brand .xtb-mark');

  // 恢复上次激活 tab=viewer
  assert.equal(env.doc.querySelector('.xtb-sidenav__item[data-tab="viewer"]').getAttribute('aria-selected'), 'true');
  assert.equal(env.doc.querySelector('.xtb-pane[data-pane="viewer"]').hidden, false);
  assert.equal(env.doc.querySelector('.xtb-pane[data-pane="minimal"]').hidden, true);
  assert.equal(navEntry.getAttribute('data-active'), 'true');
  assert.equal(headerMark.classList.contains('xtb-mark--on'), true);

  // 可编辑元素上的 Alt+X 不打开弹窗
  const input = env.doc.createElement('input');
  const ignoredEvt = env.doc.dispatchEvent({ type: 'keydown', key: 'x', altKey: true, target: input });
  assert.equal(ignoredEvt.defaultPrevented, false);
  assert.equal(overlay.classList.contains('is-open'), false);

  // 非编辑元素上的 Alt+X 打开弹窗并通知所有模块 onMenuToggle(true)
  const openEvt = env.doc.dispatchEvent({ type: 'keydown', key: 'x', altKey: true, target: env.doc.body });
  assert.equal(openEvt.defaultPrevented, true);
  assert.equal(overlay.classList.contains('is-open'), true);
  assert.equal(navEntry.getAttribute('aria-expanded'), 'true');
  assert.equal(menuCalls.filter((c) => c.open === true).length, 4);

  // 点击侧栏项内 .xtb-switch 只切换模块状态，不切 tab
  const viewerItem = env.doc.querySelector('.xtb-sidenav__item[data-tab="viewer"]');
  const viewerSwitchInput = viewerItem.querySelector('input');
  viewerSwitchInput.checked = false;
  viewerSwitchInput.click();
  viewerSwitchInput.dispatchEvent({ type: 'change' });

  assert.equal(mods[2].isEnabled(), false);
  assert.equal(viewerItem.getAttribute('data-enabled'), 'false');
  assert.equal(env.doc.querySelector('.xtb-pane[data-pane="viewer"]').getAttribute('data-enabled'), 'false');
  // 所有模块均关闭 -> 状态圆点熄灭
  assert.equal(navEntry.getAttribute('data-active'), 'false');
  assert.equal(headerMark.classList.contains('xtb-mark--on'), false);

  // 点击 minimal 项的开关：不切 tab（仍在 viewer），但状态圆点亮起
  const minimalItem = env.doc.querySelector('.xtb-sidenav__item[data-tab="minimal"]');
  const minimalSwitchInput = minimalItem.querySelector('input');
  minimalSwitchInput.checked = true;
  minimalSwitchInput.click();
  minimalSwitchInput.dispatchEvent({ type: 'change' });

  assert.equal(mods[0].isEnabled(), true);
  assert.equal(viewerItem.getAttribute('aria-selected'), 'true');
  assert.equal(minimalItem.getAttribute('aria-selected'), 'false');
  assert.equal(navEntry.getAttribute('data-active'), 'true');
  assert.equal(headerMark.classList.contains('xtb-mark--on'), true);

  // 点击 block 侧栏项本身 -> 切换 tab 并持久化到 STORAGE_KEYS.UI_STATE
  const blockItem = env.doc.querySelector('.xtb-sidenav__item[data-tab="block"]');
  blockItem.click();
  assert.equal(blockItem.getAttribute('aria-selected'), 'true');
  assert.equal(env.doc.querySelector('.xtb-pane[data-pane="block"]').hidden, false);
  assert.equal(env.doc.querySelector('.xtb-pane[data-pane="viewer"]').hidden, true);
  assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'block' });

  // Esc 关闭弹窗并触发 onMenuToggle(false)
  env.doc.dispatchEvent({ type: 'keydown', key: 'Escape', target: env.doc.body });
  assert.equal(overlay.classList.contains('is-open'), false);
  assert.equal(navEntry.getAttribute('aria-expanded'), 'false');
  assert.equal(menuCalls.filter((c) => c.open === false).length, 4);

  // 再次打开后点击遮罩本体关闭
  shell.openModal();
  assert.equal(overlay.classList.contains('is-open'), true);
  overlay.dispatchEvent({ type: 'click', target: overlay });
  assert.equal(overlay.classList.contains('is-open'), false);

  shell.destroy();
});

test('createShell 回到顶部按钮、Banner 槽位与 Toast 生命周期', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const env = createFakeDom({ bodyBg: 'rgb(0, 0, 0)' });
  env.addPrimaryNav({ width: 250 });
  const store = createStorage(createMockStorage());
  const { mods } = createFakeMods();

  const shell = createShell(mods, { doc: env.doc, win: env.win, storage: store });
  shell.mount();

  // 回到顶部按钮：scrollY > 500 经 rAF 显示，点击平滑回顶
  const scrollBtn = env.doc.querySelector('.xtb-scrolltop');
  assert.ok(scrollBtn);
  assert.equal(scrollBtn.classList.contains('is-visible'), false);
  env.win.scrollY = 620;
  env.win.dispatchEvent({ type: 'scroll' });
  assert.equal(scrollBtn.classList.contains('is-visible'), false);
  env.flushRaf();
  assert.equal(scrollBtn.classList.contains('is-visible'), true);
  scrollBtn.click();
  assert.deepEqual(env.getLastScrollTo(), { top: 0, behavior: 'smooth' });

  // Banner 渲染在 .xtb-pane__head 之后、.xtb-section 之前
  let primaryClicked = 0;
  let ghostClicked = 0;
  shell.host.showBanner('block', {
    id: 'sync-warn',
    text: '云端规则有更新',
    tone: 'warn',
    ghostLabel: '稍后',
    onGhost: () => { ghostClicked += 1; },
    primaryLabel: '拉取',
    onPrimary: () => { primaryClicked += 1; }
  });

  const blockPane = env.doc.querySelector('.xtb-pane[data-pane="block"]');
  assert.equal(blockPane.children[0].classList.contains('xtb-pane__head'), true);
  assert.equal(blockPane.children[1].classList.contains('xtb-banner'), true);
  assert.equal(blockPane.children[1].classList.contains('xtb-banner--warn'), true);
  assert.equal(blockPane.children[2].classList.contains('xtb-section'), true);

  blockPane.querySelector('.xtb-btn--ghost').click();
  blockPane.querySelector('.xtb-btn--secondary').click();
  assert.equal(ghostClicked, 1);
  assert.equal(primaryClicked, 1);

  shell.host.clearBanner('block', 'sync-warn');
  assert.equal(blockPane.querySelector('.xtb-banner'), null);

  // Toast 生命周期：下一帧 .is-in -> 1800ms 移除 .is-in -> 260ms 后删节点
  const toast = shell.host.showToast('已保存配置', 'ok');
  const toastHost = env.doc.querySelector('.xtb-toast-host');
  assert.ok(toastHost);
  assert.equal(toast.classList.contains('xtb-toast--ok'), true);
  assert.equal(toast.classList.contains('is-in'), false);

  env.flushRaf();
  assert.equal(toast.classList.contains('is-in'), true);

  t.mock.timers.tick(1800);
  assert.equal(toast.classList.contains('is-in'), false);
  assert.equal(toast.parentNode, toastHost);

  t.mock.timers.tick(260);
  assert.equal(toast.parentNode, null);

  // destroy 彻底清理 DOM 与事件监听
  shell.destroy();
  assert.equal(env.doc.querySelector('.xtb-overlay'), null);
  assert.equal(env.doc.querySelector('.xtb-nav'), null);
  assert.equal(env.doc.querySelector('.xtb-scrolltop'), null);
  assert.equal(env.docListenerCount('keydown'), 0);
  assert.equal(env.winListenerCount('scroll'), 0);
});

test('终审回归：Escape 捕获阻断传播、父级隐藏/开关即时刷新 compact、color-scheme 收敛与样式规则', () => {
  // P1 #6 与 Nit #11 样式契约校验
  assert.match(XTB_CSS, /\.xtb-pane\[data-enabled="false"\]\s*:is\(\.xtb-section,\.xtb-actions\)\{opacity:\.5;pointer-events:none;\}/);
  assert.doesNotMatch(XTB_CSS, /:root(?:\[data-xtb-theme="[^"]+"\])?\{[^}]*color-scheme:/);
  assert.match(XTB_CSS, /:root\[data-xtb-theme="light"\]\s+\.xtb-ui\{color-scheme:light;\}/);

  // 透明背景首帧参考 html.style.colorScheme = 'light'
  const env = createFakeDom({ bodyBg: 'rgba(0, 0, 0, 0)', htmlBg: 'rgba(0, 0, 0, 0)' });
  env.doc.documentElement.style.colorScheme = 'light';
  const { nav } = env.addPrimaryNav({ width: 250 });

  // 在 profile 内增加一层包着 span 的 div（模拟 X 导航文本被父级 div display:none 隐藏）
  const profile = nav.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
  const existingSpan = profile.querySelector('span');
  profile.removeChild(existingSpan);
  const labelWrap = env.doc.createElement('div');
  labelWrap.appendChild(existingSpan);
  profile.appendChild(labelWrap);

  const store = createStorage(createMockStorage());
  const { mods } = createFakeMods({ minimal: false });

  // 当开关 minimal 时切换父容器隐藏状态 + getClientRects，模拟极简布局实时改宿主侧栏
  const origSetEnabled = mods[0].setEnabled;
  mods[0].setEnabled = (v) => {
    origSetEnabled(v);
    if (v) {
      env.computedMap.set(labelWrap, { display: 'none', visibility: 'visible' });
      env.clientRectsMap.set(existingSpan, []);
    } else {
      env.computedMap.set(labelWrap, { display: 'block', visibility: 'visible' });
      env.clientRectsMap.set(existingSpan, [{ width: 64, height: 20 }]);
    }
  };

  const shell = createShell(mods, { doc: env.doc, win: env.win, storage: store });
  shell.mount();

  assert.equal(env.doc.documentElement.dataset.xtbTheme, 'light');
  assert.equal(env.docCaptureListenerCount('keydown'), 1);

  const navEntry = env.doc.querySelector('.xtb-nav');
  assert.equal(navEntry.classList.contains('xtb-nav--compact'), false);

  // P0 #4：弹窗打开时 Escape 在捕获阶段拦截，阻止传播到同层与冒泡监听器
  let bubbleCalled = 0;
  let laterCaptureCalled = 0;
  env.doc.addEventListener('keydown', () => { laterCaptureCalled += 1; }, true);
  env.doc.addEventListener('keydown', () => { bubbleCalled += 1; }, false);

  shell.openModal();
  const escEvt = env.doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', target: env.doc.body });
  assert.equal(escEvt.defaultPrevented, true);
  assert.equal(escEvt.propagationStopped, true);
  assert.equal(escEvt.immediatePropagationStopped, true);
  assert.equal(laterCaptureCalled, 0);
  assert.equal(bubbleCalled, 0);

  // 弹窗关闭后，Escape 正常放行给底层页面
  env.doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', target: env.doc.body });
  assert.equal(laterCaptureCalled, 1);
  assert.equal(bubbleCalled, 1);

  // P1 #9：侧栏开关切换极简布局后，无需等 tick() 即时刷新 .xtb-nav--compact
  const minimalInput = env.doc.querySelector('.xtb-sidenav__item[data-tab="minimal"] input');
  minimalInput.checked = true;
  minimalInput.dispatchEvent({ type: 'change' });
  assert.equal(navEntry.classList.contains('xtb-nav--compact'), true);

  minimalInput.checked = false;
  minimalInput.dispatchEvent({ type: 'change' });
  env.flushRaf();
  assert.equal(navEntry.classList.contains('xtb-nav--compact'), false);

  shell.destroy();
  assert.equal(env.docCaptureListenerCount('keydown'), 1); // 仅剩测试注册的 laterCapture
});

test('集成校验：挂载真实 4 大模块后全部面板保留 .xtb-pane__head', () => {
  const env = createFakeDom({ bodyBg: 'rgb(0, 0, 0)' });
  env.addPrimaryNav({ width: 250 });
  const store = createStorage(createMockStorage());
  const histEnv = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(histEnv.pageWindow, histEnv.win);
  routeBus.start();

  const realMods = [
    createMinimalModule(),
    createShortMediaModule(),
    createViewerModule({ storage: store, router: routeBus }),
    createXBlockModule()
  ];

  const shell = createShell(realMods, { doc: env.doc, win: env.win, storage: store, router: routeBus });
  shell.mount();

  for (const id of ['minimal', 'media', 'viewer', 'block']) {
    const pane = env.doc.querySelector(`.xtb-pane[data-pane="${id}"]`);
    assert.ok(pane, `pane ${id} should exist`);
    const head = pane.querySelector('.xtb-pane__head');
    assert.ok(head, `pane ${id} should keep .xtb-pane__head`);
    assert.equal(pane.children[0], head, `pane ${id} head should stay first child`);
    assert.ok(head.querySelector('.xtb-pane__title')?.textContent.length > 0);
    assert.ok(pane.children.length > 1, `pane ${id} should render module controls after head`);
  }

  shell.destroy();
  routeBus.destroy();
});

test('控制中心顶栏 .xtb-lang 切换 EN / 中文：即时刷新全部 4 模块、保留 banner 与 activeTab、viewer 不重复堆叠', () => {
  const env = createFakeDom({ bodyBg: 'rgb(0, 0, 0)' });
  env.doc.documentElement.setAttribute('lang', 'zh-CN');
  env.addPrimaryNav({ width: 250 });

  // 预挂一个推文内快速屏蔽按钮，验证 xblock.onLangChange() 即时刷新其 title / aria-label
  const qbBtn = env.doc.createElement('button');
  qbBtn.className = 'xtb-qb-btn';
  qbBtn.title = '屏蔽此用户';
  qbBtn.setAttribute('aria-label', '屏蔽此用户');
  env.doc.body.appendChild(qbBtn);

  const store = createStorage(createMockStorage({
    [STORAGE_KEYS.UI_STATE]: JSON.stringify({ activeTab: 'viewer' })
  }));
  const histEnv = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(histEnv.pageWindow, histEnv.win);
  routeBus.start();

  const langEvents = [];
  const realMods = [
    createMinimalModule(),
    createShortMediaModule(),
    createViewerModule({ storage: store, router: routeBus }),
    createXBlockModule()
  ].map((m) => {
    const orig = m.onLangChange;
    return Object.defineProperties(
      {
        ...m,
        onLangChange: () => {
          langEvents.push(m.id);
          orig?.call(m);
        }
      },
      {
        name: { get: () => m.name, enumerable: true },
        desc: { get: () => m.desc, enumerable: true }
      }
    );
  });

  const shell = createShell(realMods, { doc: env.doc, win: env.win, storage: store, router: routeBus });
  shell.mount();
  shell.openModal();

  // 预挂一条 banner，验证切换语言不会冲掉 paneHead 或 banner
  shell.host.showBanner('block', { id: 'keep-me', text: 'sync notice' });

  // .xtb-lang 位于 .xtb-brand 与 .xtb-kbd 之间
  const header = env.doc.querySelector('.xtb-modal__header');
  const langSeg = header.querySelector('.xtb-lang');
  assert.ok(langSeg, '.xtb-lang should exist in modal header');
  const hKids = header.children;
  assert.equal(hKids[0].classList.contains('xtb-brand'), true);
  assert.equal(hKids[1], langSeg);
  assert.equal(hKids[2].classList.contains('xtb-kbd'), true);

  const [zhOpt, enOpt] = langSeg.children;
  assert.equal(zhOpt.textContent, '中文');
  assert.equal(enOpt.textContent, 'EN');
  assert.equal(zhOpt.getAttribute('aria-checked'), 'true');
  assert.equal(enOpt.getAttribute('aria-checked'), 'false');

  // 切换到 EN
  enOpt.click();
  assert.equal(enOpt.getAttribute('aria-checked'), 'true');
  assert.equal(zhOpt.getAttribute('aria-checked'), 'false');
  assert.equal(langSeg.getAttribute('aria-label'), 'Language');
  assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'viewer', lang: 'en' });
  assert.deepEqual(langEvents, ['minimal', 'media', 'viewer', 'block']);

  // 壳层控件 aria-label 更新为英文
  assert.equal(header.querySelector('.xtb-iconbtn').getAttribute('aria-label'), 'Close');
  assert.equal(env.doc.querySelector('.xtb-scrolltop').getAttribute('aria-label'), 'Back to top');

  // 4 个模块侧栏标签、开关 aria-label、面板标题/描述与控件刷新为英文
  const expectedEn = {
    minimal: ['Minimal Layout', 'Timeline width'],
    media: ['Compact Media', 'Max media height'],
    viewer: ['Image Viewer', 'Controls'],
    block: ['Keyword Filter', 'Add']
  };
  for (const [id, [label, needle]] of Object.entries(expectedEn)) {
    const navItem = env.doc.querySelector(`.xtb-sidenav__item[data-tab="${id}"]`);
    const pane = env.doc.querySelector(`.xtb-pane[data-pane="${id}"]`);
    assert.equal(navItem.querySelector('.xtb-sidenav__label').textContent, label);
    assert.equal(navItem.querySelector('input').getAttribute('aria-label'), `Enable ${label}`);
    assert.equal(pane.querySelector('.xtb-pane__title').textContent, label);
    assert.ok(pane.querySelector('.xtb-pane__desc').textContent.length > 0);
    assert.ok(pane.textContent.includes(needle), `${id} pane should render English text "${needle}"`);
  }

  // viewer 不会重复堆叠 .xtb-section；block 保留 paneHead 与 banner
  const viewerPane = env.doc.querySelector('.xtb-pane[data-pane="viewer"]');
  assert.equal(viewerPane.querySelectorAll('.xtb-section').length, 1);
  const blockPane = env.doc.querySelector('.xtb-pane[data-pane="block"]');
  assert.equal(blockPane.children[0].classList.contains('xtb-pane__head'), true);
  assert.equal(blockPane.children[1].classList.contains('xtb-banner'), true);

  // xblock.onLangChange 刷新页面已挂 .xtb-qb-btn
  assert.equal(qbBtn.title, 'Filter user');
  assert.equal(qbBtn.getAttribute('aria-label'), 'Filter user');

  // 切换回 中文
  zhOpt.click();
  assert.equal(zhOpt.getAttribute('aria-checked'), 'true');
  assert.equal(enOpt.getAttribute('aria-checked'), 'false');
  assert.equal(langSeg.getAttribute('aria-label'), '界面语言');
  assert.deepEqual(store.getJson(STORAGE_KEYS.UI_STATE), { activeTab: 'viewer', lang: 'zh' });
  assert.equal(header.querySelector('.xtb-iconbtn').getAttribute('aria-label'), '关闭');
  assert.equal(env.doc.querySelector('.xtb-scrolltop').getAttribute('aria-label'), '回到顶部');

  const expectedZh = {
    minimal: ['极简布局', '时间线宽度'],
    media: ['媒体压缩', '最大媒体高度'],
    viewer: ['看图增强', '交互说明'],
    block: ['关键词屏蔽', '添加']
  };
  for (const [id, [label, needle]] of Object.entries(expectedZh)) {
    const navItem = env.doc.querySelector(`.xtb-sidenav__item[data-tab="${id}"]`);
    const pane = env.doc.querySelector(`.xtb-pane[data-pane="${id}"]`);
    assert.equal(navItem.querySelector('.xtb-sidenav__label').textContent, label);
    assert.equal(navItem.querySelector('input').getAttribute('aria-label'), `启用${label}`);
    assert.equal(pane.querySelector('.xtb-pane__title').textContent, label);
    assert.ok(pane.textContent.includes(needle), `${id} pane should render Chinese text "${needle}"`);
  }

  assert.equal(viewerPane.querySelectorAll('.xtb-section').length, 1);
  assert.equal(qbBtn.title, '屏蔽此用户');
  assert.equal(qbBtn.getAttribute('aria-label'), '屏蔽此用户');

  shell.destroy();
  routeBus.destroy();
});

test('createShell 兼容 X 新版无 header[role="banner"] 与无 role="navigation" 的左侧栏 <nav>，且不误挂进 main/dialog', () => {
  const env = createFakeDom();
  const store = createStorage(createMockStorage());
  const histEnv = createMockHistoryEnv('https://x.com/home');
  const routeBus = createRouter(histEnv.pageWindow, histEnv.win);
  routeBus.start();

  // main 与 dialog 内的 <nav> 必须被忽略
  const mainEl = env.doc.createElement('main');
  const mainNav = env.doc.createElement('nav');
  const mainHome = env.doc.createElement('a');
  mainHome.setAttribute('href', '/home');
  mainNav.appendChild(mainHome);
  mainEl.appendChild(mainNav);
  env.doc.body.appendChild(mainEl);

  const dlg = env.doc.createElement('div');
  dlg.setAttribute('role', 'dialog');
  const dlgNav = env.doc.createElement('nav');
  const dlgHome = env.doc.createElement('a');
  dlgHome.setAttribute('href', '/home');
  dlgNav.appendChild(dlgHome);
  dlg.appendChild(dlgNav);
  env.doc.body.appendChild(dlg);

  const shell = createShell([], { doc: env.doc, win: env.win, storage: store, router: routeBus });
  shell.mount();
  assert.ok(env.doc.querySelector('.xtb-fab'), '仅有 main/dialog 内 nav 时应退回右下角浮钮');
  assert.equal(mainNav.querySelector('.xtb-nav'), null);
  assert.equal(dlgNav.querySelector('.xtb-nav'), null);

  // 出现新版独立左侧栏 <nav>（无 header[role=banner]、无 role=navigation、无 AppTabBar_Profile_Link）
  const leftWrap = env.doc.createElement('div');
  const leftNav = env.doc.createElement('nav');
  const homeLink = env.doc.createElement('a');
  homeLink.setAttribute('href', '/home');
  leftNav.appendChild(homeLink);
  leftWrap.appendChild(leftNav);
  env.doc.body.appendChild(leftWrap);

  shell.tick();
  assert.ok(leftNav.querySelector('.xtb-nav'), '新版左侧栏 <nav> 应挂载 .xtb-nav');
  assert.equal(env.doc.querySelector('.xtb-fab'), null, '挂载侧栏后应移除右下角浮钮');

  shell.destroy();
  routeBus.destroy();
});
