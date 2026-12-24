import { shake256 } from '@noble/hashes/sha3';
import { bytesToHex } from '@noble/hashes/utils';
import { upgrades } from '../../charter/upgrades.json';
import { traitBounds } from '../../studio/trait-bounds';
import { traits } from '../../studio/model';
import { CARD_UNIT_MM } from '../../studio/console-model';
import { numberBadgePair } from '../../studio/decoration-metrics';
import { frameCross } from '../../studio/frame-cross';
import { roundedContour, roundedPolyline, type Point } from '../../studio/rounded-contour';
import { escapeXML, fingerprintBarcode, titleFingerprint, type Measure } from '../../studio/render';
import type { Assets } from '../../studio/assets';
import { charterTotals, stakeholders, rewardSteps, charterUrl, entityFields, type DeckDocument } from '../model';
import qrcode from 'qrcode-generator';

import { spent } from '../../charter/model';
export type Insignia = { rpa: string; signature: string; stakeholders: string[] };

export function charterUpgradeTitle({id,name}: {id:string;name:string}) {
  return id==='perimeter' ? 'Perimeter Defense' : name;
}

// Avoid rehashing a large data URL on each keystroke. Keep only the current logo.
let lastLogo='', lastHash='';
function logoFingerprint(source:string) {
  if (source!==lastLogo) {
    let hash=2166136261;
    for(let i=0;i<source.length;i++) hash=Math.imul(hash^source.charCodeAt(i),16777619);
    lastHash=(hash>>>0).toString(16);
    lastLogo=source;
  }
  return lastHash;
}

