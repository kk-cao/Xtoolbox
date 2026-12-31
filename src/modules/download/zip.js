const CHUNK = 1024 * 1024;
let crcTable;

async function crc32(blob, signal) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    return n;
  });
  let crc = 0xffffffff;
  for (let pos = 0; pos < blob.size; pos += CHUNK) {
    signal?.throwIfAborted();
    const bytes = new Uint8Array(await blob.slice(pos, pos + CHUNK).arrayBuffer());
    signal?.throwIfAborted();
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function zipFiles(files, signal) {
  signal?.throwIfAborted();
  if (!Array.isArray(files) || !files.length) throw new TypeError('Expected a non-empty file list');
  if (files.length > 0xffff) throw new RangeError('Too many files for ZIP32');

  const encoder = new TextEncoder(), names = new Set(), entries = [];
  let offset = 0, directorySize = 0;
  for (const { name, blob } of files) {
    if (typeof name !== 'string' || /^[.\s]*$|[\\/:\0\ud800-\udfff]/u.test(name)) {
      throw new TypeError('Expected a plain filename');
    }
    if (!(blob instanceof Blob)) throw new TypeError('Expected a Blob');
    if (names.has(name)) throw new TypeError('Duplicate filename');
    names.add(name);
    const bytes = encoder.encode(name);
    entries.push({ bytes, blob, offset });
    offset += 30 + bytes.length + blob.size;
    directorySize += 46 + bytes.length;
    if (bytes.length > 0xffff || offset + directorySize + 22 > 0xffffffff) {
      throw new RangeError('ZIP32 size limit exceeded');
    }
  }

  const parts = [], directory = [];
  for (const entry of entries) {
    const { bytes, blob } = entry;
    const crc = await crc32(blob, signal);
    signal?.throwIfAborted();
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8, method stays zero (store).
    local.setUint16(12, 0x0021, true); // 1980-01-01
    local.setUint32(14, crc, true);
    local.setUint32(18, blob.size, true);
    local.setUint32(22, blob.size, true);
    local.setUint16(26, bytes.length, true);
    parts.push(local, bytes, blob);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, entry.offset, true);
    directory.push(central, bytes);
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob(parts.concat(directory, end), { type: 'application/zip' });
}
