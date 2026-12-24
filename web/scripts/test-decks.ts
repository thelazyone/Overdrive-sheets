import {applyCrewReference,nextCode} from '../src/decks/model';
import { renderCharter } from '../src/decks/charter/render';
import { centeredPrintPage, charterPrintPage } from '../src/studio/svg-output';
import { renderAlertTracker, trackerSize } from '../src/decks/alert-tracker';
import { upgrades } from '../src/charter/upgrades.json';
import { traits } from '../src/studio/model';

import assert from 'node:assert/strict';
import { syncSquadronArtwork, imagePlacementKeys, createCard, createDocument, cardDesign, cleanStyle, documentSchema, deckTypes } from '../src/decks/model';
import { sheetGeometry, renderSheets } from '../src/decks/sheets';
import { newDesign } from '../src/studio/model';
import { boldSelection } from '../src/studio/text-editing';
import { renderCard } from '../src/studio/render';
import { imagePlacement } from '../src/studio/image-geometry';

const doc = createDocument();
doc.cropSheet = false;
// A square source covering a landscape frame keeps its entire height available
// for panning; clipping happens at the frame, not at the image element.
const square = imagePlacement({ width: 1000, height: 1000 }, { width: 200, height: 100 }, false, 0.5, 0.5);
assert.deepEqual(square, { x: 0, y: -50, width: 200, height: 200 });
assert.equal(square.y + 100 * 50 / 100, 0, '50% downward pan reveals the original top edge');
const wide = imagePlacement({ width: 4000, height: 1000 }, { width: 200, height: 100 }, false, 0.5, 0.5);
assert.deepEqual(wide, { x: -100, y: 0, width: 400, height: 100 });
assert.deepEqual(imagePlacement({ width: 1000, height: 1000 }, { width: 200, height: 100 }, true, 0.5, 0.5), { x: 50, y: 0, width: 100, height: 100 });
const offsetDoc = structuredClone(doc); offsetDoc.decks.vessel.cards[0].content.imageOffsetY = 750;
assert.equal(documentSchema.parse(offsetDoc).decks.vessel.cards[0].content.imageOffsetY, 750);
assert.deepEqual(documentSchema.parse(JSON.parse(JSON.stringify(doc))), doc);
assert.equal(new Set(deckTypes.flatMap(type => doc.decks[type].cards.map(card => card.id))).size, 20);
assert.equal(sheetGeometry(88, 63, 'a4', 5).capacity, 8);
assert.equal(sheetGeometry(88, 63, 'letter', 5).capacity, 6);
assert.equal(sheetGeometry(88, 63, 'letter', 3).capacity, 8);
assert.equal(sheetGeometry(63, 88, 'a4', 5).rotate, true);
assert.equal(sheetGeometry(420, 300, 'a4', 5).capacity, 0);
for (const paper of ['a4', 'letter'] as const) for (const bleed of [3, 5]) {
  const g = sheetGeometry(88, 63, paper, bleed);
  assert.ok(g.left >= 1 && g.top >= 1);
  assert.ok(g.columns * g.slotWidth + g.left <= g.width - 1);
  assert.ok(g.rows * g.slotHeight + g.top <= g.height - 1);
  assert.ok(Math.min(3, g.left - 0.4) + 0.2 < g.left, 'Crop marks stay outside artwork');
  assert.ok(Math.min(3, g.top - 0.4) + 0.2 < g.top, 'Crop marks stay outside artwork');
}
const card = createCard('vessel');
card.artwork = { kind: 'file', path: 'D:/Artwork/test.png' };
doc.decks.vessel.cards.push(card);
assert.equal(documentSchema.parse(JSON.parse(JSON.stringify(doc))).decks.vessel.cards[1].artwork.kind, 'file');
const style = newDesign(); style.parameters.titleSize = 60;
const renderedDesign = cardDesign('vessel', style, card, 'data:image/png;base64,AAAA');
assert.equal(renderedDesign.parameters.titleSize, 60);
assert.equal(renderedDesign.content.vessel.title, card.content.title);
assert.equal(renderedDesign.content.vessel.artwork, 'data:image/png;base64,AAAA');
assert.equal(card.content.imageFit, 'cover');
renderedDesign.content.vessel.imageRotation = 35;
renderedDesign.content.vessel.imageOffsetX = -12;
const transformed = renderCard(renderedDesign, { icons: {}, css: '' }, (text, size) => text.length * size * 0.5).svg;
assert.ok(transformed.includes('rotate(35 '));
assert.ok(transformed.includes('xMidYMid slice'));
assert.deepEqual(boldSelection('hello world', 0, 5), { value: '**hello** world', start: 2, end: 7 });
assert.deepEqual(boldSelection('**hello** world', 2, 7), { value: 'hello world', start: 0, end: 5 });
assert.deepEqual(boldSelection('**hello** world', 0, 9), { value: 'hello world', start: 0, end: 5 });
assert.deepEqual(boldSelection('', 0, 0), { value: '****', start: 2, end: 2 });
assert.ok(Object.values(cleanStyle(renderedDesign).content).every(content => !content.artwork));
assert.equal(card.artwork.path, 'D:/Artwork/test.png');
const duplicate = structuredClone(doc); duplicate.decks.vessel.cards.push(card);
assert.equal(documentSchema.safeParse(duplicate).success, false);
assert.equal(documentSchema.safeParse({ ...doc, version: 2 }).success, false);
doc.decks.character.cards[0].copies = 9;
const result = renderSheets(doc, 'character', { icons: {}, css: '' }, (text, size) => text.length * size * 0.5, () => '');
assert.equal(result.pages.length, 3);
assert.ok(result.pages[2].includes('sheet-character-16-outline'));
assert.equal((result.pages[0].match(/role="img"/g) || []).length, 0);
assert.ok(result.pages[0].includes('sheet-character-7-outline'));
assert.ok(result.pages[1].includes('sheet-character-8-outline'));
doc.mode = 'print';
const printer = renderSheets(doc, 'vessel', { icons: {}, css: '' }, (text, size) => text.length * size * 0.5, () => 'data:image/png;base64,AAAA');
assert.ok(printer.pages[0].includes('data-image-frame'));
assert.ok(printer.pages[0].includes('data-vessel-linework="true"'));
assert.ok(printer.pages[0].includes('data:image/png;base64,AAAA'));
assert.ok(!printer.pages[0].includes('linework-invert'));
for (const layout of ['character', 'objective', 'overdrive', 'squadron'] as const) {
  renderSheets(doc, layout, { icons: {}, css: '' }, (text, size) => text.length * size * .5, () => { throw new Error('Other print layouts must not load artwork'); });
}
doc.decks.character.cards = [];
assert.equal(renderSheets(doc, 'character', { icons: {}, css: '' }, () => 1, () => '').pages.length, 0);

