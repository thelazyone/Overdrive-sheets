import assert from 'node:assert/strict';
import { newDesign, designSchema, dimensions } from '../src/studio/model';
import { renderCard } from '../src/studio/render';
import { renderConsole } from '../src/studio/console-render';
import { consoleShips, systemSamples, systemSize, consoleSystemGeometry, consoleCardDefaults } from '../src/studio/console-model';
import { documentSchema, createDocument } from '../src/decks/model';
const assets = {icons: {}, css: ''};
const measure = (s: string, size: number) => s.length * size * .5;
const d = newDesign(); d.layout = 'console';
assert.equal(d.console.ship, 'opulence_freighter');
assert.equal(createDocument().consoleStyle.console.ship, 'opulence_freighter');
assert.deepEqual(dimensions(d), {width: 210, height: 148, rounded: false});
const original = JSON.stringify(consoleShips);
const capPositions = new Map<number, number>();
for (const ship of consoleShips) for (const mode of ['color', 'low-color', 'print'] as const) {
  d.console.ship = ship.id; d.mode = mode;
  const console = renderCard(d, assets, measure);
  assert.doesNotMatch(console.svg, /NaN|Infinity|undefined/);
  for (const sample of systemSamples(ship.id)) {
    d.console.sample = sample.id;
    const strip = renderConsole(d, assets, measure, 'strip', false, true);
    assert.equal((strip.svg.match(/data-system=/g) || []).length, 3);
    for (const column of ['left', 'core', 'right']) assert.ok(strip.svg.includes(`data-column="${column}"`));
    assert.ok(strip.svg.includes(`width="${consoleSystemGeometry(d.console.railInset).widths.left}"`));
    assert.doesNotMatch(strip.svg, /NaN|Infinity|undefined/);
    for (const cap of strip.svg.matchAll(/data-requisite-cap="(\d+)" data-slope-start="([^"]+)"/g)) {
      capPositions.set(Number(cap[1]), Number(cap[2]));
    }
  }
}
assert.equal(JSON.stringify(consoleShips), original, 'Style previews never mutate catalog records');
for (const count of [1, 2, 3]) assert.ok(capPositions.has(count), `Preview covers ${count} requisites`);
assert.ok(capPositions.get(1)! > capPositions.get(2)! && capPositions.get(2)! > capPositions.get(3)!, 'Slope moves left as the requisite group grows');
d.console.output = 'systems';
assert.deepEqual(dimensions(d), {width: 210, height: 148, rounded: false}, 'Legacy output selection does not change the combined editor');
assert.equal(renderCard(d, assets, measure, 'bleed', true).width, 220);
assert.equal(renderCard(d, assets, measure, 'bleed', true).height, 158);
assert.equal(renderConsole(d, assets, measure, 'strip', true, true).height, 48);
const legacy = JSON.parse(JSON.stringify(newDesign())); delete legacy.console; delete legacy.content.console;
assert.equal(designSchema.parse(legacy).console.ship, 'opulence_freighter');
const oldDocument = JSON.parse(JSON.stringify(createDocument())); delete oldDocument.consoleStyle;
assert.equal(documentSchema.parse(oldDocument).consoleStyle.layout, 'console');
const doc = createDocument(); doc.consoleStyle.console.titleSize = 3.2;
assert.equal(documentSchema.parse(JSON.parse(JSON.stringify(doc))).consoleStyle.console.titleSize, 3.2);
d.console.ship = 'pirate_scoop'; d.console.output = 'console'; d.content.console.title = '<script>\u0003 &';
const safe = renderCard(d, assets, measure).svg;
assert.doesNotMatch(safe, /<script>|\u0003/); assert.match(safe, /&lt;script&gt;/i);
console.log('Console checks passed: all hulls and systems, physical tile sizing, three variants, palette rendering, bleed, migration, persistence and catalog immutability.');

