import { createMemo } from 'solid-js';
import { renderCard } from '../studio/render';
import type { Assets } from '../studio/assets';
import type { Design } from '../studio/model';
import { createMeasure } from '../studio/measure';

export function ImagePositioner(props: { design: Design; assets: Assets; onMove: (x: number, y: number) => void }) {
  const measure = createMeasure();
  const preview = createMemo(() => {
    const result = renderCard({ ...props.design, mode: 'color' }, props.assets, measure, 'image-positioner');
    const frame = result.imageFrame;
    if (!frame) return '';
    return result.svg.replace(/<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${frame.x} ${frame.y} ${frame.width} ${frame.height}" width="${frame.width}" height="${frame.height}">`);
  });
  let drag: { id: number; x: number; y: number; offsetX: number; offsetY: number; width: number; height: number } | undefined;
  const clamp = (value: number) => Math.max(-1000, Math.min(1000, Math.round(value * 10) / 10));
  return <div class="image-position-control">
    <div class="image-positioner" role="img" aria-label="Drag artwork to reposition" tabIndex={0}
      onPointerDown={e => {
        if (e.button !== 0) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        const content = props.design.content[props.design.layout];
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, offsetX: content.imageOffsetX, offsetY: content.imageOffsetY, width: bounds.width, height: bounds.height };
        e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
      }}
      onPointerMove={e => {
        if (!drag || drag.id !== e.pointerId) return;
        props.onMove(clamp(drag.offsetX + (e.clientX - drag.x) / drag.width * 100), clamp(drag.offsetY + (e.clientY - drag.y) / drag.height * 100));
      }}
      onPointerUp={() => { drag = undefined; }} onPointerCancel={() => { drag = undefined; }} onLostPointerCapture={() => { drag = undefined; }}
      onKeyDown={e => {
        const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = directions[e.key]; if (!direction) return;
        e.preventDefault(); const content = props.design.content[props.design.layout]; const step = e.shiftKey ? 5 : 1;
        props.onMove(clamp(content.imageOffsetX + direction[0] * step), clamp(content.imageOffsetY + direction[1] * step));
      }}><div innerHTML={preview()}/></div>
    <small>Drag to position · arrow keys to nudge</small>
  </div>;
}