// Older documents acquire the new deck without replacing existing cards.
const oldDocument = JSON.parse(JSON.stringify(doc));
delete oldDocument.decks.squadron;
const migrated = documentSchema.parse(oldDocument);
assert.deepEqual(migrated.decks.character, doc.decks.character);
assert.equal(migrated.decks.squadron.cards.length, 8);
assert.deepEqual(migrated.decks.squadron.cards.map(c => c.content.code), ['SQN_01','SQN_02','SQN_03','SQN_04','SQN_05','SQN_06','SQN_07','SQN_08']);
for (const mode of ['color', 'low-color', 'print'] as const) {
  const squadron = cardDesign('squadron', doc.decks.squadron.style, doc.decks.squadron.cards[0], '');
  squadron.mode = mode;
  const result = renderCard(squadron, { icons: {}, css: '' }, (text, size) => text.length * size * 0.5);
  assert.ok(result.svg.includes('data-title-symbol'));
  assert.ok(result.svg.includes('SQN_01'));
  assert.ok(result.svg.includes('data-footer-knockout'));
  assert.equal((result.svg.match(/data-image-frame=/g) || []).length, mode === 'color' ? 1 : 0);
  for (const removed of ['data-shield=', 'data-text-frame', 'data-text-bevel', 'data-frame-divider', 'data-rpa-logo']) assert.ok(!result.svg.includes(removed), removed);
  assert.ok(result.imageFrame && result.imageFrame.width > result.imageFrame.height);
}
// An unset illustration is different from an assigned image omitted by the print palette.
for (const type of deckTypes) {
  const draft = createDocument();
  const item = createCard(type,draft.decks[type].style);
  draft.decks[type].cards = [item];
  const preview = () => renderSheets(draft,type,{icons:{},css:''},(t,s)=>t.length*s*.65,()=> '').pages[0];
  for (const mode of ['color','print','low-color'] as const) {
    draft.mode=mode;
    item.artwork={kind:'none'};
    assert.equal(preview().includes('[IMAGE TO COME]'),mode!=='low-color',type+' '+mode);
    item.artwork={kind:'file',path:'linked.png'};
    assert.ok(!preview().includes('[IMAGE TO COME]'));
  }
}
const emptySquadrons = structuredClone(doc); emptySquadrons.decks.squadron.cards = [];
assert.equal(documentSchema.parse(emptySquadrons).decks.squadron.cards.length, 0);

