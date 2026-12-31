import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../src/core/shared.js';
import { createDownloadModule, loadDownloadSettings } from '../src/modules/download/index.js';
import { mp4Variants, photo, postLink, postMedia, videoHint, videoURL } from '../src/modules/download/media.js';
import { resolveItems, sameTarget, targetFor } from '../src/modules/download/dom.js';
import { itemOptions } from '../src/modules/download/picker.js';
import { detectFormat, downloadFiles } from '../src/modules/download/transfer.js';

const post = { id: '2000000000000000001', user: 'Sample' };
const poster = 'https://pbs.twimg.com/amplify_video_thumb/123/img/xyz?format=webp&name=small';
const src = 'https://pbs.twimg.com/media/Ab-c_1?format=png&name=small';
const base = 'https://video.twimg.com/amplify_video/123/vid/avc1/';
const variant = (size, bitrate, name = 'a') => ({ content_type: 'video/mp4', bitrate, url: base + size + '/' + name + '.mp4?tag=4&x=1' });
const choices = [
  variant('320x562', 62000), variant('720x1266', 2176000), variant('480x844', 950000),
  variant('720x1266', 900000, 'smaller'),
  variant('0/0', 5500000),
  { content_type: 'application/x-mpegURL', url: base + 'playlist.m3u8', bitrate: 8000000 }
];
const video = { type: 'video', id_str: '123', media_url_https: poster, video_info: { variants: choices } };
const image = { type: 'photo', media_url_https: src };
const gif = { type: 'animated_gif', media_url_https: 'https://pbs.twimg.com/tweet_video_thumb/s_Y-x.jpg',
  video_info: { variants: [{ content_type: 'video/mp4', url: 'https://video.twimg.com/tweet_video/s_Y-x.mp4' }] } };
const wrap = value => '<script type="application/json" data-graphql-request-stream="">' + JSON.stringify(value) + '</script>';
const html = wrap([{ data: { tweet: { rest_id: post.id, media_entities2: [video, image, gif] } } }]);
const fresh = () => new AbortController().signal;
const box = (type, bytes = 8) => {
  const data = Buffer.alloc(bytes + 8);
  data.writeUInt32BE(data.length);
  data.write(type, 4);
  return data;
};
const movie = Buffer.concat([box('ftyp'), box('moov'), box('mdat')]);
const jpeg = Buffer.from([255, 216, 255, 224, ...Buffer.alloc(32), 255, 217]);

test('post paths retain 64-bit IDs and ignore unrelated links', () => {
  assert.deepEqual(postLink('/Sample/status/' + post.id + '/photo/3?foo'), { ...post, index: 3 });
  assert.deepEqual(postLink('https://twitter.com/Sample/status/' + post.id), { ...post, index: 0 });
  for (const href of ['https://x.com.invalid/Sample/status/1', 'javascript:foo', '/Sample', '/Sample/status/foo', '/Sample/status/1/quotes']) {
    assert.equal(postLink(href), null);
  }
});

test('original photo resolution handles legacy and modern URLs, rejects avatars and lookalikes', () => {
  assert.equal(photo(src).url, 'https://pbs.twimg.com/media/Ab-c_1?format=png&name=orig');
  assert.equal(photo('https://pbs.twimg.com/media/Ab-c_1.png:small').url, photo(src).url);
  for (const bad of ['http://pbs.twimg.com/media/id', 'https://evil@pbs.twimg.com/media/x', 'https://pbs.twimg.com.evil.com/media/x',
    'https://pbs.twimg.com:8443/media/x', 'https://pbs.twimg.com/profile_images/id.jpg', poster, src.replace('png', 'svg')]) {
    assert.equal(photo(bad), null);
  }
});

test('video variants reject HLS / init segments, prefer higher bitrate per size and preserve query strings', () => {
  const list = mp4Variants(choices);
  assert.deepEqual(list.map(v => v.size), ['720×1266', '480×844', '320×562']);
  assert.equal(list[0].url, choices[1].url);
  assert.equal(list[0].bitrate, 2176000);
  assert.ok(videoURL('https://video.twimg.com/ext_tw_video/441/pu/vid/1280x720/a_b-Z.mp4?tag=1'));
  for (const url of [base + '0/0/a.mp4', 'blob:https://x.com/id', base + 'video.m3u8', base + '1x1/a.m4s',
    'https://video.twimg.com.evil/tweet_video/abc.mp4', 'https://video.twimg.com/not-video/a.mp4']) {
    assert.equal(videoURL(url), '');
  }
  assert.equal(videoHint(poster, 'blob:abc').key, 'video:123');
  assert.equal(videoHint(gif.media_url_https).url, gif.video_info.variants[0].url);
});

