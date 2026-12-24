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
export function sheetDesign(mode: SheetColorMode = 'color', presetId?: string) {
  const design = newDesign();
  design.layout = 'console'; design.mode = mode;
  if (presetId === 'contemplation_escort_vessel') {
    Object.assign(design.console, {featureSize:2.55, bodySize:2.5, iconSize:2.65, actionGap:.25});
  }
  return design;
}
/** Millimeter coordinates, using exactly the console's column widths and slot heights. */
export function styledModularPages(ship: Ship, design = sheetDesign(), bleed = false): TilePage[] {
  const widths = consoleSystemGeometry(design.console.railInset).widths;
  const pages: TilePage[] = []; let page: TilePage = [];
  const inset = 5, gap = bleed ? 10 : 2;
  let x = inset, y = inset, rowHeight = 0;
  for (const tile of collectModularTiles(ship)) {
    const box = { width: widths[tile.column], height: tile.size === 'engine' ? systemSize.engineHeight : systemSize.height };
    if (x+box.width > 210-inset) { x = inset; y += rowHeight+gap; rowHeight = 0; }
    if (y+box.height > 148-inset) { if (page.length) pages.push(page); page = []; x = y = inset; rowHeight = 0; }
    page.push({tile, box, x, y}); x += box.width+gap; rowHeight = Math.max(rowHeight, box.height);
  }
  if (page.length) pages.push(page);
  return pages;
}
export function renderStyledSheet(ship: Ship, mode: SheetMode, assets: Assets, measure: Measure, color: SheetColorMode = 'color', page?: TilePage, prefix = 'sheet', bleed = false) {
  const sheet = renderConsole(sheetDesign(color, ship.presetId), assets, measure, prefix, bleed && !page, false, {
    tileBleed: bleed && page ? 5 : 0,
    ship, fitting: mode,
    tiles: page?.map(({tile, x, y, box}) => ({system: tile.system, column: tile.column, x, y, height: box.height})),
  });
  if (!bleed) return sheet;
  const boxes = page?.map(({x, y, box}) => ({x, y, width: box.width, height: box.height})) || [{x:0, y:0, width:210, height:148}];
  const marks = boxes.map(({x, y, width, height}) => {
    const r = x+width, bottom = y+height;
    return `M${x-4} ${y}H${x-1}M${x} ${y-4}V${y-1}M${r+1} ${y}H${r+4}M${r} ${y-4}V${y-1}M${x-4} ${bottom}H${x-1}M${x} ${bottom+1}V${bottom+4}M${r+1} ${bottom}H${r+4}M${r} ${bottom+1}V${bottom+4}`;
  }).join('');
  sheet.svg = sheet.svg.replace('</svg>', `<g data-cut-lines="true" fill="none" pointer-events="none"><path d="${marks}" stroke="#000" stroke-width=".34"/><path d="${marks}" stroke="#fff" stroke-width=".2"/></g></svg>`);
  return sheet;
}
