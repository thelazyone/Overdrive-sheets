import type { SetStoreFunction } from 'solid-js/store';
import type { Design } from './model';
export function GlobalStyleControls(props: { design: Design; setDesign: SetStoreFunction<Design> }) {
  const slider = (key: 'cornerRadius' | 'diagonalCut' | 'line', label: string, min: number, max: number) => <label class="range-label"><span>{label}<output>{props.design.console[key]} mm</output></span><input aria-label={label} type="range" min={min} max={max} step=".01" value={props.design.console[key]} onInput={e => props.setDesign('console', key, +e.currentTarget.value)}/></label>;
  return <details open><summary>Global style<span class="chevron">⌄</span></summary><div class="detail-content">{slider('cornerRadius', 'Shared corner radius', 0, .5)}{slider('diagonalCut', 'Diagonal cut size', 0, 2)}{slider('line', 'Line thickness', .08, .4)}</div></details>;
}
