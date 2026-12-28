import {loadAssets,type Assets} from '../../src/studio/assets';
import {createMeasure} from '../../src/studio/measure';
import {prepareArtwork} from '../../src/studio/image-geometry';
import {renderCard} from '../../src/studio/render';
import {dimensions, showsArtwork} from '../../src/studio/model';
import {documentSchema,cardDesign,type DeckDocument,type DeckType,type Card} from '../../src/decks/model';
import {renderAlertTracker} from '../../src/decks/alert-tracker';
import {sheetDesign} from '../../src/core/render/styledSheet';
import {renderConsole} from '../../src/studio/console-render';
import {parseShipDocument,resolveRef} from '../../src/core/schema';
import {applyClassCargo,PRESETS} from '../../src/presets';
import {applyAlphaProfiles} from './profiles';
import {fleets,type Hull} from './fleets';
import {traits} from '../../src/traits';
import cargoSheet from '../../../cargo.png?inline';
import {cargoBounds} from '../../src/studio/cargo-bounds';

type Token = {w:number,h:number,stems:number[][],color:string,print:string};
type Input = {tokens:Record<string,Token>,images:Record<string,string>,deck:unknown,overrides:Record<string,unknown>};
let input:Input, doc:DeckDocument, assets:Assets, measure:ReturnType<typeof createMeasure>;
let pack:string, mono:boolean, ink:string, paper:string, accent:string, notes:string[], serial:number;
const css = `@page{size:210mm 297mm;margin:0}*{margin:0;padding:0;print-color-adjust:exact}
section{width:210mm;height:297mm;overflow:hidden;position:relative;break-after:page}
section:last-child{break-after:auto}section>svg{display:block;position:absolute;top:0;left:0}
.land{transform-origin:0 0;transform:translateX(210mm) rotate(90deg)}`;
export async function init(data:Input){
  input=data;
  doc=documentSchema.parse(data.deck);
  applyAlphaProfiles(doc);
  assets={...await loadAssets(),css:''};
  measure=createMeasure();
  await Promise.all(Object.values(data.images).map(prepareArtwork));
  const style=document.createElement('style'); style.textContent=css;document.head.append(style);
}
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function text(x:number,y:number,value:string,size=2.2,fill='#111',align='start',body=false){
  return `<text x="${x}" y="${y}" fill="${fill}" text-anchor="${align}" font-family="${body?'StudioBody':'StudioHeading'}" font-weight="800" font-size="${size}">${escape(value)}</text>`;
}
const rect=(x:number,y:number,w:number,h:number,c:string,stroke='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${stroke}" stroke-width=".15"/>`;
const group=(x:number,y:number,inside:string,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle})">${inside}</g>`;
const nested=(svg:string)=>svg.replace(/(width|height)="([\d.]+)mm"/g,'$1="$2"');

