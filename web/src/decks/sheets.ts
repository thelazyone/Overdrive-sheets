import { dimensions, showsArtwork } from '../studio/model';
import { renderCard, type Measure } from '../studio/render';
import type { Assets } from '../studio/assets';
import { cardDesign, type DeckDocument, type DeckType, type Card } from './model';

export const paperSizes = { a4: { width: 210, height: 297 }, letter: { width: 215.9, height: 279.4 } };
export function sheetGeometry(width: number, height: number, paper: keyof typeof paperSizes, bleed: number) {
  const page = paperSizes[paper], rotate = height > width;
  const trimWidth = Math.max(width, height), trimHeight = Math.min(width, height);
  const slotWidth = trimWidth + bleed * 2, slotHeight = trimHeight + bleed * 2;
  const columns = Math.floor((page.width - 2) / slotWidth), rows = Math.floor((page.height - 2) / slotHeight);
  return { ...page, rotate, trimWidth, trimHeight, slotWidth, slotHeight, columns, rows, capacity: columns * rows,
    left: (page.width - columns * slotWidth) / 2, top: (page.height - rows * slotHeight) / 2 };
}
export function renderSheets(doc: DeckDocument, type: DeckType, assets: Assets, measure: Measure, resolveArtwork: (card: Card) => string) {
  const deck = doc.decks[type], dim = dimensions(deck.style);
  const g = sheetGeometry(dim.width, dim.height, doc.paper, doc.bleed);
  if (!g.capacity) return { pages: [] as string[], geometry: g, warnings: ['This card format does not fit on the selected paper.'] };
  // Change only the exported page boundary. All card sizes, positions, gutters
  // and pagination remain those of the original full sheet.
  const cropX = doc.cropSheet ? g.left + doc.bleed : 0;
  const cropY = doc.cropSheet ? g.top + doc.bleed : 0;
  const output = { ...g, width: g.width - 2 * cropX, height: g.height - 2 * cropY };
  const copies = deck.cards.flatMap(card => Array.from({ length: card.copies }, () => card));
  const pages: string[] = [], warnings = new Set<string>();
  const exportAssets = { ...assets, css: '' };
  for (let offset = 0; offset < copies.length; offset += g.capacity) {
    const parts: string[] = [], xs = new Set<number>(), ys = new Set<number>();
    copies.slice(offset, offset + g.capacity).forEach((card, index) => {
      const column = index % g.columns, row = Math.floor(index / g.columns);
      const x = g.left + column * g.slotWidth, y = g.top + row * g.slotHeight;
      const design = cardDesign(type, deck.style, card, showsArtwork(type, doc.mode) ? resolveArtwork(card) : '');
      design.mode = doc.mode;
      const result = renderCard(design, exportAssets, measure, `sheet-${type}-${offset + index}`, true);
      result.warnings.forEach(warning => warnings.add(`${card.content.title || 'Untitled'}: ${warning}`));
      const unit = 1000 / Math.max(dim.width, dim.height), b = doc.bleed * unit;
      const inner = result.svg.slice(result.svg.indexOf('>') + 1, result.svg.lastIndexOf('</svg>'));
      const svg = `<svg width="${dim.width + doc.bleed * 2}" height="${dim.height + doc.bleed * 2}" viewBox="${-b} ${-b} ${(dim.width + doc.bleed * 2) * unit} ${(dim.height + doc.bleed * 2) * unit}" overflow="hidden">${inner}</svg>`;
      parts.push(`<g stroke="none" transform="translate(${x} ${y})${g.rotate ? ` translate(${g.slotWidth} 0) rotate(90)` : ''}">${svg}</g>`);
      xs.add(x + doc.bleed); xs.add(x + doc.bleed + g.trimWidth);
      ys.add(y + doc.bleed); ys.add(y + doc.bleed + g.trimHeight);
    });
    // Marks exist only in the sheet's outside margins, never in a card or its bleed.
    const markX = Math.min(3, g.left - 0.4), markY = Math.min(3, g.top - 0.4);
    for (const x of xs) parts.push(`<path d="M${x} 0.2v${markY} M${x} ${g.height - 0.2}v-${markY}"/>`);
    for (const y of ys) parts.push(`<path d="M0.2 ${y}h${markX} M${g.width - 0.2} ${y}h-${markX}"/>`);
    pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${output.width}mm" height="${output.height}mm" viewBox="${cropX} ${cropY} ${output.width} ${output.height}"><defs><style>${assets.css}</style></defs><rect width="100%" height="100%" fill="white"/><g stroke="#000" stroke-width="0.15" fill="none">${parts.join('')}</g></svg>`);
  }
  return { pages, geometry: output, warnings: [...warnings] };
}
