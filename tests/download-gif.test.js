import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { getEventListeners } from 'node:events';
import { toGif } from '../src/modules/download/gif.js';

const mp4 = new Blob(['fixture'], { type: 'video/mp4' });

// Simulate only DOM decoding. The encoder and Blob URLs are real.
function decoder(t, duration = 1.234, seek = 'seeked') {
  const samples = [];
  let url, time = 0;
  class Video extends EventTarget {
    videoWidth = 2;
    videoHeight = 1;
    duration = duration;
    set src(value) {
      url = value;
      assert.equal(resolveObjectURL(url).type, 'video/mp4');
      queueMicrotask(() => this.dispatchEvent(new Event('loadeddata')));
    }
    set currentTime(value) {
      queueMicrotask(() => {
        time = value;
        this.dispatchEvent(new Event(seek));
      });
    }
    removeAttribute(name) { assert.equal(name, 'src'); this.detached = true; }
    load() { this.released = this.detached; }
  }
  const video = new Video();
  const ctx = {
    drawImage(source) {
      assert.equal(source, video);
      samples.push(time);
    },
    getImageData() {
      return { data: new Uint8ClampedArray([time * 150, 0, 0, 255, 0, 255, 0, 255]) };
    }
  };
  const canvas = { getContext: () => ctx };
  globalThis.document = { createElement: tag => ({ video, canvas })[tag] };
  t.after(() => { delete globalThis.document; });
  t.after(() => {
    assert.equal(video.muted, true);
    assert.equal(video.released, true);
    assert.equal(resolveObjectURL(url), undefined);
    for (const event of ['error', 'loadeddata', 'seeked']) {
      assert.equal(getEventListeners(video, event).length, 0);
    }
  });
  return { video, samples };
}

test('encodes a looping GIF with distinct frames and no cumulative delay drift', async t => {
  const { samples } = decoder(t);
  const progress = [];
  const gif = await toGif(mp4, undefined, p => progress.push(p));
  assert.equal(gif.type, 'image/gif');
  const bytes = Buffer.from(await gif.arrayBuffer());
  assert.equal(bytes.toString('ascii', 0, 6), 'GIF89a');
  assert.equal(bytes.readUInt16LE(6), 2);
  assert.equal(bytes.readUInt16LE(8), 1);
  assert.equal(bytes.at(-1), 0x3b);
  assert.ok(bytes.includes(Buffer.from('NETSCAPE2.0\x03\x01\x00\x00\x00')));

  const delays = [], palettes = [];
  const control = Buffer.from([0x21, 0xf9, 4]);
  for (let pos = bytes.indexOf(control); pos >= 0; pos = bytes.indexOf(control, pos + 8)) {
    delays.push(bytes.readUInt16LE(pos + 4));
    assert.equal(bytes[pos + 8], 0x2c); // image descriptor
    // Two colors per fixture frame, global table first, then local tables.
    const offset = palettes.length ? pos + 18 : 13;
    palettes.push(bytes.subarray(offset, offset + 6));
  }
  assert.notDeepEqual(palettes[0], palettes.at(-1));
  assert.equal(delays.length, 19);
  assert.ok(delays.every(d => d > 0));
  assert.equal(delays.reduce((a, b) => a + b), 123);
  assert.deepEqual(samples, delays.map((_, i) => 1.234 * i / delays.length));
  assert.deepEqual(progress, delays.map((_, i) => (i + 1) / delays.length));
});

test('spreads the capped frame count across the full 30 seconds', async t => {
  const { samples } = decoder(t, 30);
  await toGif(mp4);
  assert.equal(samples.length, 180);
  assert.ok(samples.at(-1) > 29.8 && samples.at(-1) < 30);
});

test('cancels a stalled seek and releases the decoder', async t => {
  const { video, samples } = decoder(t, 2, 'waiting');
  const controller = new AbortController();
  video.addEventListener('waiting', () => controller.abort());
  await assert.rejects(toGif(mp4, controller.signal), { name: 'AbortError' });
  assert.deepEqual(samples, [0]);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});

test('times out when no frame arrives', async t => {
  decoder(t, 2, 'waiting');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const result = assert.rejects(toGif(mp4), /timed out/);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(10000);
  await result;
});

test('propagates media errors', async t => {
  decoder(t, 2, 'error');
  await assert.rejects(toGif(mp4), /decode MP4/);
});

for (const duration of [NaN, Infinity, 0, 31]) {
  test('rejects unsupported duration ' + duration, async t => {
    const { samples } = decoder(t, duration);
    await assert.rejects(toGif(mp4), /duration/);
    assert.deepEqual(samples, []);
  });
}
