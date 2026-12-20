import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute } from 'node:path';

export function workspacePreferences(value) {
  return {
    consoleStyle: value?.consoleStyle === true,
    tab: ['style', 'decks', 'charter', 'alert'].includes(value?.tab) ? value.tab : 'decks',
    type: ['character', 'objective', 'overdrive', 'vessel', 'squadron'].includes(value?.type) ? value.type : 'character',
    previewMode: ['card', 'sheet'].includes(value?.previewMode) ? value.previewMode : 'sheet',
  };
}

export async function readPreferences(path) {
  try {
    const value = JSON.parse(await readFile(path, 'utf8'));
    const preferences = Object.fromEntries(['lastDocument', 'documentFolder', 'artworkFolder', 'pdfFolder', 'exportFolder']
      .filter(key => typeof value?.[key] === 'string' && isAbsolute(value[key]))
      .map(key => [key, value[key]]));
    if (value?.workspace) preferences.workspace = workspacePreferences(value.workspace);
    return preferences;
  } catch { return {}; }
}

export async function writePreferences(path, preferences) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(preferences, null, 2));
  await rename(temporary, path);
}
