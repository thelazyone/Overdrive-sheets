import { z } from 'zod';
import { contentSchema, designSchema, newDesign, type Design } from '../studio/model';

export const deckTypes = ['character', 'objective', 'overdrive', 'vessel', 'squadron'] as const;
export type DeckType = typeof deckTypes[number];
export const deckNames: Record<DeckType, string> = { character: 'Character', objective: 'Object', overdrive: 'Overdrive', vessel: 'Vessel', squadron: 'Squadron' };
export const cardContentSchema = contentSchema.pick({ tags: true, officer: true, command: true, title: true, subtitle: true, heading: true, body: true, code: true, points: true, traits: true, movementMin: true, movementMax: true, attackEnabled: true, chargeEnabled: true, chargeValue: true, chargeMin: true, chargeMax: true, chargeKeywords: true, attackValue: true, attackMin: true, attackMax: true, keywords: true, imageZoom: true, imageHorizontal: true, imagePosition: true, imageRotation: true, imageOffsetX: true, imageOffsetY: true, imageFit: true });
export const artworkSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('bundled'), name: z.enum(deckTypes) }),
  z.object({ kind: z.literal('file'), path: z.string().min(1).max(4096) }),
]);
export const cardSchema = z.object({ id: z.string().min(1), copies: z.number().int().min(1).max(100), content: cardContentSchema, artwork: artworkSchema });
const deckSchema = z.object({ style: designSchema, cards: z.array(cardSchema).max(1000) });
export const documentSchema = z.object({
  kind: z.literal('overdrive-decks'), version: z.literal(1), name: z.string().max(200),
  cropSheet: z.boolean().default(true),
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
export function createDocument(): DeckDocument {
  const decks = Object.fromEntries(deckTypes.map(type => {
    if (type === 'squadron') return [type, createSquadronDeck()];
    const style = cleanStyle(newDesign()); style.layout = type;
    style.orientation = type === 'overdrive' ? 'portrait' : 'landscape';
    return [type, { style, cards: [createCard(type, style)] }];
  }));
  return documentSchema.parse({ kind: 'overdrive-decks', version: 1, name: 'Overdrive decks', paper: 'a4', bleed: 5, decks });
}
export function cardDesign(type: DeckType, style: Design, card: Card, artwork: string): Design {
  return { ...style, layout: type, content: { ...style.content, [type]: { ...style.content[type], ...card.content, artwork } } };
}
