import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {deckTypes,documentSchema,cardCode,type DeckDocument} from '../../src/decks/model';
import {applyAlphaProfiles} from './profiles';

// Prepare a separate copy. Never write into the linked art library here.
const input=resolve(process.env.OVERDRIVE_DECK??'D:/Drive/Overdrive/Cards Images/Overdrive.overdrive.json');
const out=resolve('../output/alpha-08F');
mkdirSync(out,{recursive:true});
const original=readFileSync(input);
const doc:DeckDocument=JSON.parse(original.toString('utf8').replace(/^\uFEFF/,''));
documentSchema.parse(doc);
const previous=new Map(deckTypes.flatMap(k=>doc.decks[k].cards.map(c=>[c.id,c.artwork] as const)));
applyAlphaProfiles(doc);
for(const kind of deckTypes){
  const {cards,style}=doc.decks[kind];
  style.content[kind].code=cardCode(kind,1);
  for(const [i,c] of cards.entries()){
    if(previous.has(c.id))assert.deepEqual(c.artwork,previous.get(c.id));
    previous.delete(c.id);
    c.content.traits=c.content.traits.map(t=>String(t)==='Diplomacy'?'Industry':t);
    assert.equal(c.content.code,cardCode(kind,i+1));
  }
}
assert.equal(previous.size,0);
const checked=documentSchema.parse(doc);
const cards=deckTypes.flatMap(k=>checked.decks[k].cards);
assert.equal(new Set(cards.map(c=>c.content.code)).size,cards.length);
assert.equal(checked.decks.overdrive.cards.length,17);
const repeat=structuredClone(doc);
applyAlphaProfiles(repeat);
assert.deepEqual(repeat,doc);
const backup=resolve('../tmp/alpha-print/before-numbering.overdrive.json');
mkdirSync(resolve('../tmp/alpha-print'),{recursive:true});
if(!existsSync(backup))writeFileSync(backup,original,{flag:'wx'});
writeFileSync(resolve(out,'Overdrive-08F.overdrive.json'),JSON.stringify(doc,null,2)+'\n');
writeFileSync(resolve(out,'Card-index.tsv'),['ID\tCard\tTraits',...cards.map(({content:c})=>[c.code,c.title,c.traits.join(' + ')].join('\t'))].join('\n')+'\n');
console.log('Verified',cards.length,'unique printed codes and preserved all previous internal IDs and artwork.');
