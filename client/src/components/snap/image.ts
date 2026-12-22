/** Thrown when the browser can't decode the photo (e.g. HEIC on desktop Chrome). */
export class UnsupportedImageError extends Error {
  constructor() {
    super('That photo format isn’t supported — try a screenshot or JPEG.');
  }
}

const MAX_EDGE = 1600;
const TARGET_BYTES = 1_500_000;
/** The API refuses data URLs longer than 3,000,000 characters. */
const MAX_DATA_URL = 2_900_000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new UnsupportedImageError());
    img.src = src;
  });
}

/** Rough decoded size of a base64 data URL. */
function dataUrlBytes(url: string): number {
  const b64 = url.slice(url.indexOf(',') + 1);
  return Math.floor((b64.length * 3) / 4);
}

/**
 * Resize to ≤1600 px on the long edge and re-encode as JPEG (quality 0.8, lower if still >1.5 MB).
 * Returns a data URL ready for POST /api/snap.
 */
export async function prepareImage(file: Blob): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) throw new UnsupportedImageError();
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    if (!img.naturalWidth || !img.naturalHeight) throw new UnsupportedImageError();
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new UnsupportedImageError();
    // White underlay so transparent PNG screenshots don't turn black in JPEG.
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let quality = 0.8;
    let url = canvas.toDataURL('image/jpeg', quality);
    while ((dataUrlBytes(url) > TARGET_BYTES || url.length > MAX_DATA_URL) && quality > 0.35) {
      quality -= 0.15;
      url = canvas.toDataURL('image/jpeg', quality);
    }
    if (!url.startsWith('data:image/jpeg')) throw new UnsupportedImageError();
    return url;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