export async function profileReview(charactersOnly=false){
  doc.mode='color';
  const profiles:string[]=[];
  const names=charactersOnly?Object.values(fleets).flatMap(f=>f.characters):
    ['Boarding Corvette','Service Tugboat','Gun Platform','Shield Platform','Patrol Craft','Gunner'];
  for(const name of names){
    const kind=charactersOnly||name==='Gunner'?'character':name==='Patrol Craft'?'objective':'vessel';
    const deck=doc.decks[kind];
    const c=deck.cards.find(c=>c.content.title.toUpperCase()===name.toUpperCase())!;
    const art=input.images[c.id];
    const design=cardDesign(kind,deck.style,c,art||'');
    design.mode='color';
    const i=profiles.length;
    const result=renderCard(design,assets,measure,'review'+i,false,!art);
    profiles.push(group(3+i%2*91,3+Math.floor(i/2)*66,nested(result.svg)));
  }
  const height=Math.ceil(profiles.length/2)*66+3;
  document.body.innerHTML=`<svg width="1480" height="${height*8}" viewBox="0 0 185 ${height}" style="display:block;background:#393d40">${profiles.join('')}</svg>`;
  await document.fonts.ready;
  await Promise.all([...document.querySelectorAll('image')].map(el=>{const img=new Image();img.src=el.href.baseVal;return img.decode().catch(()=>{});}));
  return height*8;
}
function page(i:number,content:string,land=true){
  const [w,h]=land?[297,210]:[210,297];
  const fleet=fleets[pack];
  const title=fleet?pack.toUpperCase()+' FLEET':pack==='Missions'?'COMMON TOKENS AND TERRAIN':'OVERDRIVE CARDS';
  const edge=fleet?14:pack==='Missions'&&land?26:14;
  const caption=text(edge,0,title+' (SHEET '+i+' OF '+(fleet?4:3)+')',2.15)
    +text(291-edge,0,'OVERDRIVE 0.8.3_ALPHA',1.95,'#444','end');
  // Keep the caption in the side gutter on 8-up sheets, outside the bleed.
  const header=land?group(0,fleet?13:18,caption):group(11.5,291,caption,-90);
  return `<section><svg class="${land?'land':''}" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">${header}${content}</svg></section>`;
}
const bleed=2;
function marks(w:number,h:number){
  let d='';
  const gap=.35,length=bleed-gap-.2;
  for(const x of [0,w])for(const y of [0,h]){
    const a=x?-1:1,b=y?-1:1;
    d+='M'+(x-gap*a)+' '+y+'h'+(-length*a)+'M'+x+' '+(y-gap*b)+'v'+(-length*b);
  }
  return `<path d="${d}" stroke="#111" stroke-width=".32"/><path d="${d}" stroke="white" stroke-width=".14"/>`;
}
function trimmed(svg:string,w:number,h:number){
  const id='trim'+serial++;
  const content=nested(svg).replace('<svg ',`<svg x="-5" y="-5" `);
  return `<clipPath id="${id}">${rect(-bleed,-bleed,w+2*bleed,h+2*bleed,'white')}</clipPath><g clip-path="url(#${id})">${content}</g>`+marks(w,h);
}
function cross(x:number,y:number,r=3.15){
  const d=`M${-r} ${-r}L${r} ${r}M${-r} ${r}L${r} ${-r}`;
  // Matching round caps keep the 0.30 mm white border around all four tips.
  return group(x,y,`<g stroke-linecap="round"><path d="${d}" stroke="white" stroke-width="1.25"/><path d="${d}" stroke="${mono?'black':'#d52909'}" stroke-width=".65"/></g>`);
}
function piece(key:string,label:string,x:number,y:number,w:number,h:number,rotate=false){
  const token=input.tokens[key],a=token.w,b=token.h;
  if((rotate?b:a)>w+.05||(rotate?a:b)>h+.05)throw Error('Token too large: '+key);
  let p=`<image href="${mono?token.print:token.color}" width="${a}" height="${b}"/>`;
  for(const [sx,sy] of token.stems)p+=cross(sx,sy,fleets[pack]?.ships.some(s=>s[0]===key)?3.15:1.75);
  p+=rect(0,0,a,b,'none',mono?'#777':'#111');
  const capital=fleets[pack]?.ships.some(s=>s[0]===key);
  const width=rotate?b:a,height=rotate?a:b;
  if(rotate)p=group(b,0,p,90);
  if(capital)p+=group(3.2,1.55,text(0,0,pack.toUpperCase()+' FLEET',1.87,ink,'end'),-90);
  const terrain=pack==='Missions';
  const labelX=capital?width-1.45:terrain?2:key==='b2'?width-10.15:1.35;
  p+=group(labelX,height-(terrain?2:capital?1.65:1.4),text(0,0,label.toUpperCase(),1.87,ink),-90);
  return group(x+(w-width)/2,y+(h-height)/2,p);
}
function panel(title:string,lines:string[],w=88,h=63){
  return rect(0,0,w,h,paper,'#888')+rect(0,0,w,10,mono?'#eee':'#34383a')
    +text(3,6.6,title.toUpperCase(),3,accent)+lines.map((l,i)=>text(3,15+i*5.5,l,3.25,ink,'start',true)).join('');
}
function card(kind:DeckType,name:string,item?:Card){
  const deck=doc.decks[kind];
  const c=item??deck.cards.find(c=>c.content.title.toLowerCase()===name.toLowerCase());
  if(!c){
    notes.push(name+' has no matching '+kind+' card. Write-in included.');
    return panel(name,[kind.toUpperCase()+'    /    PROFILE PENDING','','_______________________________','','_______________________________','','_______________________________']);
  }
  const art=c.artwork.kind==='bundled'?assets.defaultOverdriveArtwork:input.images[c.id];
  if(c.artwork.kind==='file'&&!art) notes.push('Missing artwork for '+name);
  if(!art)notes.push(c.content.title+' / artwork pending');
  const d=cardDesign(kind,deck.style,c,showsArtwork(kind,doc.mode)?art||'':'');
  if(kind==='overdrive' && ['EMERGENCY FIX','ENERGY SURGE'].includes(c.content.title.toUpperCase()))
    d.parameters={...d.parameters,titleSpacing:0};
  d.mode=doc.mode;
  const {width:w,height:h}=dimensions(d);
  if(Math.max(w,h)!==88||Math.min(w,h)!==63) throw Error('Expected poker format for '+name);
  const result=renderCard(d,assets,measure,'card'+serial++,true,!art);
  if(kind==='overdrive' && result.warnings.some(w=>w.includes('Body text exceeds')))throw Error(name+' / '+result.warnings.join(', '));
  notes.push(...result.warnings.map(s=>name+' / '+s));
  const svg=trimmed(result.svg,w,h);
  return w<h?group(88,0,svg,90):svg;
}
function cards(i:number,items:string[]){
  if(items.length>8)throw Error('Card sheet overflow');
  const dx=88+2*bleed,dy=63+2*bleed;
  return page(i,items.map((s,k)=>group(105-dx+bleed+dx*(k%2),145.5-2*dy+bleed+dy*Math.floor(k/2),s)).join(''),false);
}
function fittedHull([key,name,id,choices]:Hull, saved?:unknown){
  const s=parseShipDocument(saved??PRESETS.find(p=>p.id===id)!.data);
  s.name=name;
  if(!saved)s.presetId=id;
  else applyClassCargo(s,s.presetId || id);
  let index=0, crew=Number(s.quarters.rules?.match(/Crew:\s*(\d+)/i)?.[1]||0);
  const systems:string[]=[];
  for(const ref of [...s.sections.left,...s.sections.core,...s.sections.right]){
    if(ref.kind==='slot'&&!saved&&choices){
      const choice=choices[index++];
      ref.selectedIndex=ref.options.findIndex(o=>o.name===choice);
      if(ref.selectedIndex<0)throw Error(name+' / invalid fitting '+choice);
    }
    if(ref.kind==='slot'&&!saved&&!choices)ref.selectedIndex??=0;
    const system=resolveRef(ref);
    if(!system)throw Error('Missing system for '+name);
    systems.push(system.name);
    crew+=Number(system.rules?.match(/Holds\s+(\d+)\s+Crew/i)?.[1]||0);
  }
  return {s,crew,energy:s.reactor.circles,systems};
}
export async function shipReview(mode:'color'|'print',wide=false){
  doc.mode=mode;
  serial=0;
  notes=[];
  const rows=Object.entries(fleets).map(([name,fleet],i)=>{
    const accent=mode==='color'?'#ffbf00':'#222';
    const label=text(6,7.5,'FLEET '+name.toUpperCase(),4,accent);
    const traits=text(wide?216:431,7.5,fleet.traits.join('  /  ').toUpperCase(),3.2,mode==='color'?'#eee':'#444','end');
    if(wide)return group(i*215,3,label+traits+fleet.ships.map((h,j)=>group(6,11+j*153,ship(h,true).svg)).join(''));
    return group(0,3+i*163,label+traits+fleet.ships.map((h,j)=>group(6+j*215,11,ship(h,true).svg)).join(''));
  });
  const width=wide?10*(7+rows.length*215):4370,height=wide?3210:10*(6+rows.length*163);
  document.body.innerHTML='<svg width="'+width+'" height="'+height+'" viewBox="0 0 '+width/10+' '+height/10+'" style="display:block;background:'+(mode==='color'?'#222629':'#dedede')+'">'+rows.join('')+'</svg>';
  await document.fonts.ready;
  await Promise.all([...document.querySelectorAll('image')].map(el=>{const img=new Image();img.src=el.href.baseVal;return img.decode();}));
  return {width,height,notes};
}
function ship(hull:Hull,review=false){
  const [key,name,id]=hull;
  const {s,crew,energy,systems}=fittedHull(hull,input.overrides[key]);
  const design=sheetDesign(doc.mode,id);
  if(key==='glass')design.console.featureSize=2.8;
  if(key==='things')design.console.featureSize=2.55;
  const result=renderConsole(design,assets,measure,'console'+serial++,!review,false,{ship:s,fitting:'custom'});
  notes.push(name+' / '+id+' proof / '+crew+' Crew, '+energy+' Energy / '+systems.join(', '));
  if(result.warnings.some(w=>w.includes('pending')))notes.push(name+' has pending stats. Counter supply includes reserves.');
  notes.push(...result.warnings.map(w=>name+' / '+w));
  return {svg:review?nested(result.svg):trimmed(result.svg,210,148),crew,energy};
}
function counters(crew:number,energy:number){
  // One shared grid. Any spares occupy the last row beneath Damage.
  const c=Math.ceil((crew+energy+12+24)/3),w=c*8,h=3*8;
  const damage=Array(24).fill('damage');
  const kinds=['crew','energy','tracker'].flatMap(kind=>[
    ...Array(12).fill(kind),...damage.splice(0,c-12)
  ]);
  kinds.push(...Array(crew-12).fill('crew'),...Array(energy-12).fill('energy'));
  if(w>272||damage.length||kinds.length!==crew+energy+36)throw Error('Incorrect counter grid');
  const p=cutGrid([c,c,kinds.length-2*c]);
  const icons:Record<string,string>={
    crew:rect(-2.45,-2.45,4.9,4.9,mono?'#111':'#83be40'),
    energy:`<circle r="2.85" fill="${mono?'#111':'#ffb300'}"/>`,
    damage:`<path d="M-2.25 -2.25L2.25 2.25M-2.25 2.25L2.25 -2.25" stroke="${mono?'#111':'#ff553b'}" stroke-width="1.65"/>`,
    tracker:`<path d="M0 -3 2.6 -1.5V1.5L0 3 -2.6 1.5V-1.5Z" fill="${mono?'#111':'#b88af7'}"/>`
  };
  return p+kinds.map((kind,i)=>group(4+8*(i%c),4+8*Math.floor(i/c),icons[kind])).join('');
}
function cutGrid(rows:number[]){
  const w=Math.max(...rows)*8,h=rows.length*8;
  let p=rect(-2,-2,w+4,h+4,paper),lines='',cuts='';
  for(let x=0;x<=w;x+=8){
    lines+='M'+x+' 0v'+(8*rows.filter(n=>8*n>=x).length);
    cuts+='M'+x+' -1.85v1.45M'+x+' '+(h+.4)+'v1.45';
  }
  for(let y=0;y<=h;y+=8){
    lines+='M0 '+y+'h'+8*rows[Math.max(0,y/8-1)];
    cuts+='M-1.85 '+y+'h1.45M'+(w+.4)+' '+y+'h1.45';
  }
  p+=`<path d="${lines}" stroke="${mono?'#aaa':'#505254'}" stroke-width=".13"/><path d="${cuts}" stroke="${ink}" stroke-width=".18"/>`;
  return p;
}
async function sharedCounters(){
  const sheet=new Image();
  sheet.src=cargoSheet;
  await sheet.decode();
  let grid=cutGrid([10,10,10,10,10,8,8]);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=120;
  const ctx=canvas.getContext('2d')!;
  const icons=new Map<string,string>();
  for(const [name,[x,y,w,h]] of Object.entries(cargoBounds)){
    const scale=120/Math.max(w,h);
    ctx.globalCompositeOperation='source-over';
    ctx.clearRect(0,0,120,120);
    ctx.drawImage(sheet,x,y,w,h,60-w*scale/2,60-h*scale/2,w*scale,h*scale);
    ctx.globalCompositeOperation='source-in';
    ctx.fillStyle=mono?'#404040':'#d0d0d0';
    ctx.fillRect(0,0,120,120);
    icons.set(name,`<image href="${canvas.toDataURL()}" width="5.9" height="5.9" x="-2.95" y="-2.95"/>`);
  }
  ['Organic','Quartet','Chips','Ore','Ore'].forEach((name,row)=>{
    for(let i=0;i<10;i++)grid+=group(4+i*8,4+row*8,icons.get(name)!);
  });
  // Radar sweep and player letter remain distinct without colour.
  for(let player=0;player<2;player++){
    const color=mono?'#222':player?'#70caff':'#ff8072';
    const dial=`<circle r="3" fill="none" stroke="${color}" stroke-width=".38"/>
      <path d="M0 0V-2.95A2.95 2.95 0 0 1 2.8 -.93Z" fill="${color}"/>`
      +text(-.65,1.58,player?'B':'A',2.55,color,'middle');
    for(let i=0;i<8;i++)grid+=group(4+i*8,44+player*8,dial);
  }
  return group(4,3.5,grid);
}
function byTrait(trait?:string){
  const found=doc.decks.overdrive.cards.filter(c=>c.content.traits[0]===trait);
  if(found.length!==(trait?3:2) || found.some(c=>c.copies!==1 || c.content.traits.length>1))
    throw Error('Check Overdrive roster for '+(trait??'Generic'));
  return found;
}
function review(){
  const rows=['Military','Trade','Exploration','Industry','Science',undefined];
  return [0,2,4].map((start,i)=>{
    const body=rows.slice(start,start+2).map((trait,r)=>{
      const y=22+r*134;
      return group(0,y,text(7,8,(trait??'Generic').toUpperCase(),4)+
        byTrait(trait).map((c,k)=>group(4.5+k*69,105,card('overdrive',c.content.title,c),-90)).join(''));
    }).join('');
    return page(i+1,body,false);
  }).join('');
}
function fleetPages(){
  const f=fleets[pack], [first,second]=f.ships.map(h=>ship(h));
  const crew=first.crew+second.crew+Number(f.characters.includes('Quartermaster'));
  const energy=first.energy+second.energy;
  // Stock pending consoles at the largest known Quarters and Reactor in
  // these proof fittings. This changes print supply only, never ship stats.
  const pendingCrew=[first,second].filter(s=>!s.crew).length*5;
  const pendingEnergy=[first,second].filter(s=>!s.energy).length*6;
  const nc=Math.max(12,crew+pendingCrew+2);
  // Energy Surge can refill two slots after tokens move to Systems.
  const ne=Math.max(12,energy+pendingEnergy+2+2);
  if(pendingCrew||pendingEnergy)notes.push('Provisional print allowance: '+pendingCrew+' Crew, '+pendingEnergy+' Energy for pending stats.');
  notes.push('Supply '+nc+' Crew, '+ne+' Energy, 12 trackers, 24 Damage. Counts include spares.');
  // Center the actual component bounds 3 mm toward the feed edge.
  // The Barge's outer border can meet the bleed, freeing the gutter at the page edge.
  const gamma=pack==='Gamma';
  const squad=(n:number,x:number,y:number,w:number,h:number,rotate=false)=>
    piece(pack[0].toLowerCase()+n,pack+'–'+n,x,y,w,h,rotate);
  const strip=(width:number)=>{
    const x=(291-width-1-210-2*bleed)/2;
    return {x,width,board:x+width+1+bleed};
  };
  const a=strip(gamma?51.3:pack==='Beta'?59.7:42.2);
  const firstWidth=pack==='Beta'?input.tokens[f.ships[0][0]].h:a.width;
  const firstX=pack==='Beta'?a.board-bleed-firstWidth:a.x;
  const b=strip(gamma?53.2:pack==='Beta'?43.4:51);
  const one=group(a.board,17,first.svg)+group(a.board+15,168,nested(renderAlertTracker(doc,assets,measure)))
    +(gamma?squad(1,a.x,23,a.width,82,true)+squad(2,a.x,106,a.width,82,true)
      :piece(...cap(f.ships[0]),firstX,15,firstWidth,152,pack==='Beta'));
  let two=group(b.board,18,second.svg);
  if(gamma){
    two+=piece(...cap(f.ships[1]),b.x,29,b.width,71);
    f.platforms.forEach((key,i)=>two+=piece(key,key+' platform',b.x,101+i*41,b.width,40));
  }else{
    two+=squad(1,b.x,16,b.width,69,true)+squad(2,b.x,86,b.width,69,true)
      +piece(f.platforms[0],f.platforms[0]+' platform',b.x,156,b.width,40);
  }
  const gridWidth=Math.ceil((nc+ne+36)/3)*8;
  two+=group(b.board+105-gridWidth/2,171,counters(nc,ne));
  if(new Set(f.traits).size!==2)throw Error('Choose two different Fleet traits');
  const deck=[...f.traits.flatMap(t=>byTrait(t)),...byTrait()];
  if(deck.length!==8)throw Error('Expected eight Overdrive cards');
  notes.push(f.traits.join(' + ')+' and two Generic cards');
  const extras=[...f.characters.map(n=>card('character',n)),...f.vessels.map(n=>card('vessel',n))];
  for(const platform of f.platforms)extras.push(card('vessel',platform+' platform'));
  // The Salvager is wider than the safe column. Reserve the bottom right
  // two cells for it, with the remaining six cards in the other cells.
  if(gamma){
    extras.splice(5,0,piece(...cap(f.ships[0]),0,0,88,126+2*bleed));
  }else extras.push(group(79.5,0,piece(...cap(f.ships[1]),0,0,63,71),90));
  return page(1,one)+page(2,two)+cards(3,deck.map(c=>card('overdrive',c.content.title,c)))+cards(4,extras);
}
function cap(h:Hull):[string,string]{return [h[0],h[1]]}

