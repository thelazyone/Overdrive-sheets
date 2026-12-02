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
    let svg = sheet.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%" height="auto"');
    if (props.bleed) {
      const boxes = props.page?.map(({x, y, box}) => ({x, y, width: box.width, height: box.height})) || [{x:0, y:0, width:210, height:148}];
      const marks = boxes.map(({x, y, width, height}) => {
        const r = x+width, bottom = y+height;
        return `M${x-4} ${y}H${x-1}M${x} ${y-4}V${y-1}M${r+1} ${y}H${r+4}M${r} ${y-4}V${y-1}M${x-4} ${bottom}H${x-1}M${x} ${bottom+1}V${bottom+4}M${r+1} ${bottom}H${r+4}M${r} ${bottom+1}V${bottom+4}`;
      }).join('');
      svg = svg.replace('</svg>', `<g data-preview-cut-lines="true" fill="none" pointer-events="none"><path d="${marks}" stroke="#fff" stroke-width=".2"/></g></svg>`);
    }
    return svg;
  });
  createEffect(() => props.onWarnings?.(result()?.warnings || []));
  return <Show when={!assets.error} fallback={<p role="alert">Unable to load sheet fonts: {String(assets.error)}</p>}>
    <Show when={result()} fallback={<p>Loading sheet fonts…</p>}><>
      <div class="styled-sheet-svg" style={{width:'100%'}} innerHTML={previewSvg()}/>

    </></Show>
  </Show>;
}
