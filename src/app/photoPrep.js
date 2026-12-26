/* A phone camera frame is several megabytes. Each photo is brought down to a size that still reads well in a
   report, and gets a small copy for the tiles, so a hundred photos neither fill the phone nor crash the page. */
export const MAX_SIDE = 2560;
const QUALITY = 0.84;
const THUMB_SIDE = 480;

async function decode(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      /* older Safari: fall through to an image element */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(source, side, quality) {
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const scale = Math.min(1, side / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      canvas.width = 0; // hand the memory back at once; Safari is slow to
      canvas.height = 0;
      resolve(blob);
    }, "image/jpeg", quality);
  });
}

/* Returns { photo, thumb }. A file the browser cannot read is kept as it is, without a small copy. */
export async function preparePhoto(blob) {
  if (blob.type === "image/svg+xml") return { photo: blob, thumb: null }; // sample drawings
  let source;
  try {
    source = await decode(blob);
  } catch {
    return { photo: blob, thumb: null };
  }
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const fits = blob.type === "image/jpeg" && Math.max(w, h) <= MAX_SIDE && blob.size < 1.6e6;
  const photo = fits ? blob : (await draw(source, MAX_SIDE, QUALITY)) || blob;
  const thumb = await draw(source, THUMB_SIDE, 0.72);
  source.close?.();
  return { photo, thumb };
}
