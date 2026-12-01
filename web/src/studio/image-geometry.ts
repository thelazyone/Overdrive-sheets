export type ImageSize = { width: number; height: number };
const sizes = new Map<string, ImageSize>();

// Keep the source dimensions, never a cropped replacement image.
export async function prepareArtwork(source: string): Promise<string> {
  if (!source || sizes.has(source)) return source;
  const image = new Image(); image.src = source;
  await image.decode();
  sizes.set(source, { width: image.naturalWidth, height: image.naturalHeight });
  return source;
}
export function artworkSize(source: string) { return sizes.get(source); }

export function imagePlacement(source: ImageSize, frame: ImageSize, contain: boolean, horizontal: number, vertical: number) {
  const scale = (contain ? Math.min : Math.max)(frame.width / source.width, frame.height / source.height);
  const width = source.width * scale, height = source.height * scale;
  return { x: (frame.width - width) * horizontal, y: (frame.height - height) * vertical, width, height };
}
