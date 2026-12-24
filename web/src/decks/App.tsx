import { Charter, loadInsignia } from './charter/Charter';
import { renderCharter, type Insignia } from './charter/render';
import { renderAlertTracker, trackerSize } from './alert-tracker';
import { centeredPrintPage, charterPrintPage, namespaceSvg } from '../studio/svg-output';
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { Studio } from '../studio/App';
import { loadAssets, type Assets } from '../studio/assets';
import { createMeasure } from '../studio/measure';
import { boldShortcut } from '../studio/text-editing';
import { prepareArtwork } from '../studio/image-geometry';
import { traits, showsArtwork, type Design } from '../studio/model';
import { syncSquadronArtwork, nextCode, applyCrewReference, cardDesign, cleanStyle, createCard, createDocument, deckNames, deckTypes, documentSchema, type Card, type DeckDocument, type DeckType } from './model';
import { ImagePositioner } from './ImagePositioner';
import { renderSheets } from './sheets';
import { renderCard } from '../studio/render';
import { download, cardPNG } from '../studio/export';
import { debounced } from '../studio/debounced';
import { desktop, type WorkspacePreferences } from './bridge';

const WORKSPACE_STORAGE = 'overdrive-decks-workspace-v1';
function localWorkspace(): WorkspacePreferences {
  let saved: Partial<WorkspacePreferences> = {};
  try { saved = JSON.parse(localStorage.getItem(WORKSPACE_STORAGE) || '{}') || {}; } catch { /* Storage may be unavailable or contain an old invalid draft. */ }
  if (!desktop && location.hash === '#alert') saved.tab = 'alert';
  if (!desktop && location.hash === '#charter') saved.tab = 'charter';
  return {
    tab: saved.tab === 'style' || saved.tab === 'charter' || saved.tab === 'alert' ? saved.tab : 'decks',
    type: deckTypes.includes(saved.type as DeckType) ? saved.type as DeckType : 'character',
    previewMode: saved.previewMode === 'card' ? 'card' : 'sheet',
    consoleStyle: saved.consoleStyle === true,
  };
}

