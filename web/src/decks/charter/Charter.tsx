import { createSignal, For, onCleanup } from 'solid-js';
import { dataURL } from '../../studio/assets';
import { traits } from '../../studio/model';
import { connected, spent, upgrades } from '../../charter/model';
import { charterUpgradeTitle } from './render';
import { charterTotals, stakeholders, rewardSteps, charterUrl, defaultCharterUrl, entityFields, type CharterEntity, type DeckDocument } from '../model';
import signature from './slarti_signature.jpg?inline';
import rpa from './rpa.png?inline';
import guild from './trading-guild.png?inline';
import armada from './armada.png?inline';
import union from './union.png?inline';

// SVG rendered as a standalone image cannot load external files, including Vite dev URLs.
export async function loadInsignia() {
  const [authority, officer, ...stakeholders] = await Promise.all(
    [rpa, signature, guild, armada, union].map(async source => {
      if (source.startsWith('data:')) return source;
      const response = await fetch(source);
      if (!response.ok) throw new Error('Could not load charter logos or signature.');
      return dataURL(await response.blob());
    })
  );
  return { rpa: authority, signature: officer, stakeholders };
}

export function Charter(props: {
  purchased:string[]; purchase:(ids:string[])=>void;
  reputation:DeckDocument['charterReputation'];
  setPoints:(i:number,points:number)=>void;
  setReward:(i:number,j:number,name:string)=>void;
  closing:DeckDocument['charterClosing'];
  editClosing:(key:keyof DeckDocument['charterClosing'],value:string)=>void;
  entity: CharterEntity;
  editEntity: (key:keyof CharterEntity,value:string)=>void;
  selected: DeckDocument['charterTraits'];
  select: (values:DeckDocument['charterTraits'])=>void;
  url:string; setUrl:(url:string)=>void;
  company: string; edit: (name:string)=>void; svg: string; disabled:boolean;
  exportPDF: (size:'A5'|'A4')=>void; exportPNG:(dpi:300|600)=>void; zoom:number; setZoom:(value:number)=>void;
}) {
  const [loading,setLoading]=createSignal(false);
  const exportDisabled=()=>loading() || props.disabled || !charterUrl(props.url);
  const [error,setError]=createSignal('');
  let disposed=false;
  onCleanup(()=>{ disposed=true; });
  async function loadLogo(input:HTMLInputElement) {
    const file=input.files?.[0];
    if (!file) return;
    input.value='';
    setError('');
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>8*1024*1024) {
      setError('Choose a PNG, JPEG or WebP up to 8 MB.');
      return;
    }
    setLoading(true);
    try {
      const source=await dataURL(file);
      if (!disposed) props.editEntity('logo',source);
    } catch { setError('Could not read this logo. Choose another image.'); }
    finally { setLoading(false); }
  }
  return <div class="charter-layout">
    <aside class="deck-sidebar">
      <div class="card-editor">
        <h3>RPA Charter</h3>
        <label>Company name<input value={props.company} maxlength={60} placeholder="Leave blank to write in" onInput={e=>props.edit(e.currentTarget.value)}/></label>
        <fieldset>
          <legend>Entity record</legend>
          <label>Entity logo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={loading()} onChange={e=>void loadLogo(e.currentTarget)}/></label>
          {loading() && <small>Loading logo…</small>}
          {error() && <p role="alert">{error()}</p>}
          {props.entity.logo && <button onClick={()=>props.editEntity('logo','')} disabled={loading()}>Restore Guild logo</button>}
          <For each={entityFields}>{([key,name])=>
            <label>{name}<input maxlength={60} placeholder="Undeclared" value={props.entity[key]} onInput={e=>props.editEntity(key,e.currentTarget.value)}/></label>
          }</For>
        </fieldset>
        <fieldset>
          <legend>Operational specializations · {props.selected.length}/2</legend>
          <For each={traits}>{trait => {
            const checked = () => props.selected.includes(trait);
            return <label class="check"><input type="checkbox" checked={checked()}
              disabled={!checked() && props.selected.length===2}
              onChange={e=>props.select(e.currentTarget.checked ? [...props.selected,trait] : props.selected.filter(t=>t!==trait))}/>
              {trait}</label>;
          }}</For>
        </fieldset>
        <fieldset>
          <legend>Charter upgrades · {spent(props.purchased)} credits</legend>
          <small>Choose a connected upgrade. Removing its last prerequisite clears it too.</small>
          <For each={upgrades}>{u=>
            <label class="check"><input type="checkbox" data-purchase={u.id} checked={props.purchased.includes(u.id)}
              disabled={!u.parents.some(id=>props.purchased.includes(id))}
              onChange={e=>props.purchase(connected(e.currentTarget.checked ? [...props.purchased,u.id] : props.purchased.filter(id=>id!==u.id)))}/>
              {charterUpgradeTitle(u)}</label>
          }</For>
        </fieldset>
        <fieldset>
          <legend>Stakeholders reputation</legend>
          <small>Preview unlocks at {rewardSteps.join(' / ')} points. Unnamed permits display as Undefined.</small>
          <For each={stakeholders}>{(name,i)=>
            <div>
              <label>{name} · {props.reputation[i()].points}/10
                <input type="range" min="0" max="10" step="1" value={props.reputation[i()].points}
                  onInput={e=>props.setPoints(i(),e.currentTarget.valueAsNumber)}/>
              </label>
              <For each={rewardSteps}>{(step,j)=>
                <input type="text" maxlength={48} placeholder={step+' points · Permit name'} aria-label={name+' reward at '+step+' points'}
                  value={props.reputation[i()].rewards[j()]} onInput={e=>props.setReward(i(),j(),e.currentTarget.value)}/>
              }</For>
            </div>
          }</For>
        </fieldset>
        <fieldset>
          <legend>Cumulative operational results</legend>
          <For each={charterTotals}>{([key,title])=>
            <label>{title}<input type="text" inputmode="numeric" maxlength={6} placeholder="Leave blank to write in"
              value={props.closing[key]} onInput={e=>{
                const input=e.currentTarget;
                input.value=input.value.replace(/\D/g,'');
                props.editClosing(key,input.value);
              }}/></label>
          }</For>
        </fieldset>
        <label>QR destination<input type="url" maxlength={2048} value={props.url} onInput={e=>props.setUrl(e.currentTarget.value)} /></label>
        {!charterUrl(props.url) && <p role="alert">Enter a full http or https address to export.</p>}
        <button onClick={()=>props.setUrl(defaultCharterUrl)}>Reset to console builder</button>
      </div>
    </aside>
    <div class="charter-workspace">
    <div class="sheet-toolbar">
      <strong>A5 · 148 × 210 mm</strong>
      <label>Zoom · {props.zoom}% <input type="range" min={50} max={300} step={5} value={props.zoom} onInput={e=>props.setZoom(e.currentTarget.valueAsNumber)}/></label>
      <div class="charter-actions">
        <button onClick={()=>props.setZoom(100)}>Fit sheet</button>
        <button disabled={exportDisabled()} onClick={()=>props.exportPDF('A5')}>Export A5 PDF</button>
        <button disabled={exportDisabled()} onClick={()=>props.exportPDF('A4')} title="A5 centered on A4 with crop marks">Export A4 PDF</button>
        <For each={[300,600] as const}>{dpi=>
          <button disabled={exportDisabled()} onClick={()=>props.exportPNG(dpi)}>PNG · {dpi} DPI</button>
        }</For>
      </div>
    </div>
    <div class="charter-scroll">
      <div class="sheet-preview" style={{width:`calc(min(100cqw, 70.476cqh) * ${props.zoom/100})`}} innerHTML={props.svg}/>
    </div>
    </div>
  </div>;
}
