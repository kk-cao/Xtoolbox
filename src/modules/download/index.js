import {
  buildSection, buildSegmentedRow, createScope, createSvgEl, el, injectStyle,
  L, storage, STORAGE_KEYS
} from '../../core/shared.js';
import { router } from '../../core/router.js';
import { SHARE, sameTarget, targetFor } from './dom.js';
import { openPicker, typeName } from './picker.js';
import css from './download.css.js';

const KEY = STORAGE_KEYS.DOWNLOAD;
const LIMITS = [0, 1080, 720, 480];

export function loadDownloadSettings(s) {
  return {
    enabled: s?.enabled !== false,
    limit: LIMITS.includes(s?.limit) ? s.limit : 0,
    gif: s?.gif === 'mp4' ? 'mp4' : 'gif',
    photo: s?.photo === 'large' ? 'large' : 'orig'
  };
}

export function createDownloadModule(deps = {}) {
  const store = deps.storage || storage;
  const doc = deps.doc || document;
  const bus = deps.router || router;
  const settings = loadDownloadSettings(store.getJson(KEY));
  const scope = createScope(), buttons = new Map();
  let host, closePicker, active, pending, section;
  let started = false, dead = false;

  function save(change) {
    Object.assign(settings, change);
    store.setJson(KEY, settings);
  }

  function buildPane(pane) {
    section?.remove();
    section = buildSection(pane, L('默认下载选项', 'Download defaults'));
    const label = L('视频清晰度', 'Video quality');
    const limit = el('select', { $doc: doc, class: 'xtb-select', 'aria-label': label,
      onChange: () => save({ limit: Number(limit.value) })
    }, LIMITS.map(n => el('option', { $doc: doc, value: n, text: n ? n + 'p' : L('最高', 'Best') })));
    limit.value = String(settings.limit);
    section.appendChild(el('div', { $doc: doc, class: 'xtb-row' },
      el('div', { $doc: doc, class: 'xtb-row__text' },
        el('span', { $doc: doc, class: 'xtb-row__label', text: label }),
        el('span', { $doc: doc, class: 'xtb-row__hint', text: L('优先选择不超过此档的清晰度', 'Prefer the best available size up to this limit') })), limit));
    buildSegmentedRow(section, {
      label: L('动图格式', 'Animation'),
      hint: L('GIF 在本机转换，MP4 保留源画质', 'Convert locally to GIF or keep the original MP4'),
      value: settings.gif, options: [{ value: 'gif', label: 'GIF' }, { value: 'mp4', label: 'MP4' }],
      onChange: gif => save({ gif })
    });
    buildSegmentedRow(section, {
      label: L('图片尺寸', 'Photos'), value: settings.photo,
      options: [{ value: 'orig', label: L('原图', 'Original') }, { value: 'large', label: L('大图', 'Large') }],
      onChange: photo => save({ photo })
    });
  }

  function restore(share, btn) {
    share.removeAttribute('data-xtb-share');
    btn.remove();
    buttons.delete(share);
  }

  function sharePost(share, btn, target) {
    if (!share.isConnected || !sameTarget(target, targetFor(share, doc.location.pathname))) {
      host?.showToast?.(L('帖子已切换，请重新打开分享。', 'Post changed. Open Share again.'), 'warn');
      return;
    }
    share.setAttribute('data-xtb-share', 'active');
    btn.hidden = true;
    share.click();
    // Native menus need a visible trigger while positioning. Once open,
    // aria-expanded keeps the trigger in place until X dismisses its menu.
    scope.timer(() => {
      if (buttons.get(share) !== btn) return;
      share.setAttribute('data-xtb-share', '');
      btn.hidden = false;
    }, 300);
  }

  function mount(share) {
    const pill = share.querySelector('.x-engagement-pill');
    const icon = createSvgEl('download', doc);
    const btn = el('button', {
      $doc: doc, type: 'button', 'aria-haspopup': 'dialog',
      class: 'xtb-download ' + (pill ? share.className : 'xtb-download-legacy'),
      onPointerdown: e => e.stopPropagation(),
      onClick: e => {
        e.stopPropagation();
        e.preventDefault();
        if (!e.isTrusted || !settings.enabled || dead || closePicker) return;
        const target = targetFor(share, doc.location.pathname);
        if (!target) return schedule();
        if (e.shiftKey) return sharePost(share, btn, target);
        active = { share, target };
        closePicker = openPicker({
          doc, target, settings, onClose: () => { closePicker = active = null; },
          onShare: () => sharePost(share, btn, target),
          notify: (msg, tone) => host?.showToast?.(msg, tone)
        });
      }
    }, pill ? el('span', { $doc: doc, class: pill.className }, icon) : icon);
    share.after(btn);
    share.setAttribute('data-xtb-share', '');
    buttons.set(share, btn);
    return btn;
  }

  function scan(roots) {
    if (dead || !started || !settings.enabled) return;
    const shares = roots
      ? new Set([...roots].filter(n => n.isConnected).flatMap(n => [...n.querySelectorAll(SHARE)]))
      : doc.querySelectorAll(SHARE);
    const remaining = new Set();
    buttons.forEach((btn, share) => {
      if (!roots || !share.isConnected || !btn.isConnected || [...roots].some(n => n.contains(share))) remaining.add(share);
    });
    for (const share of shares) {
      const target = targetFor(share, doc.location.pathname);
      if (share === active?.share && !sameTarget(active.target, target)) closePicker?.();
      if (!target) continue;
      remaining.delete(share);
      let btn = buttons.get(share);
      if (btn && share.nextElementSibling !== btn) { restore(share, btn); btn = null; }
      btn ||= mount(share);
      const label = target.items.length === 1
        ? L('下载', 'Download ') + typeName(target.items[0].type)
        : L('下载媒体', 'Download media');
      if (btn.getAttribute('aria-label') !== label) {
        btn.setAttribute('aria-label', label);
        btn.title = label + L(' · Shift + 点击分享', ' · Shift + click to share');
      }
    }
    remaining.forEach(share => {
      if (share === active?.share) closePicker?.();
      restore(share, buttons.get(share));
    });
  }

  const dirty = new Set();
  function schedule(mutations) {
    if (!settings.enabled || dead || doc.hidden) return;
    const regions = 'article,[role="dialog"],[aria-modal="true"]';
    if (!mutations) dirty.add(doc);
    else for (const m of mutations) {
      const root = m.target.closest?.(regions);
      if (root) dirty.add(root);
      else {
        for (const node of m.addedNodes) {
          if (node.nodeType === 1 && (node.matches(regions) || node.querySelector(regions))) dirty.add(node);
        }
      }
    }
    if (pending || !dirty.size) return;
    pending = scope.timer(() => {
      pending = null;
      const roots = new Set(dirty);
      dirty.clear();
      scan(roots.has(doc) ? null : roots);
    }, 100);
  }

  function activate() {
    if (!started || dead || !settings.enabled) return;
    injectStyle('xtb-download-css', css, doc);
    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver(schedule);
      obs.observe(doc.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['src', 'poster', 'href', 'data-href', 'data-engagement-action'] });
      scope.add(() => obs.disconnect());
    }
    scope.add(bus.onChange(() => { closePicker?.(); schedule(); }));
    scan();
  }

  function deactivate() {
    closePicker?.();
    scope.dispose();
    pending = null;
    dirty.clear();
    buttons.forEach((btn, share) => restore(share, btn));
  }

  return {
    id: 'download',
    get name() { return L('媒体下载', 'Media Download'); },
    get desc() { return L('用下载按钮替换媒体帖的分享按钮。可逐项选择或打包下载，按住 Shift 点击仍可分享。', 'Replace Share on media posts. Save individual files or a ZIP. Shift-click to share.'); },
    isEnabled: () => settings.enabled,
    setEnabled(v) {
      if (dead || Boolean(v) === settings.enabled) return;
      save({ enabled: Boolean(v) });
      if (settings.enabled) activate();
      else deactivate();
    },
    init(h) {
      if (started || dead) return;
      host = h;
      started = true;
      activate();
    },
    buildPane,
    tick: scan,
    onLangChange: scan,
    destroy() { dead = true; deactivate(); }
  };
}
