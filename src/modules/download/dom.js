import { mountedVideo, mp4Variants, photo, postLink, postMedia, videoHint } from './media.js';

const LABELS = ['Share', 'Share post', 'Share Tweet', '分享', '分享帖子', '分享推文', '共享', '分享貼文'];
export const SHARE = [
  '[data-engagement-action="share"]', '[data-testid="share"]', '[data-testid="shareButton"]',
  ...LABELS.map(label => '[role="group"] :is(button,[role="button"])[aria-label="' + label + '"]')
].join(',');
const MEDIA = 'video,img[src*="pbs.twimg.com/media/"],img[src*="_video_thumb/"],[data-testid="videoPlayer"]';
const QUOTE = '[data-testid="quoteTweet"],[data-testid="card.wrapper"],[data-testid="tweetText"]';
const CAROUSEL = '[data-testid="ScrollSnap-List"],[aria-roledescription="carousel"],[style*="--x-carousel-bleed-limit"],a[href*="/photo/2"],[data-href*="/photo/2"]';

function belongs(el, root, modal) {
  if (modal) return !el.closest('article,[aria-hidden="true"]');
  if (el.closest('article') !== root) return false;
  for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
    if (p.matches(QUOTE)) return false;
    if (p.getAttribute('role') === 'link') {
      const ref = postLink(p.getAttribute('data-href'));
      if ((ref && !ref.index) || p.querySelector('[data-testid="User-Name"],[data-post-avatar]')) return false;
    }
  }
  return true;
}

function statusOf(article) {
  let fallback;
  for (const a of article.querySelectorAll('a[href*="/status/"]')) {
    if (!belongs(a, article, false)) continue;
    const post = postLink(a.getAttribute('href'));
    if (!post) continue;
    if (a.matches('[id$="-time"],[aria-current="page"]') || a.querySelector('time')) return post;
    if (!fallback || fallback.index) fallback = post;
  }
  return fallback || postLink(article.closest('[data-href*="/status/"]')?.getAttribute('data-href'));
}

function collect(root, post, modal) {
  const byKey = new Map();
  for (const el of root.querySelectorAll(MEDIA)) {
    if (!belongs(el, root, modal)) continue;
    const link = el.closest('a[href], [data-href*="/photo/"], [data-href*="/video/"]');
    const ref = postLink(link?.getAttribute('href') || link?.getAttribute('data-href'));
    if (link && ref?.id !== post.id && root.contains(link)) continue;
    if (modal && ref?.index && ref.index !== post.index) continue;
    const isImage = el.tagName === 'IMG';
    let item;
    if (isImage && el.src.includes('/media/')) {
      if (el.closest('[data-press-control],[data-testid="videoPlayer"],[data-testid="videoComponent"]')) continue;
      if (!modal && !ref?.index && !el.closest('[data-testid="tweetPhoto"]')) continue;
      item = photo(el.src);
    } else {
      if (!isImage && el.tagName !== 'VIDEO' && el.querySelector('video,img[src*="_video_thumb/"]')) continue;
      item = videoHint(isImage ? el.src : el.poster, !isImage && (el.currentSrc || el.src));
      if (!item && !isImage) item = { type: 'video', key: 'player:' + byKey.size, url: '' };
    }
    if (!item) continue;
    const prev = byKey.get(item.key);
    if (prev && (prev.url || !item.url)) continue;
    const index = modal ? post.index : (ref?.index || prev?.index || byKey.size + 1);
    byKey.set(item.key, { ...item, index, el, linked: Boolean(ref?.index) });
  }
  const items = [...byKey.values()];
  if (modal && items.length > 1) {
    const explicit = items.find(m => m.linked);
    if (explicit) return [explicit];
    const center = root.ownerDocument.documentElement.clientWidth / 2;
    const distance = ({ el }) => {
      const r = el.getBoundingClientRect();
      return r.width ? Math.abs(r.left + r.width / 2 - center) : Infinity;
    };
    return [items.sort((a, b) => distance(a) - distance(b))[0]];
  }
  return items;
}

export function targetFor(share, pathname) {
  const article = share.closest('article');
  const modal = !article;
  const root = article || share.closest('[role="dialog"],[aria-modal="true"]');
  if (!root) return null;
  const post = modal ? postLink(pathname) : statusOf(article);
  if (!post || (modal && !post.index)) return null;
  const items = collect(root, post, modal);
  if (!items.length) return null;
  const carousel = !modal && (items.length > 1 || items[0].index > 1 || Boolean(root.querySelector(CAROUSEL)));
  return { id: post.id, user: post.user, items, modal, carousel };
}

export function sameTarget(a, b) {
  return Boolean(b && a.id === b.id && a.items.length === b.items.length &&
    a.items.every((m, i) => m.key === b.items[i].key && m.index === b.items[i].index));
}

// Resolve a media URL only after the user asks. In particular, don't monitor
// global XHR / fetch, read cookies, or send a post URL to a resolver service.
export async function resolveItems(target, signal, fetchFn = fetch) {
  const { id, user, items, modal } = target;
  signal.throwIfAborted();
  if (!target.carousel && items.length === 1 && items[0].type !== 'video' && items[0].url &&
      (modal ? items[0].linked : items[0].index === 1)) return items;
  let full = [];
  try {
    const r = await fetchFn('/' + user + '/status/' + id, { credentials: 'same-origin', redirect: 'error', signal });
    if (r.ok) full = postMedia(await r.text(), id);
  } catch (err) {
    if (signal.aborted) throw err;
  }
  signal.throwIfAborted();
  // A carousel may not have mounted all the attachments. Use its complete
  // list only when the post ID and identities of the visible items agree.
  const same = (a, b) => a.key === b.key ||
    (a.type === 'video' && b.type === 'video' && /^(?:player|poster):/.test(a.key) && a.index === b.index);
  if (full.length) {
    if (modal) {
      const current = full.find(f => f.index === items[0].index);
      if (!current || !same(items[0], current)) throw new Error('changed');
      return [current];
    }
    if (!items.every(m => full.some(f => same(m, f)))) throw new Error('changed');
    return full;
  }
  if (modal && !items[0].linked && items[0].index > 1) throw new Error('changed');
  return items.map(m => {
    if (m.type !== 'video') return m;
    const local = mountedVideo(m.el, m.key);
    if (local?.variants.length) return { ...local, index: m.index };
    return { ...m, variants: mp4Variants([{ content_type: 'video/mp4', url: m.url }]) };
  });
}
