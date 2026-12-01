import type { Measure } from './render';
export function createMeasure(): Measure {
  const context = document.createElement('canvas').getContext('2d')!;
  const measure: Measure = (text, size, heading, weight) => { context.font = `${weight} ${size}px ${heading ? 'StudioHeading' : 'StudioBody'}`; return context.measureText(text).width; };
  measure.ink = (text, size, weight = 700) => {
    const metricSize = 1000;
    context.font = `${weight} ${metricSize}px StudioHeading`;
    const metrics = context.measureText(text);
    const scale = size / metricSize;
    return { ascent: metrics.actualBoundingBoxAscent * scale, descent: metrics.actualBoundingBoxDescent * scale, width: (metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) * scale, left: metrics.actualBoundingBoxLeft * scale };
  };
  measure.bodyInk = (text, size, weight = 400) => {
    // Measure large outlines and scale down: tiny canvas fonts round their ink
    // bounds to pixels, which shifts the apparent center of inline rail text.
    const metricSize = 1000;
    context.font = `${weight} ${metricSize}px StudioBody`;
    const metrics = context.measureText(text);
    return { ascent: metrics.actualBoundingBoxAscent * size / metricSize, descent: metrics.actualBoundingBoxDescent * size / metricSize };
  };
  return measure;
}

