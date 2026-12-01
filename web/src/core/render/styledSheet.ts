/** Adapter only: all visual geometry remains in the Layout Studio renderer. */
import type { Ship } from '../schema';
import type { SheetMode } from './ShipSVG';
import { collectModularTiles, type TilePage } from './modularTiles';
import { consoleSystemGeometry, systemSize } from '../../studio/console-model';
import { newDesign, type Design } from '../../studio/model';
import { renderConsole } from '../../studio/console-render';
import type { Assets } from '../../studio/assets';
import type { Measure } from '../../studio/render';

export type SheetColorMode = Design['mode'];
export function sheetDesign(mode: SheetColorMode = 'color') {
  const design = newDesign();
  design.layout = 'console'; design.mode = mode;
  return design;
}
/** Millimeter coordinates, using exactly the console's column widths and slot heights. */
export function styledModularPages(ship: Ship, design = sheetDesign()): TilePage[] {
  const widths = consoleSystemGeometry(design.console.railInset).widths;
  const pages: TilePage[] = []; let page: TilePage = [];
  let x = 5, y = 5, rowHeight = 0;
  for (const tile of collectModularTiles(ship)) {
    const box = { width: widths[tile.column], height: tile.size === 'engine' ? systemSize.engineHeight : systemSize.height };
    if (x+box.width > 205) { x = 5; y += rowHeight+2; rowHeight = 0; }
    if (y+box.height > 143) { if (page.length) pages.push(page); page = []; x = y = 5; rowHeight = 0; }
    page.push({tile, box, x, y}); x += box.width+2; rowHeight = Math.max(rowHeight, box.height);
  }
  if (page.length) pages.push(page);
  return pages;
}
export function renderStyledSheet(ship: Ship, mode: SheetMode, assets: Assets, measure: Measure, color: SheetColorMode = 'color', page?: TilePage, prefix = 'sheet') {
  return renderConsole(sheetDesign(color), assets, measure, prefix, false, false, {
    ship, fitting: mode,
    tiles: page?.map(({tile, x, y, box}) => ({system: tile.system, column: tile.column, x, y, height: box.height})),
  });
}
