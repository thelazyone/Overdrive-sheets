import type { Ship } from '../schema';
import type { SheetMode } from './ShipSVG';
import type { TilePage } from './modularTiles';
import { loadAssets } from '../../studio/assets';
import { createMeasure } from '../../studio/measure';
import { renderStyledSheet, type SheetColorMode } from './styledSheet';

/** Rasterize the self-contained SVG directly: no remote fonts or HTML screenshot. */
export async function styledSheetJpeg(ship: Ship, mode: SheetMode, color: SheetColorMode, page?: TilePage, width = 2480, quality = .94): Promise<Blob> {
  const assets = await loadAssets();
  const sheet = renderStyledSheet(ship, mode, assets, createMeasure(), color, page);
  const url = URL.createObjectURL(new Blob([sheet.svg], {type: 'image/svg+xml'}));
  try {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = Math.round(width*148/210);
    const context = canvas.getContext('2d')!; context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Sheet image export failed.')), 'image/jpeg', quality));
  } finally { URL.revokeObjectURL(url); }
}
