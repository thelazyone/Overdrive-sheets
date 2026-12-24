import { medBaySlot } from './medbay-symbol';
import {traitBounds} from './trait-bounds';
import { frameCross } from './frame-cross';
import { standaloneOnePath, statTextWidth } from './stat-symbols';
import {shootingSymbol,movementSymbol} from './action-symbols';
import { CARD_UNIT_MM } from './console-model';
import { roundedContour, type Point } from './rounded-contour';
import { DECORATION_BADGE, numberBadgePair } from './decoration-metrics';
import { renderConsole } from './console-render';
import { dimensions, showsArtwork, type Design } from './model';
import type { Assets } from './assets';
import { artworkSize, imagePlacement } from './image-geometry';
// Pasted text can contain invisible control characters that HTML tolerates but
// XML rejects, making an otherwise valid card fail SVG-to-PNG decoding.
export const escapeXML = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
export type Measure = ((text: string, size: number, heading: boolean, weight: number) => number) & {
  bodyInk?: (text: string, size: number, weight?: number) => { ascent: number; descent: number };
  ink?: (text: string, size: number, weight?: number) => { ascent: number; descent: number; width: number; left?: number };
};
export function wrapText(text: string, width: number, size: number, weight: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && measure(`${line}${word}`, size, false, weight) > width) { lines.push(line.trimEnd()); line = ''; }
      // Split unbroken strings too, so imported text cannot run beyond the panel.
      for (const char of word) {
        const candidate = line + char;
        if (measure(candidate, size, false, weight) > width && line) { lines.push(line.trimEnd()); line = ''; }
        line += char;
      }
      line += ' ';
    }
    lines.push(line.trimEnd());
  }
  return lines;
}
type BodyRun = { text: string; weight: number };
export function wrapBody(text: string, width: number, size: number, weight: number, measure: Measure) {
  const result: { runs: BodyRun[]; gap: number }[] = [];
  let pendingGap = 0;
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!paragraph.trim()) { pendingGap += size; continue; }
    const runs: BodyRun[] = paragraph.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map(text => ({ text: text.startsWith('**') && text.endsWith('**') ? text.slice(2, -2) : text, weight: text.startsWith('**') && text.endsWith('**') ? 700 : weight }));
    let line: BodyRun[] = [], used = 0, space = false;
    const flush = () => { if (line.length) { result.push({ runs: line, gap: pendingGap }); pendingGap = 0; line = []; used = 0; } };
    const append = (text: string, runWeight: number) => {
      const last = line[line.length - 1];
      if (last?.weight === runWeight) last.text += text; else line.push({ text, weight: runWeight });
      used += measure(text, size, false, runWeight);
    };
    for (const run of runs) for (const token of run.text.split(/(\s+)/).filter(Boolean)) {
      if (/^\s+$/.test(token)) { space = true; continue; }
      const spaceWidth = space && line.length ? measure(' ', size, false, weight) : 0;
      if (line.length && used + spaceWidth + measure(token, size, false, run.weight) > width) flush();
      if (space && line.length) append(' ', weight);
      space = false;
      for (const char of token) {
        if (line.length && used + measure(char, size, false, run.weight) > width) flush();
        append(char, run.weight);
      }
    }
    flush();
    pendingGap = 0;
  }
  return result;
}
// Stable 64-bit FNV-1a fingerprint; the decorative barcode encodes these same bits.
export function titleFingerprint(title: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(title.normalize('NFC'))) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash.toString(16).toUpperCase().padStart(16, '0');
}

// One rectangle per continuous ink run avoids seams between modules.
function barcodeBars(bits: string, x: number, y: number, unit: number, height: number, fill: string) {
  return Array.from(bits.matchAll(/1+/g), run =>
    `<rect x="${x + run.index! * unit}" y="${y}" width="${run[0].length * unit}" height="${height}" fill="${fill}" />`
  ).join('');
}

/** Fixed-width title bars fit a single hash. Long strips retain two card units per module. */
export function fingerprintBarcode(hash: string, x: number, y: number, width: number, height: number, fill: string, cardScale?: number) {
  const payload = [...hash].map(char => parseInt(char, 16).toString(2).padStart(4, '0')).join('');
  const unit = cardScale ? 2 * cardScale : width / (payload.length + 6);
  const count = cardScale ? Math.floor(width / unit) : payload.length + 6;
  if (count < 6 || height <= 0) return '';
  const bits = '101' + payload.repeat(Math.ceil(count / payload.length)).slice(0, count - 6) + '101';
  return barcodeBars(bits, cardScale ? x + (width - count * unit) / 2 : x, y, unit, height, fill);
}

