import gifenc from 'gifenc';

const { GIFEncoder, quantize, applyPalette } = gifenc;

function decode(video, event, start, signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const ready = () => finish(resolve);
    const failed = () => finish(reject, new Error('Cannot decode MP4'));
    const aborted = () => finish(reject, signal.reason);
    const timer = setTimeout(() => finish(reject, new Error('GIF decode timed out')), 10000);
    function finish(done, error) {
      clearTimeout(timer);
      video.removeEventListener(event, ready);
      video.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted);
      done(error);
    }
    video.addEventListener(event, ready);
    video.addEventListener('error', failed);
    signal?.addEventListener('abort', aborted);
    try { start(); } catch (error) { finish(reject, error); }
  });
}

export async function toGif(blob, signal, onProgress) {
  signal?.throwIfAborted();
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');

  const url = URL.createObjectURL(blob);
  try {
    await decode(video, 'loadeddata', () => { video.src = url; }, signal);
    const { duration, videoWidth: w, videoHeight: h } = video;
    if (!Number.isFinite(duration) || duration < 0.04 || duration > 30 || !w || !h) {
      throw new Error('Unsupported GIF duration or dimensions');
    }

    // Sample the whole clip. Reduce resolution as frame count grows.
    const frames = Math.min(180, Math.max(2, Math.round(duration * 15)));
    const scale = Math.min(1, 640 / Math.max(w, h), Math.sqrt(24_000_000 / (frames * w * h)));
    const width = canvas.width = Math.max(1, Math.floor(w * scale));
    const height = canvas.height = Math.max(1, Math.floor(h * scale));
    const gif = GIFEncoder();
    let elapsed = 0;
    for (let i = 0; i < frames; i++) {
      // Each seek yields to the browser. loadeddata already supplied frame zero.
      if (i) await decode(video, 'seeked', () => { video.currentTime = duration * i / frames; }, signal);
      signal?.throwIfAborted();
      ctx.drawImage(video, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const palette = quantize(data, 256, { format: 'rgb444' });
      const pixels = applyPalette(data, palette, 'rgb444');
      // Round cumulative timestamps to GIF centiseconds to avoid drift.
      const end = Math.round(duration * 100 * (i + 1) / frames);
      gif.writeFrame(pixels, width, height, { palette, repeat: 0, delay: (end - elapsed) * 10 });
      elapsed = end;
      onProgress?.((i + 1) / frames);
    }
    signal?.throwIfAborted();
    gif.finish();
    return new Blob([gif.bytesView()], { type: 'image/gif' });
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute('src');
    video.load();
    canvas.width = 0;
  }
}
