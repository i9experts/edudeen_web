/** Shrinks a photo to <= 512px JPEG in the browser (small upload, cheap + fast for the server). Rejects non-images. */
export async function shrinkPhoto(file: File, maxSide = 512): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('We could not open this photo. Try another one.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot prepare the photo.');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('This browser cannot prepare the photo.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Fired after a photo was handed over, so a results page that is already open can pick it up. */
export const IMAGE_SEARCH_PHOTO_EVENT = 'edudeen:image-search-photo';

/** The chosen photo travels to the results page in memory only (never in the URL, never stored). */
let pending: Blob | null = null;
export const setPendingPhoto = (b: Blob | null) => { pending = b; };
export const takePendingPhoto = () => { const b = pending; pending = null; return b; };
