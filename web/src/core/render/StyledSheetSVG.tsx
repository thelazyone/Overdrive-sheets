import { createEffect, createMemo, createResource, createUniqueId, Show } from 'solid-js';
import type { Ship } from '../schema';
import type { SheetMode } from './ShipSVG';
import type { TilePage } from './modularTiles';
import { loadAssets } from '../../studio/assets';
import { createMeasure } from '../../studio/measure';
import { renderStyledSheet, type SheetColorMode } from './styledSheet';

export function StyledSheetSVG(props: { ship: Ship; mode: SheetMode; color: SheetColorMode; page?: TilePage; bleed?: boolean; onWarnings?: (notes: string[]) => void }) {
  const [assets] = createResource(loadAssets), prefix = `sheet-${createUniqueId()}`;
  const measure = createMeasure();
  const result = createMemo(() => assets() ? renderStyledSheet(props.ship, props.mode, assets()!, measure, props.color, props.page, prefix, props.bleed) : undefined);
  const previewSvg = createMemo(() => {
    const sheet = result();
    if (!sheet) return '';
    return sheet.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%" height="auto"');

  });
  createEffect(() => props.onWarnings?.(result()?.warnings || []));
  return <Show when={!assets.error} fallback={<p role="alert">Unable to load sheet fonts: {String(assets.error)}</p>}>
    <Show when={result()} fallback={<p>Loading sheet fonts…</p>}><>
      <div class="styled-sheet-svg" style={{width:'100%'}} innerHTML={previewSvg()}/>

    </></Show>
  </Show>;
}
