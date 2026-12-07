// Each inline SVG needs its own fragment IDs, including hidden print copies.
export function namespaceSvg(svg: string, suffix: string): string {
  return svg.replace(/\bid="([^"]+)"/g, (_, id) => `id="${id}-${suffix}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${id}-${suffix})`);
}

// Landscape A4 leaves margins around the unchanged 210 × 148 mm console.
export function consolePrintPage<T extends {svg: string; width: number; height: number}>(card: T): T {
  const x = (297-card.width)/2, y = (210-card.height)/2;
  return {...card, width: 297, height: 210, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210"><rect width="297" height="210" fill="white"/><g transform="translate(${x} ${y})">${card.svg.replace(/width="([\d.]+)mm" height="([\d.]+)mm"/, 'width="$1" height="$2"')}</g></svg>`};
}
