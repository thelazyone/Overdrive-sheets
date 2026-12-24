import { traitSchema } from '../traits';
import { z } from 'zod';
import { connected, upgrades } from '../charter/model';
import { contentSchema, designSchema, newDesign, type Design } from '../studio/model';

export const deckTypes = ['character', 'objective', 'overdrive', 'vessel', 'squadron'] as const;
export type DeckType = typeof deckTypes[number];
export const deckNames: Record<DeckType, string> = { character: 'Character', objective: 'Object', overdrive: 'Overdrive', vessel: 'Vessel', squadron: 'Squadron' };
export const cardContentSchema = contentSchema.pick({ medBay: true, tags: true, officer: true, command: true, title: true, subtitle: true, heading: true, body: true, code: true, points: true, traits: true, movementMin: true, movementMax: true, attackEnabled: true, chargeEnabled: true, chargeValue: true, chargeMin: true, chargeMax: true, chargeKeywords: true, attackValue: true, attackMin: true, attackMax: true, keywords: true, imageZoom: true, imageHorizontal: true, imagePosition: true, imageRotation: true, imageOffsetX: true, imageOffsetY: true, imageFit: true });
export const artworkSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('bundled'), name: z.enum(deckTypes) }),
  z.object({ kind: z.literal('file'), path: z.string().min(1).max(4096) }),
]);
export const cardSchema = z.object({ id: z.string().min(1), copies: z.number().int().min(1).max(100), content: cardContentSchema, artwork: artworkSchema });
const deckSchema = z.object({ style: designSchema, cards: z.array(cardSchema).max(1000) });
export const defaultCharterUrl = 'https://thelazyone.github.io/Overdrive-sheets/overdrive/';
export function charterUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (['http:', 'https:'].includes(url.protocol) && url.href.length <= 2048) return url.href;
  } catch { /* A partially typed address is not ready to encode. */ }
  return undefined;
}

export const entityFields = [
  ['vessel','Primary operating vessel'],
  ['ownership','Ownership'],
  ['homePort','Declared home port'],
  ['risk','Operational risk profile'],
] as const;
const entityText = z.string().max(60).default('');
const entitySchema = z.object({
  vessel: entityText, ownership: entityText, homePort: entityText, risk: entityText,
  logo: z.string().max(12_000_000).regex(/^(?:data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*)?$/).default(''),
});
export type CharterEntity = z.infer<typeof entitySchema>;

