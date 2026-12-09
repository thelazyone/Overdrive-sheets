/** Console and character cards use this same physical Med Bay cross. */
export function medBayCross(x:number,y:number,fill:string,scale=1) {
  return `<path data-med-bay-symbol="true" transform="translate(${x} ${y}) scale(${scale})" d="M-.65 -1.8H.65V-.65H1.8V.65H.65V1.8H-.65V.65H-1.8V-.65H-.65Z" fill="${fill}"/>`;
}
export function medBaySlot(x:number,y:number,unit:number,radius:number,fill:string,ink:string) {
  const size=8.75*unit;
  return `<g data-medic-slot="true"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${fill}"/>${medBayCross(x+size/2,y+size/2,ink,unit)}</g>`;
}