test('parse only inert data for this post, excluding nested quotes and replies', () => {
  const other = wrap({ rest_id: '999', media_entities2: [image], quoted_status_result: { result: { rest_id: '998', media_entities2: [gif] } } });
  const junk = '<script data-graphql-request-stream>invalid ' + post.id + '</script>';
  const out = postMedia(other + junk + html + other, post.id);
  assert.deepEqual(out.map(v => [v.type, v.index]), [['video', 1], ['photo', 2], ['gif', 3]]);
  assert.equal(out[0].variants.length, 3);
  assert.deepEqual(postMedia(other, post.id), []);
  assert.deepEqual(postMedia(html.replace('data-graphql-request-stream', 'type'), post.id), []);
  assert.equal(postMedia(wrap({ rest_id: post.id, legacy: { extended_entities: { media: [image] } } }), post.id)[0].type, 'photo');
});

test('quality settings choose the largest available tier under the cap for portrait media', () => {
  const [v, p, g] = postMedia(html, post.id);
  const defaults = loadDownloadSettings({ enabled: 'no', limit: -1, photo: 'foo', gif: 'pdf' });
  assert.deepEqual(defaults, { enabled: true, limit: 0, photo: 'orig', gif: 'gif' });
  assert.equal(itemOptions(v, defaults).value, '0');
  assert.equal(itemOptions(v, { limit: 480 }).value, '1');
  assert.equal(itemOptions(v, { limit: 720 }).choices.length, 3);
  assert.equal(itemOptions(g, defaults).value, 'gif');
  assert.equal(itemOptions(p, defaults).value, 'orig');
  assert.deepEqual(loadDownloadSettings({ enabled: false, limit: 720, photo: 'large', gif: 'mp4' }),
    { enabled: false, limit: 720, photo: 'large', gif: 'mp4' });
});

test('fetches only the clicked post for video, matches by poster and keeps a modal to the active item', async () => {
  const clicked = { ...videoHint(poster), index: 1 };
  const fetchFn = async (url, opts) => {
    assert.equal(url, '/Sample/status/' + post.id);
    assert.equal(opts.credentials, 'same-origin');
    assert.equal(opts.redirect, 'error');
    return new Response(html);
  };
  assert.equal((await resolveItems({ ...post, items: [clicked] }, fresh(), fetchFn)).length, 3);
  const modal = await resolveItems({ ...post, items: [clicked], modal: true }, fresh(), fetchFn);
  assert.equal(modal.length, 1);
  assert.equal(modal[0].variants[0].size, '720×1266');
  await assert.rejects(resolveItems({ ...post, items: [{ ...clicked, key: 'video:456' }] }, fresh(), fetchFn), /changed/);
  await assert.rejects(resolveItems({ ...post, items: [clicked] }, AbortSignal.abort(), fetchFn), { name: 'AbortError' });
});

test('direct images and GIFs require no post request, fallback keeps MP4 when post lookup fails', async () => {
  for (const item of [photo(src), videoHint(gif.media_url_https)]) {
    const out = await resolveItems({ ...post, items: [item] }, fresh(), () => assert.fail('unnecessary request'));
    assert.equal(out[0].url, item.url);
  }
  const [direct] = await resolveItems({ ...post, items: [videoHint(poster, choices[0].url)] }, fresh(), async () => new Response('', { status: 403 }));
  assert.equal(direct.variants[0].url, choices[0].url);
  const fiber = { __reactFiber$test: { memoizedProps: { media: video } } };
  const [legacy] = await resolveItems({ ...post, items: [{ ...videoHint(poster), el: fiber }] }, fresh(), async () => { throw new Error('offline'); });
  assert.equal(legacy.variants.length, 3);
});

test('selected video and original image download the correct URLs, validate actual file type and do not send credentials', async () => {
  const [v, p, g] = postMedia(html, post.id);
  const requests = [];
  const read = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    requests.push(url);
    return new Response(url.includes('video.twimg') ? movie : jpeg);
  };
  const go = async (item, value) => downloadFiles(post, [{ item, value }], fresh(), () => {}, read);
  assert.equal((await go(v, '1')).name, '@Sample_' + post.id + '_01_480x844.mp4');
  assert.equal(requests.at(-1), choices[2].url);
  assert.match((await go(p, 'orig')).name, /_02\.jpg$/);
  assert.match(requests.at(-1), /name=orig$/);
  await go(p, 'large');
  assert.match(requests.at(-1), /name=large$/);
  assert.match((await go(g, 'mp4')).name, /_03_gif\.mp4$/);
  const zip = await downloadFiles(post, [{ item: v, value: '2' }, { item: p, value: 'orig' }], fresh(), () => {}, read);
  assert.equal(zip.blob.type, 'application/zip');
  assert.equal(zip.name, '@Sample_' + post.id + '.zip');
  assert.equal(await detectFormat(new Blob(['RIFF\x10\0\0\0WEBP', Buffer.alloc(12)])), 'webp');
});

