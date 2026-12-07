import {roundedContour,type Point} from './rounded-contour';
import {weaponSymbolPanels} from './weapon-symbol';
import {movementPanels,statText} from './stat-symbols';
import type {Measure} from './render';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function shootingSymbol(o:{x:number;y:number;height:number;rangeWidth:number;gap:number;cut:number;radius:number;fill:string;ink:string;damage:string;range:string;damageSize:number;rangeSize:number;rangeOffset?:number;damageLabelWidth?:number;rangeLabelWidth?:number;weight:number;measure:Measure}){
  const {x,y,height:h,measure,weight}=o;
  const metrics=measure.ink?.(o.damage,o.damageSize,weight)??{ascent:o.damageSize*.75,descent:o.damageSize*.2};
  return weaponSymbolPanels(x,y,h,o.rangeWidth,o.gap,o.cut,o.radius,o.fill)
    +(o.damageLabelWidth!==undefined?statText(o.damage,x+h/2,y+h/2,o.damageSize,o.damageLabelWidth,h,o.ink,weight,measure):`<text x="${x+h/2}" y="${y+(h+metrics.ascent-metrics.descent)/2}" text-anchor="middle" fill="${o.ink}" font-family="StudioHeading" font-weight="${weight}" font-size="${o.damageSize}">${esc(o.damage)}</text>`)
    +statText(o.range,x+h+o.gap+(o.rangeWidth-o.cut)/2+(o.rangeOffset??0),y+h/2,o.rangeSize,o.rangeLabelWidth??o.rangeWidth-o.cut,h,o.ink,weight,measure);
}
export function movementSymbol(o:{x:number;y:number;bodyWidth:number;height:number;gap:number;thickness:number;radius:number;fill:string;ink:string;speed:string;size:number;labelWidth:number;weight:number;measure:Measure}){
  return movementPanels(o.x,o.y,o.bodyWidth,o.height,o.gap,o.thickness,o.radius,o.fill)
    +statText(o.speed,o.x+o.bodyWidth/2,o.y+o.height/2,o.size,o.labelWidth,o.height,o.ink,o.weight,o.measure);
}
export function firingArc(o:{x:number;y:number;diameter:number;start:number;end:number;line:number;radius:number;color:boolean;accent:string;id:string;inactive?:string}){
  const {x,y,start,end}=o,r=o.diameter/2,a=(90+start*45)*Math.PI/180,span=((end-start+8)%8)||8,z=a+span*Math.PI/4;
  const color=o.color?o.accent:'#000000';
  if(span===8)return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const sector=(from:number,sweep:number,fill:string,sectorRadius=r)=>{
    const gap=.35,offset=Math.asin(gap/(2*sectorRadius)),middle=from+sweep/2,centerOffset=gap/(2*Math.sin(sweep/2));
    const points:Point[]=[[x+centerOffset*Math.cos(middle),y+centerOffset*Math.sin(middle)]];
    const steps=Math.max(4,Math.ceil(sweep/(Math.PI/24)));
    for(let i=0;i<=steps;i++){const angle=from+offset+(sweep-2*offset)*i/steps;points.push([x+sectorRadius*Math.cos(angle),y+sectorRadius*Math.sin(angle)]);}
    return `<path data-firing-sector="true" d="${roundedContour(points,o.radius)}" fill="${fill}"/>`;
  };
  if(!o.color)return `<defs><mask id="${o.id}" maskUnits="userSpaceOnUse" x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}"><circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff"/>${sector(z,Math.PI*2-(z-a),'#000000',r-o.line)}</mask></defs><circle data-print-firing-arc="outlined-cutout" cx="${x}" cy="${y}" r="${r}" fill="#000000" mask="url(#${o.id})"/>`;
  return sector(a,z-a,color)+sector(z,Math.PI*2-(z-a),o.inactive??'#080909');
}
