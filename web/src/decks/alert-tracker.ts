import type { Assets } from '../studio/assets';
import type { Measure } from '../studio/render';
import type { DeckDocument } from './model';

export const trackerSize = { width: 180, height: 30 };
const bonuses = new Set([3, 5, 7, 8, 9]);

export function renderAlertTracker(doc: DeckDocument, assets: Assets, measure: Measure) {
  const style = doc.decks.character.style;
  const { cornerRadius } = style.console;
  const full = doc.mode === 'color';
  const palette = style.palettes[full ? 'color' : 'print'];
  const { background, text } = palette;
  const accent = doc.mode === 'print' ? text : style.palettes.color.accent;
  const contrast = doc.mode === 'print' ? background : '#080909';
  const { width, height } = trackerSize;
  // Dimensions in mm, using ten drawing units per mm like the Charter.
  const radius = cornerRadius * 10 * 3, side = 160, pitch = 176;
  const inset = (width * 10 - side - 9 * pitch) / 2;
  const top = height * 10 - inset - side;
  const bandPadding = (pitch-side)/2;
  const bandTop = top - bandPadding;
  const tabBottom = bandTop - bandPadding;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width*10} ${height*10}" role="img" aria-label="Alert Tracker">
    <defs><style>${assets.css}</style></defs>
    <rect width="100%" height="100%" fill="${background}"/>
    <rect y="${bandTop}" width="100%" height="${side+2*bandPadding}" fill="${palette.dark}"/>`];

  function heading(value: string, x: number, y: number, maxWidth: number, size: number, fill: string) {
    const weight = style.parameters.titleWeight;
    const font = Math.min(size, maxWidth * 100 / measure(value, 100, true, weight));
    const ink = measure.ink?.(value, font, weight);
    const baseline = y + (ink ? (ink.ascent - ink.descent) / 2 : font * .37);
    // Orbitron's exclamation mark has uneven side bearings.
    if (value === '!' && ink?.left !== undefined) x += (measure(value, font, true, weight)-ink.width)/2 + ink.left;
    parts.push(`<text x="${x}" y="${baseline}" fill="${fill}" text-anchor="middle" font-family="StudioHeading" font-size="${font}" font-weight="${weight}">${value}</text>`);
  }

  const title = 'ALERT TRACKER', titleGap = 12;
  const weight = style.parameters.titleWeight;
  const cap = measure.ink?.('A', 100, weight);
  const capHeight = cap ? cap.ascent + cap.descent : 74;
  const titleWidth = measure(title, 100, true, weight);
  const scale = Math.min(.58, (3*pitch-inset-titleGap)/(capHeight+titleWidth));
  const square = capHeight*scale, titleY = tabBottom-square/2;
  parts.push(`<rect x="${inset}" y="${tabBottom-square}" width="${square}" height="${square}" fill="${text}"/>`);
  heading('>', inset+square/2, titleY, square*.68, square*.9, background);
  heading(title, inset+square+titleGap+titleWidth*scale/2, titleY, titleWidth*scale, 100*scale, accent);

  for (let i=0; i<10; i++) {
    const x = inset + i*pitch, center = x+side/2;
    const final = i === 9;
    parts.push(`<g data-alert-slot="${i}">`);
    if (bonuses.has(i)) {
      parts.push(`<g data-overdrive-bonus="${i}">
        <rect x="${x}" y="${-radius}" width="${side}" height="${tabBottom+radius}" rx="${radius}" fill="${accent}"/>`);
      heading('+1', center, bandTop*.37, side-24, 57, contrast);
      heading('OVERDRIVE', center, bandTop*.78, side-20, 22, contrast);
      parts.push('</g>');
    }
    parts.push(`<rect x="${x}" y="${top}" width="${side}" height="${side}" rx="${radius}" fill="${final ? accent : background}"/>`);
    const digitSize = 112;
    const offset = i === 1 ? (measure.ink?.('1', digitSize, style.parameters.titleWeight)?.width
      ?? measure('1', digitSize, true, style.parameters.titleWeight)) / 4 : 0;
    const digitInk = i === 0 ? style.palettes.color.light : final ? contrast : text;
    heading(i === 0 ? 'X' : String(i), center-offset, top+side/2, 110, digitSize, digitInk);
    if (final) {
      for (const dx of [16, side-16]) {
        for (const dy of [23, side-23]) {
          heading('!', x+dx, top+dy, 22, 48, contrast);
        }
      }
    }
    parts.push('</g>');
  }
  return parts.join('') + '</svg>';
}
