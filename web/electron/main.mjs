import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { dirname, resolve, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPreferences, writePreferences, workspacePreferences } from './preferences.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let window, currentPath = null, candidatePath = null, dirty = false;
const imagePaths = new Set();
const entry = resolve(here, '../dist/desktop/index.html');
const developmentURL = !app.isPackaged ? process.env.OVERDRIVE_DESKTOP_URL : undefined;
if (developmentURL && new URL(developmentURL).hostname !== '127.0.0.1') throw new Error('Development server must use loopback.');
const filters = [{ name: 'Overdrive deck document', extensions: ['overdrive.json', 'json'] }];
let preferences = {}, preferencesPath;
let preferencesWrite = Promise.resolve();
function remember(values) {
  Object.assign(preferences, values);
  const snapshot = { ...preferences };
  preferencesWrite = preferencesWrite.then(() => writePreferences(preferencesPath, snapshot)).catch(error => console.error('Could not save app preferences:', error));
  return preferencesWrite;
}
async function readDocument(path) {
  if ((await stat(path)).size > 64 * 1024 * 1024) throw new Error('Document exceeds 64 MB.');
  const text = await readFile(path, 'utf8'); validateDocument(text); candidatePath = path;
  return { path, text };
}
function trusted(event) {
  if (event.sender !== window?.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('Untrusted caller');
}
function handle(name, callback) { ipcMain.handle(name, (event, ...args) => { trusted(event); return callback(...args); }); }
function validateDocument(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 64 * 1024 * 1024) throw new Error('Document exceeds 64 MB.');
  const doc = JSON.parse(text);
  if (doc.kind !== 'overdrive-decks' || doc.version !== 1 || !doc.decks) throw new Error('Not an Overdrive deck document.');
  for (const name of ['character', 'objective', 'overdrive', 'vessel']) if (!Array.isArray(doc.decks[name]?.cards)) throw new Error('Missing deck.');
  return doc;
}
function authorizeImages(doc) {
  for (const deck of Object.values(doc.decks)) for (const card of deck.cards) {
    if (card.artwork?.kind === 'file' && typeof card.artwork.path === 'string') imagePaths.add(resolve(card.artwork.path));
  }
}
async function atomicWrite(path, data) {
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, data); await rename(temporary, path);
}
handle('document:open', async () => {
  const result = await dialog.showOpenDialog(window, { defaultPath: preferences.documentFolder, filters, properties: ['openFile'] });
  if (result.canceled) return null;
  const path = result.filePaths[0];
  await remember({ documentFolder: dirname(path) });
  return readDocument(path);
});
handle('document:restore', () => preferences.lastDocument ? readDocument(preferences.lastDocument) : null);
handle('workspace:read', () => workspacePreferences(preferences.workspace));
handle('workspace:save', value => remember({ workspace: workspacePreferences(value) }));
handle('document:use', async path => {
  if (path !== null && path !== candidatePath) throw new Error('Choose a document with Open first.');
  if (path) authorizeImages(validateDocument(await readFile(path, 'utf8')));
  currentPath = path; candidatePath = null; dirty = false;
  if (path) await remember({ lastDocument: path, documentFolder: dirname(path) });
});
handle('document:save', async (text, saveAs) => {
  validateDocument(text);
  let path = currentPath;
  if (!path || saveAs) {
    const result = await dialog.showSaveDialog(window, { defaultPath: path || resolve(preferences.documentFolder || app.getPath('documents'), 'Overdrive.overdrive.json'), filters });
    if (result.canceled || !result.filePath) return null;
    path = result.filePath;
  }
  await atomicWrite(path, text); currentPath = path;
  await remember({ lastDocument: path, documentFolder: dirname(path) });
  return path;
});
handle('artwork:pick', async () => {
  const result = await dialog.showOpenDialog(window, { defaultPath: preferences.artworkFolder || preferences.documentFolder, properties: ['openFile'], filters: [{ name: 'Artwork', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (result.canceled) return null;
  const path = result.filePaths[0]; imagePaths.add(resolve(path)); await remember({ artworkFolder: dirname(path) }); return path;
});
handle('artwork:read', async path => {
  if (typeof path !== 'string' || !imagePaths.has(resolve(path))) throw new Error('Choose this image or open its document first.');
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[extname(path).toLowerCase()];
  if (!mime) throw new Error('Unsupported image format.');
  if ((await stat(path)).size > 8 * 1024 * 1024) throw new Error('Image exceeds 8 MB.');
  const data = await readFile(path);
  const valid = mime === 'image/png' ? data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : mime === 'image/jpeg' ? data[0] === 255 && data[1] === 216 : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new Error('The file is not a supported image.');
  return `data:${mime};base64,${data.toString('base64')}`;
});
handle('document:pdf', async page => {
  if (page !== undefined && (!Number.isSafeInteger(page) || page < 1)) throw new Error('Invalid page number.');
  const suffix = page === undefined ? 'deck' : `page-${page}`;
  const result = await dialog.showSaveDialog(window, { defaultPath: resolve(preferences.pdfFolder || preferences.documentFolder || app.getPath('documents'), `${currentPath ? basename(currentPath).replace(/\.(overdrive\.)?json$/i, '') : 'Overdrive'}-${suffix}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (result.canceled || !result.filePath) return null;
  const pdf = await window.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, ...(page === undefined ? {} : { pageRanges: String(page) }), margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  await atomicWrite(result.filePath, pdf); await remember({ pdfFolder: dirname(result.filePath) }); return result.filePath;
});
ipcMain.on('document:dirty', (event, value) => { trusted(event); dirty = value === true; window.setDocumentEdited(dirty); });
app.whenReady().then(async () => {
preferencesPath = resolve(app.getPath('userData'), 'preferences.json');
preferences = await readPreferences(preferencesPath);
Menu.setApplicationMenu(null);
window = new BrowserWindow({ title: 'Overdrive Decks', width: 1440, height: 980, minWidth: 940, minHeight: 640, backgroundColor: '#141718', show: false,
  webPreferences: { preload: resolve(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
window.webContents.on('will-navigate', event => event.preventDefault());
window.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
window.webContents.session.on('will-download', (_event, item, contents) => {
  if (contents !== window.webContents) return;
  item.setSaveDialogOptions({ defaultPath: resolve(preferences.exportFolder || preferences.documentFolder || app.getPath('documents'), basename(item.getFilename())) });
  item.once('done', (_event, state) => { if (state === 'completed') void remember({ exportFolder: dirname(item.getSavePath()) }); });
});
let closing = false;
window.on('close', event => {
  if (closing) return;
  event.preventDefault();
  if (dirty && dialog.showMessageBoxSync(window, { type: 'question', buttons: ['Keep editing', 'Discard changes'], defaultId: 0, cancelId: 0, message: 'Close without saving your document?' }) !== 1) return;
  closing = true;
  void preferencesWrite.finally(() => window.close());
});
window.once('ready-to-show', () => window.show());
if (developmentURL) await window.loadURL(developmentURL); else await window.loadFile(entry);
app.on('window-all-closed', () => app.quit());
}).catch(error => { dialog.showErrorBox('Overdrive could not start', String(error)); app.quit(); });