test('no bogus saves for HTML errors, partial files, network failures, arbitrary URLs or cancellation', async () => {
  const [v, p] = postMedia(html, post.id);
  const get = (item, response, signal = fresh()) => downloadFiles(post, [{ item, value: '0' }], signal, () => {}, async () => response);
  await assert.rejects(get(p, new Response('<html>')), /invalid-media/);
  await assert.rejects(get(v, new Response('GIF89a')), /invalid-media/);
  await assert.rejects(get(v, new Response('x', { status: 206 })), /206/);
  await assert.rejects(get(v, new Response('x', { status: 403 })), /403/);
  await assert.rejects(get({ ...v, variants: [{ url: 'https://evil.example/a.mp4' }] }), /unavailable/);
  await assert.rejects(get(v, undefined, AbortSignal.abort()), { name: 'AbortError' });
});

test('text-only posts are left alone and the module remembers an explicit opt-out', () => {
  const a = { querySelectorAll: () => [], closest: () => null };
  assert.equal(targetFor({ closest: () => a }, '/Sample/status/1'), null);
  const storage = createStorage();
  const mod = createDownloadModule({ storage, doc: {} });
  assert.equal(mod.id, 'download');
  assert.equal(mod.isEnabled(), true);
  mod.setEnabled(false);
  assert.equal(createDownloadModule({ storage, doc: {} }).isEnabled(), false);
  mod.destroy();
});

test('stale video src cannot override a new poster after player recycling', async () => {
  const oldUrl = choices[1].url.replace('/123/', '/222/');
  const item = videoHint(poster, oldUrl);
  assert.equal(item.key, 'video:123');
  assert.equal(item.url, '');
  const [out] = await resolveItems({ ...post, items: [item] }, fresh(), async () => new Response('', { status: 403 }));
  assert.deepEqual(out.variants, []);
  assert.deepEqual(itemOptions(out, {}).choices, []);
  assert.equal(videoHint(gif.media_url_https, oldUrl).url, '');
  assert.equal(videoHint(poster, gif.video_info.variants[0].url).url, '');
  assert.equal(videoHint(gif.media_url_https, 'https://video.twimg.com/tweet_video/other.mp4').url, '');
});

test('modal rejects stale or mismatched slide identities, a partially mounted post still gets its full carousel', async () => {
  const item = { ...photo(src), index: 2 };
  const fetchFn = async () => new Response(html);
  assert.equal((await resolveItems({ ...post, items: [item] }, fresh(), fetchFn)).length, 3);
  const modal = { ...post, items: [item], modal: true };
  const out = await resolveItems(modal, fresh(), fetchFn);
  assert.deepEqual(out.map(o => o.index), [2]);
  await assert.rejects(resolveItems({ ...modal, items: [{ ...item, index: 1 }] }, fresh(), fetchFn), /changed/);
  await assert.rejects(resolveItems({ ...modal, items: [{ ...item, key: 'photo:stale' }] }, fresh(), fetchFn), /changed/);
  assert.equal(sameTarget(modal, { ...modal, id: '2' }), false);
  assert.equal(sameTarget(modal, { ...modal, items: [{ ...item, index: 1 }] }), false);
  assert.equal(sameTarget(modal, { ...modal, items: [{ ...item, key: 'photo:other' }] }), false);
  assert.equal(sameTarget(modal, modal), true);
});

test('explicit modal photo links override the geometric center, stale-only DOM is ignored', () => {
  const root = { contains: () => true };
  function img(index) {
    const link = { getAttribute: () => '/Sample/status/' + post.id + '/photo/' + index };
    return {
      tagName: 'IMG', src: 'https://pbs.twimg.com/media/id' + index + '.jpg',
      closest: sel => sel.startsWith('a[href]') ? link : null
    };
  }
  const button = { closest: s => s === 'article' ? null : root };
  const path = '/Sample/status/' + post.id + '/photo/2';
  root.querySelectorAll = () => [img(1)];
  assert.equal(targetFor(button, path), null);
  root.querySelectorAll = () => [img(1), img(2)];
  assert.deepEqual(targetFor(button, path).items.map(m => m.key), ['photo:id2']);
});

test('quality tiers are based on actual dimensions even when the smaller clip has higher bitrate', () => {
  const variants = mp4Variants([variant('720x480', 9900), variant('1280x720', 2200), variant('1080x1920', 1550)]);
  assert.deepEqual(variants.map(v => v.level), [1080, 720, 480]);
  assert.equal(itemOptions({ type: 'video', variants }, { limit: 720 }).value, '1');
});

test('reject truncated media and MP4 initialization-only segments even with 200 OK', async () => {
  for (const data of [jpeg.subarray(0, 3), jpeg.subarray(0, -1), movie.subarray(0, 8), movie.subarray(0, -3),
    Buffer.concat([box('ftyp'), box('moov')]), Buffer.concat([box('ftyp'), box('mdat')]),
    Buffer.concat([box('ftyp'), box('moov'), box('mdat', 0)])]) {
    assert.equal(await detectFormat(new Blob([data])), '');
  }
  assert.equal(await detectFormat(new Blob([movie])), 'mp4');
});
