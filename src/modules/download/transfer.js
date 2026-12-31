import { photo, videoURL } from './media.js';
import { toGif } from './gif.js';
import { zipFiles } from './zip.js';

const ascii = bytes => String.fromCharCode(...bytes);

// Walk only the top-level ISO BMFF headers. A lone ftyp or moov (e.g. an
// initialization segment) is not a downloadable movie. Skip the large payloads.
async function containerFormat(blob, avif, signal) {
  let media = false, metadata = false;
  for (let pos = 0; pos < blob.size;) {
    signal?.throwIfAborted();
    const view = new DataView(await blob.slice(pos, pos + 16).arrayBuffer());
    if (view.byteLength < 8) return '';
    let size = view.getUint32(0);
    const type = ascii(new Uint8Array(view.buffer, 4, 4));
    const header = size === 1 ? 16 : 8;
    if (view.byteLength < header) return '';
    if (size === 1) size = Number(view.getBigUint64(8));
    else if (!size) size = blob.size - pos;
    if (size < header || size > blob.size - pos) return '';
    if (type === 'mdat' && size > header) media = true;
    if (type === (avif ? 'meta' : 'moov') && size > header) metadata = true;
    pos += size;
  }
  return media && metadata ? (avif ? 'avif' : 'mp4') : '';
}

export async function detectFormat(blob, signal) {
  if (blob.size < 24) return '';
  const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const head = ascii(bytes);
  if (head.slice(4, 8) === 'ftyp') return containerFormat(blob, /^avi[fs]$/.test(head.slice(8, 12)), signal);
  const tail = ascii(new Uint8Array(await blob.slice(-12).arrayBuffer()));
  if (head.startsWith('\xff\xd8\xff') && tail.endsWith('\xff\xd9')) return 'jpg';
  if (head.startsWith('\x89PNG\r\n\x1a\n') && tail.slice(4, 8) === 'IEND') return 'png';
  if (/^GIF8[79]a/.test(head) && tail.endsWith(';')) return 'gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP' &&
      new DataView(bytes.buffer).getUint32(4, true) + 8 === blob.size) return 'webp';
  return '';
}

function selectedURL(item, value) {
  if (item.type === 'photo') {
    const original = photo(item.url)?.url;
    return value === 'large' ? original?.replace('name=orig', 'name=large') : original;
  }
  if (item.type === 'gif') return videoURL(item.url);
  return videoURL(item.variants?.[value]?.url);
}

export async function downloadFiles(target, selections, signal, progress, fetchFn = fetch) {
  const prefix = '@' + target.user + '_' + target.id;
  const files = [];
  for (const { item, value } of selections) {
    signal.throwIfAborted();
    const url = selectedURL(item, value);
    if (!url) throw new Error('unavailable');
    progress('fetch', files.length + 1);
    const response = await fetchFn(url, {
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal
    });
    if (response.status !== 200) throw new Error('HTTP ' + response.status);
    let blob = await response.blob();
    let ext = await detectFormat(blob, signal);
    const valid = item.type === 'photo' ? ext && ext !== 'mp4' : ext === 'mp4';
    if (!valid) throw new Error('invalid-media');
    if (item.type === 'gif' && value === 'gif') {
      try {
        blob = await toGif(blob, signal, pct => progress('gif', Math.round(100 * pct)));
        ext = 'gif';
      } catch (err) {
        signal.throwIfAborted();
        throw new Error('gif', { cause: err });
      }
    }
    const size = item.type === 'video' && item.variants[value].size;
    const suffix = size ? '_' + size.replace('×', 'x') : item.type === 'gif' ? '_gif' : '';
    const name = prefix + '_' + String(item.index).padStart(2, '0') + suffix + '.' + ext;
    files.push({ name, blob });
  }
  signal.throwIfAborted();
  if (files.length === 1) return files[0];
  progress('zip');
  return { name: prefix + '.zip', blob: await zipFiles(files, signal) };
}

export function saveFile({ name, blob }, doc) {
  const a = doc.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    a.href = url;
    a.download = name;
    a.hidden = true;
    doc.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
