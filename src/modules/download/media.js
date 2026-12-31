// Keep status IDs as strings. A post ID, a video ID and the ID of a quoted
// post can all be present in the same response and are not interchangeable.
export function postLink(href) {
  if (!href) return null;
  let u;
  try { u = new URL(href, 'https://x.com'); } catch { return null; }
  if (!/^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com$/.test(u.origin)) return null;
  const m = /^\/([a-z0-9_]{1,15})\/status\/(\d{1,20})(?:\/(photo|video)\/(\d{1,3})|\/analytics)?\/?$/i.exec(u.pathname);
  return m && { user: m[1], id: m[2], index: Number(m[4] || 0) };
}

function cdn(raw, host) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.origin !== 'https://' + host || u.username || u.password) return null;
  u.hash = '';
  return u;
}

export function photo(raw) {
  const u = cdn(raw, 'pbs.twimg.com');
  const m = u && /^\/media\/([\w-]+)(?:\.(jpe?g|png|webp|gif|avif))?(?::\w+)?$/i.exec(u.pathname);
  if (!m) return null;
  const format = m[2] || u.searchParams.get('format') || 'jpg';
  if (!/^(jpe?g|png|webp|gif|avif)$/i.test(format)) return null;
  const url = 'https://pbs.twimg.com/media/' + m[1] + '?format=' + format.toLowerCase() + '&name=orig';
  return { type: 'photo', key: 'photo:' + m[1], url, preview: u.href };
}

export function videoURL(raw) {
  const u = cdn(raw, 'video.twimg.com');
  if (!u) return '';
  // Accept complete variants only. HLS initialization files can also end in .mp4.
  return /^\/(?:tweet_video\/[\w-]+|(?:ext_tw_video|amplify_video)\/\d+\/(?:pu\/)?vid\/(?:[\w.-]+\/)?\d+x\d+\/[\w-]+)\.mp4$/i.test(u.pathname) ? u.href : '';
}

export function videoHint(poster, src) {
  const u = cdn(poster, 'pbs.twimg.com');
  const path = u?.pathname || '';
  const url = videoURL(src);
  if (!u && !url) return null;
  const gif = /^\/tweet_video_thumb\/([\w-]+)/.exec(path)?.[1];
  const id = /^\/(?:ext_tw|amplify)_video_thumb\/(\d+)\//.exec(path)?.[1];
  const sourceGif = /\/tweet_video\/([\w-]+)\.mp4/.exec(url)?.[1];
  const sourceId = /\/(?:ext_tw|amplify)_video\/(\d+)\//.exec(url)?.[1];
  const keyOf = (g, v) => g ? 'gif:' + g : v ? 'video:' + v : '';
  const cover = keyOf(gif, id), source = keyOf(sourceGif, sourceId);
  const key = cover || source || 'poster:' + path;
  const type = key.startsWith('gif:') ? 'gif' : 'video';
  // During player recycling the previous src can coexist with the new poster.
  const direct = source ? (source === key ? url : '') : gif ? 'https://video.twimg.com/tweet_video/' + gif + '.mp4' : '';
  return { type, key, url: direct, preview: u?.href };
}

export function mp4Variants(choices) {
  if (!Array.isArray(choices)) return [];
  const sizes = new Map();
  for (const v of choices) {
    if (v?.content_type !== 'video/mp4') continue;
    const url = videoURL(v.url);
    if (!url) continue;
    const dims = /\/(\d{1,5})x(\d{1,5})\//.exec(new URL(url).pathname);
    const width = Number(dims?.[1] || 0), height = Number(dims?.[2] || 0);
    const bitrate = Number(v.bitrate) || 0;
    const size = width && height ? width + '×' + height : '';
    if (!sizes.has(size) || bitrate > sizes.get(size).bitrate) {
      sizes.set(size, { url, size, level: Math.min(width, height), bitrate });
    }
  }
  return [...sizes.values()].sort((a, b) => b.level - a.level || b.bitrate - a.bitrate);
}

export function preferredVariant(variants, limit) {
  if (!limit || !variants.length) return 0;
  const index = variants.findIndex(v => v.level && v.level <= limit);
  return index < 0 ? variants.length - 1 : index;
}

function entityMedia(m) {
  if (m?.type === 'photo') return photo(m.media_url_https);
  if (m?.type !== 'video' && m?.type !== 'animated_gif') return null;
  const variants = mp4Variants(m.video_info?.variants);
  const best = variants[0];
  const hint = videoHint(m.media_url_https, best?.url);
  if (!hint || (best && !hint.url)) return null;
  return { ...hint, type: m.type === 'animated_gif' ? 'gif' : 'video', variants };
}

// Read inert JSON only, never execute scripts or insert the returned HTML.
export function postMedia(html, id) {
  const scripts = /<script\b[^>]*\bdata-graphql-request-stream\b[^>]*>([\s\S]*?)<\/script\s*>/gi;
  let result = [];
  for (const [, json] of html.matchAll(scripts)) {
    if (!json.includes(id)) continue;
    let root;
    try { root = JSON.parse(json); } catch { continue; }
    const todo = [root];
    while (todo.length) {
      const node = todo.pop();
      if (!node || typeof node !== 'object') continue;
      if ((node.rest_id || node.id_str) === id) {
        const entities = node.media_entities2 || node.legacy?.extended_entities?.media || node.extended_entities?.media;
        if (Array.isArray(entities)) {
          const items = entities.map((m, i) => {
            const item = entityMedia(m);
            return item && { ...item, index: i + 1 };
          }).filter(Boolean);
          if (items.length > result.length) result = items;
        }
      }
      for (const value of Object.values(node)) if (value && typeof value === 'object') todo.push(value);
    }
  }
  return result;
}

// Old responsive-web may keep variants only on the mounted video component.
// Limit inspection to this element's own media and check the poster ID.
export function mountedVideo(el, key) {
  try {
    const field = Object.keys(el).find(s => s.startsWith('__reactFiber$'));
    let fiber = field && el[field];
    for (let i = 0; fiber && i < 24; i++, fiber = fiber.return) {
      const props = fiber.memoizedProps;
      const item = entityMedia(props?.media || props?.mediaEntity);
      if (item?.key === key) return item;
    }
  } catch { /* isolated userscript worlds may not expose React properties */ }
  return null;
}
