import { roundedContour } from './rounded-contour';
import type { Measure } from './render';

// Angular standalone 1. Its optical centre is 31 units from the left at height 100.
export const standaloneOnePath = 'M0 26L28 0H50V100H28V31L15 44Z';

export const compactRange = (value: string) => value.replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1–');
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function statTextWidth(value: string, size: number, weight: number, measure: Measure) {
  return compactRange(value).split(/(–)/).reduce((sum, run) => sum + measure(run, size, true, weight) * (run === '–' ? .5 : 1), 0);
}
export function statText(value: string, centerX: number, centerY: number, requestedSize: number, width: number, height: number, fill: string, weight: number, measure: Measure) {
  const label = compactRange(value);
  const ink = measure.ink?.(label, requestedSize, weight) ?? {ascent:requestedSize*.75, descent:requestedSize*.2};
  const size = requestedSize * Math.min(1, width / Math.max(.001, statTextWidth(label, requestedSize, weight, measure)), height * .82 / Math.max(.001, ink.ascent+ink.descent));
  const baseline = centerY + (ink.ascent-ink.descent) * size/requestedSize/2;
  let x = centerX - statTextWidth(label, size, weight, measure)/2;
  const spans = label.split(/(–)/).map(run => {
    const width = measure(run, size, true, weight) * (run === '–' ? .5 : 1);
    const span = `<tspan x="${x}"${run === '–' ? ` data-range-dash="half-width" textLength="${width}" lengthAdjust="spacingAndGlyphs"` : ''}>${escape(run)}</tspan>`;
    x += width;
    return span;
  }).join('');
  return `<text data-stat-label="${escape(label)}" x="${centerX}" y="${baseline}" fill="${fill}" font-family="StudioHeading" font-weight="${weight}" font-size="${size}" text-anchor="start">${spans}</text>`;
}
export function movementPanels(x: number, y: number, bodyWidth: number, height: number, gap: number, thickness: number, radius: number, fill: string) {
  const tip = height/2, end = x+bodyWidth+tip;
  return `<path data-movement-panel="rounded" d="${roundedContour([[x,y],[end-tip,y],[end,y+height/2],[end-tip,y+height],[x,y+height]],radius)}" fill="${fill}"/>`
    + `<path data-speed-chevron="true" d="${roundedContour([[end-tip+gap,y],[end-tip+gap+thickness,y],[end+gap+thickness,y+height/2],[end-tip+gap+thickness,y+height],[end-tip+gap,y+height],[end+gap,y+height/2]],radius,undefined,[0,4])}" fill="${fill}"/>`;
}
