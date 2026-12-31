import { createSvgEl, el, L } from '../../core/shared.js';
import { preferredVariant } from './media.js';
import { resolveItems } from './dom.js';
import { downloadFiles, saveFile } from './transfer.js';

export const typeName = type => type === 'photo' ? L('图片', 'Photo') : type === 'gif' ? L('动图', 'GIF') : L('视频', 'Video');

export function itemOptions(item, settings) {
  if (!item.url && !item.variants?.length) return { value: '', choices: [] };
  if (item.type === 'video') {
    const variants = item.variants || [];
    return {
      value: String(preferredVariant(variants, settings.limit)),
      choices: variants.map((v, i) => [String(i), v.size || 'MP4'])
    };
  }
  if (item.type === 'gif') return { value: settings.gif, choices: [['gif', 'GIF'], ['mp4', L('原始 MP4', 'Source MP4')]] };
  return { value: settings.photo, choices: [['orig', L('原图', 'Original')], ['large', L('大图', 'Large')]] };
}

export function openPicker({ doc, target, settings, onClose, onShare, notify }) {
  const h = (tag, props, ...children) => el(tag, { $doc: doc, ...props }, ...children);
  const iconButton = (icon, label, click) => h('button', {
    type: 'button', class: 'xtb-iconbtn', 'aria-label': label, title: label, onClick: click
  }, createSvgEl(icon, doc));
  const controller = new AbortController();
  const { signal } = controller;
  const list = h('div', { class: 'xtb-dl-list' });
  const status = h('div', { class: 'xtb-dl-status', role: 'status', 'aria-live': 'polite' });
  const heading = h('h2', { class: 'xtb-pane__title', text: L('下载媒体', 'Save media') });
  const primary = h('button', { type: 'button', class: 'xtb-btn xtb-btn--xtb-primary', disabled: true, onClick: e => {
    if (e.isTrusted) run(selected());
  } });
  const all = h('button', { type: 'button', class: 'xtb-btn xtb-btn--xtb-ghost', hidden: true, onClick: () => {
    const check = available().some(r => !r.check.checked);
    for (const r of available()) r.check.checked = check;
    update();
  } });
  const share = h('button', { type: 'button', class: 'xtb-btn xtb-btn--xtb-ghost',
    text: L('分享帖子', 'Share post'), onClick: e => {
      if (!e.isTrusted || busy) return;
      close();
      onShare();
    }
  });
  const closeBtn = iconButton('close', L('关闭', 'Close'), close);
  const dialog = h('dialog', {
    class: 'xtb-dl-dialog xtb-ui', 'aria-label': heading.textContent,
    onCancel: e => { e.preventDefault(); close(); },
    onClick: e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (!busy && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
    }
  }, h('header', { class: 'xtb-dl-head' }, heading, all, closeBtn), list, status,
  h('footer', { class: 'xtb-dl-foot' }, share, primary));
  let busy = false;
  const rows = [];
  const available = () => rows.filter(r => r.ready);
  const selected = () => available().filter(r => r.check.checked);
  function close() {
    if (signal.aborted) return;
    controller.abort();
    dialog.close();
    dialog.remove();
    onClose();
  }
  function update() {
    const n = selected().length;
    primary.disabled = busy || !n;
    primary.textContent = n > 1 ? L('下载 ' + n + ' 项 (ZIP)', 'Download ' + n + ' (ZIP)') : L('下载', 'Download');
    all.hidden = rows.length < 2;
    all.textContent = n && n === available().length ? L('取消全选', 'Deselect all') : L('全选', 'Select all');
    all.disabled = busy || !available().length;
    share.disabled = busy;
    closeBtn.title = busy ? L('取消下载', 'Cancel download') : L('关闭', 'Close');
    closeBtn.setAttribute('aria-label', closeBtn.title);
    for (const r of rows) {
      r.check.disabled = r.select.disabled = busy || !r.ready;
      r.quick.disabled = busy || !r.ready;
    }
  }

  function show(msg, error = false) {
    status.textContent = msg;
    status.hidden = !msg;
    status.dataset.error = String(error);
  }

  function render(items) {
    const multi = items.length > 1;
    for (const item of items) {
      const title = typeName(item.type) + (multi ? ' ' + item.index : '');
      const { choices, value } = itemOptions(item, settings);
      const ready = Boolean(choices.length);
      const check = h('input', { type: 'checkbox', checked: ready, 'aria-label': L('选择', 'Select ') + title, onChange: update });
      const thumb = h('img', { alt: '', loading: 'lazy', referrerpolicy: 'no-referrer',
        src: item.type === 'photo' ? item.url.replace('name=orig', 'name=small') : item.preview,
        onError: e => { e.target.hidden = true; } });
      const select = h('select', { class: 'xtb-select', 'aria-label': title + L('下载选项', ' options') },
        choices.map(([v, label]) => h('option', { value: v, text: label })));
      select.value = value;
      const label = h('label', { class: 'xtb-dl-label' }, multi && check, item.preview && thumb,
        h('span', { text: title }));
      const quick = iconButton('download', L('下载', 'Download ') + title, e => {
        if (e.isTrusted) run([{ item, select }]);
      });
      rows.push({ item, select, check, quick, ready });
      list.appendChild(h('div', { class: 'xtb-dl-row' }, label, ready ? select :
        h('span', { class: 'xtb-row__hint', text: L('没有可用的 MP4', 'No MP4 available') }), multi && quick));
    }
    update();
    show(rows.some(r => !r.ready) ? L('部分视频没有完整的 MP4 地址，可刷新帖子后再试。', 'Some videos have no complete MP4. Refresh the post to retry.') : '', true);
  }

  async function run(selection) {
    if (busy || signal.aborted || !selection.length) return;
    busy = true;
    update();
    const progress = (step, n) => {
      if (step === 'gif') show(L('正在转换动图 ', 'Converting GIF ') + n + '%');
      else if (step === 'zip') show(L('正在打包…', 'Creating ZIP…'));
      else show(L('正在下载 ', 'Downloading ') + n + ' / ' + selection.length);
    };
    try {
      const files = selection.map(r => ({ item: r.item, value: r.select.value }));
      const file = await downloadFiles(target, files, signal, progress);
      signal.throwIfAborted();
      saveFile(file, doc);
      close();
      notify(L('已交给浏览器保存 ', 'Sent to browser ') + file.name, 'ok');
    } catch (err) {
      if (signal.aborted) return;
      busy = false;
      update();
      show(err.message === 'gif'
        ? L('GIF 转换失败，请改选原始 MP4。', 'GIF conversion failed. Choose Source MP4.')
        : L('下载失败，请重试或改选其他规格。', 'Download failed. Retry or choose another option.'), true);
    }
  }

  doc.body.appendChild(dialog);
  dialog.showModal();
  show(L('正在读取附件…', 'Loading attachments…'));
  resolveItems(target, signal).then(items => { if (!signal.aborted) render(items); }).catch(err => {
    if (signal.aborted) return;
    show(err.message === 'changed'
      ? L('帖子或附件已切换，请重新打开下载。', 'This post or attachment changed. Open the picker again.')
      : L('无法读取附件，请刷新帖子后重试。', 'Could not load attachments. Refresh the post and retry.'), true);
  });
  return close;
}