export function DeckApp() {
  const rememberedWorkspace = localWorkspace();
  const [doc, setDoc] = createSignal<DeckDocument>(createDocument());
  const [tab, setTab] = createSignal<WorkspacePreferences['tab']>(rememberedWorkspace.tab);
  if (!desktop) {
    const followHash = () => {
      if (location.hash === '#alert') setTab('alert');
      if (location.hash === '#charter') setTab('charter');
    };
    window.addEventListener('hashchange', followHash);
    onCleanup(() => window.removeEventListener('hashchange', followHash));
  }
  const [consoleStyle, setConsoleStyle] = createSignal(rememberedWorkspace.consoleStyle);
  const [type, setType] = createSignal<DeckType>(rememberedWorkspace.type);
  const [expanded, setExpanded] = createSignal<string>();
  const [selected, setSelected] = createSignal<string>();
  const [previewMode, setPreviewMode] = createSignal<'card' | 'sheet'>(rememberedWorkspace.previewMode);
  const [cardZoom, setCardZoom] = createSignal(100);
  const [exportPage, setExportPage] = createSignal(1);
  createEffect(() => { type(); setExportPage(1); });
  const [assets, setAssets] = createSignal<Assets>();
  const [insignia, setInsignia] = createSignal<Insignia>();
  const [dirty, setDirty] = createSignal(true);
  const [restoring, setRestoring] = createSignal(!!desktop);
  const [file, setFile] = createSignal('Untitled document');
  const [status, setStatus] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [sheetZoom, setSheetZoom] = createSignal(100);
  const [sheetWidth, setSheetWidth] = createSignal(794);
  function observeSheetWidth(element: HTMLDivElement) {
    const observer = new ResizeObserver(entries => setSheetWidth(entries[0].contentRect.width));
    observer.observe(element); onCleanup(() => observer.disconnect());
  }
  const [epoch, setEpoch] = createSignal(0);
  const [images, setImages] = createSignal<Record<string, string>>({});
  const [imageErrors, setImageErrors] = createSignal<Record<string, string>>({});
  const pending = new Set<string>();
  const [loading, setLoading] = createSignal(0);
  const [undoDelete, setUndoDelete] = createSignal<{ type: DeckType; card: Card; index: number }>();
  const measure = createMeasure();
  const deck = () => doc().decks[type()];
  createEffect(() => { if (expanded()) setSelected(expanded()); });
  const selectedCard = () => deck().cards.find(card => card.id === selected()) || deck().cards[0];
  onMount(async () => {
    try { setAssets(await loadAssets()); } catch (error) { setStatus(String(error)); }
  });
  onMount(async () => {
    try { setInsignia(await loadInsignia()); } catch (error) { setStatus(String(error)); }
  });
  onMount(async () => {
    if (!desktop) return;
    try {
      const workspace = await desktop.workspace();
      setTab(workspace.tab); setType(workspace.type); setPreviewMode(workspace.previewMode); setConsoleStyle(workspace.consoleStyle === true);
      const result = await desktop.restore();
      if (result) {
        const next = documentSchema.parse(JSON.parse(result.text));
        await desktop.useDocument(result.path);
        setDoc(next); setFile(result.path); setDirty(false); setStatus('Last document reopened');
      }
    } catch (error) { setStatus(`Could not reopen the last document. Use Open to choose it again. ${String(error)}`); }
    finally { setRestoring(false); }
  });
  createEffect(() => desktop?.setDirty(!restoring() && dirty()));
  createEffect(() => {
    if (restoring()) return;
    const workspace = { tab: tab(), type: type(), previewMode: previewMode(), consoleStyle: consoleStyle() };
    try { localStorage.setItem(WORKSPACE_STORAGE, JSON.stringify(workspace)); } catch { /* Keep navigation usable when browser storage is blocked. */ }
    if (!desktop) return;
    void desktop.saveWorkspace(workspace)
      .catch(error => setStatus(`Could not remember selected tabs: ${String(error)}`));
  });
  onMount(() => {
    window.addEventListener('beforeunload', event => { if (dirty() && !desktop) { event.preventDefault(); event.returnValue = ''; } });
  });
  function update(fn: (next: DeckDocument) => void) {
    const next = structuredClone(doc()); fn(next); syncSquadronArtwork(next.decks.squadron.cards); setDoc(next); setDirty(true);
  }
  function editCard(id: string, fn: (card: Card) => void) {
    update(next => { const card = next.decks[type()].cards.find(card => card.id === id); if (card) fn(card); });
  }
  function editContent<K extends keyof Card['content']>(id: string, key: K, value: Card['content'][K]) {
    editCard(id, card => { card.content[key] = value; });
  }
  function moveCard(id: string, direction: -1 | 1) {
    const index = deck().cards.findIndex(card => card.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= deck().cards.length) return;
    update(next => {
      const cards = next.decks[type()].cards;
      const [card] = cards.splice(index, 1);
      cards.splice(target, 0, card);
    });
  }
  function shareGlobalStyle(next: DeckDocument, style: Design) {
    for (const target of [next.consoleStyle, ...deckTypes.map(type => next.decks[type].style)]) {
      target.console.line = style.console.line;
      target.console.cornerRadius = style.console.cornerRadius;
      target.console.diagonalCut = style.console.diagonalCut;
    }
  }
  function styleChanged(style: Design, layout: DeckType) {
    const clean = cleanStyle(style);
    if (JSON.stringify(clean) !== JSON.stringify(doc().decks[layout].style)) update(next => { next.decks[layout].style = clean; next.mode = clean.mode; shareGlobalStyle(next, clean); });
  }
  function discardOK() { return !dirty() || window.confirm('Discard unsaved changes to this document?'); }
  async function open() {
    if (!desktop || !discardOK()) return;
    try {
      const result = await desktop.open(); if (!result) return;
      const next = documentSchema.parse(JSON.parse(result.text));
      await desktop.useDocument(result.path);
      setImages({}); setImageErrors({});
      setDoc(next); setFile(result.path); setDirty(false); setExpanded(undefined); setUndoDelete(undefined); setEpoch(n => n + 1); setStatus('Document opened');
    } catch (error) { setStatus(`Could not open document: ${String(error)}`); }
  }
  async function save(saveAs = false) {
    if (!desktop) return;
    setBusy(true);
    try {
      const snapshot = doc(); documentSchema.parse(snapshot);
      const result = await desktop.save(JSON.stringify(snapshot, null, 2), saveAs);
      if (result) { setFile(result); if (doc() === snapshot) setDirty(false); setStatus('Document saved'); }
    } catch (error) { setStatus(`Could not save: ${String(error)}`); }
    finally { setBusy(false); }
  }
  async function chooseArtwork(id: string) {
    if (!desktop) return;
    try { const path = await desktop.pickArtwork(); if (path) {
      setImages(cache => { const next = { ...cache }; delete next[path]; return next; });
      setImageErrors(errors => { const next = { ...errors }; delete next[path]; return next; });
      if (type() === 'squadron') update(next => { const source = next.decks.squadron.cards[0]; if (source) source.artwork = { kind: 'file', path }; });
      else editCard(id, card => { card.artwork = { kind: 'file', path }; });
    } }
    catch (error) { setStatus(String(error)); }
  }
  createEffect(() => {
    const paths = new Set(!showsArtwork(type(), doc().mode) ? [] : deck().cards.flatMap(card => card.artwork.kind === 'file' ? [card.artwork.path] : []));
    for (const path of paths) if (desktop && !images()[path] && !imageErrors()[path] && !pending.has(path)) {
      pending.add(path); setLoading(n => n + 1);
      desktop.readArtwork(path).then(prepareArtwork).then(data => setImages(cache => ({ ...cache, [path]: data })))
        .catch(error => setImageErrors(errors => ({ ...errors, [path]: String(error) })))
        .finally(() => { pending.delete(path); setLoading(n => n - 1); });
    }
  });
  const resolveArtwork = (card: Card) => {
    const source = card.artwork;
    if (source.kind === 'none') return '';
    if (source.kind === 'file') return images()[source.path] || '';
    const a = assets();
    return ({ character: a?.defaultArtwork, objective: a?.defaultObjectiveArtwork, overdrive: a?.defaultOverdriveArtwork, vessel: a?.defaultVesselArtwork, squadron: '' })[source.name] || '';
  };
  const renderDocument = debounced(doc);
  const previewPending = () => renderDocument() !== doc();
  const selectedId = createMemo(() => selectedCard()?.id);
  const renderSelectedCard = createMemo(() => renderDocument().decks[type()].cards.find(card => card.id === selectedId()));
  const isCharter = () => tab() === 'charter';
  const isTracker = () => tab() === 'alert';
  const standalone = () => isCharter() || isTracker();
  const tracker = createMemo(() => isTracker() && assets() ? renderAlertTracker(renderDocument(), assets()!, measure) : '');
  const [charterA4, setCharterA4] = createSignal(false);
  async function exportCharterPDF(size: 'A5' | 'A4') {
    setCharterA4(size === 'A4');
    try {
      if (desktop) await exportPDF();
      else window.print();
    } finally { setCharterA4(false); }
  }
  const charter = createMemo(() => isCharter() && assets() && insignia() ? renderCharter(renderDocument(), assets()!, insignia()!, measure) : '');
  const sheets = createMemo(() => !standalone() && assets() ? renderSheets(renderDocument(), type(), assets()!, measure, resolveArtwork) : undefined);
  const printPages = createMemo(() => {
    if (isTracker()) return [centeredPrintPage(tracker(), trackerSize.width, trackerSize.height)];
    if (isCharter()) return [charterA4() ? charterPrintPage(charter()) : charter()];
    return sheets()?.pages || [];
  });
  const singleCard = createMemo(() => {
    const card = renderSelectedCard();
    if (standalone() || !assets() || !card || previewMode() !== 'card') return undefined;
    const snapshot = renderDocument();
    const design = cardDesign(type(), snapshot.decks[type()].style, card, showsArtwork(type(), snapshot.mode) ? resolveArtwork(card) : '');
    design.mode = snapshot.mode;
    return renderCard(design, assets()!, measure, 'selected-card', false, card.artwork.kind === 'none');
  });
  const previewZoom = () => previewMode() === 'sheet' ? sheetZoom() : cardZoom();
  const selectedImageMissing = () => showsArtwork(type(), doc().mode) && selectedCard()?.artwork.kind === 'file' && !resolveArtwork(selectedCard()!);
  async function exportCard(format: 'svg' | 300 | 600) {
    const card = singleCard(); if (!card || selectedImageMissing() || previewPending()) return;
    const name = (selectedCard()?.content.title || 'card').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'card';
    setBusy(true);
    try {
      if (format === 'svg') download(new Blob([card.svg], { type: 'image/svg+xml' }), `${name}.svg`);
      else { const result = await cardPNG(card, format); download(result.blob, `${name}-${format}dpi.png`); }
      setStatus('Card export prepared');
    } catch (error) { setStatus(`Card export failed: ${String(error)}`); }
    finally { setBusy(false); }
  }
  const setPreviewZoom = (value: number) => previewMode() === 'sheet' ? setSheetZoom(value) : setCardZoom(value);
  const selectedExportPage = () => Math.max(1, Math.min(exportPage(), sheets()?.pages.length || 1));
  const sheetExportDisabled = () => busy() || previewPending() || loading() > 0 || missing().length > 0 || !sheets()?.pages.length || !!sheets()?.warnings.length;
  const cardExportDisabled = () => !singleCard() || busy() || previewPending() || selectedImageMissing();
  const missing = () => !showsArtwork(type(), doc().mode) ? [] : deck().cards.filter(card => card.artwork.kind === 'file' && !!imageErrors()[card.artwork.path]);
  async function exportPDF(page?: number) {
    if (!desktop || previewPending()) return;
    if (page !== undefined && (page < 1 || page > (sheets()?.pages.length || 0))) return;
    setBusy(true);
    try { await document.fonts.ready; const result = await desktop.pdf(page); if (result) setStatus(`PDF saved: ${result}`); }
    catch (error) { setStatus(`PDF export failed: ${String(error)}`); }
    finally { setBusy(false); }
  }
  async function exportPagePNG(index: number, dpi: 300 | 600) {
    if (isCharter()) {
      const svg = charter();
      if (!svg || busy() || previewPending()) return;
      return exportSheetImage({ svg, width: 148, height: 210 }, `RPA-A5-${doc().mode}`, dpi, 'Charter');
    }
    const snapshot = sheets();
    if (!snapshot?.pages[index] || snapshot.warnings.length || busy() || previewPending() || loading() || missing().length) return;
    const name = (file().split(/[\\/]/).pop() || 'Overdrive').replace(/\.(overdrive\.)?json$/i, '').replace(/[^a-z0-9_-]+/gi, '-');
    return exportSheetImage({ svg: snapshot.pages[index], width: snapshot.geometry.width, height: snapshot.geometry.height },
      `${name}-${type()}-page-${index + 1}`, dpi, `Page ${index + 1}`);
  }
  async function exportSheetImage(page: Parameters<typeof cardPNG>[0], name: string, dpi: 300 | 600, label: string) {
    setBusy(true);
    try {
      const result = await cardPNG(page, dpi);
      download(result.blob, `${name}-${dpi}dpi.png`);
      setStatus(`${label} PNG prepared · ${result.width} × ${result.height} px`);
    } catch (error) { setStatus(`Page PNG export failed: ${String(error)}`); }
    finally { setBusy(false); }
  }
  const field = (card: () => Card, key: 'title' | 'subtitle' | 'code' | 'heading', name: string) => <label>{name}<input value={card().content[key]} maxLength={key === 'code' ? 100 : 200} onInput={e => editContent(card().id, key, e.currentTarget.value)} /></label>;
  const numberField = (card: () => Card, key: 'movementMin' | 'movementMax' | 'attackValue' | 'attackMin' | 'attackMax' | 'chargeValue' | 'chargeMin' | 'chargeMax', name: string) => <label>{name}<input type="number" min="0" max="99" value={card().content[key]} onChange={e => editContent(card().id, key, Math.max(0, Math.min(99, Math.round(+e.currentTarget.value || 0))))} /></label>;
  return <Show when={!restoring()} fallback={<p class="deck-notice" role="status">Reopening your last document…</p>}><div class="deck-app">
    <header class="deck-toolbar">
      <button disabled={busy()} onClick={async () => { if (discardOK()) { await desktop?.useDocument(null); setDoc(createDocument()); setFile('Untitled document'); setDirty(true); setEpoch(n => n + 1); setExpanded(undefined); setUndoDelete(undefined); } }}>New document</button>
      <button disabled={!desktop || busy()} onClick={open}>Open</button>
      <button disabled={!desktop || busy()} onClick={() => save()}>Save</button>
      <button disabled={!desktop || busy()} onClick={() => save(true)}>Save as</button>
      <span class="document-name" title={file()}>{file().split(/[\\/]/).pop()}{dirty() ? ' •' : ''}</span>
      <nav aria-label="Workspace"><button aria-pressed={tab() === 'style'} onClick={() => setTab('style')}>Style Builder</button><button aria-pressed={tab() !== 'style'} onClick={() => { setConsoleStyle(false); setTab('decks'); }}>Deck Builder</button></nav>
    </header>
    <nav class="deck-tabs" aria-label="Card type"><For each={deckTypes}>{layout => <button aria-pressed={!standalone() && !consoleStyle() && type() === layout} onClick={() => { if (standalone()) setTab('decks'); setConsoleStyle(false); setType(layout); setExpanded(undefined); }}>{deckNames[layout]} <span>{doc().decks[layout].cards.length}</span></button>}</For><Show when={tab() !== 'style'}><button aria-pressed={isCharter()} onClick={() => setTab('charter')}>RPA Charter</button><button aria-pressed={isTracker()} onClick={() => setTab('alert')}>Alert Tracker</button></Show><Show when={tab() === 'style'}><button aria-pressed={consoleStyle()} onClick={() => setConsoleStyle(true)}>Console & systems</button></Show><div class="deck-mode"><button aria-pressed={doc().mode === 'color'} onClick={() => { update(next => { next.mode = 'color'; }); setEpoch(n => n + 1); }}>Full Color</button><button aria-pressed={doc().mode === 'low-color'} onClick={() => { update(next => { next.mode = 'low-color'; }); setEpoch(n => n + 1); }}>Low Color</button><button aria-pressed={doc().mode === 'print'} onClick={() => { update(next => { next.mode = 'print'; }); setEpoch(n => n + 1); }}>Printer-Friendly</button></div></nav>
    <Show when={!desktop}><div class="deck-notice">Desktop preview — open the Electron app to save documents and link local artwork.</div></Show>
    <Show when={isCharter()}>
      <Charter company={doc().charterCompany} edit={name=>update(next=>{ next.charterCompany=name; })}
        entity={doc().charterEntity} editEntity={(key,value)=>update(next=>{ next.charterEntity[key]=value; })}
        url={doc().charterUrl} setUrl={url=>update(next=>{ next.charterUrl=url; })}
        purchased={doc().charterUpgrades} purchase={ids=>update(next=>{ next.charterUpgrades=ids; })}
        closing={doc().charterClosing} editClosing={(key,value)=>update(next=>{ next.charterClosing[key]=value; })}
        reputation={doc().charterReputation}
        setPoints={(i,points)=>update(next=>{ next.charterReputation[i].points=points; })}
        setReward={(i,j,name)=>update(next=>{ next.charterReputation[i].rewards[j]=name; })}
        selected={doc().charterTraits} select={values=>update(next=>{ next.charterTraits=values; })}
        svg={charter()} zoom={sheetZoom()} setZoom={setSheetZoom}
        disabled={busy() || previewPending() || !charter()} exportPDF={exportCharterPDF}
        exportPNG={dpi=>void exportPagePNG(0,dpi)}/>
    </Show>
    <Show when={isTracker()}>
      <div class="charter-workspace">
        <div class="sheet-toolbar">
          <strong>Alert Tracker · {trackerSize.width} × {trackerSize.height} mm</strong>
          <label>Zoom · {sheetZoom()}% <input type="range" min={50} max={300} step={5} value={sheetZoom()} onInput={e=>setSheetZoom(e.currentTarget.valueAsNumber)}/></label>
          <div class="charter-actions">
            <button onClick={()=>setSheetZoom(100)}>Fit strip</button>
            <button disabled={busy() || previewPending() || !tracker()} onClick={()=>desktop ? void exportPDF() : window.print()}>Export A4 PDF</button>
            <For each={[300,600] as const}>{dpi=>
              <button disabled={busy() || previewPending() || !tracker()} onClick={()=>void exportSheetImage({svg:tracker(),...trackerSize},'Alert-Tracker-'+doc().mode,dpi,'Alert Tracker')}>PNG · {dpi} DPI</button>
            }</For>
          </div>
        </div>
        <div class="charter-scroll tracker-scroll">
          <div class="sheet-preview" style={{width:sheetZoom()+'%'}} innerHTML={tracker()}/>
        </div>
      </div>
    </Show>
    <Show when={!standalone()}>
    <Show when={tab() === 'style'} fallback={<div class="deck-workspace">
      <aside class="deck-sidebar">
        <div class="deck-card-actions"><Show when={type() === 'character'}><button onClick={() => { update(next => { applyCrewReference(next.decks.character); next.mode='print'; }); setExpanded(undefined); setSelected(undefined); }}>Load crew reference cards</button></Show><button onClick={() => { const card = createCard(type(), deck().style); card.content.title = 'NEW CARD'; card.content.code=nextCode(type(),deck().cards); if (type() === 'squadron' && deck().cards[0]) card.artwork = structuredClone(deck().cards[0].artwork); update(next => next.decks[type()].cards.push(card)); setExpanded(card.id); }}>New card</button><Show when={undoDelete()}><button onClick={() => { const undo = undoDelete()!; update(next => next.decks[undo.type].cards.splice(undo.index, 0, undo.card)); setUndoDelete(undefined); }}>Undo delete</button></Show></div>
        <For each={deck().cards.map(card => card.id)}>{id => {
          const card = () => deck().cards.find(card => card.id === id)!;
          const artworkDesign = createMemo(() => {
            const snapshot = renderDocument();
            const renderedCard = snapshot.decks[type()].cards.find(card => card.id === id);
            return renderedCard ? cardDesign(type(), snapshot.decks[type()].style, renderedCard, resolveArtwork(renderedCard)) : undefined;
          });
          return <article class="deck-card" classList={{ 'selected-card': selectedCard()?.id === id }}><div class="card-heading-row"><button class="card-heading" aria-expanded={expanded() === id} onClick={() => { setSelected(id); setExpanded(expanded() === id ? undefined : id); }}><span>{card().content.title || 'UNTITLED'}</span><small>×{card().copies}</small><span>{expanded() === id ? '−' : '+'}</span></button><div class="card-order"><button aria-label={`Move ${card().content.title || 'untitled card'} up`} title="Move up" disabled={deck().cards[0]?.id === id} onClick={() => moveCard(id, -1)}>↑</button><button aria-label={`Move ${card().content.title || 'untitled card'} down`} title="Move down" disabled={deck().cards[deck().cards.length - 1]?.id === id} onClick={() => moveCard(id, 1)}>↓</button></div></div>
            <Show when={expanded() === id}><div class="card-editor">
              <div class="card-actions"><button onClick={() => { const copy = structuredClone(card()); copy.id = crypto.randomUUID(); copy.content.title += ' COPY'; copy.content.code=nextCode(type(),deck().cards); update(next => { const cards = next.decks[type()].cards; cards.splice(cards.findIndex(c => c.id === id) + 1, 0, copy); }); setExpanded(copy.id); }}>Duplicate</button><button onClick={() => { const index = deck().cards.findIndex(c => c.id === id); setUndoDelete({ type: type(), index, card: structuredClone(card()) }); update(next => next.decks[type()].cards.splice(index, 1)); setExpanded(undefined); }}>Delete</button></div>
              {field(card, 'title', 'Title')}{field(card, 'subtitle', type() === 'vessel' ? 'Size / category' : 'Category')}{field(card, 'code', 'ID')}
              <Show when={type() === 'character'}><label class="check"><input type="checkbox" checked={card().content.medBay} onChange={e => editContent(id, 'medBay', e.currentTarget.checked)}/>Med Bay slot</label><label class="check"><input type="checkbox" checked={card().content.officer} onChange={e => editContent(id, 'officer', e.currentTarget.checked)}/>Officer</label><Show when={card().content.officer}><label>Command<input type="number" min="0" max="99" value={card().content.command} onChange={e => editContent(id, 'command', Math.max(0, Math.min(99, Math.round(+e.currentTarget.value || 0))))}/></label></Show></Show>
              <Show when={type() === 'character'}><label class="check"><input type="checkbox" checked={card().content.tags.includes('hub')} onChange={e => editContent(id, 'tags', e.currentTarget.checked ? [...card().content.tags.filter(tag => tag !== 'hub'), 'hub'] : card().content.tags.filter(tag => tag !== 'hub'))}/>Hub</label></Show>
              <label>Copies<input type="number" min="1" max="100" value={card().copies} onChange={e => editCard(id, card => { card.copies = Math.min(100, Math.max(1, Math.round(+e.currentTarget.value || 1))); })}/></label>
              <Show when={type() === 'character' || type() === 'overdrive'}><fieldset><legend>Traits</legend><For each={traits}>{trait => <label class="check"><input type="checkbox" checked={card().content.traits.includes(trait)} onChange={e => editContent(id, 'traits', e.currentTarget.checked ? type() === 'overdrive' ? [trait] : [...card().content.traits, trait] : card().content.traits.filter(t => t !== trait))}/>{trait}</label>}</For></fieldset></Show>
              <Show when={type() === 'objective' || type() === 'vessel'}><label>Shields<select value={card().content.points} onChange={e => editContent(id, 'points', e.currentTarget.value)}><For each={[1,2,3,4,5,6,7,8,9]}>{n => <option value={n}>{n}</option>}</For></select></label></Show>
              <Show when={type() !== 'squadron'}><Show when={type() === 'vessel'} fallback={<>{field(card, 'heading', 'Effect heading')}<label>Rules · Ctrl+B for bold<textarea rows="7" value={card().content.body} onKeyDown={e => boldShortcut(e, value => editContent(id, 'body', value))} onInput={e => editContent(id, 'body', e.currentTarget.value)}/></label></>}>
                <div class="field-pair">{numberField(card, 'movementMin', 'Move minimum')}{numberField(card, 'movementMax', 'Move maximum')}</div>
                <For each={['normal', 'charge'] as const}>{kind => {
                  const enabled = kind === 'normal' ? 'attackEnabled' : 'chargeEnabled';
                  const keyword = kind === 'normal' ? 'keywords' : 'chargeKeywords';
                  return <fieldset class="vessel-action-editor"><label class="check"><input type="checkbox" checked={card().content[enabled]} onChange={e => editContent(id, enabled, e.currentTarget.checked)}/>{kind === 'normal' ? 'Normal action' : 'Charged action'}</label>
                    <Show when={card().content[enabled]}><details open><summary>Attack settings</summary>
                      {numberField(card, kind === 'normal' ? 'attackValue' : 'chargeValue', 'Attack value')}
                      <div class="field-pair">{numberField(card, kind === 'normal' ? 'attackMin' : 'chargeMin', 'Range minimum')}{numberField(card, kind === 'normal' ? 'attackMax' : 'chargeMax', 'Range maximum')}</div>
                      <label>Keywords · Ctrl+B for bold<textarea rows="3" value={card().content[keyword]} onKeyDown={e => boldShortcut(e, value => editContent(id, keyword, value))} onInput={e => editContent(id, keyword, e.currentTarget.value)}/></label>
                    </details></Show>
                  </fieldset>;
                }}</For>
              </Show></Show>
              <Show when={type() !== 'squadron' || deck().cards[0]?.id === id} fallback={<p>Image and placement follow {deck().cards[0]?.content.code || 'the first Squadron card'}. Edit the image there.</p>}>
              <Show when={type() === 'squadron'}><p>Image, zoom, rotation and placement apply to every Squadron card.</p></Show>
              <label>Artwork<span class="artwork-path">{card().artwork.kind === 'file' ? (card().artwork as { path: string }).path : card().artwork.kind === 'bundled' ? 'Bundled example' : 'None'}</span></label>
              <div class="card-actions"><button disabled={!desktop} onClick={() => chooseArtwork(id)}>{type() === 'squadron' ? 'Choose shared image' : 'Choose local image'}</button><button onClick={() => type() === 'squadron' ? update(next => { const source = next.decks.squadron.cards[0]; if (source) source.artwork = { kind: 'none' }; }) : editCard(id, card => { card.artwork = { kind: 'none' }; })}>Remove</button></div>
              <Show when={assets() && artworkDesign()?.content[type()].artwork}><ImagePositioner assets={assets()!} design={artworkDesign()!} onMove={(x, y) => editCard(id, card => { card.content.imageOffsetX = x; card.content.imageOffsetY = y; })}/></Show>
              <label>Image zoom · {card().content.imageZoom}%<input aria-label="Image zoom" type="range" min="25" max="300" value={card().content.imageZoom} onInput={e => editContent(id, 'imageZoom', +e.currentTarget.value)}/></label>
              <For each={['imageRotation'] as const}>{key => <label>{key === 'imageRotation' ? 'Rotation' : key === 'imageOffsetX' ? 'X offset' : 'Y offset'} · {card().content[key]}{key === 'imageRotation' ? '°' : '%'}<input type="range" min={-180} max={180} value={card().content[key]} onInput={e => editContent(id, key, +e.currentTarget.value)}/></label>}</For>
              <button onClick={() => editCard(id, card => { Object.assign(card.content, { imageZoom: 100, imageRotation: 0, imageOffsetX: 0, imageOffsetY: 0, imageHorizontal: 'center', imagePosition: 50, imageFit: 'cover' }); })}>Reset image placement</button>
              </Show>
            </div></Show>
          </article>;
        }}</For>
        <Show when={!deck().cards.length}><p class="empty-deck">No cards yet. Add a new card to begin.</p></Show>
      </aside>
      <main class="sheet-workspace">
        <div class="sheet-pages" ref={observeSheetWidth}><Show when={previewMode() === 'sheet'} fallback={<Show when={singleCard()} fallback={<p class="empty-deck">Add a card to preview it here.</p>}><figure style={{ width: `${Math.min(sheetWidth(), type() === 'overdrive' ? 500 : 850) * cardZoom() / 100}px` }}><figcaption>{selectedCard()?.content.title || 'UNTITLED'}</figcaption><div class="individual-card-preview" innerHTML={singleCard()?.svg || ''}/></figure></Show>}><For each={sheets()?.pages || []}>{(svg, index) => <figure style={{ width: `${Math.min(sheetWidth(), 794) * sheetZoom() / 100}px` }}><figcaption>Page {index() + 1}</figcaption><div class="sheet-preview" classList={{ 'sheet-preview-upright': !!sheets()?.geometry.rotate }} style={sheets()?.geometry.rotate ? { 'aspect-ratio': `${sheets()!.geometry.height} / ${sheets()!.geometry.width}`, '--sheet-portrait-width': `${100 * sheets()!.geometry.width / sheets()!.geometry.height}%` } : undefined} innerHTML={svg}/></figure>}</For></Show></div>
      </main>
      <aside class="preview-controls" aria-label="Preview and export controls">
        <div class="sheet-toolbar"><label>Paper<select value={doc().paper} onChange={e => update(next => { next.paper = e.currentTarget.value as DeckDocument['paper']; })}><option value="a4">A4</option><option value="letter">US Letter</option></select></label><label>Bleed<select value={doc().bleed} onChange={e => update(next => { next.bleed = +e.currentTarget.value as 3 | 5; })}><option value="5">5 mm</option><option value="3">3 mm</option></select></label><label class="check"><input type="checkbox" checked={doc().cropSheet} onChange={e => update(next => { next.cropSheet = e.currentTarget.checked; })}/>Crop outer margins</label><Show when={doc().cropSheet}><label>PDF page size (%)<input aria-label="PDF page size percent" type="number" min="1" max="100" step="0.1" value={doc().cropPagePercent} onChange={e => { const value=e.currentTarget.valueAsNumber; if(Number.isFinite(value)&&value>0&&value<=100) update(next=>{next.cropPagePercent=value;}); }}/></label><span>Fit compensation: {(10000/doc().cropPagePercent).toFixed(1)}%</span></Show><span>{sheets()?.geometry.capacity || 0} cards / sheet · {sheets()?.pages.length || 0} pages</span></div>

        <Show when={loading() > 0}><p class="deck-notice">Loading local artwork…</p></Show>
        <For each={missing()}>{card => <p class="deck-notice">Missing image for {card.content.title}. Choose its replacement in the card editor.</p>}</For>
        <For each={sheets()?.warnings || []}>{warning => <p class="deck-notice">{warning}</p>}</For>
        <div class="sheet-zoom"><label>{previewMode() === 'sheet' ? 'Sheet' : 'Card'} zoom · {previewZoom()}%<input aria-label="Preview zoom" type="range" min="50" max="300" step="5" value={previewZoom()} onInput={e => setPreviewZoom(+e.currentTarget.value)}/></label><button onClick={() => setPreviewZoom(100)}>Fit {previewMode()}</button></div>
        <nav class="preview-switch" aria-label="Deck preview"><button aria-pressed={previewMode() === 'card'} onClick={() => setPreviewMode('card')}>Card</button><button aria-pressed={previewMode() === 'sheet'} onClick={() => setPreviewMode('sheet')}>Sheet</button></nav>
        <fieldset class="deck-exports"><legend>Export</legend>
          <button disabled={!desktop || sheetExportDisabled()} onClick={() => void exportPDF()}>Deck PDF</button>
          <Show when={previewMode() === 'sheet'} fallback={<>
            <button disabled={cardExportDisabled()} onClick={() => void exportCard('svg')}>SVG</button>
            <button disabled={cardExportDisabled()} onClick={() => void exportCard(300)}>PNG · 300 DPI</button>
            <button disabled={cardExportDisabled()} onClick={() => void exportCard(600)}>PNG · 600 DPI</button>
          </>}>
            <label>Page<select aria-label="Page to export" value={selectedExportPage()} disabled={!sheets()?.pages.length} onChange={e => setExportPage(+e.currentTarget.value)}><For each={sheets()?.pages || []}>{(_, index) => <option value={index() + 1}>{index() + 1}</option>}</For></select></label>
            <button disabled={!desktop || sheetExportDisabled()} onClick={() => void exportPDF(selectedExportPage())}>Page PDF</button>
            <button disabled={sheetExportDisabled()} onClick={() => void exportPagePNG(selectedExportPage() - 1, 300)}>PNG · 300 DPI</button>
            <button disabled={sheetExportDisabled()} onClick={() => void exportPagePNG(selectedExportPage() - 1, 600)}>PNG · 600 DPI</button>
          </Show>
        </fieldset>
        <Show when={doc().cropSheet}><details class="crop-details"><summary>Crop details</summary><p class="deck-notice">Page boundary reduced to {doc().cropPagePercent}% of paper; card size, spacing and cards per sheet stay unchanged. Remaining outer bleed is preserved. Exported page: {sheets()?.geometry.width.toFixed(1)} × {sheets()?.geometry.height.toFixed(1)} mm. Use Fit to A4 at the library.</p></details></Show>
      </aside>
    </div>}>
      <Show when={consoleStyle()} fallback={<Show keyed when={`${type()}-${epoch()}`}>{key => { const layout = key.split('-')[0] as DeckType; return <div class="desktop-style"><Studio initialDesign={{ ...doc().decks[layout].style, mode: doc().mode }} lockedLayout={layout} onChange={style => styleChanged(style, layout)}/></div>; }}</Show>}><Show keyed when={`console-${epoch()}`}>{key => <div class="desktop-style" data-preview-key={key}><Studio initialDesign={{ ...doc().consoleStyle, layout: 'console', mode: doc().mode }} lockedLayout="console" onChange={style => { const clean = cleanStyle(style); if (JSON.stringify(clean) !== JSON.stringify(doc().consoleStyle)) update(next => { next.consoleStyle = clean; next.mode = clean.mode; shareGlobalStyle(next, clean); }); }}/></div>}</Show></Show>
    </Show>
    </Show>
    <footer class="deck-status" role="status">{busy() ? 'Working…' : status() || (dirty() ? 'Unsaved changes' : 'All changes saved')}<span>Artwork stays on your computer</span></footer>
    <div class="deck-print"><For each={printPages()}>{svg => <div class="deck-print-page" innerHTML={namespaceSvg(svg, "print")}/>}</For></div>
    <style>{standalone() ? `@media print { @page { size: ${isTracker() || charterA4() ? '210mm 297mm' : '148mm 210mm'}; margin: 0; } }` : tab() === 'decks' ? `@media print { @page { size: ${sheets()?.geometry.width || 210}mm ${sheets()?.geometry.height || 297}mm; margin: 0; } }` : ''}</style>
  </div></Show>;
}
