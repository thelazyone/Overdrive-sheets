// Card design units; console decorations use CARD_UNIT_MM for physical parity.
export const DECORATION_BADGE = { width: 15, height: 25, radius: 4, stroke: 1.5, fontSize: 8, gap: 7 } as const;

export function decorationNumber(fingerprint: string, index: number) {
  return String(parseInt(fingerprint.slice(index * 8, index * 8 + 8), 16) % 100).padStart(2, '0');
}

// A card rail is the same numbered pair rotated 90 degrees.
export function numberBadgePair(unit: number, radius: number, palette: {background:string; light:string},
    orientation: 'horizontal'|'vertical', thickness=DECORATION_BADGE.width*unit) {
  const vertical=orientation==='vertical';
  const length=DECORATION_BADGE.height*unit;
  const gap=DECORATION_BADGE.gap*unit, stroke=DECORATION_BADGE.stroke*unit;
  const fontSize=DECORATION_BADGE.fontSize*unit;
  const w=vertical?thickness:length, h=vertical?length:thickness;
  function render(x:number,y:number,fingerprint:string) {
    return [0,1].map(i=>{
      const bx=x+(vertical?0:i*(w+gap)), by=y+(vertical?i*(h+gap):0);
      const transform=`translate(${bx+w/2} ${by+h/2})`+(vertical?' rotate(90)':'');
      return `<rect x="${bx}" y="${by}" width="${Math.max(0,w)}" height="${h}" fill="${palette.background}" data-decoration-box="${i}" rx="${radius}" stroke="${palette.light}" stroke-width="${stroke}"/>`+
        `<text data-decoration-number="${i}" transform="${transform}" text-anchor="middle" dominant-baseline="central" fill="${palette.light}" font-family="StudioHeading" font-weight="700" font-size="${fontSize}">${decorationNumber(fingerprint,i)}</text>`;
    }).join('');
  }
  return {width:vertical?w:2*w+gap,height:vertical?2*h+gap:h,gap,stroke,render};
}
