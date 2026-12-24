import assert from 'node:assert/strict';
import {cargoLabel,parseShipDocument,exportShipDocument} from '../src/core/schema';
import {applyClassCargo,PRESETS} from '../src/presets';
import { consoleShips, consoleSystemGeometry, systemSize } from '../src/studio/console-model';
import { renderStyledSheet, styledModularPages, sheetDesign } from '../src/core/render/styledSheet';
import { collectModularTiles } from '../src/core/render/modularTiles';
import {shieldSteps} from '../src/core/render/shieldTrack';
const assets = {icons: {}, css: ''};
const capacities:Record<string,number> = {
  hierarchy_gunship:3, opulence_freighter:10, salvation_utility_vessel:5,
  providence_salvager:5, contemplation_escort_vessel:6, schooner:3, vigilance:5, pirate_scoop:4,
};
for (const {id,ship} of consoleShips) assert.equal(ship.cargoCapacity,capacities[id],id);
const measure = (text: string, size: number) => text.length*size*.5;
const surveyor=consoleShips.find(entry=>entry.id==='schooner')!.ship;
const layout=Object.values(surveyor.sections).map(refs=>refs.map(ref=>ref.kind==='slot'?ref.label:ref.system.name));
assert.deepEqual(layout,[['Point-Defense','Hull'],['Effectors','Control Bridge','Secondary Fusor','Engine'],['Systems','Systems']]);
assert.equal(surveyor.quarters.med_bay,1);
const surveyEngine=surveyor.sections.core.at(-1)!;
assert.ok(surveyEngine.kind==='system' && surveyEngine.system.kind==='engine');
assert.deepEqual(surveyEngine.system.speed_slots.map(s=>s.rotation),['90°','90°']);
const bolts=(segments:number[])=>shieldSteps(segments).flatMap((step,i)=>step==='recharge'?[i]:[]);
assert.deepEqual(bolts(surveyor.shields.front),[2,4,5,6]);
assert.deepEqual(bolts(surveyor.shields.rear),[2,3,4]);
assert.equal(surveyor.reactor.circles,4);
assert.equal(surveyor.reactor.rules,'Energy Production: 2');
assert.equal(surveyor.quarters.rules,'Crew: 3');
for (const [id, name] of [['schooner','Field Extender'], ['hierarchy_gunship','Shield Generator']]) {
  const ship = structuredClone(consoleShips.find(entry=>entry.id===id)!.ship);
  const slot = Object.values(ship.sections).flat().find(ref=>ref.kind==='slot' && ref.options.some(o=>o.name===name));
  assert.ok(slot?.kind==='slot');
  slot.selectedIndex = slot.options.findIndex(o=>o.name===name);
  for (const mode of ['color','print'] as const) {
    const {svg,warnings} = renderStyledSheet(ship,'custom',assets,measure,mode);
    assert.deepEqual(warnings.filter(w=>w.startsWith(name+':')),[]);
    if (name==='Field Extender') {
      assert.ok(svg.includes('>Displace (S) 2 DU.</text>'));
      assert.ok(svg.includes('>Gain +1 Control'));
    } else assert.ok(svg.includes('data-system-shield-track="horizontal"'));
  }
}
for(const mode of ['color','print'] as const){
  const {svg}=renderStyledSheet(surveyor,'custom',assets,measure,mode);
  assert.equal(svg.match(/data-shield-energy="true"/g)?.length,7);
  assert.ok(svg.includes('CARGO (3)'));
}
for (const [id,bonus,count] of [['hierarchy_gunship',2,2],['salvation_utility_vessel',4,1],['providence_salvager',4,1]] as const) {
  const ship = structuredClone(consoleShips.find(entry=>entry.id===id)!.ship);
  ship.presetId=id;
  const slots=Object.values(ship.sections).flat().filter(ref=>ref.kind==='slot');
  for(const slot of slots) slot.selectedIndex=null;
  let installed=0;
  for(const slot of slots){
    const index=slot.options.findIndex(s=>s.cargoBonus===bonus);
    if(index<0)continue;
    slot.selectedIndex=index;
    const label='CARGO ('+(capacities[id]+bonus*(++installed))+')';
    for(const mode of ['color','print'] as const){
      assert.ok(renderStyledSheet(ship,'custom',assets,measure,mode).svg.includes(label));
      assert.ok(renderStyledSheet(ship,'modular',assets,measure,mode).svg.includes('CARGO ('+capacities[id]+')'));
    }
    const flat=exportShipDocument(ship);
    assert.equal(cargoLabel(parseShipDocument(flat)),label);
    assert.equal(cargoLabel(parseShipDocument(flat,PRESETS.map(p=>({id:p.id,raw:p.data})))),label);
    const old=parseShipDocument(flat);
    delete old.cargoCapacity;
    for(const r of Object.values(old.sections).flat()) if(r.kind==='system') delete r.system.cargoBonus;
    applyClassCargo(old,id);
    assert.equal(cargoLabel(old),label);
  }
  assert.equal(installed,count);
  for(const slot of slots)slot.selectedIndex=null;
  assert.equal(cargoLabel(ship),'CARGO ('+capacities[id]+')');
}
for (const entry of consoleShips) {
  const ship = structuredClone(entry.ship); ship.presetId = entry.id; ship.name = 'Adapter Test & Ship';
  for (const column of ['left','core','right'] as const) for (const ref of ship.sections[column]) if (ref.kind === 'slot') ref.selectedIndex = ref.options.length ? ref.options.length-1 : null;
  const before = JSON.stringify(ship);
  const bleed = renderStyledSheet(ship,'custom',assets,measure,'color',undefined,'sheet',true);
  assert.deepEqual([bleed.width, bleed.height], [220,158]);
  assert.match(bleed.svg, /data-cut-lines="true"/);
  for (const page of styledModularPages(ship,undefined,true)) {
    const tiles = renderStyledSheet(ship,'modular',assets,measure,'color',page,'sheet',true);
    assert.deepEqual([tiles.width,tiles.height], [210,148]);
    assert.match(tiles.svg, /data-cut-lines="true"/);
  }
  const fixed = Object.values(ship.sections).flat().filter(ref => ref.kind === 'system').length;
  const fitted = Object.values(ship.sections).flat().filter(ref => ref.kind === 'system' || ref.selectedIndex != null).length;
  for (const color of ['color','print','low-color'] as const) {
    for (const mode of ['custom','modular'] as const) {
      const result = renderStyledSheet(ship,mode,assets,measure,color);
      assert.equal((result.svg.match(/data-system="/g)||[]).length, mode === 'custom' ? fitted : fixed);
      assert.ok(result.svg.includes('ADAPTER TEST &amp; SHIP'));
      assert.doesNotMatch(result.svg,/NaN|Infinity|undefined/);
      assert.doesNotMatch(result.svg, /data-cut-lines/);
      assert.equal(result.width,210); assert.equal(result.height,148);
      for (const layout of result.svg.matchAll(/data-column-layout="(left|core|right)" data-stack-top="([^"]+)" data-stack-height="([^"]+)" data-bottom-limit="([^"]+)"/g)) {
        const [,column,topValue,heightValue,limitValue] = layout;
        const top = Number(topValue), height = Number(heightValue), limit = Number(limitValue);
        if (column !== 'left' || 75+height/2 <= limit) {
          assert.ok(Math.abs(top+height/2-75)<1e-8, `${entry.id} ${column}: stack centered in frame`);
        } else {
          assert.ok(Math.abs(top+height-limit)<1e-8, `${entry.id}: left stack clears quarters`);
        }
      }
    }
    const pages = styledModularPages(ship), widths = consoleSystemGeometry(sheetDesign().console.railInset).widths;
    assert.equal(pages.flat().length,collectModularTiles(ship).length);
    for (const page of pages) {
      const rendered = renderStyledSheet(ship,'modular',assets,measure,color,page);
      assert.equal((rendered.svg.match(/data-system="/g)||[]).length,page.length);
      assert.doesNotMatch(rendered.svg,/NaN|Infinity|undefined/);
      for (const placed of page) {
        assert.equal(placed.box.width,widths[placed.tile.column]);
        assert.equal(placed.box.height,placed.tile.size === 'engine' ? systemSize.engineHeight : systemSize.height);
        assert.ok(placed.x>=5 && placed.y>=5 && placed.x+placed.box.width<=205 && placed.y+placed.box.height<=143);
        for (const other of page) if (other !== placed) assert.ok(placed.x+placed.box.width<=other.x || other.x+other.box.width<=placed.x || placed.y+placed.box.height<=other.y || other.y+other.box.height<=placed.y);
      }
    }
  }
  assert.equal(JSON.stringify(ship),before,'Rendering preserves authored data and selected loadout');
}
// Check the actual printed icons, including both freighter weapon positions.
for (const id of ['opulence_freighter','hierarchy_gunship']) {
  const ship = structuredClone(consoleShips.find(entry=>entry.id===id)!.ship);
  if (id==='opulence_freighter') {
    for (const ref of Object.values(ship.sections).flat()) if (ref.kind==='slot') {
      const index = ref.options.findIndex(o=>['Asteroid Buster','Aux Reactor','Barracks'].includes(o.name));
      if (index>=0) ref.selectedIndex=index;
    }
  }
  const {svg}=renderStyledSheet(ship,'custom',assets,measure);
  const icons=(name:string)=>svg.split('data-system="').slice(1).filter(part=>part.startsWith(name+'"'))
    .map(part=>Array.from(part.matchAll(/data-damage-icon="([^"]+)"/g),m=>m[1]));
  if (id==='opulence_freighter') {
    assert.deepEqual(icons('Aux Reactor'),[['electronics'],['electronics']]);
    assert.deepEqual(icons('Drone Bay'),[['hull','electronics']]);
    assert.deepEqual(icons('Barracks'),[['hull','life_support']]);
    assert.deepEqual(icons('Asteroid Buster'),[['hull','life_support'],['hull','life_support']]);
    assert.deepEqual(icons('Dual Flak Battery'),[['hull']]);
  } else {
    assert.deepEqual(icons('Forward Effector'),[['electronics']]);
    assert.deepEqual(icons('Pilot Seat'),[['life_support','electronics']]);
    assert.deepEqual(icons('Twin Cannon'),[['hull','life_support']]);
    assert.deepEqual(icons('Engine'),[['electronics']]);
  }
}
console.log('Styled sheet checks passed: all hulls/modes, actual selected loadouts, fixed systems, matching module dimensions, pagination and no data mutation.');