// Existing first-card adjustments win over stale follower artwork/placement.
const placedSquadrons = createDocument();
const leader = placedSquadrons.decks.squadron.cards[0];
leader.artwork = { kind: 'file', path: 'C:/Artwork/squadrons.png' };
Object.assign(leader.content, { imageZoom: 147, imageRotation: 31, imageOffsetX: -17, imageOffsetY: 26, imageHorizontal: 'right', imagePosition: 73, imageFit: 'auto' });
const loadedSquadrons = documentSchema.parse(JSON.parse(JSON.stringify(placedSquadrons)));
for (const [index, follower] of loadedSquadrons.decks.squadron.cards.entries()) {
  assert.deepEqual(follower.artwork, leader.artwork);
  for (const key of imagePlacementKeys) assert.equal(follower.content[key], leader.content[key]);
  assert.equal(follower.content.code, placedSquadrons.decks.squadron.cards[index].content.code);
  assert.equal(follower.content.title, placedSquadrons.decks.squadron.cards[index].content.title);
}
loadedSquadrons.decks.squadron.cards[0].content.imageZoom = 181;
syncSquadronArtwork(loadedSquadrons.decks.squadron.cards);
assert.ok(loadedSquadrons.decks.squadron.cards.every(c => c.content.imageZoom === 181));
const sharedSheet = renderSheets(loadedSquadrons, 'squadron', { icons: {}, css: '' }, (text, size) => text.length * size * 0.5, () => 'data:image/png;base64,AAAA');
assert.equal((sharedSheet.pages.join('').match(/scale\(1.81\)/g) || []).length, 8);
assert.equal((sharedSheet.pages.join('').match(/rotate\(31 /g) || []).length, 8);
assert.deepEqual(documentSchema.parse(JSON.parse(JSON.stringify(loadedSquadrons))), loadedSquadrons);
syncSquadronArtwork([]);

// Cropping changes only the page boundary, never card placement or capacity.
const croppedDocument = createDocument();
const fullDocument = structuredClone(croppedDocument); fullDocument.cropSheet = false;
const renderSquadrons = (document: typeof croppedDocument) => renderSheets(document, 'squadron', { icons: {}, css: '' }, (text, size) => text.length * size * 0.5, () => '');
const cropped = renderSquadrons(croppedDocument), full = renderSquadrons(fullDocument);
assert.equal(cropped.pages.length, 1);
assert.equal(cropped.geometry.capacity, 8);
assert.equal(cropped.geometry.trimWidth, 88);
assert.equal(cropped.geometry.trimHeight, 63);
assert.equal(cropped.geometry.width, 199.5);
assert.equal(cropped.geometry.height, 282.15);
assert.ok(cropped.pages[0].includes('width="199.5mm" height="282.15mm"'));
assert.ok(full.pages[0].includes('width="210mm" height="297mm" viewBox="0 0 210 297"'));
// Card artwork and placement are unchanged; alignment marks follow the cropped page edge.
assert.equal(cropped.pages[0].slice(cropped.pages[0].indexOf('<defs>'),cropped.pages[0].indexOf('<g data-crop-marks=')), full.pages[0].slice(full.pages[0].indexOf('<defs>'),full.pages[0].indexOf('<g data-crop-marks=')));
assert.match(full.pages[0], /M0 7.5H6.85/);
assert.match(cropped.pages[0], /H6.85/);
assert.doesNotMatch(cropped.pages[0], /M12 0.2v/);
const oldScale = JSON.parse(JSON.stringify(croppedDocument)); delete oldScale.cropSheet; oldScale.printScale = 110;
const migratedCrop = documentSchema.parse(oldScale);
assert.equal(migratedCrop.cropSheet, true);
assert.ok(!('printScale' in migratedCrop));
assert.deepEqual(documentSchema.parse(JSON.parse(JSON.stringify(croppedDocument))), croppedDocument);
for (const bleed of [3,5] as const) {
  croppedDocument.bleed = bleed;
  const sheet = renderSquadrons(croppedDocument);
  assert.equal(sheet.geometry.capacity, 8);
  assert.equal(sheet.geometry.width, 199.5);
  assert.equal(sheet.geometry.height, 282.15);
}

const reference=createDocument(); reference.mode='print';
assert.deepEqual(reference.decks.character.cards.map(c=>c.content.title.toUpperCase()),['GUILD ATTACHÉ','COMMS SPECIALIST','ARTILLERY EXPERT','QUARTERMASTER','MACHINIST','MEDIC','MECHANIC','REACTOR SPECIALIST','GUNNER']);
assert.ok(reference.decks.character.cards.every(c=>c.artwork.kind==='none'));
const referencePages=renderSheets(reference,'character',{icons:{},css:''},(text,size)=>text.length*size*.5,()=> '');
assert.equal(referencePages.pages.length,2);
const before=reference.decks.character.cards.map(c=>c.id);
applyCrewReference(reference.decks.character);
assert.deepEqual(reference.decks.character.cards.map(c=>c.id),before);
assert.equal(nextCode('overdrive',reference.decks.overdrive.cards),'OVDR_02');
assert.deepEqual(reference.decks.character.cards.at(-1)?.content.traits,['Military','Exploration']);
assert.equal((referencePages.pages[0].match(/data-frame-divider="true"/g)||[]).length,8);
assert.equal((referencePages.pages[0].match(/data-medic-slot="true"/g)||[]).length,1);
assert.deepEqual(referencePages.warnings,[]);
const excessiveCrop=structuredClone(croppedDocument); excessiveCrop.bleed=5; excessiveCrop.cropPagePercent=91;
assert.ok(renderSquadrons(excessiveCrop).warnings.some(w=>w.includes('crop cuts into a card')));
excessiveCrop.bleed=3;
assert.ok(!renderSquadrons(excessiveCrop).warnings.some(w=>w.includes('crop cuts into a card')));

const charterDoc = documentSchema.parse({ ...doc, charterCompany: undefined });
assert.equal(charterDoc.charterCompany, '');
const legacyClosing=documentSchema.parse({...doc,charterClosing:{assistant:'Legacy entry',contracts:'17'}});
assert.deepEqual(legacyClosing.charterClosing,{contracts:'17',expeditions:'',grossProfit:''});
assert.deepEqual(documentSchema.parse({...doc, charterTraits:undefined}).charterTraits,[]);
assert.ok(!documentSchema.safeParse({...doc, charterTraits:traits.slice(0,3)}).success);
charterDoc.charterTraits=['Science','Exploration'];
charterDoc.charterCompany = 'A & B <Co>';
const icons = Object.fromEntries(traits.map(name=>[name,'icon']));
const qrPreview = (charterUrl:string) => renderCharter({...charterDoc, charterUrl}, { icons, css:'' }, {rpa:'logo',signature:'signature', stakeholders:['a','b','c']}, (text,size)=>text.length*size*.55);
assert.equal(documentSchema.parse({...doc, charterUrl:undefined}).charterUrl,'https://thelazyone.github.io/Overdrive-sheets/overdrive/');
assert.match(qrPreview('https://example.org/?a=1&b=2'), /href="https:\/\/example.org\/\?a=1&amp;b=2"/);
assert.doesNotMatch(qrPreview('javascript:alert(1)'), /<a href=/);
assert.deepEqual(charterDoc.charterUpgrades,['basic']);
assert.ok(!documentSchema.safeParse({...charterDoc,charterUpgrades:['basic','habitat']}).success);
const filled=documentSchema.parse({...charterDoc,mode:'color',charterUpgrades:['basic','tonnage','habitat']});
filled.charterReputation[0].points=6;
filled.charterReputation[0].rewards[0]='A & B';
const preview=renderCharter(filled,{icons,css:''},{rpa:'logo',signature:'signature',stakeholders:['a','b','c']},(text,size)=>text.length*size*.55);
const palette=filled.decks.character.style.palettes.color;
assert.ok(preview.split('data-stem="tonnage"')[1].split('</g>')[0].includes('stroke="'+palette.accent+'"'));
const charterSecondary = preview.match(/data-short-hash="true"[^>]*fill="([^"]+)"/)?.[1];
assert.equal(charterSecondary, '#909290');
assert.ok(preview.split('data-stem="escorting"')[1].split('</g>')[0].includes('stroke="'+charterSecondary+'"'));
assert.equal([...preview.matchAll(/data-active="true"/g)].length,2);
assert.ok(preview.includes('>A &amp; B</text>'));
assert.deepEqual(documentSchema.parse(JSON.parse(JSON.stringify(filled))).charterReputation,filled.charterReputation);
for (const mode of ['print','color','low-color'] as const) {
  charterDoc.mode = mode;
  const tracker = renderAlertTracker(charterDoc, { icons, css:'' }, (text,size)=>text.length*size*.55);
  assert.deepEqual([...tracker.matchAll(/data-alert-slot="(\d)"/g)].map(m=>+m[1]), [0,1,2,3,4,5,6,7,8,9]);
  assert.deepEqual([...tracker.matchAll(/data-overdrive-bonus="(\d)"/g)].map(m=>+m[1]), [3,5,7,8,9]);
  assert.match(tracker,/data-alert-slot="0".*?>X<\/text>/);
  const finalSlot = tracker.split('data-alert-slot="9"')[1];
  assert.match(finalSlot,/>9<\/text>/);
  assert.equal(finalSlot.match(/>!<\/text>/g)?.length, 4);
  assert.equal(tracker.includes(palette.accent), mode !== 'print');
  assert.ok(centeredPrintPage(tracker,trackerSize.width,trackerSize.height).includes('x="15" y="133.5" width="180" height="30"'));
  const svg = renderCharter(charterDoc, { icons, css:'' }, {rpa:'logo',signature:'signature', stakeholders:['a','b','c']}, (text,size)=>text.length*size*.55);
  assert.ok(svg.includes('Iain M Slartibartfast'));
  const titleInk = mode === 'color' ? palette.accent : charterDoc.decks.character.style.palettes.print.text;
  assert.ok(svg.includes(`fill="${titleInk}">OUTER SYSTEM RESOURCE SALVAGE CHARTER</text>`));
  if (mode !== 'color') {
    assert.match(svg,/data-short-hash="true"[^>]*fill="#959595"/);
    assert.equal(svg.match(/filter:invert\(\.8\)/g)?.length,2);
    assert.match(svg,/data-upgrade="tonnage"><path [^>]*stroke="#000000" fill="#ffffff"/);
  }
  assert.ok(svg.includes('href="signature"'));
  assert.ok(svg.includes(`filter="url(#rpa-signature-${mode})"`));
  assert.match(svg,/width="148mm" height="210mm"/);
  const header = renderCharter(charterDoc, {icons,css:''}, {rpa:'logo',signature:'',stakeholders:['a']}, (text,size)=>text.length*size*.55, 'header');
  assert.match(header, /OUTER SYSTEM RESOURCE SALVAGE CHARTER/);
  assert.match(header, />INDUSTRY</);
  assert.match(header, /THE RESPONDENT SHALL SELF-DECLARE/);
  assert.doesNotMatch(header, /SCN_C|CHARTER UPGRADES|TRANSFER PROHIBITED|DIPLOMACY/);
  const a4 = charterPrintPage(svg);
  assert.match(a4,/width="210mm" height="297mm" viewBox="0 0 210 297"/);
  assert.ok(a4.includes('x="31" y="43.5" width="148" height="210" viewBox="0 0 1480 2100"'));
  assert.ok(a4.includes('M29 43.5h-6M31 41.5v-6') && a4.includes('M181 253.5h6M179 255.5v6'));
  assert.match(svg,/data-short-hash="true"[^>]*>#[0-9]{7}<\/text>/);
  const badgeSizes=[...svg.matchAll(/<rect [^>]*width="([^"]+)" height="([^"]+)" [^>]*data-decoration-box=/g)];
  assert.equal(badgeSizes.length,8);
  assert.equal(new Set(badgeSizes.map(m=>m[1]+'x'+m[2])).size,1);
  const captions=[...svg.matchAll(/<text [^>]*font-family="([^"]+)" font-weight="([^"]+)" font-size="([^"]+)"[^>]*>(VALID FOR OPERATIONS|LOREM IPSUM|CUMULATIVE RESULTS CONFER NO BENEFITS|THE PURSUANT HEREBY CERTIFIES|THE PURSUANT IS|THE DIGITAL CHARTER)/g)];
  assert.equal(captions.length,6);
  assert.equal(new Set(captions.map(m=>m.slice(1,4).join('/'))).size,1);
  const hash=svg.match(/data-title-barcode="([0-9a-f]+)"/)![1];
  const blocks=hash.match(/.{16}/g)!;
  assert.ok(blocks.length>3);
  assert.equal(new Set(blocks).size,blocks.length,'Company barcode must not tile a 64-bit fingerprint');
  assert.ok(renderCharter(charterDoc,{ icons, css:'' },{rpa:'logo',signature:'signature',stakeholders:['a','b','c']},(text,size)=>text.length*size*.55).includes(hash));
  assert.deepEqual([...svg.matchAll(/data-trait="([^"]+)"/g)].map(m=>m[1]),['Exploration','Science']);
  assert.match(svg,/<text [^>]*font-weight="900"[^>]*>A &amp; B &lt;CO&gt;<\/text>/);
  const targets=new Map<string,number>();
  for(const [,parent,children,d,stroke] of svg.matchAll(/data-stem="([^"]+)" data-children="([^"]+)"><path d="([^"]+)" stroke="([^"]+)"/g)) {
    if(mode==='print') assert.equal(stroke,'#000000');
    if(mode==='color' && parent==='basic') assert.equal(stroke,palette.accent);
    const branches=d.split('M').filter(Boolean);
    const ids=children.split(' ');
    if(ids.length>1) branches.shift();
    assert.equal(branches.length,ids.length);
    ids.forEach((id,i)=>{
      const branch=branches[i];
      if(upgrades.find(u=>u.id===parent)!.x===upgrades.find(u=>u.id===id)!.x) assert.doesNotMatch(branch,/A/);
      else assert.match(branch,/A/);
      targets.set(parent+'-'+id,Number(branch.match(/L([0-9.]+) [0-9.]+$/)![1]));
    });
  }
  assert.deepEqual([...targets.keys()].sort(),upgrades.flatMap(u=>u.parents.map(id=>id+'-'+u.id)).sort());
  for (const u of upgrades) {
    const arrivals = u.parents.map(id=>targets.get(id+'-'+u.id));
    assert.equal(new Set(arrivals).size, u.parents.length, `${u.name} needs distinct incoming lines`);
    const node = svg.split(`data-upgrade="${u.id}">`)[1].split('</g>')[0];
    const copy = [...node.matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(m=>m[1]);
    assert.equal(copy.length,2,'One title and one description per upgrade');
    assert.equal(copy[0],u.id==='perimeter'?'PERIMETER DEFENSE':u.name.toUpperCase());
    assert.equal(copy[1],({
      habitat:'Capital Ship crew and operations.',
      storage:'Onboard manufacturing and storage.',
      ordnance:'Offensive/defensive Torpedo Systems.',
      fire:'Heavy turrets, Systems, Platforms.',
    } as Record<string,string>)[u.id]??u.description);
    assert.match(node,/v32h7M.*v32h-7/);
  }
  assert.equal([...svg.matchAll(/data-reward="/g)].length,9);
  assert.ok(!svg.includes('data-active="true"'));
  assert.equal([...svg.matchAll(/>UNDEFINED<\/text>/g)].length,9);
  assert.equal([...svg.matchAll(/>\/ 10<\/text>/g)].length,3);
  for (const trait of traits) assert.ok(svg.includes('>'+trait.toUpperCase()+'</text>'));
  assert.doesNotMatch(svg,/NaN|undefined/);
}

console.log('Deck checks passed: A5 charter, documents, styles, linked artwork, IDs, A4/Letter capacity, rotation, bleed, external crop marks and pagination.');