export const stakeholders = ['Trading Guild', 'Mining Cooperative', 'Outer System Mandate'] as const;
// Preview milestones only. Stakeholder rewards are still being designed.
export const rewardSteps = [3,6,10] as const;
const reputationSchema = z.object({
  points:z.number().int().min(0).max(10).default(0),
  rewards:z.array(z.string().max(48)).length(rewardSteps.length).default(()=>rewardSteps.map(()=>'')),
});
export const charterTotals = [['contracts','Contracts fulfilled'],['expeditions','Expeditions complete'],['grossProfit','Gross profit']] as const;
const totalField=z.string().regex(/^\d{0,6}$/).default('');
const closingSchema=z.object({
  contracts:totalField, expeditions:totalField, grossProfit:totalField,
});
export const documentSchema = z.object({
  kind: z.literal('overdrive-decks'), version: z.literal(1), name: z.string().max(200),
  charterClosing:closingSchema.default({}),
  charterUpgrades:z.array(z.string()).max(upgrades.length).refine(ids=>ids.includes('basic') && connected(ids).length===ids.length).default(['basic']),
  charterReputation:z.array(reputationSchema).length(stakeholders.length).default(()=>stakeholders.map(()=>({}))),
  charterEntity: entitySchema.default({}),
  charterTraits: z.array(traitSchema).max(2).refine(values=>new Set(values).size===values.length).default([]),
  charterUrl: z.string().max(2048).default(defaultCharterUrl),
  charterCompany: z.string().max(60).default(''),
  cropSheet: z.boolean().default(true),
  cropPagePercent: z.number().min(1).max(100).default(95),
  paper: z.enum(['a4', 'letter']), bleed: z.union([z.literal(3), z.literal(5)]), mode: z.enum(['color', 'low-color', 'print']).default('color'),
  consoleStyle: designSchema.default(() => ({ ...newDesign(), layout: 'console' as const })),
  decks: z.object({ character: deckSchema, objective: deckSchema, overdrive: deckSchema, vessel: deckSchema, squadron: deckSchema.default(() => createSquadronDeck()) }),
}).superRefine((doc, ctx) => {
  const ids = new Set<string>();
  for (const type of deckTypes) for (const card of doc.decks[type].cards) {
    if (ids.has(card.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Duplicate card ID' });
    ids.add(card.id);
  }
}).transform(doc => {
  syncSquadronArtwork(doc.decks.squadron.cards);
  return doc;
});
export const imagePlacementKeys = ['imageZoom', 'imageHorizontal', 'imagePosition', 'imageRotation', 'imageOffsetX', 'imageOffsetY', 'imageFit'] as const;
// The first card owns artwork; followers retain only their own identity/content.
export function syncSquadronArtwork(cards: Card[]) {
  const source = cards[0];
  if (!source) return;
  const placement = Object.fromEntries(imagePlacementKeys.map(key => [key, source.content[key]]));
  for (const card of cards.slice(1)) {
    card.artwork = { ...source.artwork };
    Object.assign(card.content, placement);
  }
}
export type DeckDocument = z.infer<typeof documentSchema>;
export type Card = z.infer<typeof cardSchema>;
export function cleanStyle(design: Design): Design {
  const copy = designSchema.parse(design);
  for (const content of Object.values(copy.content)) content.artwork = '';
  copy.symbolImage = '';
  return copy;
}
const prefixes:Record<DeckType,string>={character:'CHR',objective:'OBJ',overdrive:'OVDR',vessel:'VSL',squadron:'SQN'};
export function cardCode(kind:DeckType, number:number){
  return prefixes[kind]+'_'+String(number).padStart(2,'0');
}
export function nextCode(kind:DeckType, cards:Card[]){
  const used=new Set(cards.map(c=>c.content.code.toUpperCase()));
  let n=1;
  while(used.has(cardCode(kind,n))) n++;
  return cardCode(kind,n);
}
export function createCard(type: DeckType, style = newDesign()): Card {
  return { id: crypto.randomUUID(), copies: 1, content: cardContentSchema.parse({ ...style.content[type], imageHorizontal: 'center', imagePosition: 50, imageFit: 'cover' }), artwork: type === 'squadron' ? { kind: 'none' } : { kind: 'bundled', name: type } };
}
export function createSquadronDeck() {
  const style = cleanStyle(newDesign()); style.layout = 'squadron'; style.orientation = 'landscape';
  const cards = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Red', 'Blue', 'Gold', 'Green'].map((name, index) => {
    const card = createCard('squadron', style);
    card.content.title = `SQUADRON ${name.toUpperCase()}`;
    card.content.code = `SQN_${String(index + 1).padStart(2, '0')}`;
    return card;
  });
  return { style, cards };
}
export function createCharacterDeck(style = cleanStyle(newDesign())) {
  style = cleanStyle(style); style.layout = 'character';
  const entries = [
    ['Comms Specialist','Passive','+1 Control'],
    ['Artillery Expert','Single use','+2 to hit for one system'],
    ['Quartermaster','Pre battle','Add 1 Crew'],
    ['Machinist','Passive','Engine always counts as if there was 1 Crew'],
    ['Medic','Passive',''],
    ['Mechanic','Single use','Repair up to two systems'],
    ['Reactor Specialist','Passive','If there is Crew on the Reactor: +1 Energy'],
    ['Gunner','Passive','The Capital Ship ignores the penalty for Selective Fire.'],
  ];
  const cards = entries.map(([title,heading,body], index) => {
    const card = createCard('character',style);
    Object.assign(card.content,{title,heading,body,subtitle:'Character',code:cardCode('character',index+2),traits:title==='Gunner'?['Military','Exploration']:title==='Comms Specialist'?['Science']:[],officer:false,medBay:title==='Medic'});
    card.artwork={kind:'none'};
    return card;
  });
  const attache=createCard('character',style);
  attache.content=cardContentSchema.parse(newDesign().content.character);
  attache.artwork={kind:'none'};
  attache.content.code=cardCode('character',1);
  cards.unshift(attache);
  return {style,cards};
}
export function applyCrewReference(deck: DeckDocument['decks']['character']) {
  const key = (title: string) => title.trim().toUpperCase();
  const comms=deck.cards.find(c=>key(c.content.title)==='COMMS OFFICER');
  if(comms&&!deck.cards.some(c=>key(c.content.title)==='COMMS SPECIALIST'))comms.content.title='Comms Specialist';
  const references = createCharacterDeck(deck.style).cards.slice(1);
  const codes = new Set(deck.cards.map(card => card.content.code));
  for (const reference of references) {
    const existing = deck.cards.find(card => key(card.content.title) === key(reference.content.title));
    if (existing) {
      const { heading, body, subtitle, medBay } = reference.content;
      Object.assign(existing.content, { heading, body, subtitle, medBay });
      if(reference.content.title==='Gunner')Object.assign(existing.content,{traits:reference.content.traits,officer:false});
    } else {
      let index = 1;
      while (codes.has(`CHR_${String(index).padStart(2, '0')}`)) index++;
      reference.content.code = `CHR_${String(index).padStart(2, '0')}`;
      codes.add(reference.content.code);
      deck.cards.push(reference);
    }
  }
}
export function createDocument(): DeckDocument {
  const decks = Object.fromEntries(deckTypes.map(type => {
    if (type === 'squadron') return [type, createSquadronDeck()];
    if (type === 'character') return [type, createCharacterDeck()];
    const style = cleanStyle(newDesign()); style.layout = type;
    style.orientation = type === 'overdrive' ? 'portrait' : 'landscape';
    return [type, { style, cards: [createCard(type, style)] }];
  }));
  return documentSchema.parse({ kind: 'overdrive-decks', version: 1, name: 'Overdrive decks', paper: 'a4', bleed: 5, decks });
}
export function cardDesign(type: DeckType, style: Design, card: Card, artwork: string): Design {
  return { ...style, layout: type, content: { ...style.content, [type]: { ...style.content[type], ...card.content, artwork } } };
}
