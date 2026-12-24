import { dimensions } from '../studio/model';
import { frameCross } from '../studio/frame-cross';
import type { Assets } from '../studio/assets';
import type { Measure } from '../studio/render';
import { escapeXML, wrapBody } from '../studio/render';
import { roundedContour, type Point } from '../studio/rounded-contour';
import { standaloneOnePath, statText } from '../studio/stat-symbols';
import {shootingSymbol,movementSymbol} from '../studio/action-symbols';
import type { DeckDocument } from './model';

/** Standalone A4 proof; not yet exposed in the builder export controls. */
export function renderVesselRecap(doc: DeckDocument, assets: Assets, measure: Measure, color = true) {
  const width = 1000, height = width * 270 / 180;
  const pageWidth = width * 210 / 180, pageHeight = width * 297 / 180;
  const marginX = (pageWidth-width)/2, marginY = (pageHeight-height)/2;
  const style = doc.decks.vessel.style, p = style.parameters;
  const dim = dimensions(style), scale = Math.max(dim.width, dim.height) / 180;
  const left = p.inset * scale, right = width - left, top = left;
  const first = 620, shieldX = 490;
  const second = right;
  const headerSize = 20 * scale, headerInset = 18 * scale;
  const headerInk = measure.ink?.('OFFENSIVE CAPABILITIES', headerSize, 700) ?? {ascent:headerSize*.75,descent:0};
  const headerOffset = 12 * scale + headerInk.ascent;
  const headerHeight = 12 * scale + headerInk.ascent + headerInk.descent + 16 * scale;
  const palette = doc.decks.vessel.style.palettes.color;
  const bg = color ? palette.background : '#ffffff';
  const fg = color ? palette.text : '#161616';
  const accent = color ? palette.accent : '#161616';
  const subdued = color ? palette.light : '#606060';
  const weight = doc.decks.vessel.style.parameters.titleWeight;
  const radius = style.console.cornerRadius * width / 180;
  const lineWidth = style.console.line * width / 180;
  const contentScale = scale * .9;
  const statHeight = p.bodySize * 1.8 * contentScale;
  const actionSpacing = 24 * contentScale;
  const bandPadding = Math.min(6 * contentScale, actionSpacing / 3);
  const bodyWeight = p.bodyWeights.vessel ?? p.weight;
  const rows = doc.decks.vessel.cards.map(card => {
    const c = card.content;
    const actions = [
      ...(c.attackEnabled ? [{charge:false,value:c.attackValue,min:c.attackMin,max:c.attackMax,keywords:c.keywords}] : []),
      ...(c.chargeEnabled ? [{charge:true,value:c.chargeValue,min:c.chargeMin,max:c.chargeMax,keywords:c.chargeKeywords}] : []),
    ];
    return {c, actions, height: actions.length > 1 ? 86 : 48};
  });
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 ${pageWidth} ${pageHeight}" shape-rendering="geometricPrecision"><style>${assets.css}</style><rect width="${pageWidth}" height="${pageHeight}" fill="#ffffff"/><g transform="translate(${marginX} ${marginY})"><rect width="1000" height="${height}" fill="${bg}"/>`];
  const text = (value:string,x:number,y:number,size:number,fill=fg,heading=true,anchor='start') => `<text x="${x}" y="${y}" font-family="${heading?'StudioHeading':'StudioBody'}" font-weight="${heading?weight:bodyWeight}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${escapeXML(value)}</text>`;
  const rule = (y:number,micro=false) => {
    parts.push(`<path d="M0 ${y}H${width}" stroke="${subdued}" stroke-width="${lineWidth}"/>`);
    if(micro){
      const note=style.content.vessel.inlineDivider.toUpperCase();
      const size=p.decorationTextSize*scale;
      const span=measure(note,size,false,p.decorationTextWeight);
      const ink=measure.bodyInk?.(note,size,p.decorationTextWeight)??{ascent:size*.75,descent:size*.2};
      const boxHeight=Math.max(lineWidth+2*scale,ink.ascent+ink.descent+2*scale);
      const x=first+(right-first)*.3;
      const extra=p.decorationTextWeight>700?`stroke="${subdued}" stroke-width="${size*(p.decorationTextWeight-700)/300*.06}" stroke-linejoin="round" paint-order="stroke fill"`:'';
      parts.push(`<rect x="${x-span/2-4*scale}" y="${y-boxHeight/2}" width="${span+8*scale}" height="${boxHeight}" fill="${bg}"/><text x="${x}" y="${y+(ink.ascent-ink.descent)/2}" text-anchor="middle" font-family="StudioBody" font-size="${size}" font-weight="${Math.min(700,p.decorationTextWeight)}" fill="${subdued}" ${extra}>${escapeXML(note)}</text>`);
    }
    for(const x of [left,first,right]) parts.push(frameCross(x,y,p.cross*scale,p.crossGap*scale,lineWidth,bg,subdued));
  };
  for(const x of [left,first,right]) parts.push(`<path d="M${x} 0V${height}" stroke="${subdued}" stroke-width="${lineWidth}"/>`);
  rule(top);
  const heading = (value:string,x:number,y:number,anchor='start') => `<text x="${x}" y="${y+headerOffset}" text-anchor="${anchor}" font-family="StudioHeading" font-size="${headerSize}" font-weight="700" fill="${subdued}">${value}</text>`;
  const groups = new Map<string, typeof rows>();
  for(const row of rows){
    const group=/tugboat/i.test(row.c.title)?'TUGBOATS':/corvette/i.test(row.c.title)?'CORVETTES':'LIGHTSHIPS';
    groups.set(group,[...(groups.get(group)??[]),row]);
  }
  let y=top;
  for(const [group, groupRows] of groups){
  parts.push(heading('CLASS NAME',left+headerInset,y),heading('SHIELDS',shieldX,y,'middle'),heading('MOBILITY',first-headerInset-statHeight*3.1,y),heading('OFFENSIVE CAPABILITIES',first+headerInset,y));
  y+=headerHeight;
  const groupTop=y;
  for(const row of groupRows){
    const cy=y+row.height/2;
    const name=row.c.title.toUpperCase();
    const nameSize=Math.min(p.titleSize*scale,p.titleSize*scale*(shieldX-left-65)/Math.max(1,measure(name,p.titleSize*scale,true,weight)));
    const nameInk=measure.ink?.(name,nameSize,weight)??{ascent:nameSize*.75,descent:0};
    parts.push(text(name,left+(p.leftDecorationWidth+p.imageMargin)*scale,cy+(nameInk.ascent-nameInk.descent)/2,nameSize));
    const hx=shieldX, hh=28.8, hw=hh*2/Math.sqrt(3);
    const vertices:Point[]=Array.from({length:6},(_,i)=>[hx+hw/2*Math.cos(i*Math.PI/3),cy+hw/2*Math.sin(i*Math.PI/3)]);
    parts.push(`<path d="${roundedContour(vertices,radius)}" fill="${fg}"/>`);
    const shield=row.c.points||'1';
    if(shield==='1'){
      const gh=hh*.69;
      parts.push(`<path d="${standaloneOnePath}" transform="translate(${hx-gh*.31} ${cy-gh/2}) scale(${gh/100})" fill="${bg}"/>`);
    }else parts.push(statText(shield,hx,cy,hh*.85,hw*.62,hh*.9,bg,weight,measure));
    const movementWidth=statHeight*3.1, mx=first-headerInset-movementWidth, my=cy-statHeight/2;
    const chevronGap=statHeight*.12, thick=statHeight*.18;
    const bodyWidth=movementWidth-chevronGap-thick-statHeight/2;
    parts.push(movementSymbol({x:mx,y:my,bodyWidth,height:statHeight,gap:chevronGap,thickness:thick,radius,fill:accent,ink:bg,speed:`${row.c.movementMin}–${row.c.movementMax}`,size:statHeight,labelWidth:bodyWidth-6,weight,measure}));
    const step=statHeight+actionSpacing, groupHeight=statHeight+Math.max(0,row.actions.length-1)*step;
    row.actions.forEach((action,index)=>{
      const ay=cy-groupHeight/2+index*step, ax=first+42*scale;
      const rangeWidth=statHeight*2.1, gap=3*scale, cut=statHeight*.25, attackWidth=statHeight+gap+rangeWidth;
      const panel=action.charge?bg:accent, digits=action.charge?accent:bg;
      if(action.charge){
        const bandX=first+30*scale;
        const labelSize=(statHeight+2*bandPadding)/Math.max(1,measure('CHARGE',14,true,700))*14;
        const labelInk=measure.ink?.('CHARGE',labelSize,700)??{ascent:labelSize*.75,descent:0};
        const labelX=bandX-6*contentScale-(labelInk.ascent+labelInk.descent)/2;
        parts.push(`<rect x="${bandX}" y="${ay-bandPadding}" width="${second-12*scale-bandX}" height="${statHeight+2*bandPadding}" rx="${radius}" fill="${accent}"/>`);
        parts.push(`<text transform="translate(${labelX} ${ay+statHeight/2}) rotate(90)" y="${(labelInk.ascent-labelInk.descent)/2}" text-anchor="middle" font-family="StudioHeading" font-weight="700" font-size="${labelSize}" fill="${fg}">CHARGE</text>`);
      }
      parts.push(shootingSymbol({x:ax,y:ay,height:statHeight,rangeWidth,gap,cut,radius,fill:panel,ink:digits,damage:String(action.value),range:`${action.min}–${action.max}`,damageSize:statHeight,rangeSize:statHeight,damageLabelWidth:statHeight-5,rangeLabelWidth:rangeWidth-cut-4,weight,measure}));
      const kx=ax+attackWidth+20*scale, size=p.bodySize*.8*scale;
      const lines=wrapBody(action.keywords,second-16-kx,size,bodyWeight,measure);
      const advance=size*p.leading;
      let ky=ay+statHeight/2-(Math.max(0,lines.length-1)*advance)/2+size*.3;
      for(const line of lines){
        parts.push(`<text x="${kx}" y="${ky}" font-family="StudioBody" font-size="${size}" fill="${action.charge?bg:fg}">${line.runs.map(run=>`<tspan font-weight="${run.weight}">${escapeXML(run.text)}</tspan>`).join('')}</text>`);ky+=advance;
      }
    });
    y+=row.height;
  }
  const codeSize=26*scale;
  const codeInk=measure.ink?.(group,codeSize,700)??{ascent:codeSize*.75,descent:0};
  const codeWidth=measure(group,codeSize,true,700);
  const codeY=groupTop+8*scale;
  const underscore=measure.ink?.('_',codeSize,700)?.descent??0;
  const codeX=left-lineWidth/2+underscore;
  parts.push(`<rect x="${left-lineWidth/2-3*scale}" y="${codeY-3*scale}" width="${codeInk.ascent+codeInk.descent+lineWidth/2+6*scale}" height="${codeWidth+(p.crossGap+3)*scale}" fill="${bg}"/><text transform="translate(${codeX} ${codeY}) rotate(90)" text-anchor="start" font-family="StudioHeading" font-weight="700" font-size="${codeSize}" fill="${fg}">${group}</text>`);
  rule(y,true);
  }
  parts.push('</g></svg>');
  return {svg:parts.join(''),width:210,height:297};
}
