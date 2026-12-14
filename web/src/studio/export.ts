export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Canvas defaults to 96 DPI. Set PNG physical dimensions so print tools recover the sheet size.
async function withPrintResolution(blob: Blob, dpi: number) {
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set(new TextEncoder().encode('pHYs'), 4);
  view.setUint32(8, pixelsPerMetre);
  view.setUint32(12, pixelsPerMetre);
  chunk[16] = 1;
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(17, ~crc);
  const bytes = new DataView(await blob.arrayBuffer());
  // Skip the PNG signature and IHDR, replacing any existing resolution before image data.
  for (let offset = 33; offset + 12 <= bytes.byteLength; offset += bytes.getUint32(offset) + 12) {
    const type = bytes.getUint32(offset + 4);
    const existing = type === 0x70485973; // pHYs
    if (existing || type === 0x49444154 /* IDAT */) {
      const end = existing ? offset + bytes.getUint32(offset) + 12 : offset;
      return new Blob([blob.slice(0, offset), chunk, blob.slice(end)], { type: blob.type });
    }
  }
  throw new Error('Invalid PNG export.');
}

export async function cardPNG(card: { svg: string; width: number; height: number }, dpi: 300 | 600) {
  await document.fonts.ready;
  const parsed = new DOMParser().parseFromString(card.svg, 'image/svg+xml');
  if (parsed.querySelector('parsererror')) throw new Error('The card contains invalid SVG markup. Check its text and imported artwork.');
  const url = URL.createObjectURL(new Blob([card.svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error('The card SVG could not be decoded for PNG export. Try SVG export to preserve the card and artwork.'); }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(card.width / 25.4 * dpi); canvas.height = Math.round(card.height / 25.4 * dpi);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG export failed.')), 'image/png'));
    return { blob: await withPrintResolution(blob, dpi), width: canvas.width, height: canvas.height };
  } finally { URL.revokeObjectURL(url); }
}