export function contrastText(color: string) {
  const channels = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? '#000000' : '#ffffff';
}
export function renderCard(d: Design, assets: Assets, measure: Measure, prefix = 'card', bleed = false, missingArtwork = false, options: {platform?:boolean, passive?:string, prepared?:string[], hideShield?:boolean} = {}) {
  if (d.layout === 'console') return renderConsole(d, assets, measure, prefix, bleed);
  // Normalize the longest edge: typography keeps the same physical scale when rotated.
  const dim = dimensions(d), w = 1000 * dim.width / Math.max(dim.width, dim.height), h = w * dim.height / dim.width;
  const p = { ...d.parameters, line: d.console.line*w/dim.width, titleInset: d.layout === 'vessel' ? d.parameters.vesselTitleInset : d.parameters.titleInset, barcode: d.layout === 'vessel' ? false : d.parameters.barcode, lineSpacing: d.parameters.bodyLineSpacings[d.layout] ?? (d.layout === 'overdrive' ? 2 : d.parameters.lineSpacing), weight: d.parameters.bodyWeights[d.layout] ?? d.parameters.weight }, source = d.content[d.layout], pal = d.palettes[d.mode === 'color' ? 'color' : 'print'], m = p.inset;
  if(d.layout==='vessel'){
    const platform=source.subtitle.toLowerCase()==='platform';
    if(platform)options={...options,platform:true,passive:source.heading.toLowerCase()==='passive'?source.body:options.passive};
    if(source.chargeEnabled && source.heading.toLowerCase()==='charge' && source.body)
      options={...options,prepared:source.body.split(/\r?\n/)};
  }
  // Normalize before measuring as well as drawing, so uppercase text fits correctly.
  const portraitCharacter = d.layout === 'character' && p.characterLayout === 'portrait';
  const isOfficer = d.layout === 'character' && source.officer;
  const c = { ...source, traits: d.layout === 'overdrive' ? source.traits.slice(0, 1) : source.traits, title: source.title.toUpperCase(), subtitle: isOfficer ? 'OFFICER' : source.subtitle.toUpperCase(), code: source.code.toUpperCase(), heading: source.heading.toUpperCase() };
  if (d.layout === 'vessel') {
    c.heading = '';
    c.body = source.keywords;
  }
  const detailRadius = d.console.cornerRadius*w/dim.width;
  const radius = dim.rounded ? 3 / dim.width * w : 0;
  const b = bleed ? 5 / dim.width * w : 0;
  const frameTop = m + p.titleInset;
  const uprightWidth = p.symbolWidth + p.symbolUprightExtra;
  const warnings: string[] = [];
  if (d.layout !== 'open' && (w < 350 || h < 350)) warnings.push('This extreme aspect ratio is too narrow for the text layout. Choose Open or increase the shorter side.');
  const parts: string[] = [];
  const rect = (x: number, y: number, width: number, height: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${Math.max(0, width)}" height="${Math.max(0, height)}" fill="${fill}" ${extra}/>`;
  const line = (x1: number, y1: number, x2: number, y2: number, color = pal.light) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${color}" stroke-width="${p.line}"/>`;
  function edgeBarcode(value: string, x: number, y: number, width: number, height: number, name: string) {
    if (height <= 0 || width <= 0) return;
    const payload = name === 'traits' ? [...value].map(char => parseInt(char, 16).toString(2).padStart(4, '0')).join('') : [...new TextEncoder().encode(value)].map(byte => byte.toString(2).padStart(8, '0')).join('');
    // A single-trait barcode has less room, so use fewer hash bits rather
    // than squeezing the same payload into hairline-width modules.
    const traitModule = (3 * p.traitSize + 2 * 14 + 16) / 70;
    const visiblePayload = name === 'traits' && d.layout === 'overdrive'
      ? payload.slice(0, Math.max(1, Math.min(payload.length, Math.round(width / traitModule) - 6)))
      : payload;
    const bits = '101' + visiblePayload + '101';
    const unit = width / bits.length;
    parts.push(`<g data-edge-barcode="${name}" data-value="${escapeXML(value)}">`);
    parts.push(barcodeBars(bits, x, y, unit, height, pal.dark));
    parts.push('</g>');
  }
  function frameCrosses(y: number, omitLeft = false) {
    for (const x of omitLeft ? [w - m] : [m, w - m]) {
      parts.push(frameCross(x, y, p.cross, p.crossGap, p.line, pal.background, pal.light, !(d.layout === 'overdrive' && p.barcode && y === h - m && x === w - m)));
    }
  }
  // Titillium's bundled faces stop at 700. Extra mini-text weight is a
  // proportional outline, embedded in the SVG so exports match the preview.
  const miniStroke = (size: number, color: string, weight = p.decorationTextWeight) => weight > 700 ? `stroke="${color}" stroke-width="${size * (weight - 700) / 300 * 0.06}" stroke-linejoin="round" paint-order="stroke fill"` : '';
  function label(text: string, x: number, y: number, size: number, fill: string, maxWidth: number, heading = false, weight: number = heading ? 700 : p.weight, spacing = 0) {
    const measured = measure(text, size, heading, weight) + Math.max(0, [...text].length - 1) * spacing;
    const fitted = Math.min(size, size * maxWidth / Math.max(1, measured));
    if (text && fitted < size * 0.6) warnings.push('A heading is very long; shorten it for a readable print.');
    return `<text x="${x}" y="${y}" fill="${fill}" font-family="${heading ? 'StudioHeading' : 'StudioBody'}" font-weight="${heading ? weight : Math.min(weight, 700)}" ${heading ? '' : miniStroke(fitted, fill, weight)} font-size="${fitted}" letter-spacing="${spacing * fitted / size}">${escapeXML(text)}</text>`;
  }
  function inlineLabel(text: string, x: number, y: number, vertical: boolean, maxWidth: number, name: string) {
    if (!text.trim()) return;
    const copy = text.toUpperCase();
    const size = Math.min(p.decorationTextSize, p.decorationTextSize * Math.max(1, maxWidth - 8) / Math.max(1, measure(copy, p.decorationTextSize, false, p.decorationTextWeight)));
    const width = measure(copy, size, false, p.decorationTextWeight);
    const metrics = measure.bodyInk?.(copy, size, p.decorationTextWeight) ?? { ascent: size * 0.75, descent: size * 0.2 };
    const height = Math.max(p.line + 2, metrics.ascent + metrics.descent + 2);
    parts.push(`<g data-inline-decoration="${name}" transform="translate(${x} ${y})${vertical ? ' rotate(90)' : ''}">`);
    parts.push(rect(-width / 2 - 4, -height / 2, width + 8, height, pal.background));
    parts.push(`<text x="0" y="${(metrics.ascent - metrics.descent) / 2}" text-anchor="middle" fill="${pal.light}" font-family="StudioBody" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(size, pal.light)} font-size="${size}">${escapeXML(copy)}</text></g>`);
  }
  function body(x: number, y: number, width: number, height: number, fill = pal.text) {
    if (d.mode !== 'color') fill = '#000000';
    const size = p.bodySize * (d.layout === 'vessel' ? 0.8 : 1);
    // Overdrive alternatives use two standalone bold lines: OR, then the timing.
    const alternative = d.layout === 'overdrive' && c.heading
      ? c.body.split(/\r?\n\s*\*\*OR\*\*\s*\r?\n\s*\*\*([^*\r\n]+)\*\*\s*\r?\n/i) : [];
    const dual = alternative.length === 3;
    const lines = wrapBody(dual ? alternative[0] : c.body, width, size, p.weight, measure);
    const separator = lines.length;
    if (dual) lines.push(...wrapBody('**OR**\n'+alternative[2], width, size, p.weight, measure));
    const lineAdvance = Math.max(1, size * p.leading + p.lineSpacing);
    const extraGap = (gap: number) => gap * (d.layout === 'objective' || d.layout === 'overdrive' ? 0.5 : 1);
    const headingHeight = c.heading ? p.effectHeadingSize + p.effectHeadingGap : 0;
    const textHeight = lines.length ? size + (lines.length - 1) * lineAdvance + lines.reduce((sum, line) => sum + extraGap(line.gap), 0) : 0;
    const blockHeight = textHeight + headingHeight;
    // Optical centering: lift object rules by a quarter of the body size.
    let top = y + (d.layout === 'vessel' ? Math.max(0, height - blockHeight) : d.layout === 'objective' ? Math.max(0, (height - blockHeight) / 2 - size * 0.25) : 0);
    const headingColor = d.mode !== 'color' ? '#000000' : d.layout === 'objective' ? fill : fill === pal.text ? pal.accent : fill;
    const effectHeading = (title: string, at: number) => label(title, x, at + p.effectHeadingSize * 30 / 32, p.effectHeadingSize, headingColor, width, true);
    if (c.heading) { parts.push(effectHeading(c.heading, top)); top += headingHeight; }
    let baseline = top + size, hidden = 0;
    for (const [index,line] of lines.entries()) {
      if (dual && index === separator) baseline += lineAdvance;
      if (dual && index === separator+1) {
        baseline += lineAdvance;
        if (baseline-size+headingHeight <= y+height) parts.push(effectHeading(alternative[1].toUpperCase(),baseline-size));
        baseline += headingHeight;
      }
      baseline += extraGap(line.gap);
      if (baseline > y + height) { hidden++; continue; }
      const lineWidth = line.runs.reduce((sum, run) => sum + measure(run.text, size, false, run.weight), 0);
      const lineX = d.layout === 'vessel' ? x + (width - lineWidth) / 2 : x;
      if (line.runs.every(run => run.weight === p.weight)) parts.push(label(line.runs.map(run => run.text).join(''), lineX, baseline, size, fill, width));
      else parts.push(`<text x="${lineX}" y="${baseline}" fill="${fill}" font-family="StudioBody" font-size="${size}">${line.runs.map(run => `<tspan font-weight="${run.weight}">${escapeXML(run.text)}</tspan>`).join('')}</text>`);
      baseline += lineAdvance;
    }
    if (d.layout === 'character' && c.medBay) {
      const unit=w/dim.width, slotSize=8.75*unit;
      const slotY=top+textHeight+8;
      if (slotY+slotSize > y+height) warnings.push('Med Bay slot exceeds its rules panel. Reduce text or image area.');
      parts.push(medBaySlot(x+(width-slotSize)/2,slotY,unit,detailRadius,'#080909','#ffffff'));
    }
    if (hidden) warnings.push(`Body text exceeds its panel by ${hidden} line(s). Reduce font size, shorten text, or adjust panel split.`);
  }
  let artworkCutout = '';
  let panelCutout = '';
  let imageFrame: { x: number; y: number; width: number; height: number } | undefined;
  function art(x: number, y: number, width: number, height: number) {
    imageFrame = { x, y, width: Math.max(1, width), height: Math.max(1, height) };
    const showArt = showsArtwork(d.layout, d.mode);
    const placeholder = missingArtwork && !c.artwork && d.mode !== 'low-color';
    if (!showArt && !placeholder) return;
    width = Math.max(1, width); height = Math.max(1, height);
    parts.push(`<mask id="${prefix}-art-cutout" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}" style="mask-type:luminance">${rect(x, y, width, height, '#ffffff')}<path d="${artworkCutout}" fill="#000000" stroke="#000000" stroke-width="${2 * p.imageMargin}" stroke-linejoin="miter"/></mask><g data-image-frame="true" mask="url(#${prefix}-art-cutout)">`);
    const imageOutline = panelCutout || roundedContour([[x,y],[x+width,y],[x+width,y+height],[x,y+height]], detailRadius, {w,h,b});
    parts.push(`<clipPath id="${prefix}-panel-image-clip"><path data-rounded-image-frame="true" d="${imageOutline}"/></clipPath><g clip-path="url(#${prefix}-panel-image-clip)">`);
    // A light placeholder under loaded artwork leaks through antialiased edges.
    const lightPanel = showArt && !c.artwork && d.layout !== 'vessel';
    if (lightPanel) parts.push(rect(x, y, width, height, pal.light));
    if (placeholder) {
      const text = '[IMAGE TO COME]';
      const size = Math.min(7 * 25.4 / 72 * w / dim.width, height * .35,
        width * .85 / Math.max(1, measure(text, 100, true, 500)) * 100);
      const ink = contrastText(lightPanel ? pal.light : pal.background);
      parts.push(`<text x="${x+width/2}" y="${y+height/2+size*.36}" text-anchor="middle" font-family="StudioHeading" font-weight="500" font-size="${size}" fill="${ink}">${text}</text>`);
    }
    const vesselPNG = d.layout === 'vessel' && c.artwork.startsWith('data:image/png;');
    const invertLinework = vesselPNG && contrastText(pal.background) === '#ffffff';
    if (invertLinework) parts.push(`<filter id="${prefix}-linework-invert" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="-1" intercept="1"/><feFuncG type="linear" slope="-1" intercept="1"/><feFuncB type="linear" slope="-1" intercept="1"/><feFuncA type="identity"/></feComponentTransfer></filter>`);
    const zoom = c.imageZoom / 100;
    const anchorX = width * (c.imageHorizontal === 'right' ? 1 : c.imageHorizontal === 'left' ? 0 : 0.5);
    const anchorY = height * (c.imagePosition < 34 ? 0 : c.imagePosition > 66 ? 1 : 0.5);
    const sourceSize = artworkSize(c.artwork);
    const placed = imagePlacement(sourceSize || { width, height }, { width, height }, vesselPNG && c.imageFit !== 'cover', anchorX / width, anchorY / height);
    // The image element uses the full source's aspect ratio. Only the outer frame
    // clips it, after translation, rotation and zoom have been applied.
    const aspect = sourceSize ? 'none' : `${c.imageHorizontal === 'right' ? 'xMax' : c.imageHorizontal === 'left' ? 'xMin' : 'xMid'}${c.imagePosition < 34 ? 'YMin' : c.imagePosition > 66 ? 'YMax' : 'YMid'} ${vesselPNG && c.imageFit !== 'cover' ? 'meet' : 'slice'}`;
    if (c.artwork) parts.push(`<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="hidden"><image transform="translate(${width * c.imageOffsetX / 100} ${height * c.imageOffsetY / 100}) rotate(${c.imageRotation} ${width / 2} ${height / 2}) translate(${anchorX * (1 - zoom)} ${anchorY * (1 - zoom)}) scale(${zoom})" ${vesselPNG ? 'data-vessel-linework="true"' : ''} ${invertLinework ? `filter="url(#${prefix}-linework-invert)"` : ''} href="${c.artwork}" x="${placed.x}" y="${placed.y}" width="${placed.width}" height="${placed.height}" preserveAspectRatio="${aspect}"/></svg>`);
    parts.push('</g>');
    parts.push('</g>');
  }
  parts.push(rect(-b, -b, w + b * 2, h + b * 2, pal.background));
  // Frame inset moves every rail equally; rails continue through the bleed.
  parts.push(line(m, -b, m, h + b), line(w - m, -b, w - m, h + b), line(d.layout === 'open' ? -b : m + uprightWidth, frameTop, w + b, frameTop));
  if (d.layout !== 'character' && d.layout !== 'vessel') parts.push(line(-b, h - m, w + b, h - m));
  frameCrosses(frameTop, d.layout !== 'open');
  if (d.layout !== 'character' && d.layout !== 'vessel') frameCrosses(h - m);
  if (d.layout !== 'open') {
    const start = m + 16, inner = w - 2 * start, top = frameTop + 40, bottom = h - m - 20;
    const symbolX = m;
    const titleX = symbolX + uprightWidth + p.titleGap;
    const iconSize = p.traitSize, iconGap = p.traitSpacing;
    const symbols = d.layout === 'overdrive' && !c.traits.length ? ['Generic'] : c.traits;
    const traitWidths = symbols.map(trait => iconSize * traitBounds[trait][2] / traitBounds[trait][3]);
    const ink = (text: string, size: number, weight = 700) => measure.ink?.(text, size, weight) ?? { ascent: size * 0.75, descent: 0, width: size * 0.15 };
    const iconWidth = (d.layout === 'character' || d.layout === 'overdrive') ? traitWidths.reduce((sum, width) => sum + width, 0) + Math.max(0, symbols.length - 1) * iconGap : (d.layout === 'vessel' || d.layout === 'objective') ? (ink('O', p.titleSize, p.titleWeight).ascent + ink('O', p.titleSize, p.titleWeight).descent) * 1.4 * 2 / Math.sqrt(3) + 16 : 0;
    const traitsRight = w - m - p.line / 2 - 6;
    const titleRight = d.layout === 'character' ? traitsRight : w - start;
    const titleSpace = Math.max(1, titleRight - titleX - iconWidth - 16);
    const titleSize = Math.min(p.titleSize, p.titleSize * titleSpace / Math.max(1, measure(c.title, p.titleSize, true, p.titleWeight) + Math.max(0, [...c.title].length - 1) * p.titleSpacing));
    // O deliberately excludes accents; I provides the actual ink width, not its advance.
    const titleY = frameTop - 2 - p.titleGap - ink('O', titleSize, p.titleWeight).descent;
    const symbolY = titleY - ink('O', titleSize, p.titleWeight).ascent;
    const cutWidth = p.barThickness;
    const bandTop = frameTop - 2, bandHeight = p.symbolWidth;
    const bandBottom = bandTop + bandHeight;
    const slant = bandHeight * Math.tan(Math.PI / 6);
    const elbow = symbolX + uprightWidth;
    const cutsEnd = elbow + cutWidth * 5.5; // Three cuts, two white intervals of 1.25 widths.
    const padding = titleSize * 0.25;
    const categoryX = cutsEnd + padding;
    const categorySize = Math.min(p.subtitleSize, Math.max(1, w - start - categoryX - padding - slant) / Math.max(1, measure(c.subtitle, 1, true, p.subtitleWeight)));
    const bandRight = categoryX + measure(c.subtitle, categorySize, true, p.subtitleWeight) + padding + slant;
    const shape = roundedContour([[symbolX,symbolY],[elbow,symbolY],[elbow,bandTop],[bandRight,bandTop],[bandRight-slant,bandBottom],[symbolX,bandBottom]],0);
    artworkCutout = shape;
    parts.push(`<g data-title-symbol="true" data-symbol-top="${symbolY}" data-symbol-elbow="${elbow}" data-cut-width="${cutWidth}" data-cut-pitch="${cutWidth*2.25}"><path d="${shape}" fill="${pal.background}" stroke="${pal.background}" stroke-width="${2 * p.crossGap + p.line}" stroke-linejoin="miter"/>`);
    const pieces: Point[][] = [[[symbolX,symbolY],[elbow,symbolY],[elbow,bandTop],[elbow-slant,bandBottom],[symbolX,bandBottom]]];
    for (let i=0;i<2;i++) {
      const from = elbow+i*cutWidth*2.25+cutWidth, to = elbow+(i+1)*cutWidth*2.25;
      pieces.push([[from,bandTop],[to,bandTop],[to-slant,bandBottom],[from-slant,bandBottom]]);
    }
    pieces.push([[cutsEnd,bandTop],[bandRight,bandTop],[bandRight-slant,bandBottom],[cutsEnd-slant,bandBottom]]);
    pieces.forEach((points,i) => parts.push(`<path data-symbol-piece="${i}" d="${roundedContour(points,detailRadius)}" fill="${pal.text}"/>`));
    const categoryInk = ink(c.subtitle, categorySize, p.subtitleWeight);
    parts.push(label(c.subtitle, categoryX, bandTop + (bandHeight + categoryInk.ascent - categoryInk.descent) / 2, categorySize, pal.background, Math.max(1, bandRight - categoryX - padding), true, p.subtitleWeight), '</g>');
    if (p.topLeftContinuation) parts.push(`<g data-top-left-continuation="true">${line(-b, frameTop, symbolX - p.crossGap, frameTop)}</g>`);
    if (symbolY < 0) warnings.push('Title extends above the cut edge. Increase Title inset or reduce Title size.');
    parts.push(label(c.title, titleX, titleY, p.titleSize, pal.accent, titleSpace, true, p.titleWeight, p.titleSpacing));
    const edgeBarWidth = 44, edgeBarGap = 8, edgeBarX = m + p.line / 2 + 3;
    const topDecorationY = symbolY - 8;
    const topTextX = p.topBarcode ? edgeBarX + edgeBarWidth + edgeBarGap : m + p.line / 2 + p.crossGap;
    const topTextRight = (d.layout === 'character' || d.layout === 'overdrive') && symbols.length ? traitsRight - iconWidth - 16 : w - start;
    parts.push(label(c.topDecoration.toUpperCase(), topTextX, topDecorationY, p.decorationTextSize, pal.light, Math.max(1, topTextRight - topTextX), false, p.decorationTextWeight));
    if (p.topBarcode) edgeBarcode('42', edgeBarX, -b, edgeBarWidth, Math.max(0, topDecorationY + b), 'top');
    if (p.traitsBarcode && (d.layout === 'character' || d.layout === 'overdrive') && symbols.length) {
      const cap = ink('O', titleSize, p.titleWeight);
      const traitsTop = titleY + (cap.descent - cap.ascent - iconSize) / 2;
      const barcodeRight = w - m - p.line / 2 - 3;
      const barcodeWidth = Math.max((d.layout === 'overdrive' ? 1 : 3) * iconSize + (d.layout === 'overdrive' ? 0 : 2 * iconGap), iconWidth) + 16;
      const traitsHash = titleFingerprint([...symbols].sort().join('|'));
      edgeBarcode(traitsHash, barcodeRight - barcodeWidth, -b, barcodeWidth, Math.max(0, Math.min(symbolY, traitsTop) - 8 + b), 'traits');
    }
    if (d.layout === 'character' || d.layout === 'overdrive') symbols.forEach((trait, i) => {
      const x = traitsRight - iconWidth + traitWidths.slice(0, i).reduce((sum, width) => sum + width, 0) + i * iconGap;
      const width = traitWidths[i];
      const cap = ink('O', titleSize, p.titleWeight);
      const y = titleY + (cap.descent - cap.ascent - iconSize) / 2;
      const bounds = traitBounds[trait];
      parts.push(`<mask id="${prefix}-trait-${trait}" mask-type="alpha"><svg data-trait="${trait}" x="${x}" y="${y}" width="${width}" height="${iconSize}" viewBox="${bounds.join(' ')}"><image href="${assets.icons[trait] || ''}" width="420" height="420"/></svg></mask>`);
      parts.push(rect(x, y, width, iconSize, pal.text, `mask="url(#${prefix}-trait-${trait})"`));
    });
    if (!options.hideShield && (d.layout === 'vessel' || d.layout === 'objective')) {
      const cap = ink('O', titleSize, p.titleWeight);
      const hexHeight = (cap.ascent + cap.descent) * 1.4;
      const hexWidth = hexHeight * 2 / Math.sqrt(3);
      const centerX = traitsRight - hexWidth / 2 - 8;
      const centerY = titleY + (cap.descent - cap.ascent) / 2;
      const vertices: Point[] = Array.from({ length: 6 }, (_, i) => {
        const angle = i * Math.PI / 3;
        return [centerX + hexWidth / 2 * Math.cos(angle), centerY + hexWidth / 2 * Math.sin(angle)];
      });
      const shieldValue = String(Math.min(9, Math.max(1, Math.round(Number(c.points) || 1))));
      parts.push(`<g data-${d.layout}-shield="title"><path data-shield="${shieldValue}" data-shield-shape="hexagon" d="${roundedContour(vertices, detailRadius)}" fill="${pal.text}" stroke="none"/>`);
      const shieldWeight = p.titleWeight;
      const nominalSize = hexHeight;
      const referenceInk = ink('2', nominalSize, shieldWeight);
      const digitSize = nominalSize * Math.min(.69 * hexHeight / Math.max(1, referenceInk.ascent + referenceInk.descent), .62 * hexWidth / Math.max(1, referenceInk.width));
      const digitInk = ink(shieldValue, digitSize, shieldWeight);
      if (shieldValue === '1') {
        const glyphHeight = (referenceInk.ascent + referenceInk.descent) * digitSize / nominalSize;
        // Angular custom one: 22%-height stem, diagonal terminal, optical left shift.
        const glyphX = centerX - glyphHeight * .31;
        const glyphY = centerY - glyphHeight / 2;
        parts.push(`<path data-shield-digit="true" data-shield-glyph="one" data-glyph-height="${glyphHeight}" d="${standaloneOnePath}" transform="translate(${glyphX} ${glyphY}) scale(${glyphHeight / 100})" fill="${pal.background}"/>`);
      } else {
        parts.push(`<text data-shield-digit="true" x="${centerX + (digitInk.left ?? 0) - digitInk.width / 2}" y="${centerY + (digitInk.ascent - digitInk.descent) / 2}" fill="${pal.background}" font-family="StudioHeading" font-weight="${shieldWeight}" font-size="${digitSize}">${shieldValue}</text>`);
      }
      parts.push('</g>');
      if (d.layout === 'objective' && p.shieldBarcode) edgeBarcode(shieldValue, centerX - 35, -b, 70, Math.max(0, centerY - hexHeight / 2 - 8 + b), 'shield');
    }
    let decorationBottom = h - m;
    let characterDividerX = 0;
    if (portraitCharacter) {
      const gap = p.line / 2 + p.imageMargin;
      const left = m + gap + p.leftDecorationWidth;
      const panelTop = frameTop + gap;
      const panelBottom = h - m - gap;
      const panelHeight = Math.max(1, panelBottom - panelTop);
      const available = w - m - gap - left;
      // Keep a portrait crop in either physical card orientation.
      const portraitWidth = Math.min(panelHeight * 0.75, available * p.characterPortraitWidth / 100);
      const imageRight = w - m - gap;
      const imageLeft = imageRight - portraitWidth;
      const dividerX = imageLeft - gap;
      characterDividerX = dividerX;
      art(imageLeft, panelTop, portraitWidth, panelHeight);
      parts.push(`<g data-character-portrait-divider="true">`, line(dividerX, frameTop, dividerX, h - m), '</g>');
      parts.push(line(-b, h - m, w + b, h - m));
      frameCrosses(h - m);
      for (const y of [frameTop, h - m]) parts.push(frameCross(dividerX, y, p.cross, p.crossGap, p.line, pal.background, pal.light));
      const textX = left + p.textFrameMargin;
      const textY = Math.max(panelTop, bandBottom) + p.textFrameMargin;
      const textWidth = Math.max(1, dividerX - gap - p.textFrameMargin - textX);
      if (d.mode !== 'color') parts.push(rect(left, panelTop, dividerX - gap - left, panelHeight, '#ffffff', 'data-print-body-panel="true"'));
      body(textX, textY, textWidth, Math.max(1, panelBottom - textY - 46));
      if (isOfficer) parts.push(label(`COMMAND ${c.command}`, textX, panelBottom - 12, 22, pal.accent, textWidth, true));

    } else if (d.layout === 'squadron') {
      const panelInset = p.line / 2 + p.imageMargin;
      const imageLeft = m + panelInset + p.leftDecorationWidth;
      art(imageLeft, frameTop + panelInset, w - m - panelInset - imageLeft, h - m - frameTop - 2 * panelInset);
    } else if (d.layout === 'objective') {
      const panelInset = p.line / 2 + p.imageMargin;
      const textStart = m + panelInset + p.leftDecorationWidth;
      const panelTop = frameTop + panelInset;
      const panelBottom = h - m - panelInset;
      const availableWidth = Math.max(1, w - m - panelInset - textStart - p.imageMargin);
      const panelHeight = Math.max(1, panelBottom - panelTop);
      const imageWidth = Math.min(panelHeight * 9 / 16, availableWidth * 0.7);
      const textWidth = availableWidth - imageWidth;
      const panelColor = d.mode !== 'color' ? '#ffffff' : p.textFrameColor === 'background' ? pal.background : p.textFrameColor || pal.accent;
      // A centered 60-degree bevel from vertical, shared by both panels.
      const extension = Math.min(48, imageWidth * 0.2, panelHeight * 0.2) * 0.6;
      const angle = Math.PI / 3;
      const protrusion = p.objectProtrusion ? extension : 0;
      const bevelHeight = protrusion / Math.tan(angle);
      const edgeX = textStart + textWidth - extension / 2;
      const bevelTop = panelTop + panelHeight * 2 / 3 - bevelHeight / 2;
      const bevelBottom = bevelTop + bevelHeight;
      const panelShape = roundedContour(protrusion ? [[textStart,panelTop],[edgeX,panelTop],[edgeX,bevelTop],[edgeX+protrusion,bevelBottom],[edgeX+protrusion,panelBottom],[textStart,panelBottom]] : [[textStart,panelTop],[edgeX,panelTop],[edgeX,panelBottom],[textStart,panelBottom]], detailRadius);
      // Parallel offset preserves the image margin perpendicular to the bevel.
      const gap = p.imageMargin;
      const imageEdge = edgeX + gap;
      const offsetY = gap * (1 - Math.cos(angle)) / Math.sin(angle);
      const imageRight = w - m - panelInset;
      panelCutout = roundedContour(protrusion ? [[imageEdge,panelTop],[imageRight,panelTop],[imageRight,panelBottom],[imageEdge+protrusion,panelBottom],[imageEdge+protrusion,bevelBottom-offsetY],[imageEdge,bevelTop-offsetY]] : [[imageEdge,panelTop],[imageRight,panelTop],[imageRight,panelBottom],[imageEdge,panelBottom]], detailRadius);
      parts.push(`<mask id="${prefix}-text-cutout" maskUnits="userSpaceOnUse" x="${textStart}" y="${panelTop}" width="${textWidth + extension / 2}" height="${panelHeight}" style="mask-type:luminance"><path data-text-bevel="true" d="${panelShape}" fill="#ffffff"/><path d="${shape}" fill="#000000" stroke="#000000" stroke-width="${2 * p.imageMargin}" stroke-linejoin="miter"/></mask>`);
      parts.push(rect(textStart, panelTop, textWidth + extension / 2, panelHeight, panelColor, `data-text-frame="true" mask="url(#${prefix}-text-cutout)"`));
      const textTop = Math.max(panelTop, bandBottom + p.imageMargin) + p.textFrameMargin;
      body(textStart + p.textFrameMargin, textTop, Math.max(1, textWidth - extension / 2 - 2 * p.textFrameMargin), Math.max(1, panelBottom - p.textFrameMargin - textTop), contrastText(panelColor));
      art(imageEdge, panelTop, imageRight - imageEdge, panelHeight);
    } else {
      const imageHeight = (bottom - top) * (d.layout === 'overdrive' ? p.overdriveArtShare : d.layout === 'vessel' ? p.vesselArtShare : p.artShare) / 100;
      const leftStrip = d.layout === 'overdrive' ? 16 : p.leftDecorationWidth;
      const dividerY = top + imageHeight + 10;
      const imageInset = p.line / 2 + p.imageMargin;
      decorationBottom = dividerY;
      if (d.mode !== 'color') parts.push(rect(m + p.line / 2, dividerY + p.line / 2, w - 2 * m - p.line, ((d.layout === 'character' || d.layout === 'vessel') ? h + b : h - m - p.line / 2) - dividerY - p.line / 2, '#ffffff', 'data-print-body-panel="true"'));
      art(m + imageInset + leftStrip, frameTop + imageInset, w - 2 * (m + imageInset) - leftStrip, dividerY - frameTop - 2 * imageInset);
      parts.push(`<g data-frame-divider="true">`, line(-b, dividerY, w + b, dividerY));
      frameCrosses(dividerY);
      parts.push('</g>');
      const rightInset = p.line / 2 + p.imageMargin;
      const rightWidth = Math.min(d.layout === 'overdrive' ? p.overdriveDecorationWidth : p.rightDecorationWidth, inner * 0.35);
      const rightX = w - m - rightInset - rightWidth;
      const rightTop = dividerY + rightInset;
      const bodyX = m + imageInset + leftStrip;
      if (d.layout === 'overdrive') {
        const symbol = symbols[0];
        const bounds = traitBounds[symbol];
        const panelWidth = w - 2*m, panelHeight = h - m - dividerY;
        const scale = .70 * Math.min(panelWidth*.72/bounds[2],panelHeight*.82/bounds[3]);
        const width = bounds[2]*scale, height = bounds[3]*scale;
        const x = (w-width)/2, y = h - m - panelHeight*.05 - height;
        const id = prefix+'-watermark';
        parts.push(`<mask id="${id}" mask-type="alpha"><svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${bounds.join(' ')}"><image href="${assets.icons[symbol] || ''}" width="420" height="420"/></svg></mask>`);
        parts.push(rect(x,y,width,height,d.mode === 'color' ? '#303335' : '#ededed',`data-watermark="${symbol}" mask="url(#${id})"`));
      }
      if (d.layout === 'vessel') {
        const splitX = options.platform ? w - m : m + (w - 2 * m) * .70;
        const shipCenterX = (splitX + w - m) / 2;
        const crossPath = `M${splitX-p.cross} ${dividerY}H${splitX+p.cross}M${splitX} ${dividerY-p.cross}V${dividerY+p.cross}`;
        if (!options.platform) parts.push(`<g data-vessel-column-divider="true">${line(splitX, dividerY, splitX, h+b)}<path d="${crossPath}" fill="none" stroke="${pal.background}" stroke-width="${p.line+2*p.crossGap}" stroke-linecap="square"/><path d="${crossPath}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/></g>`);
        const availableHeight = Math.max(1, bottom - dividerY - 20);
        const rowGap = 12;
        const statHeight = Math.min(p.bodySize * 1.8, Math.max(1, (availableHeight - rowGap) / 2.2));
        const sectionLabelSize = 20;
        const sectionLabelInk = ink('OFFENSIVE CAPABILITIES', sectionLabelSize, 700);
        const sectionLabelY = dividerY + 12 + sectionLabelInk.ascent;
        // Balance content in the clear space between the heading and footer.
        // Keep the symbol size independent of that space so stacked rows can fit later.
        const contentTop = sectionLabelY + sectionLabelInk.descent;
        const contentBottom = h - m;
        const rowsTop = (contentTop + contentBottom - statHeight) / 2;
        const symbolScale = statHeight / (d.console.iconSize * 1.3);
        const rangeSize = d.console.featureSize * 1.36 * symbolScale;
        const damageSize = d.console.bodySize * 1.44 * symbolScale;
        parts.push(`<g data-vessel-section-labels="true">${label('OFFENSIVE CAPABILITIES', m + 18, sectionLabelY, sectionLabelSize, pal.light, splitX - m - 36, true, 700)}`);
        const mobilityWidth = measure('MOBILITY', sectionLabelSize, true, 700);
        if (options.platform) parts.push('</g>');
        else parts.push(label('MOBILITY', w - m - 18 - mobilityWidth, sectionLabelY, sectionLabelSize, pal.light, w - m - splitX - 36, true, 700), '</g>');
        const inkColor = d.mode !== 'color' ? '#000000' : pal.accent;
        const symbolText = d.mode !== 'color' ? '#ffffff' : '#080909';
        const movementWidth = statHeight * 3.1, tip = statHeight / 2;
        const chevronGap = statHeight * .12, chevronThickness = statHeight * .18;
        const arrowEnd = movementWidth - chevronGap - chevronThickness;
        const movementX = shipCenterX - movementWidth / 2;
        parts.push(`<g data-vessel-stats="true">`);
        if (!options.platform) {
        parts.push(`<g data-vessel-movement="true" data-stat-height="${statHeight}" transform="translate(${movementX} ${rowsTop})">`);
        parts.push(movementSymbol({x:0,y:0,bodyWidth:arrowEnd-tip,height:statHeight,gap:chevronGap,thickness:chevronThickness,radius:detailRadius,fill:inkColor,ink:symbolText,speed:`${source.movementMin}–${source.movementMax}`,size:rangeSize,labelWidth:arrowEnd-tip-8,weight:p.titleWeight,measure}));
        parts.push('</g>');
        const mobilityHash = titleFingerprint(c.title);
        const barcodeX = splitX + imageInset;
        const barcodeWidth = w - m - imageInset - barcodeX;
        const barcodeY = h - m;
        const hashText = '#' + mobilityHash.slice(0, 6) + '-' + mobilityHash.slice(6, 11) + '-' + mobilityHash.slice(11);
        const hashSize = Math.min(17, 17 * barcodeWidth / Math.max(1, measure(hashText, 17, true, 700)));
        const hashInk = ink(hashText, hashSize, 700);
        parts.push(`<g data-mobility-barcode="${mobilityHash}"><text data-mobility-hash="true" x="${barcodeX + barcodeWidth / 2}" y="${barcodeY - 3 - hashInk.descent}" text-anchor="middle" fill="${pal.dark}" font-family="StudioHeading" font-weight="700" font-size="${hashSize}">${hashText}</text>`);
        // Match the left edge barcode's 44 units / 22 modules, without scaling bars.
        parts.push(fingerprintBarcode(mobilityHash, barcodeX, barcodeY, barcodeWidth, m + b, pal.dark, 1));
        parts.push('</g>');
        }
        const actions = [
          ...(source.attackEnabled ? [{ charged: false, value: source.attackValue, min: source.attackMin, max: source.attackMax, keywords: source.keywords }] : []),
          ...(source.chargeEnabled ? [{ charged: true, value: source.chargeValue, min: source.chargeMin, max: source.chargeMax, keywords: source.chargeKeywords }] : []),
        ];
        if (!actions.length) {
          const size = 7 * 25.4 / 72 * w / dim.width;
          const metrics = ink('NONE',size,500);
          parts.push(`<text x="${(m+splitX)/2}" y="${(contentTop+contentBottom+metrics.ascent-metrics.descent)/2}" text-anchor="middle" font-family="StudioHeading" font-weight="500" font-size="${size}" fill="${d.mode==='color'?'#bcbcbc':'#666'}">NONE</text>`);
        }
        const actionSpacing = Math.max(rowGap, (contentBottom - contentTop - actions.length * statHeight) / (actions.length + 1));
        const stackHeight = actions.length * statHeight + Math.max(0, actions.length - 1) * actionSpacing;
        const attackBottom = options.passive ? contentTop + (contentBottom-contentTop)*.53 : contentBottom;
        const stackTop = (contentTop + attackBottom - stackHeight) / 2;
        if (options.passive) {
          const headingY = attackBottom + sectionLabelInk.ascent;
          parts.push(label('PASSIVE CAPABILITIES', m+18, headingY, sectionLabelSize, pal.light, splitX-m-36, true, 700));
          const metrics = measure.bodyInk?.(options.passive,p.bodySize,p.weight);
          const baseline = (headingY + sectionLabelInk.descent + contentBottom + (metrics ? metrics.ascent-metrics.descent : p.bodySize*.6))/2;
          parts.push(`<g text-anchor="middle">${label(options.passive,(m+splitX)/2,baseline,p.bodySize,pal.text,splitX-m-36)}</g>`);
        }
        const cut = Math.min(d.console.diagonalCut * symbolScale, statHeight / 2);
        const gap = (.35 + CARD_UNIT_MM) * symbolScale;
        const keywordSize = p.bodySize * .8;
        const bandX = (m + bodyX) / 2;
        const bandRight = splitX - imageInset;
        const rangeWidth = Math.max(0, ...actions.map(action => {
          const rangeLabel = `${action.min}–${action.max}`;
          return Math.max((statTextWidth(rangeLabel, d.console.featureSize, p.titleWeight, measure) + 1.4 + d.console.iconSize * .25) * 1.3 * symbolScale, statTextWidth(rangeLabel, rangeSize, p.titleWeight, measure) + 1.4 * symbolScale + cut);
        }));
        const attackWidth = statHeight + gap + rangeWidth;
        const keywordsWidth = Math.max(1, bandRight - bandX - 24 - attackWidth - 20);
        const actionRows = actions.map(action => {
          const keywordLines = wrapBody(action.keywords, keywordsWidth, keywordSize, p.weight, measure);
          const actualKeywordsWidth = Math.max(0, ...keywordLines.map(line => line.runs.reduce((sum, run) => sum + measure(run.text, keywordSize, false, run.weight), 0)));
          return { ...action, keywordLines, width: attackWidth + (actualKeywordsWidth ? 20 + actualKeywordsWidth : 0) };
        });
        const groupWidth = Math.max(0, ...actionRows.map(action => action.width));
        const statX = actions.some(action => action.charged) ? (bandX + bandRight - groupWidth) / 2 : (m + splitX - groupWidth) / 2;
        actionRows.forEach((action, index) => {
        const attackY = stackTop + index * (statHeight + actionSpacing);
        if (action.charged && options.prepared) {
          const height = Math.min(contentBottom - attackY - 2, statHeight * 1.45 + 8);
          const cy = attackY + height / 2 - 4;
          const tagSize = Math.min(14, statHeight / Math.max(1, measure('CHARGE', 14, true, 700)) * 14);
          parts.push(rect(bandX,cy-height/2,bandRight-bandX,height,inkColor,`rx="${detailRadius}"`));
          parts.push(`<text transform="translate(${bandX-10-tagSize*.35} ${cy}) rotate(90)" text-anchor="middle" fill="${pal.text}" font-family="StudioHeading" font-weight="700" font-size="${tagSize}">CHARGE</text>`);
          options.prepared.forEach((t,i)=>{
            const size = i ? p.bodySize : keywordSize;
            const baseline = cy + (i ? p.bodySize*.81 : -p.bodySize*.31);
            parts.push(`<g text-anchor="middle">${label(t,(bandX+bandRight)/2,baseline,size,symbolText,bandRight-bandX-20)}</g>`);
          });
          return;
        }
        const rangeLabel = `${action.min}–${action.max}`;
        const keywordLines = action.keywordLines;
        const actionFill = action.charged ? symbolText : inkColor;
        const actionText = action.charged ? inkColor : symbolText;
        if (action.charged) {
          const bandPadding = Math.min(6, actionSpacing / 3);
          parts.push(rect(bandX, attackY - bandPadding, bandRight - bandX, statHeight + bandPadding * 2, inkColor, `data-charge-band="true" rx="${detailRadius}"`));
          const chargeLabelSize = Math.min(14, statHeight / Math.max(1, measure('CHARGE', 14, true, 700)) * 14);
          const chargeInk = ink('CHARGE', chargeLabelSize, 700);
          const labelX = bandX - 3 - (chargeInk.ascent + chargeInk.descent) / 2;
          parts.push(`<text data-charge-label="true" transform="translate(${labelX} ${attackY + statHeight / 2}) rotate(90)" x="0" y="${(chargeInk.ascent-chargeInk.descent)/2}" text-anchor="middle" fill="${d.mode !== 'color' ? '#000000' : pal.text}" font-family="StudioHeading" font-weight="700" font-size="${chargeLabelSize}">CHARGE</text>`);
        }
        parts.push(`<g data-vessel-action="${action.charged ? 'charged' : 'normal'}">`);
        parts.push(`<g data-vessel-attack="true" data-stat-height="${statHeight}" transform="translate(${statX} ${attackY})"><g data-damage-range-symbol="joined">`);
        parts.push(shootingSymbol({x:0,y:0,height:statHeight,rangeWidth,gap,cut,radius:d.console.cornerRadius*symbolScale,fill:actionFill,ink:actionText,damage:String(action.value),range:rangeLabel,damageSize,rangeSize,rangeOffset:3.5*CARD_UNIT_MM*symbolScale,weight:p.titleWeight,measure}),'</g></g>');
        const keywordsX = statX + attackWidth + 20;
        const keywordAdvance = keywordSize * p.leading;
        const lineInk = (line: typeof keywordLines[number]) => {
          const metrics = line.runs.map(run => measure.bodyInk?.(run.text, keywordSize, run.weight) ?? { ascent: keywordSize * .75, descent: keywordSize * .2 });
          return { ascent: Math.max(0, ...metrics.map(metric => metric.ascent)), descent: Math.max(0, ...metrics.map(metric => metric.descent)) };
        };
        const firstInk = keywordLines.length ? lineInk(keywordLines[0]) : { ascent: 0, descent: 0 };
        const lastInk = keywordLines.length ? lineInk(keywordLines[keywordLines.length - 1]) : firstInk;
        const keywordHeight = Math.max(0, keywordLines.length - 1) * keywordAdvance + firstInk.ascent + lastInk.descent;
        let keywordY = attackY + (statHeight - keywordHeight) / 2 + firstInk.ascent + 2;
        parts.push('<g data-vessel-keywords="beside-attack">');
        for (const line of keywordLines) {
          parts.push(`<text x="${keywordsX}" y="${keywordY}" fill="${action.charged ? symbolText : d.mode !== 'color' ? '#000000' : pal.text}" font-family="StudioBody" font-size="${keywordSize}">${line.runs.map(run => `<tspan font-weight="${run.weight}">${escapeXML(run.text)}</tspan>`).join('')}</text>`);
          keywordY += keywordAdvance;
        }
        if (keywordY - keywordAdvance > bottom) warnings.push('Vessel keywords exceed the bottom panel. Reduce text size or shorten keywords.');
        parts.push('</g>');
        parts.push('</g>');
        });
        parts.push('</g>');
      } else if (d.layout !== 'overdrive') body(bodyX, top + imageHeight + 22, Math.max(1, ((p.barcode || isOfficer) ? rightX - 16 : w - start) - bodyX), bottom - top - imageHeight - 22);
      if (d.layout !== 'vessel') {
      const mini = p.decorationTextSize;
      const notice = c.rightDecoration.toUpperCase().split('\n').slice(0, 3);
      const noticeColor = pal.light;
      const noticeLeading = mini * 1.15;
      const noticeHeight = mini + 2 * noticeLeading;
      const barcodeHeight = p.barcode ? m + b : 0;
      const barcodeY = h - m;
      const hashInk = ink('#0123456789ABCDEF-', 17);
      const hashY = barcodeY - 3 - hashInk.descent;
      const logoBottom = hashY - hashInk.ascent - 4;
      const availableLogoHeight = Math.max(1, logoBottom - rightTop - noticeHeight - 5);
      const logoWidth = Math.min(rightWidth, availableLogoHeight * 592 / 614);
      const logoHeight = logoWidth * 614 / 592;
      const logoX = rightX + rightWidth - logoWidth;
      const logoY = logoBottom - logoHeight;
      if (d.layout === 'overdrive' && p.barcode) parts.push(rect(logoX - p.crossGap, h - m - p.line / 2 - 1.5, w - m - p.line / 2 - logoX + p.crossGap, p.line + 3, pal.background, 'data-barcode-rail-knockout="true"'));
      const fingerprint = titleFingerprint(c.title);
      parts.push(`<g data-right-decoration="true" data-title-hash="${fingerprint}">`);
      notice.forEach((text, i) => parts.push(`<text x="${rightX + rightWidth}" y="${rightTop + mini + i * noticeLeading}" text-anchor="end" fill="${noticeColor}" font-family="StudioBody" font-size="${mini}" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(mini, pal.light)}>${escapeXML(text)}</text>`));
      if (isOfficer) {
        const commandColor = d.mode !== 'color' ? '#000000' : pal.accent;
        // Keep the command block in the same column as the existing logo/hash,
        // centered in the clear area between the notice and the hash.
        const headingSize = Math.min(p.effectHeadingSize, logoWidth / Math.max(0.01, measure('CMD', 1, true, p.titleWeight)));
        const numberSize = Math.min(96, logoWidth / Math.max(0.01, measure(String(c.command), 1, true, p.titleWeight)));
        const headingInk = ink('CMD', headingSize, p.titleWeight);
        const numberInk = ink(String(c.command), numberSize, p.titleWeight);
        const gap = Math.max(0, p.effectHeadingGap);
        const naturalHeight = headingInk.ascent + headingInk.descent + gap + numberInk.ascent + numberInk.descent;
        const scale = Math.min(1, availableLogoHeight / Math.max(1, naturalHeight));
        const blockHeight = naturalHeight * scale;
        const commandTop = rightTop + noticeHeight + 5 + (availableLogoHeight - blockHeight) / 2;
        const center = logoX + logoWidth / 2;
        parts.push(`<g data-officer-command="${c.command}" fill="${commandColor}" font-family="StudioHeading" font-weight="${p.titleWeight}" text-anchor="middle"><text x="${center}" y="${commandTop + headingInk.ascent * scale}" font-size="${headingSize * scale}">CMD</text><text x="${center}" y="${commandTop + blockHeight - numberInk.descent * scale}" font-size="${numberSize * scale}">${c.command}</text></g>`);
      }
      if (p.barcode) {
      // Reference image: circle centered at (296,307), three satellites at the measured positions.
      if (!isOfficer && d.layout !== 'overdrive') parts.push(`<svg data-rpa-logo="true" x="${logoX}" y="${logoY}" width="${logoWidth}" height="${logoHeight}" viewBox="0 0 592 614"><defs><mask id="${prefix}-rpa-band"><rect width="592" height="614" fill="white"/><rect y="222" width="592" height="177" fill="black"/></mask></defs><circle cx="296" cy="307" r="307" fill="${pal.dark}" mask="url(#${prefix}-rpa-band)"/><g fill="${pal.dark}"><circle cx="41" cy="61" r="37"/><circle cx="41" cy="556" r="37"/><circle cx="545" cy="560" r="37"/><text x="296" y="380" font-family="StudioHeading" font-weight="700" font-size="195" text-anchor="middle" textLength="586" lengthAdjust="spacingAndGlyphs">RPA</text></g></svg>`);
      const formatHash = (count: number) => {
        const first = Math.ceil(count / 3), second = Math.ceil((count - first) / 2);
        return '#' + fingerprint.slice(0, first) + '-' + fingerprint.slice(first, first + second) + '-' + fingerprint.slice(first + second, count);
      };
      let hashCharacters = 16;
      while (hashCharacters > 6 && measure(formatHash(hashCharacters), 17, true, 700) > logoWidth) hashCharacters--;
      const displayHash = formatHash(hashCharacters);
      parts.push(`<text data-short-hash="true" x="${logoX}" y="${hashY}" fill="${pal.dark}" font-family="StudioHeading" font-weight="700" font-size="17" textLength="${logoWidth}" lengthAdjust="spacingAndGlyphs">${displayHash}</text>`);
      if (p.barcode && !isOfficer) {
        parts.push(`<g data-title-barcode="${fingerprint}">`);
        parts.push(fingerprintBarcode(fingerprint, logoX, barcodeY, logoWidth, barcodeHeight, pal.dark));
        parts.push('</g>');
      }
      }
      parts.push('</g>');
      }
      // Overdrive text uses the full width and composites over the decoration.
      if (d.layout === 'overdrive') body(bodyX, top + imageHeight + 22, w - m - imageInset - bodyX, bottom - top - imageHeight - 22);
    }
    const decorationTop = bandBottom + p.imageMargin;
    const stripWidth = d.layout === 'overdrive' ? 16 : p.leftDecorationWidth;
    if (d.layout === 'overdrive' || p.hideFrameAbove) parts.push(rect(m - p.line / 2 - 1, bandBottom, p.line + 2, p.imageMargin + 1, pal.background, 'data-hide-frame-above="true"'));
    parts.push('<g data-left-decoration="true">');
    const codeY = decorationTop;
    const boxWidth = d.layout === 'overdrive' ? DECORATION_BADGE.width : Math.min(DECORATION_BADGE.width, stripWidth - 8);
    const pair = numberBadgePair(1, detailRadius, pal, 'vertical', boxWidth);
    const boxInset = p.line / 2 + 7; // Six clear units plus the box stroke half-width.
    const boxBottom = decorationBottom - boxInset;
    const boxesTop = boxBottom - pair.height;
    const codeSpace = Math.max(1, boxesTop - codeY - 10);
    const codeSize = Math.min(26, 26 * codeSpace / Math.max(1, measure(c.code, 26, true, 700)));
    const codeInk = ink(c.code, codeSize);
    // With 90-degree rotation, the underscore's descent becomes the left edge.
    const codeX = m - p.line / 2 + ink('_', codeSize).descent;
    if (c.code) {
      parts.push(rect(m - p.line / 2 - 3, codeY - 3, codeInk.ascent + codeInk.descent + p.line / 2 + 6, measure(c.code, codeSize, true, 700) + p.crossGap + 3, pal.background));
      parts.push(`<g transform="translate(${codeX} ${codeY}) rotate(90)">${label(c.code, 0, 0, codeSize, pal.text, codeSpace, true)}</g>`);
    }
    const mini = p.decorationTextSize, miniLeading = mini * 1.15;
    const textRight = m + p.line / 2 + stripWidth;
    const textLeft = codeX + codeInk.ascent + 4;
    const columnCount = Math.max(1, Math.floor((textRight - textLeft) / miniLeading));
    const decorationLines = wrapText(c.leftDecoration.toUpperCase(), codeSpace, mini, p.decorationTextWeight, measure);
    const placeholder = d.layout === 'overdrive' ? [] : decorationLines.slice(0, columnCount);
    const lastLine = placeholder[placeholder.length - 1] || '';
    const rightInk = measure.bodyInk?.(lastLine, mini, p.decorationTextWeight).ascent ?? mini * 0.75;
    const miniX = textRight - rightInk - (placeholder.length - 1) * miniLeading;
    placeholder.forEach((text, i) => parts.push(`<text data-decoration-column="${i}" transform="translate(${miniX + i * miniLeading} ${codeY}) rotate(90)" x="0" y="0" fill="${pal.light}" font-family="StudioBody" font-size="${mini}" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(mini, pal.light)}>${escapeXML(text)}</text>`));
    if (d.layout === 'overdrive') {
      const smallTop = codeY + measure(c.code, codeSize, true, 700) + p.crossGap;
      const smallSpace = Math.max(1, boxesTop - smallTop - 8);
      const smallLines = wrapText(c.leftDecoration.toUpperCase(), smallSpace, mini, p.decorationTextWeight, measure).slice(0, 3);
      const lastInk = measure.bodyInk?.(smallLines[smallLines.length - 1] || '', mini, p.decorationTextWeight).ascent ?? mini * 0.75;
      const smallX = codeX + codeInk.ascent - lastInk - (smallLines.length - 1) * miniLeading;
      smallLines.forEach((text, i) => parts.push(`<text data-overdrive-id-note="${i}" transform="translate(${smallX + i * miniLeading} ${smallTop}) rotate(90)" fill="${pal.light}" font-family="StudioBody" font-size="${mini}" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(mini, pal.light)}>${escapeXML(text)}</text>`));
    }
    if (boxesTop > codeY) {
      parts.push(pair.render(m+boxInset,boxesTop,titleFingerprint(c.title)));
    }
    parts.push('</g>');
    const showBottomBarcode = p.bottomBarcode && (d.layout === 'character' || d.layout === 'vessel');
    const footerOnRail = portraitCharacter || d.layout === 'objective' || d.layout === 'squadron' || d.layout === 'overdrive';
    const bottomBarX = portraitCharacter ? m + p.cross + p.crossGap + 8 : edgeBarX;
    const footerX = portraitCharacter ? (showBottomBarcode ? bottomBarX + edgeBarWidth + edgeBarGap : m + p.cross + p.crossGap + 24) : footerOnRail ? m + p.cross + p.crossGap + 24 : showBottomBarcode ? edgeBarX + edgeBarWidth + edgeBarGap : start;
    const footerWidth = portraitCharacter ? Math.max(1, characterDividerX - p.cross - p.crossGap - 16 - footerX) : inner * 0.66 - (footerX - start);
    const footerSize = Math.min(12, 12 * footerWidth / Math.max(1, measure(c.footer, 12, true, 700)));
    const footerInk = ink(c.footer, footerSize);
    const footerY = footerOnRail ? h - m - p.line / 2 + footerInk.ascent : (d.layout === 'character' || d.layout === 'vessel') ? h - m + footerInk.ascent : h - m + 23;
    if (footerOnRail) {
      const footerHeight = Math.max(p.line + 2, footerInk.ascent + footerInk.descent + 2);
      parts.push(rect(footerX - 4, h - m - p.line / 2 - 1, measure(c.footer, footerSize, true, 700) + 8, footerHeight, pal.background, 'data-footer-knockout="true"'));
    }
    if (showBottomBarcode) {
      if (portraitCharacter) parts.push(rect(bottomBarX - 4, h - m - p.line / 2 - 1, edgeBarWidth + 8, p.line + 2, pal.background, 'data-bottom-barcode-clearance="true"'));
      edgeBarcode('08', bottomBarX, h - m, edgeBarWidth, m + b, 'bottom');
    }
    parts.push(label(c.footer, footerX, footerY, 12, pal.light, footerWidth, true));

    // Center the simple incoming mark in the upright; optional artwork can override it.
    if (!d.symbolImage) {
      const centerX = symbolX + uprightWidth / 2;
      const uprightHeight = Math.max(1, bandTop - symbolY);
      const logoSize = 1.5 * Math.min(uprightWidth * 0.7, uprightHeight * 0.64);
      const logoInk = ink('>', logoSize, p.titleWeight);
      const microSize = p.decorationTextSize;
      const microLeading = microSize * 1.15;
      const gap = microSize * 0.6;
      const blockHeight = logoInk.ascent + logoInk.descent + gap + microLeading * 2;
      const logoBaseline = symbolY + (uprightHeight - blockHeight) / 2 + logoInk.ascent;
      const logoLeft = centerX - logoInk.width / 2;
      const microY = logoBaseline + logoInk.descent + gap + microSize;
      parts.push(`<g data-incoming-logo="true" fill="${pal.background}" text-anchor="middle"><text x="${centerX}" y="${logoBaseline}" font-family="StudioHeading" font-weight="${p.titleWeight}" font-size="${logoSize}">&gt;</text><text fill="${pal.light}" text-anchor="start" x="${logoLeft}" y="${microY}" font-family="StudioBody" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(microSize, pal.light)} font-size="${microSize}">INCOMING</text><text fill="${pal.light}" text-anchor="start" x="${logoLeft}" y="${microY + microLeading}" font-family="StudioBody" font-weight="${Math.min(700, p.decorationTextWeight)}" ${miniStroke(microSize, pal.light)} font-size="${microSize}">ID NO#</text></g>`);
    }
    if (d.symbolImage) {
      const logoPad = 4;
      parts.push(`<image href="${d.symbolImage}" x="${symbolX + logoPad}" y="${symbolY + logoPad}" width="${Math.max(1, uprightWidth - 2 * logoPad)}" height="${Math.max(1, bandTop - symbolY - 2 * logoPad)}" preserveAspectRatio="xMidYMid meet"/>`);
    }
    // Composite labels last: each clears only its own short section of rail.
    const hasDivider = !portraitCharacter && d.layout !== 'objective' && d.layout !== 'squadron';
    const actionStart = hasDivider ? decorationBottom : frameTop;
    const actionSpan = h - m - actionStart;
    inlineLabel(c.inlineLeft, m, actionStart + actionSpan * 0.42, true, actionSpan * 0.6, 'left');
    if (hasDivider) inlineLabel(c.inlineDivider, m + (w - 2 * m) * 0.42, decorationBottom, false, (w - 2 * m) * 0.55, 'divider');
    else if (portraitCharacter) inlineLabel(c.inlineDivider, (characterDividerX + w - m) / 2, h - m, false, w - m - characterDividerX - 2 * (p.cross + p.crossGap + 16), 'divider');
    else inlineLabel(c.inlineDivider, m + (w - 2 * m) * 0.65, h - m, false, (w - 2 * m) * 0.5, 'divider');
    const imageSpan = decorationBottom - frameTop;
    inlineLabel(c.inlineRight, w - m, frameTop + imageSpan * 0.2, true, Math.max(1, imageSpan * 0.3 - p.cross - p.crossGap), 'right');
  }
  const width = dim.width + (bleed ? 10 : 0), height = dim.height + (bleed ? 10 : 0);
  return { svg: `<svg shape-rendering="geometricPrecision" xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="${-b} ${-b} ${w + 2 * b} ${h + 2 * b}" role="img" aria-label="${escapeXML(d.layout + ' layout preview')}"><defs><style>${assets.css}</style><clipPath id="${prefix}-outline"><rect x="${-b}" y="${-b}" width="${w + 2 * b}" height="${h + 2 * b}" rx="${bleed ? 0 : radius}"/></clipPath></defs><g clip-path="url(#${prefix}-outline)">${parts.join('')}</g></svg>`, warnings, imageFrame, ...dim, width, height };
}
