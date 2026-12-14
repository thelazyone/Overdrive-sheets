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
import { stakeholders, rewardSteps, charterUrl, entityFields, type DeckDocument } from '../model';
import qrcode from 'qrcode-generator';

import { spent } from '../../charter/model';
export type Insignia = { rpa: string; stakeholders: string[] };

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
export function renderCharter(doc: DeckDocument, assets: Assets, logos: Insignia, measure: Measure) {
  const style = doc.decks.character.style, p = style.parameters;
  const color = doc.mode === 'color';
  const { background: bg, text: ink, light, dark } = style.palettes[color ? 'color' : 'print'];
  const field = style.palettes.print.dark;
  const printing=doc.mode==='print';
  const accent = doc.mode === 'print' ? ink : style.palettes.color.accent;
  const unit = CARD_UNIT_MM * 10, line = style.console.line * 10;
  const cut = style.console.diagonalCut * 10, radius = style.console.cornerRadius * 10;
  const title = Math.min(52,p.titleSize * unit);
  const sub = Math.min(31,p.subtitleSize * unit);
  const body = Math.min(34,p.bodySize * unit);
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="148mm" height="210mm" viewBox="0 0 1480 2100" role="img" aria-label="RPA salvage charter">'];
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
  const dividerExtra=10; // 1 mm on each side of the internal rails
  const dividerGap=pad+dividerExtra;
  const fieldBottom=224;
  const row=fieldBottom+pad;
  const logoLeft=right-(row-margin);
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
  const left=margin+pad, top=margin+pad;
  const heading='OUTER SYSTEM RESOURCE SALVAGE CHARTER';
  const available=logoLeft-pad-left;
  const gap=spacing;
  const headingSize=Math.min(title,(available-gap)/(measure(heading,100,true,p.titleWeight)/100+.78));
  const bounds=capitals(headingSize);
  const square=bounds.height;
  rect(left,top,square,square,ink);
  const arrowSize=square*.82;
  const arrow=measure.ink?.('>',arrowSize,p.titleWeight);
  label('>',left+square/2,top+square*.4+((arrow?.ascent??arrowSize*.7)-(arrow?.descent??0))/2,arrowSize,square*.8,bg,true,true);
  label('ID NO#',left+square/2,top+square*.93,mini,square*.85,bg,false,true);
  label(heading,left+square+gap,top+bounds.ascent,headingSize,available-square-gap,accent,true);

  const badges=numberBadgePair(unit,radius,{background:bg,light},'horizontal');
  const badgeY=fieldBottom-badges.height-badges.stroke/2;
  const smallText=10;
  const noteBox=capitals(smallText), leading=smallText*1.2;
  const noteTop=Math.min(badgeY+(badges.height-noteBox.height-leading)/2,fieldBottom-leading-noteBox.height);
  const noteBottom=noteTop+leading+noteBox.height;

  const destination=charterUrl(doc.charterUrl);
  const registryTop=top+square+spacing;
  const qrY=registryTop+line/2, side=noteBottom-line/2-qrY, qrX=logoLeft-pad-line/2-side;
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
  const barY=registryTop+registryBox.height+spacing;
  const barHeight=Math.min(30,p.subtitleSize*unit);
  const digits=capitals(100,700,'0123456789');
  const hashSize=100*barHeight/digits.height;
  const hashBaseline=barY+digits.ascent*hashSize/100;
  const barX=left+measure(hashText,hashSize,true,700)+spacing;
  out.push(`<text data-short-hash="true" x="${left}" y="${hashBaseline}" fill="${light}" font-family="StudioHeading" font-weight="700" font-size="${hashSize}">${hashText}</text>`);
  // Expand the name itself to cover the complete strip at the card renderer's module pitch.
  const barWidth=left+width-barX;
  function stripHash(seed:string,stripWidth:number) {
    return bytesToHex(shake256(seed.normalize('NFC'),{dkLen:Math.ceil(stripWidth/(2*unit*8))}));
  }
  const barHash=stripHash(company,barWidth);
  out.push(`<g data-title-barcode="${barHash}">`,
    fingerprintBarcode(barHash,barX,barY,barWidth,barHeight,light,unit),'</g>');

  const issuerTop=barY+barHeight+spacing;
  const issuer='ISSUED PURSUANT:';
  const issuerWidth=measure(issuer,registrySize,true,p.titleWeight);
  label(issuer,left,issuerTop+registryBox.ascent,registrySize,width,light,true);
  const fieldTop=issuerTop+registryBox.height+spacing;
  const fieldWidth=width*.64;
  const fieldRight=left+fieldWidth;
  const riseStart=left+issuerWidth+spacing;
  const riseEnd=riseStart+(fieldTop-issuerTop)/Math.tan(Math.PI/3);
  path(roundedContour([[left,fieldTop],[riseStart,fieldTop],[riseEnd,issuerTop],
    [fieldRight,issuerTop],[fieldRight,fieldBottom],[left,fieldBottom]],radius),'none',field);
  label(company,left+pad,(fieldTop+fieldBottom)/2+body*.34,body,fieldWidth-2*pad,'#161616');
  const termsX=fieldRight+spacing, termsWidth=left+width-termsX;
  const terms=[['LICENSE TYPE','LIMITED [A3]'],['AUTHORIZATION LEVEL','CONDITIONAL'],['TRANSFERABILITY','PROHIBITED']];
  const termSize=Math.min(registrySize,...terms.flatMap(([key,value])=>[
    termsWidth*.56*100/measure(key+':',100,true,p.titleWeight),
    termsWidth*.4*100/measure(value,100,true,p.titleWeight),
  ]));
  const termBox=capitals(termSize);
  const valueX=termsX+termsWidth-Math.max(...terms.map(([,value])=>measure(value,termSize,true,p.titleWeight)));
  terms.forEach(([key,value],i)=>{
    const y=issuerTop+termBox.ascent+i*(termBox.height+spacing);
    out.push(`<text x="${valueX-spacing}" y="${y}" text-anchor="end" font-family="StudioHeading" font-weight="${p.titleWeight}" font-size="${termSize}" fill="${light}">${escapeXML(key)}:</text>`);
    label(value,valueX,y,termSize,termsWidth,light,true);
  });
  // Book inserts interrupt the side rails with a gap around each band.
  const inside=2*pad;
  const headings=['ENTERPRISE ENTITY RECORD','OPERATIONAL SPECIALIZATIONS'];
  const headingUnits=Math.max(...headings.map(text=>measure(text,100,true,p.titleWeight)/100));
  const insertSize=Math.min(sub,(660-left-cut-inside)/headingUnits);
  const caps=capitals(insertSize);
  const registryEnd=fieldBottom+dividerGap;
  rail(registryEnd,'RPA > ENTERPRISE REGISTRY > TRAIT DECLARATION',740);
  const bandTop=registryEnd+dividerGap, bandBottom=bandTop+caps.height+2*spacing;
  const bandWidth=left+headingUnits*insertSize+inside+cut;
  const split=740+inside+cut+inside;
  function insertBand(topY:number,bottomY:number,fromRight:boolean,width=bandWidth) {
    const edge=fromRight ? 1480-width : width;
    const outside=fromRight ? 1480 : 0, railX=fromRight ? right : margin;
    const bevel=fromRight ? -cut : cut;
    rect(railX-line,topY-spacing,2*line,bottomY-topY+2*spacing,bg);
    path(roundedContour([[outside,topY],[edge-bevel,topY],
      [edge,topY+cut],[edge,bottomY-cut],[edge-bevel,bottomY],
      [outside,bottomY]],radius,{w:1480,h:2100,b:0}),'none',color?dark:field);
    return fromRight ? edge+inside+cut : margin;
  }
  // Match the visible edge of the capitals to the rail, excluding font side bearings.
  function bandTitle(text:string,y:number,onRight=false,size=insertSize,fill=ink) {
    const metrics=measure.ink?.(text,size,p.titleWeight);
    const width=metrics?.width??measure(text,size,true,p.titleWeight);
    const x=(onRight ? right-width : margin)+(metrics?.left??0);
    label(text,x,y,size,bandWidth,fill,true);
  }
  headings.forEach((text,i)=>{
    insertBand(bandTop,bandBottom,i===1);
    bandTitle(text,bandTop+spacing+caps.ascent,i===1);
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
  const noteStep=noteSize*1.16;
  const noteInk=measure.bodyInk?.('HEIO',noteSize,700)??{ascent:noteSize*.7,descent:0};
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
  const linePitch=recordBox.height+pad;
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
  const optionHeight=(recordHeight+2*logoInset-32-line)/2;
  const designationWidth=firstColumn-split-inside;
  const designationSize=Math.min(16,designationWidth*100/measure('DESIGNATIONS*',100,true,p.titleWeight));
  ['TWO (2) TRAIT','DESIGNATIONS*','under limited [A3]','license tier'].forEach((text,i)=>{
    const heading=i<2;
    const size=heading?designationSize:15;
    const textWidth=Math.min(designationWidth,measure(text,size,heading,heading?p.titleWeight:700));
    label(text,firstColumn-inside-textWidth,contentTop+13+17*i,size,textWidth,light,heading);
  });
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
  warning.forEach((text,i)=>{
    const y=noteBottomEdge-(warning.length-1-i)*noteStep;
    out.push(`<text x="${noteRightEdge}" y="${y}" text-anchor="end" font-family="StudioBody" font-weight="700" font-size="${noteSize}" fill="${light}">${escapeXML(text)}</text>`);
  });
  const authority='ISSUED UNDER AUTHORITY OF';
  const captionSize=Math.min(registrySize*.8,(right-logoLeft-2*pad)*100/measure(authority,100,true,p.titleWeight));
  const caption=capitals(captionSize);
  label(authority,logoLeft+pad,top+caption.ascent,captionSize,right-logoLeft-2*pad,light,true);
  const logoTop=top+caption.height+spacing;
  const logoSize=fieldBottom-logoTop;
  image(logos.rpa,(logoLeft+right-logoSize)/2,logoTop,logoSize,false,color?'invert(1) brightness(.33)':'invert(.33)');
  const licenseRail='RPA > CONDITIONAL LICENSE > TRANSFER PROHIBITED';
  rail(headerEnd,licenseRail,1480*.48);
  const upgradeTop=headerEnd+dividerGap;
  const subtitleTop=upgradeTop+spacing+caps.height+spacing;
  const levelText='CUMULATIVE INVESTMENT (IN CREDITS)';
  const levelWidth=148;
  const nodeWidth=324, halfHeight=37;
  const upgradeWidth=(1480-nodeWidth)/2-2*inside;
  const levelSpace=upgradeWidth-margin-pad-line/2-inside-levelWidth;
  const levelSize=Math.min(registrySize,levelSpace*100/measure(levelText,100,true,p.titleWeight));
  const levelCaps=capitals(levelSize);
  const upgradeBottom=subtitleTop+noteInk.ascent+noteInk.descent+spacing;
  function insertCaption(text:string,railY:number,width:number,onRight=false) {
    const available=width-left-inside-cut;
    const w=Math.min(available,measure(text,noteSize,false,700));
    label(text,onRight?right-pad-w:left,railY+pad+noteInk.ascent,noteSize,w,light);
  }
  insertBand(upgradeTop,upgradeTop+caps.height+2*spacing,false,upgradeWidth);
  bandTitle('CHARTER UPGRADES',upgradeTop+spacing+caps.ascent);
  const requirement='CHARTER UPGRADES REQUIRE PAYMENT OF THE LISTED COST AND A CONNECTION TO AT LEAST ONE PREVIOUSLY UNLOCKED BENEFIT';
  insertCaption(requirement,headerEnd,upgradeWidth);
  const levelX=right-pad-line/2-levelWidth;
  function levelLabel(text:string,y:number,size:number,fill:string) {
    const w=Math.min(levelSpace,measure(text,size,true,p.titleWeight));
    label(text,levelX-spacing-w,y,size,w,fill,true);
  }
  const levelTitleSize=insertSize*.86;
  const levelTitleCaps=capitals(levelTitleSize);
  const levelTitleY=subtitleTop-spacing-levelTitleCaps.height+levelTitleCaps.ascent;
  levelLabel('CHARTER LEVEL',levelTitleY,levelTitleSize,ink);
  levelLabel(levelText,subtitleTop+levelCaps.ascent,levelSize,light);
  cornerMarks(levelX,upgradeTop+line/2,levelWidth,upgradeBottom-upgradeTop-line,2*spacing);
  const purchased=new Set(doc.charterUpgrades);
  const total=spent(doc.charterUpgrades);
  if(total) label(String(total),levelX+levelWidth/2,levelTitleY+levelCaps.height,sub,levelWidth-2*inside,ink,true,true);
  sectionCode('SCN_C',upgradeBottom+inside,1);
  const graphTop=upgradeBottom+inside+halfHeight;
  const validation=[
    'The Pursuant is encouraged to validate the Charter Upgrades configuration.',
    'The digital Charter application is not a substitute of the present document.',
  ];
  const validationX=740+nodeWidth/2+2*inside;
  const validationRight=noteRightEdge-2*inside;
  const validationWidth=validationRight-validationX;
  const validationHeight=2*halfHeight-spacing-noteInk.ascent-noteStep-noteInk.descent;
  const validationHash=stripHash(company+'|charter upgrades',validationWidth);
  out.push(fingerprintBarcode(validationHash,validationX,upgradeBottom+pad,validationWidth,validationHeight,light,unit));
  captionPair(validation,validationX,graphTop+halfHeight-pad-captionHeight,validationWidth,'right');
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
    const stroke=printing?'#000000':active?accent:light;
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
  const nameSize=Math.min(body,18);
  const detailSize=Math.min(body*.48,14);
  const nameHeight=capitals(nameSize).height;
  const detailHeight=measure.bodyInk?.('HEIO',detailSize,700)?.ascent??detailSize*.7;
  const detailPitch=detailHeight+spacing;
  function benefitBox(cx:number,cy:number,active:boolean) {
    const x=cx-nodeWidth/2;
    const text=printing?'#000000':active?style.palettes.print.text:ink;
    const fill=printing?(active?field:'#ffffff'):active?accent:color?dark:bg;
    panel(x,cy-halfHeight,nodeWidth,2*halfHeight,fill,printing?'#000000':color?'none':light,printing?line/2:line);
    const bracketX=x+nodeWidth-inside-bracket;
    checkBrackets(bracketX,cy,text);
    if(active) markCross(bracketX,cy,text);
    return {text,detail:printing||active?text:light};
  }
  for(const {id,name,description,cx,cy,tier,cost} of layout) {
    const x=cx-nodeWidth/2;
    const lines:string[]=[];
    for(const word of description.split(' ')) {
      const last=lines.length-1;
      if(last<0 || measure(lines[last]+' '+word,detailSize,false,700)>copyWidth) lines.push(word);
      else lines[last]+=' '+word;
    }
    const heading=name.toUpperCase();
    const fittedSize=Math.min(nameSize,copyWidth*100/measure(heading,100,true,p.titleWeight));
    const baseline=cy+(capitals(fittedSize).height-lines.length*detailPitch)/2;
    out.push(`<g data-upgrade="${id}">`);
    const {text,detail}=benefitBox(cx,cy,purchased.has(id));
    label(heading,x+inside,baseline,fittedSize,copyWidth,text,true);
    lines.forEach((value,i)=>label(value,x+inside,baseline+(i+1)*detailPitch,detailSize,copyWidth,detail));
    out.push('</g>');
    if(tier && layout.find(u=>u.tier===tier)?.id===id) {
      label(`C.${tier} - ${cost} credits`,left,cy-halfHeight-inside,recordSize,205,light);
    }
  }
  const reputationTop=Math.max(...layout.map(u=>u.cy))+halfHeight+inside+dividerExtra;
  rail(reputationTop,licenseRail,1480*.68);
  const reputationTitle='STAKEHOLDERS REPUTATION';
  const reputationWidth=left+measure(reputationTitle,insertSize,true,p.titleWeight)+inside+cut;
  const reputationBand=reputationTop+dividerGap;
  const reputationBottom=reputationBand+caps.height+2*spacing;
  insertBand(reputationBand,reputationBottom,true,reputationWidth);
  bandTitle(reputationTitle,reputationBand+spacing+caps.ascent,true);
  insertCaption('REPUTATION IS TRACKED SEPARATELY FOR EACH STAKEHOLDER AND UNLOCKS ACCESS TO NEW PERMITS',reputationTop,reputationWidth,true);
  const placeholder=[
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  ];
  badgeCaption(placeholder,corporateHash,left,reputationTop+pad,1480-reputationWidth-left-inside,'left');
  sectionCode('SCN_D',reputationBottom+inside,0);
  // Use the same four columns as the last upgrade tier.
  const lastTier=Math.max(...layout.map(u=>u.tier));
  const columns=layout.filter(u=>u.tier===lastTier).map(u=>u.cx).sort((a,b)=>a-b);
  const x=columns[0]-nodeWidth/2;
  const scoreHeight=upgradeBottom-upgradeTop;
  const stakeholderSize=Math.min(sub,25,...stakeholders.map(name=>nodeWidth*100/measure(name.toUpperCase(),100,true,p.titleWeight)));
  const nameCaps=capitals(stakeholderSize);
  const headerHeight=nameCaps.height+spacing+scoreHeight;
  const scoreX=x+scoreHeight+spacing;
  const scoreWidth=x+nodeWidth-inside-bracket-scoreX;
  const suffix='/ 10', suffixWidth=measure(suffix,sub,true,p.titleWeight);
  const rowHeight=Math.max(headerHeight,2*halfHeight), rowGap=2*inside+pad;
  stakeholders.forEach((name,i)=>{
    const cy=reputationBottom+inside+rowHeight/2+i*(rowHeight+rowGap);
    const namesTop=cy-headerHeight/2;
    const scoreTop=namesTop+nameCaps.height+spacing;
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
      const {text,detail}=benefitBox(cx,cy,active);
      const tx=cx-nodeWidth/2+inside, baseline=cy+(nameHeight-detailPitch)/2;
      label(rewards[j].trim().toUpperCase()||'UNDEFINED',tx,baseline,nameSize,copyWidth,text,true);
      label(`${step} REPUTATION`,tx,baseline+detailPitch,detailSize,copyWidth,detail);
      out.push('</g>');
    });
  });
  rail(bottom,'FULL SPECTRUM OVERDRIVE   //   PURSUANT COPY    +    01 / 01');
  return out.join('')+'</svg>';
}
