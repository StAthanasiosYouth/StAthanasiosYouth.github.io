/*
 * ATTENDANCE: the back camera, read for a QR. The browser's own reader where there is one (Android), else jsQR
 * (iPhone), loaded only then. One reading at a time; the pictures never leave the phone.
 */

async function reader() {
  const spare = async () => jsReader((await import('../../vendor/jsqr.mjs')).default);
  if ('BarcodeDetector' in window) {
    try {
      if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
        const own = new BarcodeDetector({ formats: ['qr_code'] });
        let failed = 0;
        let other = null;
        return async video => {
          if (other) return (await other)(video);
          try {
            const [hit] = await own.detect(video);
            failed = 0;
            return hit ? hit.rawValue : '';
          }
          catch (error) {
            // it says it is there but its service isn't (some Androids): the other reader takes over
            if (++failed >= 3) other = spare();
            throw error;
          }
        };
      }
    }
    catch { /* the other reader */ }
  }
  return spare();
}

function jsReader(jsQR) {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d', { willReadFrequently: true });
  return async video => {
    // the middle square, where the frame is: less to read, so quicker
    const side = Math.min(video.videoWidth, video.videoHeight);
    const size = Math.min(640, side);
    canvas.width = canvas.height = size;
    c.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
    const hit = jsQR(c.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' });
    return hit ? hit.data : '';
  };
}

/* starts on the video; onCode(text) for each reading. → { stop, pause(bool) }. Throws what getUserMedia throws */
export async function startCamera(video, onCode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
  const [stream, read] = await Promise.all([
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } } }),
    reader()
  ]);
  let live = true;
  let paused = false;
  const stop = () => { live = false; stream.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  video.srcObject = stream;
  video.muted = true;
  await video.play().catch(() => {});
  (async () => {
    while (live) {
      if (!video.isConnected) { stop(); break; }   // they left the screen: the camera's light goes off
      if (!paused && !document.hidden && video.readyState >= 2) {
        try {
          const text = await read(video);
          if (text && live && !paused) onCode(text);
        }
        catch { /* a frame that can't be read: the next one */ }
      }
      await new Promise(r => setTimeout(r, 110));
    }
  })();
  return { stop, pause: on => { paused = on; } };
}
