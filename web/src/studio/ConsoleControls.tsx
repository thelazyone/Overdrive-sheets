import { GlobalStyleControls } from './GlobalStyleControls';
import { For } from 'solid-js';
import { reconcile, type SetStoreFunction } from 'solid-js/store';
import { newDesign, type Design } from './model';
import { consoleSchema, consoleShips, systemSamples, systemSize, consoleSystemGeometry } from './console-model';
export function ConsoleControls(props: { design: Design; setDesign: SetStoreFunction<Design> }) {
  const p = () => props.design.console;
  const slider = (key: 'cornerRadius' | 'titleSize' | 'bodySize' | 'iconSize' | 'railInset' | 'line' | 'markerWidth' | 'actionGap' | 'headingSize' | 'featureSize' | 'miniSize' | 'labelSize' | 'cross' | 'crossGap' | 'slotLineBleed' | 'classBandHeight' | 'sizeLabelSize', label: string, min: number, max: number, step = .1) => <label class="range-label"><span>{label}<output>{p()[key]} mm</output></span><input aria-label={label} type="range" min={min} max={max} step={step} value={p()[key]} onInput={e => props.setDesign('console', key, +e.currentTarget.value)}/></label>;
  return <>
    <details open><summary>Console & systems<span class="chevron">⌄</span></summary><div class="detail-content">
      <label>Ship preview<select value={p().ship} onChange={e => props.setDesign('console', { ship: e.currentTarget.value, sample: '' })}><For each={consoleShips}>{s => <option value={s.id}>{s.name}</option>}</For></select></label>
      <label>Ship name<input value={props.design.content.console.title} maxLength={200} onInput={e => props.setDesign('content', 'console', 'title', e.currentTarget.value)}/></label>
      <label class="check"><input type="checkbox" checked={p().filled} onChange={e => props.setDesign('console', 'filled', e.currentTarget.checked)}/>Preview fitted slots</label>
      <label>System preview<select value={p().sample} onChange={e => props.setDesign('console', 'sample', e.currentTarget.value)}><option value="">Default systems</option><For each={systemSamples(p().ship)}>{s => <option value={s.id}>{s.system.name}</option>}</For></select></label>
      <p class="console-note">Side systems: {consoleSystemGeometry(p().railInset).widths.left.toFixed(2)} mm wide; center: {consoleSystemGeometry(p().railInset).widths.core.toFixed(2)} mm. Height: {systemSize.height.toFixed(2)} mm. Engine: {systemSize.engineHeight.toFixed(2)} mm tall. Preview content comes from the ship catalog.</p>
    </div></details>
    <GlobalStyleControls design={props.design} setDesign={props.setDesign}/>
    <details open><summary>System style<span class="chevron">⌄</span></summary><div class="detail-content">
      {slider('featureSize', 'System titles / ship class size', 1.6, 4)}{slider('bodySize', 'System body size', 1.4, 5)}{slider('iconSize', 'Action / damage symbol size', 2, 6)}
      {slider('railInset', 'System rail inset', .5, 5)}{slider('markerWidth', 'Position bar width', 1.5, 4)}
      {slider('labelSize', 'Feature outline label size', 1, 2.5)}{slider('cross', 'Cross size', 0, 1.2, .05)}{slider('crossGap', 'Cross clearance', 0, 1.2, .05)}
      <label class="check"><input type="checkbox" checked={p().markers} onChange={e => props.setDesign('console', 'markers', e.currentTarget.checked)}/>Left / centre / right markers</label>
      <label>Crew symbol colour<input type="color" value={p().crewColor} onInput={e => props.setDesign('console', 'crewColor', e.currentTarget.value)}/></label>
    </div></details>
    <details><summary>Console style<span class="chevron">⌄</span></summary><div class="detail-content">{slider('headingSize', 'Ship heading size', 3, 8)}{slider('classBandHeight', 'Ship class band height', 3, 9)}{slider('sizeLabelSize', 'Ship size label', .6, 2, .05)}{slider('featureSize', 'Ship class / system title size', 1.6, 4)}</div></details>
    <div class="console-reset-actions">
      <button title="Restore console appearance defaults; keep the ship, name, and preview selection." onClick={() => {
        const { ship, sample, output, filled } = p();
        props.setDesign('console', { ...consoleSchema.parse({}), ship, sample, output, filled });
      }}>Reset style ↺</button>
      <button title="Restore all defaults for this console template, including Opulence Freighter and its preview settings." onClick={() => props.setDesign(reconcile({ ...newDesign(), layout: 'console' }))}>Reset everything ↺</button>
    </div>
  </>;
}