// Coordinates in tenths of a millimetre. Card typography and rail details retain their print size.
export function renderCharter(doc: DeckDocument, assets: Assets, logos: Insignia, measure: Measure, view: 'full' | 'header' = 'full') {
  const style = doc.decks.character.style, p = style.parameters;
  const color = doc.mode === 'color';
  const { background: bg, text: ink, light: secondary, dark: panelColor } = style.palettes[color ? 'color' : 'print'];
  const field = style.palettes.print.dark;
  const printing=doc.mode==='print';
  function towardBackground(hex:string,amount:number) {
    return hex.replace(/[0-9a-f]{2}/gi,(channel,offset)=>{
      const start=parseInt(channel,16), end=parseInt(bg.slice(offset,offset+2),16);
      return Math.round(start+(end-start)*amount).toString(16).padStart(2,'0');
    });
  }
  const light=towardBackground(secondary, color ? 0.15 : 1/3);
  const dark=color?towardBackground(panelColor,.22):panelColor;
  const accent = doc.mode === 'print' ? ink : style.palettes.color.accent;
  const unit = CARD_UNIT_MM * 10, line = style.console.line * 10;
  const cut = style.console.diagonalCut * 10, radius = style.console.cornerRadius * 10;
  const title = Math.min(52,p.titleSize * unit);
  const sub = Math.min(31,p.subtitleSize * unit);
  const body = Math.min(34,p.bodySize * unit);
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="148mm" height="210mm" viewBox="0 0 1480 2100" role="img" aria-label="RPA salvage charter">'];
  out.push(`<defs><style>${assets.css}</style></defs>`);
  function rect(x:number,y:number,w:number,h:number,fill:string,stroke='none') {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${line}"/>`);
  }
  function path(d:string, stroke=light, fill='none', width=line) {
    out.push(`<path d="${d}" stroke="${stroke}" fill="${fill}" stroke-width="${width}"/>`);
  }
  function panel(x:number,y:number,w:number,h:number,fill=bg,stroke=light,strokeWidth=line) {
    path(roundedContour([[x,y],[x+w-cut,y],[x+w,y+cut],[x+w,y+h],[x+cut,y+h],[x,y+h-cut]],radius),stroke,fill,strokeWidth);
  }
  function label(value:string,x:number,y:number,size:number,max:number,fill=ink,heading=false,center=false) {
    const weight = heading ? p.titleWeight : 700;
    const fitted = Math.min(size, size * max / Math.max(1,measure(value,size,heading,weight)));
    out.push(`<text x="${x}" y="${y}" text-anchor="${center?'middle':'start'}" font-family="${heading?'StudioHeading':'StudioBody'}" font-weight="${weight}" font-size="${fitted}" fill="${fill}">${escapeXML(value)}</text>`);
  }
  function image(src:string,x:number,y:number,w:number,invert=false,filter=invert?'invert(1)':'none') {
    out.push(`<image href="${escapeXML(src)}" x="${x}" y="${y}" width="${w}" height="${w}" style="filter:${filter}"/>`);
  }
  const margin=35, right=1480-margin, bottom=2100-margin;
  const spacing=p.crossGap*unit+line/2;
  const pad=spacing+line/2;
  const dividerGap=pad*1.2;
  const bandOffset=dividerGap+10; // Reserve 1 mm for the caption below each rail.
  // Scale only the clear space between visible lines, leaving cap heights intact.
  const leadingScale=1.5;
  const lineGap=spacing*leadingScale;
  const lineStep=(height:number,pitch:number)=>height+(pitch-height)*leadingScale;
  const fieldBottom=224+6*(lineGap-spacing);
  function rail(y:number,copy='',center?:number) {
    path(`M0 ${y}H1480`);
    for (const x of [margin,right]) out.push(frameCross(x,y,p.cross*unit,p.crossGap*unit,line,bg,light));
    if (!copy) return;
    const size=p.decorationTextSize*unit;
    const width=Math.min(740,measure(copy,size,true,p.titleWeight));
    const start=center===undefined ? margin+(p.cross+p.crossGap)*unit+18 : center-width/2;
    rect(start-8,y-size,width+16,2*size,bg);
    label(copy,start,y+size*.35,size,width,light,true);
  }
  function cornerMarks(x0:number,y0:number,width:number,height=width,corner=width*.13) {
    for(const dx of [0,width]) for(const dy of [0,height]) {
      const x=x0+dx, y=y0+dy;
      path(`M${x+(dx?-corner:corner)} ${y}H${x}v${dy?-corner:corner}`,light);
    }
  }
  rect(0,0,1480,2100,bg);
  // Bleed the perimeter through the page edges before knocking out each junction.
  path(`M${margin} 0V2100M${right} 0V2100`);
  rail(margin,'OVERDRIVE > OUTER SYSTEM REGISTRY');
  const mini = p.decorationTextSize*unit;
  // Unaccented capitals set the nominal box. Punctuation and diacritics can overhang it.
  function capitals(size:number,weight=p.titleWeight,sample='HEIO') {
    const metric=measure.ink?.(sample,size,weight);
    const ascent=metric?.ascent??size*.75;
    return {ascent,height:ascent+(metric?.descent??0)};
  }
  const left=margin+pad, top=margin+pad, inside=2*pad;
  // Reserve only the actual logo width and one gutter for the authority block.
  const authority='ISSUED UNDER AUTHORITY OF';
  const captionRatio=measure(authority,100,true,p.titleWeight)/100;
  const captionSize=(fieldBottom-top-lineGap)/(captionRatio+capitals(100).height/100);
  const caption=capitals(captionSize);
  const logoTop=top+caption.height+lineGap;
  const logoSize=fieldBottom-logoTop, logoLeft=right-pad-logoSize;
  label(authority,logoLeft,top+caption.ascent,captionSize,logoSize,light,true);
  function rpaLogo(x:number,y:number,size:number) {
    image(logos.rpa,x,y,size,false,color?'invert(1) brightness(.27)':'invert(.8)');
  }
  rpaLogo(logoLeft,logoTop,logoSize);
  const heading='OUTER SYSTEM RESOURCE SALVAGE CHARTER';
  const available=logoLeft-spacing-left;
  const gap=spacing;
  const headingSize=Math.min(title,(available-gap)/(measure(heading,100,true,p.titleWeight)/100+.78));
  const bounds=capitals(headingSize);
  const square=bounds.height;
  rect(left,top,square,square,ink);
  const arrowSize=square*.82;
  const arrow=measure.ink?.('>',arrowSize,p.titleWeight);
  label('>',left+square/2,top+square*.4+((arrow?.ascent??arrowSize*.7)-(arrow?.descent??0))/2,arrowSize,square*.8,bg,true,true);
  label('ID NO#',left+square/2,top+square*.93,mini,square*.85,bg,false,true);
  label(heading,left+square+gap,top+bounds.ascent,headingSize,available-square-gap,color?accent:ink,true);

  const badges=numberBadgePair(unit,radius,{background:bg,light},'horizontal');
  const badgeY=fieldBottom-badges.height-badges.stroke/2;
  const smallText=10;
  const noteBox=capitals(smallText), leading=lineStep(noteBox.height,smallText*1.2);
  const noteTop=Math.min(badgeY+(badges.height-noteBox.height-leading)/2,fieldBottom-leading-noteBox.height);
  const noteBottom=noteTop+leading+noteBox.height;

  const destination=charterUrl(doc.charterUrl);
  const registryTop=top+square+lineGap;
  const qrY=registryTop+line/2, side=noteBottom-line/2-qrY, qrX=logoLeft-spacing-line/2-side;
  if (destination) {
    const qr=qrcode(0,'M');
    qr.addData(destination,'Byte');
    qr.make();
    const count=qr.getModuleCount();
    // Compact clearance inside the four corner marks.
    const inset=line/2+spacing/2;
    const pitch=(side-2*inset)/count;
    const qrInk=color?'#fff':'#000';
    const modules:string[]=[];
    for(let y=0;y<count;y++) {
      for(let x=0;x<count;) {
        if(!qr.isDark(y,x)) { x++; continue; }
        const start=x;
        while(x<count && qr.isDark(y,x)) x++;
        modules.push(`M${start} ${y}h${x-start}v1H${start}Z`);
      }
    }
    out.push(`<a href="${escapeXML(destination)}" target="_blank" rel="noopener noreferrer" aria-label="Open QR destination">`);
    rect(qrX+line/2,qrY+line/2,side-line,side-line,color?'#000':'#fff');
    out.push(`<path fill="${qrInk}" transform="translate(${qrX+inset} ${qrY+inset}) scale(${pitch})" d="${modules.join('')}"/></a>`);
    cornerMarks(qrX,qrY,side);
  }

  const width=qrX-line/2-spacing-left;
  const registryLine=['OPERATION REGISTRY','LIMITED AUTHORIZATION','THEMIS PERI-ATMOSPHERIC ZONE'];
  const registrySize=(width-4*spacing)/(2*capitals(100).height/100+registryLine.reduce((sum,text)=>sum+measure(text,100,true,p.titleWeight)/100,0));
  const registryBox=capitals(registrySize);
  let cursor=left;
  registryLine.forEach((text,i)=>{
    if(i) {
      rect(cursor+spacing,registryTop,registryBox.height,registryBox.height,light);
      cursor+=2*spacing+registryBox.height;
    }
    label(text,cursor,registryTop+registryBox.ascent,registrySize,width,light,true);
    cursor+=measure(text,registrySize,true,p.titleWeight);
  });
  const company=doc.charterCompany.trim();
  const fingerprint=titleFingerprint(company||'009401');
  const code=company ? String(BigInt('0x'+fingerprint)%10000000n).padStart(7,'0') : '0009401';
  const hashText='#'+code;
  const barY=registryTop+registryBox.height+lineGap;
  const barHeight=Math.min(30,p.subtitleSize*unit);
  const digits=capitals(100,700,'0123456789');
  const hashSize=100*barHeight/digits.height;
  const hashBaseline=barY+digits.ascent*hashSize/100;
  const barX=left+measure(hashText,hashSize,true,700)+spacing;
  out.push(`<text data-short-hash="true" x="${left}" y="${hashBaseline}" fill="${light}" font-family="StudioHeading" font-weight="700" font-size="${hashSize}">${hashText}</text>`);
  // Expand the name itself to cover the complete strip at the card renderer's module pitch.
  const barWidth=left+width-barX;
  // Keep the full card fingerprint and crop its bars at double the normal pitch.
  const barcodeScale=2*unit;
  function stripHash(seed:string,stripWidth:number) {
    return bytesToHex(shake256(seed.normalize('NFC'),{dkLen:Math.ceil(stripWidth/(2*unit*8))}));
  }
  const barHash=stripHash(company,barWidth);
  out.push(`<g data-title-barcode="${barHash}">`,
    fingerprintBarcode(barHash,barX,barY,barWidth,barHeight,light,barcodeScale),'</g>');

  const issuerTop=barY+barHeight+lineGap;
  const issuer='ISSUED PURSUANT:';
  const issuerWidth=measure(issuer,registrySize,true,p.titleWeight);
  label(issuer,left,issuerTop+registryBox.ascent,registrySize,width,light,true);
  const fieldTop=issuerTop+registryBox.height+lineGap;
  const fieldWidth=width*.64;
  const fieldRight=left+fieldWidth;
  const riseStart=left+issuerWidth+spacing;
  const riseEnd=riseStart+(fieldTop-issuerTop)/Math.tan(Math.PI/3);
  path(roundedContour([[left,fieldTop],[riseStart,fieldTop],[riseEnd,issuerTop],
    [fieldRight,issuerTop],[fieldRight,fieldBottom],[left,fieldBottom]],radius),'none',field);
  if (company) {
    const name=company.toUpperCase(), weight=900, tracking=.05;
    const available=fieldWidth-2*inside;
    const size=Math.min(body*1.2,available/(measure(name,100,true,weight)/100+name.length*tracking));
    const cap=capitals(size,weight);
    const baseline=(fieldTop+fieldBottom-cap.height)/2+cap.ascent;
    out.push(`<text x="${left+inside}" y="${baseline}" font-family="StudioHeading" font-weight="${weight}" font-size="${size}" letter-spacing="${size*tracking}" fill="#161616">${escapeXML(name)}</text>`);
  }
  const termsX=fieldRight+spacing, termsWidth=left+width-termsX;
  const terms=[['LICENSE TYPE','LIMITED [A3]'],['AUTHORIZATION LEVEL','CONDITIONAL'],['TRANSFERABILITY','PROHIBITED']];
  const termSize=Math.min(registrySize,...terms.flatMap(([key,value])=>[
    termsWidth*.56*100/measure(key+':',100,true,p.titleWeight),
    termsWidth*.4*100/measure(value,100,true,p.titleWeight),
  ]));
  const termBox=capitals(termSize);
  const valueX=termsX+termsWidth-Math.max(...terms.map(([,value])=>measure(value,termSize,true,p.titleWeight)));
  terms.forEach(([key,value],i)=>{
    const y=issuerTop+termBox.ascent+i*(termBox.height+lineGap);
    out.push(`<text x="${valueX-spacing}" y="${y}" text-anchor="end" font-family="StudioHeading" font-weight="${p.titleWeight}" font-size="${termSize}" fill="${light}">${escapeXML(key)}:</text>`);
    label(value,valueX,y,termSize,termsWidth,light,true);
  });
  // Book inserts interrupt the side rails with a gap around each band.
  const headings=['ENTERPRISE ENTITY RECORD','OPERATIONAL TRAIT SPECIALIZATION'];
  // Keep shared section sizing independent of the longer Section B heading.
  const headingUnits=measure('OPERATIONAL SPECIALIZATIONS',100,true,p.titleWeight)/100;
  const insertSize=Math.min(sub,(660-left-cut-inside)/headingUnits);
  const caps=capitals(insertSize);
  const registryEnd=fieldBottom+dividerGap;
  rail(registryEnd,'RPA > ENTERPRISE REGISTRY > TRAIT DECLARATION',740);
  const bandTop=registryEnd+bandOffset, bandBottom=bandTop+caps.height+2*spacing;
  const bandWidth=left+headingUnits*insertSize+inside+cut;
  const split=740+inside+cut+inside;
  function insertBand(topY:number,bottomY:number,fromRight:boolean,width=bandWidth) {
    const edge=fromRight ? 1480-width : width;
    const outside=fromRight ? 1480 : 0, railX=fromRight ? right : margin;
    const bevel=fromRight ? -cut : cut;
    rect(railX-line,topY-spacing,2*line,bottomY-topY+2*spacing,bg);
    path(roundedContour([[outside,topY],[edge-bevel,topY],
      [edge,topY+cut],[edge,bottomY-cut],[edge-bevel,bottomY],
      [outside,bottomY]],radius,{w:1480,h:2100,b:0}),'none',printing?field:accent);
    return fromRight ? edge+inside+cut : margin;
  }
  // Match the visible edge of the capitals to the rail, excluding font side bearings.
  function bandTitle(text:string,y:number,onRight=false,size=insertSize,fill=printing?ink:'#000000') {
    const metrics=measure.ink?.(text,size,p.titleWeight);
    const width=metrics?.width??measure(text,size,true,p.titleWeight);
    const x=(onRight ? right-width : margin)+(metrics?.left??0);
    label(text,x,y,size,Math.max(width,measure(text,size,true,p.titleWeight)),fill,true);
  }
  headings.forEach((text,i)=>{
    insertBand(bandTop,bandBottom,i===1);
    const size=Math.min(insertSize,(bandWidth-left-inside-cut)*100/measure(text,100,true,p.titleWeight));
    const titleCaps=capitals(size);
    bandTitle(text,bandTop+spacing+(caps.height-titleCaps.height)/2+titleCaps.ascent,i===1,size);
  });
  const contentTop=bandBottom+inside;
  const entity=doc.charterEntity;
  const logoInset=line+spacing/2;
  const corporateHash=titleFingerprint(company+'|'+(entity.logo ? logoFingerprint(entity.logo) : 'Trading Guild'));
  const entries=entityFields.map(([key,name])=>[name.toUpperCase(),entity[key].trim().toUpperCase()||'UNDECLARED']);
  entries.splice(3,0,['CORPORATE HASH','#'+corporateHash.slice(0,10)]);
  const conditions=[
    'THIS CHARTER REQUIRES A REGISTERED TRANSPONDER EMISSION, RECOGNIZABLE CORPORATE INSIGNIA,',
    'AND BIOMETRIC CONFIRMATION OF THE FLEET PRINCIPAL. UNAUTHORIZED REPRODUCTION VOIDS PROTECTION.',
  ];
  const warning=[
    '* EACH DESIGNATION EXPANDS PRIVILEGES IN THE THEMIS',
    'PERI-ATMOSPHERIC ZONE AND ADJUSTS INSPECTION THRESHOLDS,',
    'WHILE UNDECLARED SPECIALIZATION IS A SCOPE BREACH',
    'AND WILL RESULT IN TERMINATION OF THE PURSUANT',
  ];
  // Align the capitals to the rail and let the underscore overhang the baseline.
  const codeSize=26*unit;
  const codeCaps=capitals(codeSize,700);
  const codeInset=codeCaps.height-line;
  const firstColumn=split+145-codeInset, secondColumn=right-pad-245-codeInset;
  const iconSize=31, bracket=36;
  const traitSize=body*.68, traitCaps=capitals(traitSize);
  const wordSpace=measure(' ',traitSize,true,p.titleWeight);
  const nameGap=2*wordSpace;
  const noteRightEdge=right-pad-codeInset;
  const warningLeft=firstColumn+bracket+nameGap+measure('EXPLORATION',traitSize,true,p.titleWeight)+wordSpace+iconSize+inside;
  const noteSize=Math.min(smallText,...warning.map(text=>(noteRightEdge-warningLeft)*100/measure(text,100,false,700)));
  const noteInk=measure.bodyInk?.('HEIO',noteSize,700)??{ascent:noteSize*.7,descent:0};
  const noteStep=lineStep(noteInk.ascent+noteInk.descent,noteSize*1.16);
  const captionHeight=noteInk.ascent+noteStep+noteInk.descent;
  function captionPair(lines:string[],x:number,y:number,width:number,align:'left'|'right') {
    lines.forEach((value,i)=>{
      const text=value.toUpperCase();
      const w=Math.min(width,measure(text,noteSize,false,700));
      label(text,align==='right'?x+width-w:x,y+noteInk.ascent+i*noteStep,noteSize,w,light);
    });
  }
  function badgeCaption(lines:string[],hash:string,x:number,y:number,width:number,align:'left'|'right') {
    const offset=badges.width+spacing+badges.stroke/2;
    const bx=align==='left'?x:x+width-badges.width;
    out.push(badges.render(bx,y+(captionHeight-badges.height)/2,hash));
    captionPair(lines,align==='left'?x+offset:x,y,width-offset,align);
  }
  badgeCaption(['VALID FOR OPERATIONS WITHIN','DESIGNATED THEMIS DRIFT BANDS'],
    fingerprint,termsX,noteBottom-captionHeight,left+width-termsX,'right');
  const recordSize=Math.min(body*.65,20.5);
  const recordBox=capitals(recordSize);
  const linePitch=recordBox.height+pad*leadingScale;
  const noticeY=contentTop+entries.length*linePitch+noteInk.ascent;
  const noteBottomEdge=noticeY+noteStep;
  const recordHeight=noteBottomEdge+noteInk.descent-contentTop-2*logoInset;
  const headerEnd=contentTop+recordHeight+2*logoInset+dividerGap;
  function sectionCode(tag:string,start:number,i:0|1) {
    const railX=i===0?margin:right;
    const length=measure(tag,codeSize,true,700);
    const x=i===0 ? margin-line/2+codeCaps.height-codeCaps.ascent : right+line/2-codeCaps.ascent;
    const y=start;
    rect(railX-line,start-3*unit,2*line,length+3*unit+p.crossGap*unit,bg);
    out.push(`<text transform="translate(${x} ${y}) rotate(90)" fill="${ink}" font-family="StudioHeading" font-weight="700" font-size="${codeSize}">${tag}</text>`);
  }
  sectionCode('SCN_A',contentTop,0);
  sectionCode('SCN_B',contentTop,1);
  const logoStart=left+codeInset;
  const logoX=logoStart+logoInset, logoY=contentTop+logoInset;
  cornerMarks(logoStart+line/2,contentTop+line/2,recordHeight+2*logoInset-line);
  const logo=entity.logo||logos.stakeholders[0];
  if (entity.logo) rect(logoX,logoY,recordHeight,recordHeight,'#ffffff');
  image(logo,logoX,logoY,recordHeight,!entity.logo && color);
  const detailsX=logoStart+recordHeight+2*logoInset+spacing, detailsEnd=split-inside;
  const detailsWidth=detailsEnd-detailsX;
  const keyWidth=Math.max(...entries.map(([key])=>measure(key+':',recordSize,true,p.titleWeight)));
  const recordValueX=detailsX+keyWidth+spacing;
  entries.forEach(([key,value],i)=>{
    const y=contentTop+recordBox.ascent+i*linePitch;
    out.push(`<text x="${recordValueX-spacing}" y="${y}" text-anchor="end" font-family="StudioHeading" font-weight="${p.titleWeight}" font-size="${recordSize}" fill="${light}">${escapeXML(key)}:</text>`);
    label(value,recordValueX,y,recordSize,detailsEnd-recordValueX,light,true);
  });
  conditions.forEach((text,i)=>label(text,detailsX,noticeY+i*noteStep,noteSize,detailsWidth,light));

  const paired=traits.filter(trait=>trait!=='Exploration');
  const optionHeight=(recordHeight+2*logoInset-32-line)/2-5; // Tighten each row gap by 0.5 mm.
  const designationWidth=firstColumn-split-inside;
  const designationSize=Math.min(16,designationWidth*100/measure('DESIGNATIONS*',100,true,p.titleWeight));
  const designationCaps=capitals(designationSize);
  const designationStep=designationCaps.height+noteStep-noteInk.ascent-noteInk.descent;
  const designationRight=firstColumn-inside;
  ['TWO (2) TRAIT','DESIGNATIONS*'].forEach((text,i)=>{
    const textWidth=Math.min(designationWidth,measure(text,designationSize,true,p.titleWeight));
    label(text,designationRight-textWidth,contentTop+13+designationStep*i,designationSize,textWidth,ink,true);
  });
  captionPair(['UNDER LIMITED [A3]','LICENSE TIER'],designationRight-designationWidth,
    contentTop+13+designationStep+noteStep-noteInk.ascent,designationWidth,'right');
  function markCross(x:number,cy:number,stroke=accent) {
    const center=x+bracket/2;
    path(`M${center-9} ${cy-9}l18 18M${center-9} ${cy+9}l18-18`,stroke,'none',4);
  }
  function checkBrackets(x:number,cy:number,stroke=ink) {
    path(`M${x+7} ${cy-16}H${x}v32h7M${x+bracket-7} ${cy-16}h7v32h-7`,stroke);
  }
  traits.forEach(trait=>{
    const index=paired.findIndex(t=>t===trait);
    const single=index===-1;
    const cy=contentTop+line/2+16+optionHeight*(single ? 2 : Math.floor(index/2));
    const name=trait.toUpperCase();
    const labelWidth=measure(name,traitSize,true,p.titleWeight);
    // Measure the visible symbol, excluding transparent padding in the 420 px originals.
    const [ix,iy,iw,ih]=traitBounds[trait];
    const scale=iconSize/Math.max(iw,ih);
    const x=single || index%2===0 ? firstColumn : secondColumn;
    const nameX=x+bracket+nameGap;
    const iconX=nameX+labelWidth+wordSpace-ix*scale;
    // Separate square brackets leave the center clear for a handwritten cross.
    checkBrackets(x,cy);
    if(doc.charterTraits.includes(trait)) {
      out.push(`<g data-trait="${trait}">`);
      markCross(x,cy);
      out.push('</g>');
    }
    label(name,nameX,cy-traitCaps.height/2+traitCaps.ascent,traitSize,labelWidth,ink,true);
    image(assets.icons[trait],iconX,cy-(iy+ih/2)*scale,420*scale,!color);
  });
  // This note sits below SCN_B and can use the full rail width.
  warning.forEach((text,i)=>{
    const y=noteBottomEdge-(warning.length-1-i)*noteStep;
    out.push(`<text x="${right-pad}" y="${y}" text-anchor="end" font-family="StudioBody" font-weight="700" font-size="${noteSize}" fill="${light}">${escapeXML(text)}</text>`);
  });
  function insertCaption(text:string,railY:number,width:number,onRight=false) {
    const available=width-left-inside-cut;
    const w=Math.min(available,measure(text,noteSize,false,700));
    label(text,onRight?right-pad-w:left,railY+dividerGap+noteInk.ascent,noteSize,w,light);
  }
  insertCaption('THE PURSUANT HEREBY CERTIFIES THE ACCURACY OF THE ENTITY RECORD AND SCOPE OF OPERATIONS',registryEnd,bandWidth);
  insertCaption('THE RESPONDENT SHALL SELF-DECLARE TWO OPERATIONAL TRAITS UNDER SECTION B OF THIS CHARTER',registryEnd,bandWidth,true);
  if (view === 'header') {
    // The manuscript shows only the registry and sections A/B, with a plain closing rail.
    rail(headerEnd);
    const height=headerEnd+margin;
    out[0]=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1480 ${height}" role="img" aria-label="Outer System Resource Salvage Charter, registry and traits" style="display:block;width:100%;height:auto;overflow:hidden">`;
    return out.join('')+'</svg>';
  }
  const licenseRail='RPA > CONDITIONAL LICENSE > TRANSFER PROHIBITED';
  rail(headerEnd,licenseRail,1480*.48);
  const upgradeTop=headerEnd+bandOffset;
  const subtitleTop=upgradeTop+spacing+caps.height+lineGap;
  const levelText='CUMULATIVE INVESTMENT (IN CREDITS)';
  const levelWidth=148;
  const nodeWidth=324, halfHeight=37+(lineGap-spacing);
  const upgradeWidth=(1480-nodeWidth)/2-2*inside;
  const levelSpace=upgradeWidth-margin-pad-line/2-inside-levelWidth;
  const levelSize=Math.min(registrySize,levelSpace*100/measure(levelText,100,true,p.titleWeight));
  const levelCaps=capitals(levelSize);
  const upgradeBottom=subtitleTop+noteInk.ascent+noteInk.descent+spacing;
  insertBand(upgradeTop,upgradeTop+caps.height+2*spacing,false,upgradeWidth);
  bandTitle('CHARTER UPGRADES',upgradeTop+spacing+caps.ascent);
  const requirement='THE PURSUANT MUST PAY IN ADVANCE FOR ALL CHARTER UPGRADES. NO REFUNDS SHALL BE ISSUED.';
  insertCaption(requirement,headerEnd,upgradeWidth);
  const levelX=right-pad-line/2-levelWidth;
  function levelLabel(text:string,y:number,size:number,fill:string) {
    const w=Math.min(levelSpace,measure(text,size,true,p.titleWeight));
    label(text,levelX-spacing-w,y,size,w,fill,true);
  }
  const levelTitleSize=insertSize*.86;
  const levelTitleCaps=capitals(levelTitleSize);
  const levelTop=headerEnd+dividerGap+line/2;
  const levelTitleY=levelTop+line+levelTitleCaps.ascent;
  const investmentTop=levelTop+line+levelTitleCaps.height+lineGap;
  const levelBottom=investmentTop+levelCaps.height+line;
  const cornerLength=2*spacing;
  levelLabel('CHARTER LEVEL',levelTitleY,levelTitleSize,ink);
  levelLabel(levelText,investmentTop+levelCaps.ascent,levelSize,light);
  cornerMarks(levelX,levelTop,levelWidth,levelBottom-levelTop,cornerLength);
  const purchased=new Set(doc.charterUpgrades);
  const total=spent(doc.charterUpgrades);
  if(total) label(String(total),levelX+levelWidth/2,(levelTop+levelBottom-capitals(sub).height)/2+capitals(sub).ascent,sub,levelWidth-2*inside,ink,true,true);
  sectionCode('SCN_C',upgradeBottom+inside,1);
  // Reallocate 1 mm to each section's lower gap and 1 mm above the first stakeholder.
  const extraGap=10;
  const graphTop=upgradeBottom+inside+halfHeight-3*extraGap;
  const validation=[
    'The Pursuant is encouraged to validate the Charter Upgrades configuration.',
    'The digital Charter application is not a substitute of the present document.',
  ];
  const validationX=levelX-spacing-Math.min(levelSpace,measure(levelText,levelSize,true,p.titleWeight));
  const validationRight=levelX+levelWidth-cornerLength;
  const validationY=levelBottom+pad;
  const validationWidth=validationRight-validationX;
  const validationHeight=2*halfHeight-lineGap-captionHeight;
  const validationHash=stripHash(company+'|charter upgrades',validationWidth);
  out.push(fingerprintBarcode(validationHash,validationX,validationY,validationWidth,validationHeight,light,barcodeScale));
  captionPair(validation,validationX,validationY+validationHeight+lineGap,validationWidth,'right');
  const tierGap=82, tierPitch=2*halfHeight+tierGap;
  const layout = upgrades.map(u=>({...u, cx: 740+(u.x-450)*1.52, cy: graphTop+u.tier*tierPitch}));
  // Space arrivals left-to-right, then route each source as a single tree.
  const portGap=bracket+line;
  const links=layout.flatMap(child=>{
    const parents=child.parents.map(id=>layout.find(u=>u.id===id)!).sort((a,b)=>a.cx-b.cx);
    return parents.map((parent,i)=>({
      parent,child,x:child.cx+(i-(parents.length-1)/2)*portGap,
    }));
  });
  const bevel=Math.min(cut,tierGap/5)*.75;
  function connector(d:string,active:boolean) {
    const stroke=active && !printing ? accent : color ? light : '#000000';
    out.push(`<path d="${d}" stroke="${stroke}" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  }
  for(const parent of layout) {
    const branches=links.filter(link=>link.parent===parent);
    if(!branches.length) continue;
    // Move the whole stem onto the same-column arrival to avoid a short dogleg.
    const stem=branches.find(link=>link.child.cx===parent.cx)?.x??parent.cx;
    const start=parent.cy+halfHeight, mid=start+tierGap/2;
    // One compound path per source keeps shared stems at a single stroke weight.
    const fork=branches.length>1;
    const parts=fork?[`M${stem} ${start}V${mid}`]:[];
    for(const {child,x} of branches) {
      const dx=Math.sign(x-stem)*bevel;
      const points:Point[]=[[stem,fork?mid:start]];
      if(dx) {
        if(!fork) points.push([stem,mid-bevel],[stem+dx,mid]);
        points.push([x-dx,mid],[x,mid+bevel]);
      }
      points.push([x,child.cy-halfHeight]);
      parts.push(roundedPolyline(points,Math.min(radius,bevel)));
    }
    out.push(`<g data-stem="${parent.id}" data-children="${branches.map(b=>b.child.id).join(' ')}">`);
    connector(parts.join(''),purchased.has(parent.id));
    out.push('</g>');
  }
  const copyWidth=nodeWidth-2*inside-bracket-spacing;
  const nameSize=Math.min(body,20);
  const detailSize=Math.min(body*.54,16);
  const tracking=.055;
  const detailHeight=measure.bodyInk?.('HEIO',detailSize,700)?.ascent??detailSize*.7;
  function benefitBox(cx:number,cy:number,active:boolean,name:string,description:string) {
    const x=cx-nodeWidth/2;
    const text=color ? (active ? style.palettes.print.text : ink) : '#000000';
    const fill=active ? (printing ? field : accent) : (color ? dark : '#ffffff');
    const border=color || (active && !printing) ? 'none' : '#000000';
    panel(x,cy-halfHeight,nodeWidth,2*halfHeight,fill,border,color?line:line/2);
    const checkScale=.8;
    const bracketX=x+nodeWidth-inside-bracket*checkScale;
    const heading=name.toUpperCase();
    const titleWidth=nodeWidth-2*inside;
    const size=Math.min(nameSize,titleWidth/(measure(heading,100,true,p.titleWeight)/100+heading.length*tracking));
    const titleY=cy-halfHeight+pad+spacing+capitals(size).ascent;
    const checkY=cy+halfHeight-pad-16;
    out.push(`<text x="${x+inside}" y="${titleY}" font-family="StudioHeading" font-weight="${p.titleWeight}" font-size="${size}" letter-spacing="${size*tracking}" fill="${text}">${escapeXML(heading)}</text>`);
    label(description,x+inside,checkY+detailHeight/2,detailSize,copyWidth,active?text:light);
    out.push(`<g transform="translate(${bracketX} ${checkY}) scale(${checkScale})">`);
    checkBrackets(0,0,text);
    if(active) markCross(0,0,text);
    out.push('</g>');
  }
  // Compact copy for the A5 sheet. The workbench retains the full descriptions.
  const shortDescriptions:Partial<Record<string,string>>={
    habitat:'Capital Ship crew and operations.',
    storage:'Onboard manufacturing and storage.',
    ordnance:'Offensive/defensive Torpedo Systems.',
    fire:'Heavy turrets, Systems, Platforms.',
  };
  for(const {id,name,description,cx,cy,tier,cost} of layout) {
    out.push(`<g data-upgrade="${id}">`);
    benefitBox(cx,cy,purchased.has(id),charterUpgradeTitle({id,name}),shortDescriptions[id]??description);
    out.push('</g>');
    if(tier && layout.find(u=>u.tier===tier)?.id===id) {
      label(`C.${tier} - ${cost} credits`,left,cy-halfHeight-inside,recordSize,205,light);
    }
  }
  const finalTierExtra=20+extraGap;
  const reputationTop=Math.max(...layout.map(u=>u.cy))+halfHeight+dividerGap+finalTierExtra;
  const railNote='RPA > CHARTER UPGRADES > CONDITIONAL AUTHORIZATION';
  const railNoteWidth=measure(railNote,mini,true,p.titleWeight);
  out.push(`<g transform="translate(${right} ${(headerEnd+reputationTop)/2}) rotate(90)">`);
  rect(-railNoteWidth/2-spacing,-line,railNoteWidth+2*spacing,2*line,bg);
  label(railNote,0,mini*.35,mini,railNoteWidth,light,true,true);
  out.push('</g>');
  rail(reputationTop,licenseRail,1480*.68);
  const reputationTitle='STAKEHOLDERS REPUTATION';
  const reputationWidth=left+measure(reputationTitle,insertSize,true,p.titleWeight)+inside+cut;
  const reputationBand=reputationTop+bandOffset;
  const reputationBottom=reputationBand+caps.height+2*spacing;
  insertBand(reputationBand,reputationBottom,true,reputationWidth);
  bandTitle(reputationTitle,reputationBand+spacing+caps.ascent,true);
  insertCaption('REPUTATION WITH EACH STAKEHOLDER IS UPDATED REGULARLY. RECORDS MAY VARY OVER TIME.',reputationTop,reputationWidth,true);
  const placeholder=[
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  ];
  badgeCaption(placeholder,corporateHash,left,reputationTop+dividerGap,1480-reputationWidth-left-inside,'left');
  sectionCode('SCN_D',reputationBottom,0);
  // Use the same four columns as the last upgrade tier.
  const lastTier=Math.max(...layout.map(u=>u.tier));
  const columns=layout.filter(u=>u.tier===lastTier).map(u=>u.cx).sort((a,b)=>a-b);
  const x=columns[0]-nodeWidth/2;
  const scoreHeight=upgradeBottom-upgradeTop;
  const stakeholderSize=Math.min(sub,25,...stakeholders.map(name=>nodeWidth*100/measure(name.toUpperCase(),100,true,p.titleWeight)));
  const nameCaps=capitals(stakeholderSize);
  const headerHeight=nameCaps.height+lineGap+scoreHeight;
  const scoreX=x+scoreHeight+spacing;
  const scoreWidth=(x+nodeWidth-inside-bracket-scoreX)*.8;
  const suffix='/ 10', suffixWidth=measure(suffix,sub,true,p.titleWeight);
  const rowHeight=Math.max(headerHeight,2*halfHeight), rowGap=2*inside+pad;
  const stakeholderTop=reputationBottom+inside+extraGap;
  stakeholders.forEach((name,i)=>{
    const cy=stakeholderTop+rowHeight/2+i*(rowHeight+rowGap);
    const namesTop=cy-headerHeight/2;
    const scoreTop=namesTop+nameCaps.height+lineGap;
    const {points,rewards}=doc.charterReputation[i];
    image(logos.stakeholders[i],x,scoreTop,scoreHeight,color);
    label(name.toUpperCase(),x,namesTop+nameCaps.ascent,stakeholderSize,nodeWidth,ink,true);
    cornerMarks(scoreX,scoreTop,scoreWidth,scoreHeight,2*spacing);
    const suffixX=scoreX+scoreWidth-inside-suffixWidth;
    const scoreY=scoreTop+(scoreHeight-capitals(sub).height)/2+capitals(sub).ascent;
    if(points) label(String(points),(scoreX+suffixX)/2,scoreY,sub,suffixX-scoreX-inside,ink,true,true);
    label(suffix,suffixX,scoreY,sub,suffixWidth,light,true);
    rewardSteps.forEach((step,j)=>{
      const active=points>=step;
      const cx=columns[j+1];
      if(j>0) connector(`M${columns[j]+nodeWidth/2} ${cy}H${cx-nodeWidth/2}`,points>=rewardSteps[j-1]);
      out.push(`<g data-reward="${i}-${step}" data-active="${active}">`);
      benefitBox(cx,cy,active,rewards[j].trim()||'UNDEFINED',`${step} REPUTATION`);
      out.push('</g>');
    });
  });
  const closingTop=stakeholderTop+stakeholders.length*rowHeight+(stakeholders.length-1)*rowGap+dividerGap+finalTierExtra;
  rail(closingTop,licenseRail,1480*.45);
  const dividerX=margin+.6*(right-margin)-inside;
  path(`M${dividerX} ${closingTop}V2100`);
  const resultsTitle='CUMULATIVE OPERATIONAL RESULTS';
  const resultsWidth=left+measure(resultsTitle,insertSize,true,p.titleWeight)+inside+cut;
  const resultsTop=closingTop+bandOffset;
  const resultsBottom=resultsTop+caps.height+2*spacing;
  insertBand(resultsTop,resultsBottom,false,resultsWidth);
  insertCaption('CUMULATIVE RESULTS CONFER NO BENEFITS. TRACKING IS SOLELY FOR THE PURSUANT’S SATISFACTION.',closingTop,resultsWidth);
  bandTitle(resultsTitle,resultsTop+spacing+caps.ascent);
  sectionCode('SCN_E',resultsBottom+inside,0);
  const counterLeft=margin+1.5*inside;
  const counterColumn=(dividerX-margin-3*inside)/charterTotals.length;
  const counterSize=Math.min(recordSize,...charterTotals.map(([,title])=>
    (counterColumn-2*inside)*100/measure(title.toUpperCase(),100,true,p.titleWeight)));
  const counterHeight=scoreHeight+inside;
  const filingY=bottom-dividerGap-captionHeight;
  const counterTop=(resultsBottom+filingY-counterHeight-capitals(counterSize).height-lineGap)/2;
  const counterY=counterTop+capitals(counterSize).height+lineGap;
  charterTotals.forEach(([key,title],i)=>{
    const center=counterLeft+counterColumn*(i+.5);
    label(title.toUpperCase(),center,counterTop+capitals(counterSize).ascent,counterSize,counterColumn-2*inside,ink,true,true);
    cornerMarks(center-scoreWidth/2,counterY,scoreWidth,counterHeight,2*spacing);
    label(doc.charterClosing[key],center,counterY+(counterHeight-capitals(sub).height)/2+capitals(sub).ascent,sub,scoreWidth-2*inside,ink,true,true);
  });
  const secondPairX=left+badges.width+badges.gap;
  out.push(badges.render(left,filingY+(captionHeight-badges.height)/2,fingerprint));
  badgeCaption([
    'THE RPA RETAINS A COPY OF ALL FILED RETURNS UNDER THE PURSUANT’S CORPORATE HASH.',
    'IN THE EVENT OF A DISCREPANCY, THE OUTER SYSTEM REGISTRY RECORD SHALL PREVAIL.',
  ],corporateHash,secondPairX,filingY,dividerX-secondPairX-inside,'left');
  // The issuing officer belongs to the form, independent of the player's record.
  const officeTop=closingTop+inside+lineGap;
  const officerSize=15;
  const officerCaps=capitals(officerSize);
  const restriction='FOR OFFICIAL USE ONLY';
  const stripInset=pad;
  const stripLength=bottom-closingTop-2*stripInset;
  const warningSize=Math.min(15,(stripLength-2*spacing)*.7*100/measure(restriction,100,false,700));
  const warningInk=measure.bodyInk?.('HEIO',warningSize,700)??{ascent:warningSize*.7,descent:0};
  const stripWidth=warningInk.ascent+warningInk.descent;
  const textSpace=measure(restriction,warningSize,false,700);
  const stripeLength=(stripLength-textSpace)/2-spacing/2;
  function officialUseStrip(x:number) {
    out.push(`<g data-office-strip="true" transform="translate(${x+stripWidth} ${closingTop+stripInset}) rotate(90)">`);
    // Three diagonal gaps leave both ends of the band square and solid.
    const pitch=stripeLength/4;
    const slant=Math.min(stripWidth*.55,pitch*.55);
    for(const start of [0,stripLength-stripeLength]) {
      for(let i=0;i<4;i++) {
        const a=start+i*pitch, b=a+pitch;
        const leftEdge=i?a+pitch/4:a;
        const rightEdge=i===3?b:b-pitch/4;
        const l=i?slant/2:0, r=i===3?0:slant/2;
        path(`M${leftEdge+l} 0H${rightEdge+r}L${rightEdge-r} ${stripWidth}H${leftEdge-l}Z`,'none',light);
      }
    }
    label(restriction,stripLength/2,warningInk.ascent,warningSize,textSpace,light,false,true);
    out.push('</g>');
  }
  officialUseStrip(dividerX+stripInset);
  officialUseStrip(right-stripInset-stripWidth);
  const signatureX=dividerX+stripInset+stripWidth+inside;
  const signatureWidth=right-dividerX-2*(stripInset+stripWidth+inside);
  label('> AUTHORIZING OFFICER’S SIGNATURE <',signatureX+signatureWidth/2,officeTop+recordBox.ascent,recordSize,signatureWidth,light,true,true);
  const sealSize=scoreHeight+pad;
  const signatureY=bottom-stripInset-sealSize-spacing;
  path(`M${signatureX} ${signatureY}h${signatureWidth}`,light,'none',line/2);
  const roleTop=signatureY+spacing;
  const officerWidth=signatureWidth-sealSize-spacing;
  label('RPA ASSISTANT TO THE REGIONAL MANAGER',signatureX,roleTop+officerCaps.ascent,officerSize,officerWidth,light,true);
  const officerName='Iain M Slartibartfast';
  const officerNameSize=officerSize*.92;
  const nameAscent=measure.bodyInk?.(officerName,officerNameSize,700)?.ascent??officerNameSize*.7;
  const officerBaseline=roleTop+officerCaps.height+spacing*.75+nameAscent;
  label(officerName,signatureX,officerBaseline,officerNameSize,officerWidth,light);
  // Use the scan's inverse luminance as ink coverage, preserving the pen texture.
  const signatureTop=officeTop+recordBox.height;
  const signatureBleed=inside+lineGap;
  const originalHeight=signatureY-signatureTop-line/2;
  const signatureHeight=originalHeight*1.2;
  const signatureImageY=signatureTop+signatureBleed-(signatureHeight-originalHeight)/2;
  const signatureFilter='rpa-signature-'+doc.mode;
  out.push(`<defs><filter id="${signatureFilter}" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.2126 -.7152 -.0722 1 0" result="coverage"/>
    <feFlood flood-color="${light}"/>
    <feComposite in2="coverage" operator="in"/>
  </filter></defs>
  <image href="${escapeXML(logos.signature)}" x="${signatureX}" y="${signatureImageY}" width="${signatureWidth}"
    height="${signatureHeight}" preserveAspectRatio="xMidYMax meet" filter="url(#${signatureFilter})"/>`);
  captionPair([
    'RPA > OFFICE OF THE REGIONAL MANAGER',
    'OUTER SYSTEM REGISTRY > THEMIS PERI-ATMOSPHERIC ZONE',
  ],signatureX,bottom-stripInset-captionHeight,officerWidth,'right');
  rpaLogo(signatureX+signatureWidth-sealSize,bottom-stripInset-sealSize,sealSize);
  rail(bottom,licenseRail);
  // Interrupt the lower rail so the officer's fingerprint bleeds to the trim edge.
  const officerHash=titleFingerprint(officerName);
  const nameWidth=measure(officerName,officerNameSize,false,700);
  const officerBarWidth=1.5*nameWidth;
  const officerScale=nameWidth/(officerHash.length*4+6);
  const officerBarTop=officerBaseline+spacing;
  rect(signatureX-spacing,bottom-line,officerBarWidth+2*spacing,2*line,bg);
  out.push(`<g data-officer-barcode="${officerHash}">`,
    fingerprintBarcode(officerHash,signatureX,officerBarTop,officerBarWidth,2100-officerBarTop,light,officerScale),'</g>');
  for(const y of [closingTop,bottom]) out.push(frameCross(dividerX,y,p.cross*unit,p.crossGap*unit,line,bg,light));
  return out.join('')+'</svg>';
}
