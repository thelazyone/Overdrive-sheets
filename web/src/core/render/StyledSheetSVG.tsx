import { createMemo, createResource, createUniqueId, Show } from 'solid-js';
import type { Ship } from '../schema';
import type { SheetMode } from './ShipSVG';
import type { TilePage } from './modularTiles';
import { loadAssets } from '../../studio/assets';
import { createMeasure } from '../../studio/measure';
import { renderStyledSheet, type SheetColorMode } from './styledSheet';

export function StyledSheetSVG(props: { ship: Ship; mode: SheetMode; color: SheetColorMode; page?: TilePage }) {
  const [assets] = createResource(loadAssets), prefix = `sheet-${createUniqueId()}`;
  const measure = createMeasure();
  const result = createMemo(() => assets() ? renderStyledSheet(props.ship, props.mode, assets()!, measure, props.color, props.page, prefix) : undefined);
  return <Show when={!assets.error} fallback={<p role="alert">Unable to load sheet fonts: {String(assets.error)}</p>}>
    <Show when={result()} fallback={<p>Loading sheet fonts…</p>}>{sheet => <>
      <div class="styled-sheet-svg" style={{width:'100%',height:'100%'}} innerHTML={sheet().svg.replace(/width="210mm" height="148mm"/, 'width="100%" height="100%"')}/>
      <Show when={sheet().warnings.length}><details class="styled-sheet-warnings"><summary>Layout notes ({sheet().warnings.length})</summary>{sheet().warnings.map(note => <p>{note}</p>)}</details></Show>
    </>}</Show>
  </Show>;
}
