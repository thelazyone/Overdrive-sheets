export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    return { blob, width: canvas.width, height: canvas.height };
  } finally { URL.revokeObjectURL(url); }
}
