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
  ['TMP NAME', '', 'Choose one Capital Ship. None of its Crew can be wounded this round.'],
  ['TMP NAME', '', 'Immediately repair up to 2 damage to one system. The system may be destroyed.'],
  ['TMP NAME', 'WHEN LOOTING', 'When looting at least 2 Ore, replace 2 of that Ore with 2 Quartets.'],
];
for (const [title, heading, body] of entries) {

  const card = structuredClone(ambush);
  card.id = randomUUID(); card.copies = 1; card.artwork = { kind: 'none' };
  let code = 1;
  while (cards.some((c: any) => c.content.code === `OVR_${String(code).padStart(2, '0')}`)) code++;
  Object.assign(card.content, { title, heading, body, points: '', traits: [], code: `OVR_${String(code).padStart(2, '0')}` });
  cards.push(card);
}
for (const type of ['character', 'objective', 'vessel', 'squadron']) assert.deepEqual(updated.decks[type], original.decks[type]);
assert.deepEqual(cards.slice(0, original.decks.overdrive.cards.length), original.decks.overdrive.cards);
assert.deepEqual(updated.decks.overdrive.style, original.decks.overdrive.style);
const validated = documentSchema.parse(updated);
const rendered = renderSheets(validated, 'overdrive', { icons: {}, css: '' }, (text, size) => text.length * size * .5, () => '');
console.log(JSON.stringify({ cards: cards.map((c: any) => c.content.title), warnings: rendered.warnings, pages: rendered.pages.length, preservedOtherDecks: true }));
fs.writeFileSync('../tmp/overdrive-cards/updated.overdrive.json', JSON.stringify(updated, null, 2));
fs.writeFileSync('../tmp/overdrive-cards/source.sha256', createHash('sha256').update(bytes).digest('hex'));
