// Each inline SVG needs its own fragment IDs, including hidden print copies.
export function namespaceSvg(svg: string, suffix: string): string {
  return svg.replace(/\bid="([^"]+)"/g, (_, id) => `id="${id}-${suffix}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${id}-${suffix})`);
}

// Nest the A5 artwork in millimetres. Keep every crop mark 2 mm clear of the trim.
export function charterPrintPage(svg: string): string {
  const marks = [];
  for (const x of [31, 179]) for (const y of [43.5, 253.5]) {
    const dx = x < 105 ? -1 : 1, dy = y < 148.5 ? -1 : 1;
    marks.push(`M${x + 2*dx} ${y}h${6*dx}M${x} ${y + 2*dy}v${6*dy}`);
  }
  const artwork = svg.replace('width="148mm" height="210mm"', 'x="31" y="43.5" width="148" height="210"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
    <rect width="210" height="297" fill="white"/>${artwork}
    <path d="${marks.join('')}" stroke="black" stroke-width="0.15" fill="none"/>
  </svg>`;
}

// Landscape A4 leaves margins around the unchanged 210 × 148 mm console.
export function consolePrintPage<T extends {svg: string; width: number; height: number}>(card: T): T {
  const x = (297-card.width)/2, y = (210-card.height)/2;
  return {...card, width: 297, height: 210, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210"><rect width="297" height="210" fill="white"/><g transform="translate(${x} ${y})">${card.svg.replace(/width="([\d.]+)mm" height="([\d.]+)mm"/, 'width="$1" height="$2"')}</g></svg>`};
}