const simplified = newDesignWithConsole(); simplified.layout = 'console';
const fitted = renderCard(simplified, assets, measure).svg;
assert.equal((fitted.match(/data-system=/g) || []).length, 6, 'Three top fitted slots plus three fixed systems');
assert.ok(fitted.includes('>UTILITY</text>'), 'Lower-left Utility remains empty');
assert.ok(!fitted.includes('>BRIDGE</text>'), 'Top bridge slot is fitted');
simplified.console.filled = false;
assert.equal((renderCard(simplified, assets, measure).svg.match(/data-system=/g) || []).length, 3);
const previous = JSON.parse(JSON.stringify(simplified)); delete previous.console.previewRevision;
assert.equal(designSchema.parse(previous).console.filled, true, 'Existing drafts start with the simplified preview');

const rails = newDesignWithConsole(); rails.layout = 'console'; rails.console.slotLineBleed = 6;
const railSVG = renderCard(rails, assets, measure).svg;
assert.ok(railSVG.includes('data-console-bar="empty" data-extension="0"'));
assert.ok(railSVG.includes('data-console-bar="occupied" data-extension="0"'));
assert.ok(railSVG.includes('data-system-cross="true"'));
assert.ok(railSVG.includes('data-position-label="left"'));
assert.ok(railSVG.includes('data-position-label="right"'));
assert.ok(railSVG.includes('data-position-label="center"'));
assert.ok(!railSVG.includes('FULL SPECTRUM OVERDRIVE'));
assert.ok(railSVG.includes('data-panel-column="left" data-margin-left="2.5" data-margin-right="1.2"'));
assert.ok(railSVG.includes('data-panel-column="right" data-margin-left="1.2" data-margin-right="2.5"'));
rails.console.slotLineBleed = 0;
assert.ok(renderCard(rails, assets, measure).svg.includes('data-console-bar="empty" data-extension="0"'));

assert.equal(consoleCardDefaults.line, .3);
assert.equal(consoleCardDefaults.cross, .9);
assert.equal(consoleCardDefaults.crossGap, .7);
assert.ok(!railSVG.includes("data-console-rail"), "No horizontal rail extensions");

assert.equal(consoleCardDefaults.titleSize, 32 * .088);
assert.equal(consoleCardDefaults.bodySize, 2.8);
assert.equal(consoleCardDefaults.miniSize, 5 * .088);
assert.equal(consoleCardDefaults.labelSize, 2.2);
const fullSize = newDesignWithConsole(); fullSize.layout = 'console'; fullSize.console.featureSize = 4;
const fullRender = renderCard(fullSize, assets, (text, size) => text.length * size);
assert.ok(fullRender.svg.includes(`font-size="${fullSize.console.featureSize}"`));
assert.ok(fullRender.warnings.some(w => w.includes('title exceeds')), 'Long titles warn instead of shrinking');

const framed = newDesignWithConsole(); framed.layout = 'console';
const framedSVG = renderCard(framed, assets, measure).svg;
assert.ok(framedSVG.includes('data-console-title="mirrored-overdrive"'));
assert.equal((framedSVG.match(/data-frame-junction="right-facing-t"/g) || []).length, 1);
assert.ok(framedSVG.includes('>PIRATE SCOOP</text>'));
assert.ok(framedSVG.includes('>SIZE</text>'));
assert.ok(!framedSVG.includes('>SIZE 1</text>'));
assert.ok(!framedSVG.includes('x="0" y="0" width="26" height="148"'), 'Reactor background removed');
assert.ok(!framedSVG.includes('x="30" y="140" width="168" height="8"'), 'Cargo background removed');

assert.ok(!framedSVG.includes('data-shield-outline='));
assert.ok(framedSVG.includes('data-console-dark-l="true"'));
assert.ok(framedSVG.includes('data-reactor-silhouette="true"'));
assert.ok(framedSVG.includes('data-console-size="inside-upright"'));
assert.ok(framed.console.sizeLabelSize < framed.console.featureSize);

for (const band of ['boarding', 'cargo', 'characters']) assert.ok(framedSVG.includes(`data-edge-band="${band}"`));
assert.ok(framedSVG.includes('data-reactor-label="dark-sidebar"'));