function marker(key:string,label:string,w:number,h:number){
  const token=input.tokens[key];
  const narrow=w===20 && h===30;
  const size=Math.min(token?1.7:1.9,(w-2)*100/measure(label,100,!narrow,800));
  if(token){
    const scale=Math.min(w/token.w,h/token.h);
    const a=token.w*scale,b=token.h*scale;
    return rect(0,0,w,h,paper)+`<image href="${mono?token.print:token.color}" x="${(w-a)/2}" y="${(h-b)/2}" width="${a}" height="${b}"/>`+rect(0,0,w,h,'none','#888')+cross(w/2,h/2,1.9)+text(1,h-1,label,size,ink,'start',narrow);
  }
  notes.push(key+'.png / temporary marker');
  const r=Math.min(w*.32,h*.27);
  return rect(0,0,w,h,paper,'#888')+group(w/2,h/2,
    `<g stroke="${mono?'#666':'#737878'}" fill="none" stroke-width=".4"><circle r="${r}"/><circle r="${r*.77}" stroke-dasharray="1 1"/></g>`
    +cross(0,0,2))+text(w/2,h-1.7,label,size,ink,'middle',narrow)+text(w/2,4,'▲',2.4,accent,'middle',true);
}
function techOutpost(){
  const face=mono?'#969696':'#bcbfc0';
  // Each stem sits under a removable turret. Keep the crosses page-aligned.
  const bays=[0,120,240].map(angle=>group(50,50,group(0,-31,
    rect(-15,-15,30,30,paper)+
    `<path d="M-3 -9L0 -12L3 -9" fill="none" stroke="${ink}" stroke-width=".75"/>`+
    text(0,9,'TURRET',3,ink,'middle')+group(0,0,cross(0,0,2.4),-angle)
  ),angle)).join('');
  return rect(0,0,100,100,paper,'#888')+
    `<circle cx="50" cy="50" r="50" fill="${face}"/>`+bays+
    text(50,41.5,'TECH OUTPOST',4.7,'#080909','middle');
}
function techTurret(){
  const face=mono?'#969696':'#bcbfc0', print='#080909';
  const guns=[11,19].map(x=>group(x,0,rect(-1.1,1.5,2.2,6,face)+rect(-1.6,1,3.2,2,face))).join('');
  return rect(0,0,30,30,paper,'#888')+guns+
    `<path d="M8 6H26V24L22 28H4V10Z" fill="${face}"/>`+
    text(15,14.4,'TECH',3.3,print,'middle')+
    text(15,20.2,'TURRET',3.3,print,'middle');
}
async function missions(){
  let one=piece('asteroid_field','Asteroid Field',26.5,21,107,107)+piece('ring_mine','Ring Mine',135.5,21,129,129)
    +group(55.5,162,nested(renderAlertTracker(doc,assets,measure)));
  for(let i=0;i<3;i++)one+=group(35+30*i,130,marker('target_0'+(i+1),'TARGET 0'+(i+1),30,30));
  let two=techOutpost()
    +group(102,0,marker('liner','DRIFTING LINER',60,30))
    +group(162,0,marker('distress','SHIP IN DISTRESS',60,30));
  for(let i=0;i<2;i++)two+=group(102+60*i,32,marker('stash_0'+(i+1),'CARGO STASH 0'+(i+1),60,30));
  for(let i=0;i<3;i++)two+=group(5+30*i,102,techTurret());
  for(let i=0;i<6;i++)two+=group(5+30*(i%3),134+20*Math.floor(i/3),marker('incursor_0'+(i%4+1),'TECH INCURSOR 0'+(i+1),30,20));
  for(let i=0;i<4;i++)two+=group(102+30*i,64,marker('comm_station_0'+(i+1),'COMM STATION 0'+(i+1),30,50))
    +group(122+20*i,116,marker('patrol_0'+(i+1),'PATROL CRAFT 0'+(i+1),20,30))
    +group(122+20*i,148,marker('debris','DEBRIS 0'+(i+1),20,20));
  const refs=['Asteroid Field','Ship Debris','Tech Incursor','Drifting Liner','Cargo Stash','Ship in Distress','Patrol Craft'].map(n=>card('objective',n));
  return page(1,one)+page(2,group(34.5,21,two))+cards(3,[...refs,await sharedCounters()]);
}
export async function render(name:string,mode:'color'|'print'){
  pack=name; doc.mode=mode; mono=mode==='print';
  ink=mono?'#101010':'white'; paper=mono?'white':'#080909';accent=mono?'black':'#ffb900';
  notes=[];serial=0;
  for(const trait of traits)byTrait(trait);
  byTrait();
  document.body.innerHTML=pack==='Missions'?await missions():pack==='Overdrive'?review():fleetPages();
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return notes;
}


