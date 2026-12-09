import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { documentSchema } from '../src/decks/model';
import { renderSheets } from '../src/decks/sheets';

const source = 'D:/Drive/Overdrive/Cards Images/Overdrive.overdrive.json';
const bytes = fs.readFileSync(source);
const original = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
const updated = structuredClone(original);
const cards = updated.decks.overdrive.cards;
const ambush = cards.find((c: any) => c.content.title.toUpperCase() === 'AMBUSH');
assert.ok(ambush, 'Original Ambush card must exist');
const entries = [
  ['LUCKY SHOT', 'MODULES', 'Choose one weapon system. It gains +2 to hit for this round.'],
  ['TRUCE', 'MODULES', 'Choose one ship. It cannot be targeted and cannot attack during this round.'],
  ['COMMS BOOST', 'START OF COMBAT', 'Choose one ship at the start of combat. It gains +1 Command for the rest of the game.'],
  ['ENERGY SURGE', 'MODULES', 'Play at any time. Add 2 Energy to one Reactor.'],
];
for (const [title, heading, body] of entries) {
  assert.ok(!cards.some((c: any) => c.content.title.toUpperCase() === title), `Already exists: ${title}`);
  const card = structuredClone(ambush);
  card.id = randomUUID(); card.copies = 1; card.artwork = { kind: 'none' };
  let code = 1;
  while (cards.some((c: any) => c.content.code === `OVR_${String(code).padStart(2, '0')}`)) code++;
  Object.assign(card.content, { title, heading, body, points: '', traits: [], code: `OVR_${String(code).padStart(2, '0')}` });
  cards.push(card);
}
for (const type of ['character', 'objective', 'vessel', 'squadron']) assert.deepEqual(updated.decks[type], original.decks[type]);
assert.deepEqual(cards[0], original.decks.overdrive.cards[0]);
assert.deepEqual(updated.decks.overdrive.style, original.decks.overdrive.style);
const validated = documentSchema.parse(updated);
const rendered = renderSheets(validated, 'overdrive', { icons: {}, css: '' }, (text, size) => text.length * size * .5, () => '');
console.log(JSON.stringify({ cards: cards.map((c: any) => c.content.title), warnings: rendered.warnings, pages: rendered.pages.length, preservedOtherDecks: true }));
fs.writeFileSync('../tmp/overdrive-cards/updated.overdrive.json', JSON.stringify(updated, null, 2));
fs.writeFileSync('../tmp/overdrive-cards/source.sha256', createHash('sha256').update(bytes).digest('hex'));
