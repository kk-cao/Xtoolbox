import test from 'node:test';
import assert from 'node:assert/strict';
import { zipFiles } from '../src/modules/download/zip.js';

test('store ZIP has matching UTF-8 local and central entries, CRCs and offsets', async () => {
  const items = [
    ['照片.jpg', Buffer.from('123456789'), 0xcbf43926],
    ['视频🎬.mp4', Buffer.from([0, 255, 1, 128]), 0x6b7f5990],
    ['empty', Buffer.alloc(0), 0]
  ];
  const zip = await zipFiles(items.map(([name, data]) => ({ name, blob: new Blob([data]) })));
  assert.equal(zip.type, 'application/zip');
  const buf = Buffer.from(await zip.arrayBuffer());
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50);
  assert.equal(buf.readUInt16LE(end + 8), items.length);
  assert.equal(buf.readUInt16LE(end + 10), items.length);
  let central = buf.readUInt32LE(end + 16), local = 0;
  assert.equal(central + buf.readUInt32LE(end + 12), end);
  for (const [name, data, crc] of items) {
    const len = Buffer.byteLength(name);
    assert.equal(buf.readUInt32LE(central), 0x02014b50);
    assert.equal(buf.readUInt32LE(central + 42), local);
    assert.equal(buf.readUInt32LE(local), 0x04034b50);
    assert.deepEqual(buf.subarray(central + 6, central + 32), buf.subarray(local + 4, local + 30));
    assert.equal(buf.readUInt16LE(local + 6), 0x800);
    assert.equal(buf.readUInt16LE(local + 8), 0);
    assert.equal(buf.readUInt32LE(local + 14), crc);
    assert.equal(buf.readUInt32LE(local + 18), data.length);
    assert.equal(buf.readUInt32LE(local + 22), data.length);
    assert.equal(buf.readUInt16LE(local + 26), len);
    assert.equal(buf.toString('utf8', central + 46, central + 46 + len), name);
    assert.equal(buf.toString('utf8', local + 30, local + 30 + len), name);
    local += 30 + len;
    assert.deepEqual(buf.subarray(local, local + data.length), data);
    local += data.length;
    central += 46 + len;
  }
  assert.equal(local, buf.readUInt32LE(end + 16));
  assert.equal(central, end);
});

test('rejects invalid entries, paths, duplicates and ZIP32 overflow before reading', async () => {
  const blob = new Blob(), file = { name: 'a', blob };
  for (const name of ['', '.', '..', '../a', 'a\\b', 'C:a', 'a\0b', '\ud800']) {
    await assert.rejects(zipFiles([{ name, blob }]), TypeError);
  }
  await assert.rejects(zipFiles([]), TypeError);
  await assert.rejects(zipFiles([{ name: 'a', blob: {} }]), TypeError);
  await assert.rejects(zipFiles([file, file]), /Duplicate/);
  await assert.rejects(zipFiles(Array(65536).fill(file)), RangeError);
  await assert.rejects(zipFiles([{ name: '图'.repeat(21846), blob }]), RangeError);
  const huge = new Blob();
  Object.defineProperty(huge, 'size', { value: 0x7fffffff });
  huge.slice = () => assert.fail('must validate total size first');
  await assert.rejects(zipFiles([{ name: 'a', blob: huge }, { name: 'b', blob: huge }]), RangeError);
});

test('honors cancellation before work and during a bounded video read', async () => {
  const controller = new AbortController();
  const blob = new Blob([new Uint8Array(3 * 1024 * 1024)]);
  const files = [{ name: 'video.mp4', blob }];
  await assert.rejects(zipFiles(files, AbortSignal.abort()), { name: 'AbortError' });
  let reads = 0;
  blob.arrayBuffer = () => assert.fail('whole video read');
  blob.slice = (start, end) => {
    reads++;
    assert.ok(end - start <= 1024 * 1024);
    if (reads === 2) controller.abort();
    return Blob.prototype.slice.call(blob, start, end);
  };
  await assert.rejects(zipFiles(files, controller.signal), { name: 'AbortError' });
  assert.equal(reads, 2);
});
