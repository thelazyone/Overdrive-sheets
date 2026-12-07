import { roundedContour } from './rounded-contour';

// Shared filled damage square + tapered range panel for consoles and vessel cards.
export function weaponSymbolPanels(x: number, y: number, height: number, rangeWidth: number, gap: number, cut: number, radius: number, fill: string) {
  const rangeX = x + height + gap, endX = rangeX + rangeWidth;
  return `<rect data-damage-box="true" x="${x}" y="${y}" width="${height}" height="${height}" rx="${radius}" fill="${fill}" stroke="none"/>`
    + `<path data-range-box="tapered-right" d="${roundedContour([[rangeX,y],[endX-cut,y],[endX,y+cut],[endX,y+height-cut],[endX-cut,y+height],[rangeX,y+height]], radius)}" fill="${fill}" stroke="none"/>`;
}
