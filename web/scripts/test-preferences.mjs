import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPreferences, writePreferences, workspacePreferences } from '../electron/preferences.mjs';

const folder = await mkdtemp(join(tmpdir(), 'overdrive-preferences-'));
try {
  const path = join(folder, 'settings', 'preferences.json');
  assert.deepEqual(await readPreferences(path), {});
  const saved = { lastDocument: join(folder, 'deck.overdrive.json'), documentFolder: folder, artworkFolder: join(folder, 'art'), pdfFolder: join(folder, 'pdf') };
  await writePreferences(path, saved);
  assert.deepEqual(await readPreferences(path), saved);
  await writePreferences(path, { ...saved, lastDocument: join(folder, 'latest.overdrive.json') });
  assert.equal((await readPreferences(path)).lastDocument, join(folder, 'latest.overdrive.json'));
  const workspace = { tab: 'style', type: 'vessel', previewMode: 'card', consoleStyle: true };
  await writePreferences(path, { ...saved, workspace });
  assert.deepEqual((await readPreferences(path)).workspace, workspace);
  assert.deepEqual(workspacePreferences({ tab: 'invalid', type: 'invalid', previewMode: 'invalid' }), { tab: 'decks', type: 'character', previewMode: 'sheet', consoleStyle: false });
  await writeFile(path, JSON.stringify({ lastDocument: 42, artworkFolder: 'relative/path', pdfFolder: folder, unexpected: 'ignored' }));
  assert.deepEqual(await readPreferences(path), { pdfFolder: folder });
  await writeFile(path, '{broken');
  assert.deepEqual(await readPreferences(path), {});
  console.log('Preferences checks passed: round trip, replacement, missing/corrupt settings and path validation.');
} finally { await rm(folder, { recursive: true, force: true }); }
