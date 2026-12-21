import type { Ship } from '../schema';
import type { SheetMode } from './ShipSVG';
import type { TilePage } from './modularTiles';
import { loadAssets } from '../../studio/assets';
import { createMeasure } from '../../studio/measure';
import { renderStyledSheet, type SheetColorMode } from './styledSheet';

const downloadDpi = 600;

// Browser canvas encoders default to 96 dpi. Write the physical resolution
// into the JFIF header without recompressing the image.
async function withPrintDensity(blob: Blob): Promise<Blob> {
  const header = new Uint8Array(await blob.slice(0, 18).arrayBuffer());
  const jfif = header[2] === 0xff && header[3] === 0xe0 &&
    String.fromCharCode(...header.slice(6,11)) === 'JFIF\0';
  const prefix = jfif ? header : new Uint8Array([
    0xff,0xd8, 0xff,0xe0, 0,16, 74,70,73,70,0, 1,1, 1, 0,0,0,0, 0,0
  ]);
  prefix[13] = 1; // dots per inch
  const view = new DataView(prefix.buffer);
  view.setUint16(14, downloadDpi);
  view.setUint16(16, downloadDpi);
  return new Blob([prefix, blob.slice(jfif ? 18 : 2)], {type: 'image/jpeg'});
}

/** Rasterize the self-contained SVG directly: no remote fonts or HTML screenshot. */
export async function styledSheetJpeg(ship: Ship, mode: SheetMode, color: SheetColorMode, { page, width, quality = .94, bleed = false }: { page?: TilePage; width?: number; quality?: number; bleed?: boolean } = {}): Promise<Blob> {
  const assets = await loadAssets();
  const sheet = renderStyledSheet(ship, mode, assets, createMeasure(), color, page, 'sheet', bleed);
  const url = URL.createObjectURL(new Blob([sheet.svg], {type: 'image/svg+xml'}));
  try {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = document.createElement('canvas');
    // PDF jobs supply an explicit raster width. Standalone images use physical millimetres.
    const scale = width === undefined ? downloadDpi / 25.4 : width / sheet.width;
    canvas.width = Math.round(sheet.width * scale);
    canvas.height = Math.round(sheet.height * scale);
    const context = canvas.getContext('2d')!; context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const jpeg = await new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Sheet image export failed.')), 'image/jpeg', quality));
    return width === undefined ? withPrintDensity(jpeg) : jpeg;
  } finally { URL.revokeObjectURL(url); }
}