// These are the book's worked examples. Fleet overrides must not change the
// positions or systems referenced by the manuscript's token and dice overlays.
export async function bookConsole(kind:'sections'|'damage'|'letter',mode:'color'|'print'){
  const glass:Hull=['glass','Sound of Shattered Glass','opulence_freighter',kind==='sections'
    ? ['Navigation Bridge','Point-Defense','Fire Control Array','Asteroid Buster','Asteroid Buster','Aux Reactor','Barracks']
    : ['Command Bridge','Point-Defense','Light Effectors','Asteroid Buster','Asteroid Buster','Observation Deck','Barracks']];
  const {s}=fittedHull(kind==='letter'?['letter','Letter to a Lost Friend','hierarchy_gunship']:glass);
  const design=sheetDesign(mode);
  if(kind!=='letter')design.console.featureSize=2.8;
  const fonts=await loadAssets();
  const result=renderConsole(design,{...fonts,css:''},createMeasure(),'example',false,false,{ship:s,fitting:'custom'});
  const accent=design.palettes[mode].accent;
  // Expand each side by three output pixels from the marker midpoints.
  const pad=3*Math.max(210/window.innerWidth,148/window.innerHeight);
  const svg=new DOMParser().parseFromString(result.svg,'image/svg+xml');
  const overlay=kind==='sections'?['left','core','right'].map((column,i)=>{
    const rails=Array.from(svg.querySelectorAll<SVGPathElement>('[data-continuous-rails="'+column+'"]'));
    if(rails.length!==2)throw Error('Missing console rails for '+column);
    const [left,right]=rails.map(path=>path.getPointAtLength(0).x);
    const x=left+design.console.markerWidth/2-pad, w=right-left-design.console.markerWidth+2*pad;
    const y=(column==='core'?25:26)-pad, h=(column==='core'?108:94)+2*pad;
    return text((left+right)/2,22,['LEFT','CENTER','RIGHT'][i],9,accent,'middle')+
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.4" fill="${accent}" fill-opacity="${mode==='color' ? .3 : .09}"/>`;
  }).join(''):'';
  document.body.style.cssText='margin:0;overflow:hidden;filter:'+(mode==='print'?'grayscale(1)':'none');
  document.body.innerHTML=result.svg.replace('210mm','100vw').replace('148mm','100vh').replace('</svg>',overlay+'</svg>');
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
}