const costsDesign = newDesignWithConsole(); costsDesign.layout = 'console';
const costsSVG = renderConsole(costsDesign, assets, measure, 'costs', false, true).svg;
// Default Pirate Scoop Broadside costs one energy and two crew, in all three positions.
assert.equal((costsSVG.match(/data-requisite="energy"/g) || []).length, 3);
assert.equal((costsSVG.match(/data-requisite="crew"/g) || []).length, 6);
assert.equal((costsSVG.match(/data-requisite-arrow="true"/g) || []).length, 36);
for (const symbol of costsSVG.matchAll(/<g data-requisite="[^]*?<\/g>/g)) assert.ok(!symbol[0].includes('<text'), 'Requisites contain symbols, never numerals');

const aligned = newDesignWithConsole(); aligned.layout = 'console';
const alignedSVG = renderCard(aligned, assets, measure).svg;
assert.match(alignedSVG, /data-continuous-rails="left" data-rail-edge="outer" d="M28 0V121\./);
assert.ok(alignedSVG.includes('data-continuous-rails="right" data-rail-edge="outer" d="M201 0V148'));
const barLimits = [...alignedSVG.matchAll(/data-continuous-bar="(left|core|right)" data-bar-top="([^"]+)" data-bar-bottom="([^"]+)"/g)];
assert.equal(barLimits.length, 4);
for (const [, column, top, bottom] of barLimits) {
  assert.ok(+top > 12 && +bottom < 138);
  if (column === 'left') assert.ok(+bottom < 124);
  if (column === 'right') assert.ok(+top > 17);
}

assert.ok(framedSVG.includes('data-engine-speed-square="true"'));
assert.ok(framedSVG.includes('data-system-content-panel="true"'));

assert.equal((alignedSVG.match(/data-inner-junction="down"/g) || []).length, 4);
assert.equal((alignedSVG.match(/data-inner-junction="up"/g) || []).length, 4);
const bleedingFrame = renderCard(aligned, assets, measure, 'bleed', true).svg;
assert.match(bleedingFrame, /data-rail-edge="outer" d="M28 -5V121\./);

const fixedPanels = renderCard(newDesignWithConsole(), assets, measure);
function newDesignWithConsole() { const d = newDesign(); d.layout = 'console'; d.console.ship = 'pirate_scoop'; return d; }
assert.ok(!fixedPanels.warnings.some(w => w.startsWith('Flak Battery: content')), 'AA Burst fits with bottom padding');
const panelRects = [...fixedPanels.svg.matchAll(/data-system-content-panel="true"[^>]*data-panel-height="([^"]+)"/g)];
assert.ok(panelRects.length > 1);
assert.equal(new Set(panelRects.map(m => m[1])).size, 2, 'Only standard and engine panel heights, not text-derived sizes');

assert.ok(costsSVG.includes('data-damage-range-symbol="joined"'));
assert.ok(costsSVG.includes('data-range-box="tapered-right"'));

const engineSquares = [...framedSVG.matchAll(/<g data-engine-speed-square="true">([^]*?)<\/g>/g)];
assert.ok(engineSquares.length > 0);
for (const square of engineSquares) {
  assert.ok(square[1].includes('data-tracker-width="8" data-tracker-height="8"'));
  assert.ok(!square[1].includes('<text'));
}
assert.ok(framedSVG.includes('data-speed-chevron="true"'));
assert.ok(framedSVG.includes('>Change Configuration</text>'));
assert.ok(!framedSVG.includes('>Change Speed</text>'));

assert.ok(framedSVG.includes('data-damage-types="panel-right"'));

// Rail knockouts must not paint over the gray content panel.
for (const group of framedSVG.matchAll(/<g data-system-(?:title="above-rail"|cross="true")>([^]*?)<\/g>/g)) {
  assert.ok(!group[1].includes('<rect'), 'Titles and pluses have no opaque background rectangle');
  assert.ok(!group[1].includes('stroke-linecap="square"'), 'Pluses have no thick background halo');
}
assert.ok(framedSVG.includes('data-position-chevron="true"'));
assert.ok(framedSVG.includes('-rail-mask)'));

assert.equal((framedSVG.match(/data-continuous-rails=/g) || []).length, 6, 'One continuous stroke per vertical rail');
assert.ok(!framedSVG.includes('data-thin-rail-join='), 'No overlapping thin-line patches');
assert.ok(!framedSVG.includes('data-system-bar-join='), 'No overlapping thick-band patches');
assert.ok(!framedSVG.includes('-console-bars'), 'Band crops are real contours, not masks');
assert.ok(framedSVG.includes('data-band-contour="true"'));

// Edge-label glyphs stay 3 mm inside trim, independent of export bleed.
for (const bleed of [false, true]) {
  const svg = renderCard(aligned, assets, measure, 'safe-labels', bleed).svg;
  const size = aligned.console.featureSize;
  const boarding = svg.match(/<text[^>]* y="([^"]+)"[^>]*>BOARDING<\/text>/)!;
  const cargo = svg.match(/<text[^>]* y="([^"]+)"[^>]*>CARGO<\/text>/)!;
  const characters = svg.match(/data-edge-band="characters"[^]*?translate\(([^ ]+) /)!;
  assert.ok(Math.abs(Number(boarding[1])-size*.75-3) < 1e-9);
  assert.ok(Math.abs(148-Number(cargo[1])-size*.2-3) < 1e-9);
  assert.ok(Math.abs(210-Number(characters[1])-size*.2-3) < 1e-9);
}

assert.ok(alignedSVG.includes('>CREW: 3</text>'));
assert.match(alignedSVG, /M28 0V121\./, 'Left rail stops above Quarters');
assert.equal((alignedSVG.match(/data-quarters-junction=/g) || []).length, 0);

assert.equal((costsSVG.match(/data-position-label="center"/g) || []).length, 2, 'Center tiles have labels on both side bands');
assert.equal((costsSVG.match(/data-position-chevron="true"/g) || []).length, 8, 'Two arrows on each of four side bands');
assert.equal((framedSVG.match(/data-continuous-bar="core"/g) || []).length, 2, 'Two center side bands replace the middle band');

assert.equal((costsSVG.match(/data-system-cross="true"/g) || []).length, 2, 'Crosses appear only on the two unbanded sides');
assert.ok(railSVG.includes('data-slot-connected="left"'), 'Utility connects to its continuous left band');

const geometry = consoleSystemGeometry(aligned.console.railInset);
const oldVisibleGap = (173-3*(systemSize.width-2*aligned.console.railInset))/2;
assert.ok(Math.abs(geometry.gap+2*aligned.console.railInset-oldVisibleGap/2) < 1e-9);
assert.ok(geometry.widths.core > geometry.widths.left);

assert.ok(costsSVG.includes('data-panel-left-corner="0" data-panel-right-corner="0"'), 'Center panels meet both bands with square outer corners');

assert.equal((alignedSVG.match(/>CHARACTER<\/text>/g) || []).length, 3);
assert.ok(!alignedSVG.includes('>CHARACTERS</text>'));
const characterCenters = [...alignedSVG.matchAll(/data-center-y="([^"]+)"/g)].map(m => Number(m[1]));
assert.equal(characterCenters[1], 75, 'Middle character tab stays in place');
assert.ok(Math.abs(characterCenters[1]-characterCenters[0]-(characterCenters[2]-characterCenters[1])) < 1e-9);
const cargoWidth = Number(alignedSVG.match(/data-edge-band="cargo" data-label-width="([^"]+)"/)![1]);
const characterWidth = Number(alignedSVG.match(/data-edge-band="characters"[^>]*data-label-width="([^"]+)"/)![1]);
assert.ok(cargoWidth > characterWidth*2);

const expectedCharacterGap = 210-3-aligned.console.featureSize*.95-10*.088-201;
assert.ok(Math.abs(characterCenters[0]-characterWidth/2-11-expectedCharacterGap) < 1e-9, 'Top tab matches clearance from the vertical frame rail');
assert.ok(Math.abs(139-characterCenters[2]-characterWidth/2-expectedCharacterGap) < 1e-9, 'Bottom tab matches the same clearance');

const opulenceDesign = newDesignWithConsole();
opulenceDesign.console.ship = 'opulence_freighter';
const opulencePreview = renderCard(opulenceDesign, assets, measure);
assert.ok(!opulencePreview.warnings.some(w => /configuration controls|driving controls/.test(w)), 'Opulence engine configurations fit without shrinking fonts or squares');

const centeredEngineMeasure = Object.assign((s: string, size: number) => measure(s, size), {
  bodyInk: () => ({ ascent: 2.7, descent: .8 }),
});
assert.ok(!renderCard(opulenceDesign, assets, centeredEngineMeasure).warnings.some(w => /^Engine: (content|configuration label exceeds the panel height)/.test(w)), 'Centered engine label uses its actual ink bounds, not body-text padding');
const oversizedEngineMeasure = Object.assign((s: string, size: number) => measure(s, size), {
  bodyInk: () => ({ ascent: 5, descent: 1 }),
});
assert.ok(renderCard(opulenceDesign, assets, oversizedEngineMeasure).warnings.some(w => /^Engine: configuration label exceeds the panel height/.test(w)), 'Actual engine label overflow still warns');

const lowColor = newDesignWithConsole(); lowColor.mode = 'low-color';
assert.equal(designSchema.parse(JSON.parse(JSON.stringify(lowColor))).mode, 'low-color');
const lowColorSVG = renderCard(lowColor, assets, measure).svg;
assert.ok(lowColorSVG.includes(lowColor.palettes.color.accent), 'Low color preserves energy color');
assert.ok(lowColorSVG.includes(lowColor.console.crewColor), 'Low color preserves crew color');
assert.match(lowColorSVG, /data-shield-energy="true"[^>]*fill="#f3b500"/);
assert.match(lowColorSVG, /<text[^>]*fill="#ffffff"[^>]*>BOARDING<\/text>/);
assert.ok(lowColorSVG.includes('fill="#606060"'));
lowColor.mode = 'print';
const monoSVG = renderCard(lowColor, assets, measure).svg;
assert.ok(!monoSVG.includes(lowColor.palettes.color.accent));
assert.ok(!monoSVG.includes(lowColor.console.crewColor));
const lowColorDoc = createDocument(); lowColorDoc.mode = 'low-color';
assert.equal(documentSchema.parse(JSON.parse(JSON.stringify(lowColorDoc))).mode, 'low-color');

assert.equal((fitted.match(/data-empty-slot-decoration="true"/g) || []).length, 1, 'Only the empty Utility gets missing-system decoration in the default preview');
assert.ok(fitted.includes('>MISSING SYSTEM</text>'));
assert.ok(fitted.includes('>NO SYSTEM ID</text>'));
assert.ok(fitted.includes('data-missing-system-warning="true"'));
assert.ok(fitted.includes('data-missing-system-id="true"'));
assert.ok(!costsSVG.includes('data-empty-slot-decoration='), 'Standalone fitted systems have no missing-system decorations');

assert.equal((fitted.match(/>E02<\/text>/g) || []).length, 2, 'Matching E02 badges above and below the empty slot');
assert.ok(fitted.includes('data-slot-micro-label="true"'));
assert.ok(fitted.includes('>SYSTEM SLOT</text>'));

for (const symbol of costsSVG.matchAll(/<(?:rect|path) data-(?:damage-box|range-box)="[^"]+"[^>]*>/g)) {
  assert.ok(symbol[0].includes('stroke="none"'), 'Attack shapes have no contrasting outline');
}

assert.ok(framedSVG.includes('data-system-trait="anti-light"'));
for (const name of ['Anti-Light Weapon', 'AA Burst', 'Explosive Salvo', 'Broadcast', 'Control 2 for this Round']) assert.ok(!framedSVG.includes(`>${name}</text>`));
assert.ok(framedSVG.includes('>Control 2</text>'));
const damageRect = costsSVG.match(/data-damage-box="true" x="([^"]+)"[^>]*width="([^"]+)"/)!;
const rangePath = costsSVG.match(/data-range-box="tapered-right" d="M([^ ]+) /)!;
assert.ok(Math.abs(Number(rangePath[1])-Number(damageRect[1])-Number(damageRect[2])-(.35+.088)) < 1e-9, 'Damage and range keep an actual gap without outlines');

assert.ok(framedSVG.includes('width="26.25" height="17.5"'));
assert.ok(framedSVG.includes('>Holds 4</text>'));
assert.ok(framedSVG.includes('>Board 2</text>'));
assert.ok(!framedSVG.includes('>Holds 4 Soldiers</text>'));


const screenshotDefaults = newDesign().console;
assert.deepEqual([screenshotDefaults.cornerRadius, screenshotDefaults.featureSize, screenshotDefaults.bodySize, screenshotDefaults.iconSize, screenshotDefaults.actionGap, screenshotDefaults.railInset, screenshotDefaults.line, screenshotDefaults.markerWidth, screenshotDefaults.labelSize, screenshotDefaults.cross, screenshotDefaults.crossGap], [.3,3,2.8,3.5,2,2,.3,2.5,2.2,.9,.7]);

assert.equal(screenshotDefaults.diagonalCut, 1.2);

// Printing preserves physical console dimensions and isolates SVG fragments.
const { consolePrintPage, namespaceSvg } = await import('../src/studio/svg-output');
const page = consolePrintPage({svg:'<svg width="210mm" height="148mm" viewBox="0 0 210 148"></svg>', width:210, height:148});
assert.equal(page.width,297); assert.equal(page.height,210);
assert.match(page.svg,/translate\(43.5 31\)/);
assert.match(page.svg,/width="210" height="148"/);
assert.equal(namespaceSvg('<mask id="rail"/><g mask="url(#rail)"/>','print'), '<mask id="rail-print"/><g mask="url(#rail-print)"/>');
d.console.ship='hierarchy_gunship'; d.mode='color';
const hierarchy=renderConsole(d,assets,measure,'hierarchy',false,false,{ship:consoleShips.find(s=>s.id==='hierarchy_gunship')!.ship,fitting:'custom'});
assert.equal((hierarchy.svg.match(/data-shield-step="external"/g)||[]).length,2);

// Existing open/saved ships used the old text and three-cell track.
const {SystemSchema,parseShipDocument} = await import('../src/core/schema');
const oldGenerator=SystemSchema.parse({kind:'generic',name:'Shield Generator',rules:'+2 shields',shieldTrack:['off','recharge','recharge'],electronics:true});
const oldSnapshot=JSON.stringify(oldGenerator);
for (const mode of ['color','low-color','print'] as const) {
  const corrected=renderConsole({...newDesign(),mode},assets,measure,'old-generator',false,true,{tiles:[{system:oldGenerator,column:'right',x:0,y:0}]});
  assert.equal((corrected.svg.match(/data-shield-step="external"/g)||[]).length,2);
  assert.equal((corrected.svg.match(/data-shield-energy="true"/g)||[]).length,2);
  assert.doesNotMatch(corrected.svg,/\+2 shields|data-shield-step="off"|>×<|data-shield-step="recharge"/);
}
assert.equal(JSON.stringify(oldGenerator),oldSnapshot,'Rendering must not mutate saved objects');
const legacyShip=structuredClone(consoleShips.find(s=>s.id==='hierarchy_gunship')!.ship);
legacyShip.sections.right=[{kind:'system',system:oldGenerator}];
const migrated=parseShipDocument(legacyShip).sections.right[0];
assert.ok(migrated.kind==='system');
if(migrated.kind==='system') { assert.equal(migrated.system.rules,''); assert.deepEqual(migrated.system.shieldTrack,['external','external']); }
