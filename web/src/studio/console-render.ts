import { medBayCross } from './medbay-symbol';
import { cargoLabel, normalizeShieldGenerator } from '../core/schema';
import { compactRange, statTextWidth } from './stat-symbols';
import {shootingSymbol,movementSymbol,firingArc} from './action-symbols';
import { damageArtwork } from './damage-artwork';
import { roundedContour as circularContour } from './rounded-contour';
import { DECORATION_BADGE } from './decoration-metrics';
import type { Design } from './model';
import type { Assets } from './assets';
import type { Measure } from './render';
import type { Ship, System } from '../core/schema';
import { FEATURE_LAYOUT } from '../core/render/sheetLayout';
import { SHIELD_RADIUS, SHIELD_FLATS, SHIELD_HEXES, SHIELD_CENTRES, SHIELD_OUTLINE, SHIELD_WIDTH, SHIELD_HEIGHT } from '../core/render/shieldGeometry';
import { polygonUnionPath } from '../core/render/featureGeometry';
import { shieldSteps } from '../core/render/shieldTrack';
import { crewCapacityFromRules } from '../core/render/quartersGeometry';
import { REACTOR_OUTLINE, REACTOR_WIDTH, REACTOR_HEIGHT } from '../core/render/reactorGeometry';
import { consoleShip, systemSamples, systemSize, consoleSystemGeometry, CARD_UNIT_MM } from './console-model';

const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
export type ConsoleTilePlacement = { system: System; column: 'left' | 'core' | 'right'; x: number; y: number; height?: number };
export type ConsoleRenderSource = { ship?: Ship; fitting?: 'custom' | 'modular'; tiles?: ConsoleTilePlacement[]; tileBleed?: number };
export function renderConsole(d: Design, assets: Assets, measure: Measure, prefix = 'console', bleed = false, systemsOnly = false, source: ConsoleRenderSource = {}) {
  const p = d.console, pal = d.palettes[d.mode === 'color' ? 'color' : 'print'], entry = consoleShip(source.ship?.presetId || p.ship), ship = source.ship || entry.ship;
  const geometry = consoleSystemGeometry(p.railInset);
  const organizerFill = pal.light;
  const onLight = d.mode === 'color' ? '#080909' : '#ffffff';
  const energyColor = d.mode === 'low-color' ? d.palettes.color.accent : pal.accent;
  const warnings: string[] = [], parts: string[] = [];
  if (source.ship) for (const feature of [ship.reactor, ship.quarters, ship.shields]) if (/(?:stats|profile) pending/i.test(feature.rules)) warnings.push(`${feature.name}: stats pending.`);
  const consoleRailMasks: string[] = [], consoleChevrons: string[] = [];
  const w = 210, h = systemsOnly && !source.tiles ? 38 : 148, b = bleed ? 5 : 0;
  const text = (x: number, y: number, value: string, size: number, heading = false, fill = pal.text, anchor = 'start', tracking = 0) => `<text x="${x}" y="${y}" fill="${fill}" font-family="${heading ? 'StudioHeading' : 'StudioBody'}" font-weight="${heading ? d.parameters.titleWeight : d.parameters.weight}" font-size="${size}" text-anchor="${anchor}"${tracking ? ` letter-spacing="${tracking}"` : ''}>${esc(value)}</text>`;
  const rect = (x: number, y: number, width: number, height: number, fill: string, stroke = 'none') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="0" fill="${fill}" stroke="${stroke}" stroke-width="${p.line}"/>`;
  type Point = [number, number];
  const cornerRadius = p.cornerRadius;
  const roundedContour = (points: Point[], radius = cornerRadius, squareAtBleed = false) => circularContour(points, radius, squareAtBleed ? { w, h, b } : undefined);
  let arcSequence = 0, damageSequence = 0;
  const weaponScale = 1.3;
  const arcDiameter = p.iconSize*1.2*weaponScale;
  const arc = (x:number,y:number,start:number,end:number)=>firingArc({x,y,start,end,diameter:arcDiameter,line:p.line,radius:cornerRadius,color:d.mode==='color',accent:pal.accent,id:`${prefix}-firing-arc-${arcSequence++}`});
  // Shared physical size and font for main and auxiliary production ratings.
  function production(cx: number, cy: number, value: string) {
    const size = 4.5, side = 3.6, triangleWidth = side*Math.sqrt(3)/2, gap = 1.2;
    const labelWidth = measure(value, size, true, d.parameters.titleWeight);
    const x = cx-(triangleWidth+gap+labelWidth)/2;
    const ink = measure.ink?.(value, size, d.parameters.titleWeight) ?? {ascent: size*.75, descent: size*.2};
    const points: Point[] = [[x,cy-side/2],[x+triangleWidth,cy],[x,cy+side/2]];
    return `<g data-energy-production="${esc(value)}"><path data-production-triangle="equilateral" d="${roundedContour(points, Math.min(cornerRadius,.3))}" fill="${pal.text}"/>`
      + text(x+triangleWidth+gap,cy+(ink.ascent-ink.descent)/2,value,size,true)+'</g>';
  }
  function requisite(kind: 'energy' | 'crew', x: number, y: number, knockout = true) {
    const color = d.mode === 'print' ? pal.text : kind === 'energy' ? energyColor : p.crewColor;
    const stroke = p.line * 2, radius = p.iconSize/2 - stroke/2;
    const arrowHalf = p.iconSize * .115, arrowDepth = p.iconSize * .20;
    let symbol = `<g data-requisite="${kind}" transform="translate(${x} ${y})">`;
    if (knockout) symbol += rect(-p.iconSize/2-p.crossGap, -p.iconSize/2-p.crossGap, p.iconSize+2*p.crossGap, p.iconSize+2*p.crossGap, pal.dark);
    symbol += kind === 'energy'
      ? `<circle r="${radius}" fill="${pal.dark}" stroke="${color}" stroke-width="${stroke}"/>`
      : `<rect x="${-radius}" y="${-radius}" width="${radius*2}" height="${radius*2}" fill="${pal.dark}" stroke="${color}" stroke-width="${stroke}"/>`;
    for (const angle of [0, 90, 180, 270]) symbol += `<path data-requisite-arrow="true" transform="rotate(${angle})" d="M${-arrowHalf} ${-radius}H${arrowHalf}L0 ${-radius+arrowDepth}Z" fill="${color}"/>`;
    return symbol + '</g>';
  }
  function tile(system: System, column: 'left' | 'core' | 'right', x: number, y: number, id: string, height?: number) {
    system = normalizeShieldGenerator(system);
    const tw = geometry.widths[column], th = height ?? (system.kind === 'engine' ? systemSize.engineHeight : systemSize.height);
    const inset = p.railInset, right = tw-inset, top = 3.5;
    const panelMargin = 1.2;
    const margins = { left: column !== 'right' && p.markers ? p.markerWidth : panelMargin, right: column !== 'left' && p.markers ? p.markerWidth : panelMargin };
    const panelLeft = inset+margins.left, panelRight = right-margins.right;
    const isBarracks = /^barracks$/i.test(system.name);
    const presentationText = (value: string) => (isBarracks ? value.replace(/\b(Holds)\s+(\d+)\s+Soldiers?\b/gi, '$1 $2').replace(/\bBoard(?: up to)?\s+(\d+)\s+Soldiers?\b/gi, 'Board $1') : value).replace(/\bAnti-(?:Light|Capital)(?: Weapon)?\b[,;]?\s*/gi, '').replace(/\b(Control\s+\d+)\s+for this round\b/gi, '$1').replace(/\bSalvage\s+(?:one|1)\s+object\s+within\s+1\s*DU\b/gi, 'Salvage 1DU').trim();
    const firstCost = system.areas[0]?.cost;
    const firstCount = (firstCost?.energy || 0) + (firstCost?.crew || 0);
    const costPitch = p.iconSize + 2*p.crossGap;
    const costColumns = (count:number) => count === 3 ? 2 : count;
    const triangleDrop = costPitch * Math.sqrt(3)/2;
    const firstColumns = costColumns(firstCount);
    const panelTop = top+.8;
    const capTop = top-p.iconSize/2-panelMargin;
    const capLeft = panelRight-panelMargin-.45-p.iconSize-Math.max(0, firstColumns-1)*costPitch;
    const slopeStart = capLeft-(panelTop-capTop)*Math.tan(Math.PI/6);
    // Stop before the raised requirement cap; the right cross remains standalone.
    const railStart = inset+(p.markers && column !== 'right' ? p.markerWidth+p.crossGap : 0);
    const railEnd = firstCount ? Math.max(railStart, slopeStart-p.crossGap) : right-(p.markers && column !== 'left' ? p.markerWidth+p.crossGap : 0);
    const innerPadding = 1;
    const damageSymbols = (['hull', 'life_support', 'electronics'] as const).filter(kind => system[kind]);
    const damageIconSize = p.iconSize*.75;
    const damageGutter = damageSymbols.length ? damageIconSize+1.2 : 0;
    const left = panelLeft+innerPadding, contentRight = panelRight-innerPadding-damageGutter;
    const clip = `${prefix}-${id}`;
    const tileBleed = source.tiles ? source.tileBleed || 0 : 0;
    let out = `<g transform="translate(${x} ${y})" data-system="${esc(system.name)}" data-column="${column}"><defs><clipPath id="${clip}"><rect x="${-tileBleed}" y="${-tileBleed}" width="${tw+2*tileBleed}" height="${th+2*tileBleed}"/></clipPath></defs><g clip-path="url(#${clip})">`;
    // Paint a solid tile background; continuous bands are drawn once above it.
    const bandSides = column === 'core' ? ['left', 'right'] : [column];
    const bandXs = bandSides.map(side => side === 'left' ? inset : right-p.markerWidth);
    out += rect(-tileBleed, -tileBleed, tw+2*tileBleed, th+2*tileBleed, pal.background);
    if ((systemsOnly || source.tiles) && p.markers) for (const bx of bandXs) out += rect(bx, -tileBleed, p.markerWidth, th+2*tileBleed, pal.light);
    const panelToken = `<!--${clip}-content-panel-->`;
    out += panelToken;
    const trackerCutouts: string[] = [];
    const railMaskToken = `<!--${clip}-rail-mask-->`;
    out += `<defs><mask id="${clip}-rail-mask" maskUnits="userSpaceOnUse" x="${-tileBleed}" y="${-tileBleed}" width="${tw+2*tileBleed}" height="${th+2*tileBleed}">${rect(-tileBleed, -tileBleed, tw+2*tileBleed, th+2*tileBleed, '#ffffff')}${railMaskToken}</mask></defs><g mask="url(#${clip}-rail-mask)">`;
    if (systemsOnly || source.tiles) out += `<path d="M${inset} ${-tileBleed}V${th+tileBleed}M${right} ${-tileBleed}V${th+tileBleed}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/>`;
    out += `<path data-system-top-rail="true" d="M${railStart} ${top}H${railEnd}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/>`;
    out += '</g>';
    let crossRailMask = '';
    for (const cx of [inset, right]) for (const cy of [top]) {
      if (!p.cross || (p.markers && (column === 'core' || (column === 'left' && cx === inset) || (column === 'right' && cx === right)))) continue;
      const path = `M${cx-p.cross} ${cy}H${cx+p.cross}M${cx} ${cy-p.cross}V${cy+p.cross}`;
      crossRailMask += `<path data-cross-rail-clearance="true" d="${path}" fill="none" stroke="#000000" stroke-width="${p.line+2*p.crossGap}" stroke-linecap="square"/>`;
      out += `<g data-system-cross="true"><path d="${path}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/></g>`;
    }
    if (p.markers) for (const [i, mx] of bandXs.entries()) {
      const side = bandSides[i];
      const label = column === 'core' ? 'CENTER' : column.toUpperCase(), size = 12*CARD_UNIT_MM;
      const ink = measure.ink?.(label, size, 700) ?? { ascent: size*.75, descent: size*.2 };
      const centerX = mx+p.markerWidth/2;
      const baseline = p.markerWidth/2-.3-ink.descent;
      let marking = `<g data-position-label="${column === 'core' ? 'center' : column}" transform="translate(${centerX} ${th/2}) rotate(${side === 'left' ? 90 : -90})"><text x="0" y="${baseline}" text-anchor="middle" fill="${pal.background}" font-family="StudioHeading" font-weight="700" font-size="${size}">${label}</text></g>`;
      for (const [cy, direction] of [[1.2, -1], [th-1, 1]] as const) {
        const halfWidth = Math.min(.55, p.markerWidth*.28);
        marking += `<path data-position-chevron="true" d="M${centerX-halfWidth} ${cy-direction*.25}L${centerX} ${cy+direction*.25}L${centerX+halfWidth} ${cy-direction*.25}" fill="none" stroke="${pal.background}" stroke-width="${p.line*1.5}" stroke-linejoin="miter"/>`;
      }
      if (systemsOnly || source.tiles) out += marking;
      else consoleChevrons.push(`<g transform="translate(${x} ${y})">${marking}</g>`);
    }
    const title = system.name.toUpperCase(), maxTitle = right - left - Math.max(9, firstColumns*costPitch + p.cross + p.crossGap);
    const fitted = p.featureSize;
    if (measure(title, fitted, true, d.parameters.titleWeight) > maxTitle) warnings.push(`${system.name}: title exceeds its available width at the shared physical size.`);
    const titleInk = measure.ink?.(title, fitted, d.parameters.titleWeight) ?? { ascent: fitted*.75, descent: fitted*.2 };
    const titleBaseline = top-p.line/2-titleInk.descent;
    const titleWidth = measure(title, fitted, true, d.parameters.titleWeight);
    // Knock out only the rails underneath the title, never the panel fill.
    const titleRailMask = rect(left-p.crossGap, titleBaseline-titleInk.ascent-p.crossGap, titleWidth+2*p.crossGap, titleInk.ascent+titleInk.descent+2*p.crossGap, '#000000');
    out = out.replace(railMaskToken, crossRailMask+titleRailMask);
    if (!systemsOnly && !source.tiles) {
      consoleRailMasks.push(`<g transform="translate(${x} ${y})">${crossRailMask}${titleRailMask}</g>`);
    }
    out += `<g data-system-title="above-rail">` + text(left, titleBaseline, title, fitted, true) + '</g>';
    const panelBottom = th-.35;
    const engineLabelBottom = panelTop+4.8;
    const engineSlotY = engineLabelBottom+.3, engineSlotSize = 8;
    let cy = panelTop+innerPadding;
    const wrap = (value: string, width: number) => value.split(/\r?\n/).flatMap(paragraph => {
      const lines: string[] = []; let row = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) { if (row && measure(`${row} ${word}`, p.bodySize, false, 600) > width) { lines.push(row); row = ''; } row += (row ? ' ' : '') + word; }
      if (row) lines.push(row); return lines;
    });
    const lineHeight = Math.max(p.bodySize * .85, p.bodySize * d.parameters.leading + d.parameters.lineSpacing * CARD_UNIT_MM + .35);
    const body = (value: string, bx = left, width = contentRight - left) => {
      const available = firstCount===3 && cy < top+triangleDrop+p.iconSize/2
        ? Math.min(width,capLeft-bx) : width;
      for (const [index, row] of wrap(value, available).entries()) {
        cy += lineHeight + (index ? .35 : 0);
        out += text(bx, cy, row, p.bodySize);
      }
    };
    const auxProduction = system.rules?.match(/^\+(\d+)\s+production$/i)?.[1];
    if (auxProduction) {
      const centerY = (panelTop+panelBottom)/2;
      out += production((panelLeft+panelRight)/2, centerY, auxProduction);
      cy = centerY+2.25;
    } else if (system.rules && system.kind !== 'engine' && !system.areas.some(action => action.shoot)) body(presentationText(system.rules));
    if (system.kind === 'engine' && system.speed_slots.length) {
      const slotSize = engineSlotSize, rowGap = 1.1, rotationGap = .6;
      const speedHeight = p.iconSize, tip = speedHeight/2, chevronGap = .45, chevronThickness = .9;
      const slotY = engineSlotY;
      const slots = system.speed_slots.map(slot => {
        const speed = compactRange(String(slot.speed));
        const bodyWidth = Math.max(5, statTextWidth(speed, p.featureSize*1.36, d.parameters.titleWeight, measure)+.8);
        const rotationWidth = measure(slot.rotation, p.featureSize, true, d.parameters.titleWeight);
        return { slot, speed, bodyWidth, rotationWidth, width: Math.max(slotSize, rotationWidth+rotationGap+bodyWidth+tip+chevronGap+chevronThickness) };
      });
      const availableWidth = panelRight-panelLeft-2*innerPadding;
      const controlsWidth = slots.reduce((sum, slot) => sum+slot.width, 0);
      const gap = slots.length > 1 ? Math.max(.4, Math.min(1.5, (availableWidth-controlsWidth)/(slots.length-1))) : 0;
      const totalWidth = controlsWidth+(slots.length-1)*gap;
      let cursor = (panelLeft+panelRight-totalWidth)/2;
      let controlsBottom = slotY+slotSize;
      for (const { slot, speed, bodyWidth, rotationWidth, width } of slots) {
        const centerX = cursor+width/2;
        const rotationInk = measure.ink?.(slot.rotation, p.featureSize, d.parameters.titleWeight) ?? { ascent: p.featureSize*.75, descent: p.featureSize*.2 };
        const speedY = slotY+slotSize+rowGap;
        const rotationBaseline = speedY+(speedHeight+rotationInk.ascent-rotationInk.descent)/2;
        const speedX = cursor+rotationWidth+rotationGap;
        const boxLeft = centerX-slotSize/2, boxRight = centerX+slotSize/2, boxBottom = slotY+slotSize;
        const boxCut = Math.min(p.diagonalCut, slotSize/2);
        const trackerPath = roundedContour([[boxLeft+boxCut,slotY],[boxRight,slotY],[boxRight,boxBottom-boxCut],[boxRight-boxCut,boxBottom],[boxLeft,boxBottom],[boxLeft,slotY+boxCut]]);
        if (d.mode !== 'color') trackerCutouts.push(`<path d="${trackerPath}" fill="#000000"/>`);
        out += `<g data-engine-configuration="true"><g data-engine-speed-square="true"><path data-engine-tracker-cut="${boxCut}" data-tracker-width="${slotSize}" data-tracker-height="${slotSize}" d="${trackerPath}" fill="${d.mode === 'color' ? '#080909' : 'none'}" stroke="none"/></g>`
          + text(cursor+rotationWidth/2, rotationBaseline, slot.rotation, p.featureSize, true, pal.text, 'middle')
          + `<g data-engine-speed="chevron-cut">`
          + movementSymbol({x:speedX,y:speedY,bodyWidth,height:speedHeight,gap:chevronGap,thickness:chevronThickness,radius:cornerRadius,fill:pal.accent,ink:d.mode!=='color'?'#ffffff':'#080909',speed,size:p.featureSize*1.36,labelWidth:bodyWidth-.8,weight:d.parameters.titleWeight,measure}) + '</g></g>';
        controlsBottom = Math.max(controlsBottom, speedY+speedHeight);
        cursor += width+gap;
      }
      if (totalWidth > availableWidth+.001) warnings.push(`${system.name}: configuration controls exceed the available width.`);
      if (controlsBottom > th-.35) warnings.push(`${system.name}: driving controls exceed the bottom clearance. Adjust symbol spacing or size.`);
    }
    const trackOnly = !!system.shieldTrack?.length && !system.rules && !system.areas.length;
    if (system.shieldTrack && system.kind !== 'engine') {
      const scale = 25.4/300, radius = SHIELD_RADIUS*scale, flats = SHIELD_FLATS*scale;
      const gap = 2.5, trackWidth = system.shieldTrack.length*flats+(system.shieldTrack.length-1)*gap;
      const trackLeft = (panelLeft+panelRight-trackWidth)/2;
      const centeredTop = (panelTop+panelBottom-2*radius)/2;
      const top = trackOnly ? centeredTop : Math.max(cy+.6, centeredTop);
      out += '<g data-system-shield-track="horizontal">';
      system.shieldTrack.forEach((step, index) => {
        const cx = trackLeft+flats/2+index*(flats+gap), centerY = top+radius;
        const points: Point[] = Array.from({length:6}, (_, i) => [cx+Math.cos(Math.PI/6+i*Math.PI/3)*radius, centerY+Math.sin(Math.PI/6+i*Math.PI/3)*radius]);
        out += `<g data-shield-step="${step}"><path d="${roundedContour(points)}" fill="#080909"/>`;
        if (step !== 'off') out += `<path data-shield-energy="true" transform="translate(${cx} ${centerY}) scale(${scale})" d="M4 -23L-16 5H-2L-6 24L17 -5H3Z" fill="${d.mode === 'print' ? '#ffffff' : energyColor}"/>`;
        else out += text(cx, centerY+1, step === 'off' ? '×' : 'ϟ', 3, false, '#ffffff', 'middle');
        out += '</g>';
      });
      out += '</g>';
      cy = top+2*radius;
    }
    for (const [index, action] of system.areas.entries()) {
      if (index > 0) cy += p.actionGap;
      const rowY = cy + p.iconSize / 2;
      const costs: ('energy' | 'crew')[] = [
        ...Array.from({ length: action.cost.energy || 0 }, () => 'energy' as const),
        ...Array.from({ length: action.cost.crew || 0 }, () => 'crew' as const),
      ];
      const costY = index === 0 ? top : rowY;
      const costRight = panelRight - panelMargin - p.iconSize/2;
      const costLeft = costRight - Math.max(0, costColumns(costs.length)-1)*costPitch;
      if (costs.length && costLeft-p.iconSize/2 < left) warnings.push(`${system.name}: repeated requisite symbols exceed the available row width.`);
      if (index > 0 && costs.length) {
        out += `<path d="M${left} ${costY}H${right}" stroke="${pal.light}" stroke-width="${p.line}"/>`;
        cy += p.iconSize + p.actionGap + (costs.length===3 ? triangleDrop : 0);
      }
      costs.forEach((kind, i) => {
        const lower = costs.length===3 && i===2;
        out += requisite(kind, lower ? (costLeft+costRight)/2 : costLeft+i*costPitch,
          lower ? costY+triangleDrop : costY, index>0 && !lower);
      });
      if (system.kind === 'engine') continue;
      if (action.shoot) {
        const symbolHeight = p.iconSize*weaponScale, rangeHeight = symbolHeight;
        const damageWidth = symbolHeight;
        const rangeLabel = compactRange(String(action.shoot.range)), rangeSize = p.featureSize*1.36, damageSize = p.bodySize*1.44;
        const cut = Math.min(p.diagonalCut, rangeHeight/2);
        const rangeWidth = Math.max((statTextWidth(rangeLabel, p.featureSize, d.parameters.titleWeight, measure)+1.4+p.iconSize*.25)*weaponScale, statTextWidth(rangeLabel, rangeSize, d.parameters.titleWeight, measure)+1.4+cut);
        const hasArc = action.shoot['arc-start'] !== undefined && action.shoot['arc-end'] !== undefined;
        const arcGap = 1, damageRangeGap = .35+CARD_UNIT_MM;
        const traitSource = `${system.rules} ${action.description || ''}`;
        const traits = ['Light', 'Capital'].filter(kind => new RegExp(`\\bAnti-${kind}\\b`, 'i').test(traitSource));
        const traitLabel = [...new Set([
          ...traits.map(kind => `Anti-${kind}`),
          ...[system.rules || '', action.description || ''].flatMap(value => presentationText(value).split(/[,;\n]+/).map(word => word.trim()).filter(Boolean)),
        ])].join(', ');
        const groupWidth = damageWidth+damageRangeGap+rangeWidth+(hasArc ? arcGap+arcDiameter : 0);
        const symbolX = left;
        const endX = symbolX+damageWidth+damageRangeGap+rangeWidth;
        const symbolText = d.mode !== 'color' ? '#ffffff' : '#080909';
        out += `<g data-damage-range-symbol="joined">`+shootingSymbol({x:symbolX,y:cy,height:symbolHeight,rangeWidth,gap:damageRangeGap,cut,radius:cornerRadius,fill:pal.accent,ink:symbolText,damage:String(action.shoot.damage),range:rangeLabel,damageSize,rangeSize,rangeOffset:3.5*CARD_UNIT_MM,weight:d.parameters.titleWeight,measure})+'</g>';
        if (hasArc) out += arc(endX+arcGap+arcDiameter/2, cy+symbolHeight/2, action.shoot['arc-start']!, action.shoot['arc-end']!);
        const symbolsBottom = cy+symbolHeight/2+Math.max(symbolHeight, hasArc ? arcDiameter : 0)/2;
        cy = symbolsBottom;
        if (traitLabel) {
          const traitInk = measure.bodyInk?.(traitLabel, p.bodySize, d.parameters.weight) ?? { ascent: p.bodySize*.75, descent: p.bodySize*.2 };
          cy += .35+traitInk.ascent;
          out += `<g data-system-trait="${traits.map(kind => `anti-${kind.toLowerCase()}`).join(' ')}" data-trait-placement="below-symbols">${text(left, cy, traitLabel, p.bodySize)}</g>`;
          if (measure(traitLabel, p.bodySize, false, d.parameters.weight) > contentRight-left) warnings.push(`${system.name}: weapon keywords exceed the available row width.`);
        }
        if (groupWidth > contentRight-left) warnings.push(`${system.name}: shooting symbols exceed the available row width.`);
      }
      if (action.engine) body(`${action.engine.speed} ${action.engine.steer || ''}`);
      if (action.arc) {
        const rowTop = cy, textLeft = left+arcDiameter+1;
        out += arc(left+arcDiameter/2, rowTop+arcDiameter/2, action.arc.start, action.arc.end);
        if (action.description && !action.shoot) {
          cy = rowTop+arcDiameter/2+p.bodySize*.3-lineHeight;
          body(presentationText(action.description), textLeft, contentRight-textLeft);
        }
        cy = Math.max(cy, rowTop+arcDiameter);
      } else if (action.description && !action.shoot) body(presentationText(action.description));
    }
    // Fixed geometry per tile size, independent of text length or action count.
    // Leave the same clearance between the panel and the bottom position bars.
    if (system.kind === 'engine') {
      const label = 'Change Configuration';
      const ink = measure.bodyInk?.(label, p.bodySize, d.parameters.weight) ?? { ascent: p.bodySize*.75, descent: p.bodySize*.2 };
      cy = panelTop+(engineLabelBottom-panelTop+ink.ascent-ink.descent)/2;
      out += `<g data-engine-action="configuration">${text((left+contentRight)/2, cy, label, p.bodySize, false, pal.text, 'middle')}</g>`;
      if (measure(label, p.bodySize, false, d.parameters.weight) > contentRight-left) warnings.push(`${system.name}: configuration label exceeds the panel width.`);
      if (ink.ascent+ink.descent > engineLabelBottom-panelTop-.7) warnings.push(`${system.name}: configuration label exceeds the panel height.`);
    }
    const contentDescent = trackOnly ? 0 : (measure.bodyInk?.('Ag', p.bodySize, d.parameters.weight)?.descent ?? p.bodySize*.2);
    if (system.kind !== 'engine' && cy + contentDescent > panelBottom-innerPadding) warnings.push(`${system.name}: content exceeds the fixed panel's bottom padding. Adjust content or spacing.`);
    if (damageSymbols.length) {
      const symbolGap = .65, damageEdgePadding = .7, totalHeight = damageSymbols.length*damageIconSize+(damageSymbols.length-1)*symbolGap;
      const damageX = panelRight-damageEdgePadding-damageIconSize;
      const damageBottom = system.kind === 'engine' ? engineSlotY+engineSlotSize-.4 : panelBottom-damageEdgePadding;
      const damageTop = damageBottom-totalHeight;
      out += '<g data-damage-types="panel-right" data-damage-alignment="bottom-right">';
      damageSymbols.forEach((symbol, index) => {
        const y = damageTop+index*(damageIconSize+symbolGap);
        const id = `${prefix}-damage-${damageSequence++}`;
        out += `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="${damageX}" y="${y}" width="${damageIconSize}" height="${damageIconSize}" style="mask-type:alpha"><image href="${damageArtwork[symbol]}" x="${damageX}" y="${y}" width="${damageIconSize}" height="${damageIconSize}"/></mask></defs><rect data-damage-icon="${symbol}" x="${damageX}" y="${y}" width="${damageIconSize}" height="${damageIconSize}" fill="${pal.text}" mask="url(#${id})"/>`;
      });
      out += '</g>';
      if (totalHeight > panelBottom-panelTop) warnings.push(`${system.name}: damage types exceed the gray panel height.`);
    }
    // The raised cap follows the actual repeated symbols, including their padding.
    const corner = Math.min(p.diagonalCut, (panelBottom-panelTop)/3);
    const leftCorner = p.markers && column !== 'right' ? 0 : corner;
    const rightCorner = p.markers && column !== 'left' ? 0 : corner;
    const rightTop = firstCount ? capTop : panelTop;
    const panelPoints: Point[] = [[panelLeft+leftCorner,panelTop]];
    if (firstCount) panelPoints.push([slopeStart,panelTop],[capLeft,capTop]);
    panelPoints.push([panelRight-rightCorner,rightTop],[panelRight,rightTop+rightCorner],[panelRight,panelBottom-rightCorner],[panelRight-rightCorner,panelBottom],[panelLeft+leftCorner,panelBottom],[panelLeft,panelBottom-leftCorner],[panelLeft,panelTop+leftCorner]);
    const trackerMask = `${clip}-tracker-cutouts`;
    const trackerMaskDef = trackerCutouts.length ? `<defs><mask id="${trackerMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="${tw}" height="${th}" style="mask-type:luminance">${rect(0, 0, tw, th, '#ffffff')}${trackerCutouts.join('')}</mask></defs>` : '';
    const panelShape = `${trackerMaskDef}<path ${trackerCutouts.length ? `mask="url(#${trackerMask})"` : ''} data-panel-left-corner="${leftCorner}" data-panel-right-corner="${rightCorner}" ${firstCount ? `data-requisite-cap="${firstCount}" data-slope-start="${slopeStart}"` : ''} d="${roundedContour(panelPoints)}" fill="${pal.dark}"/>`;
    const panel = `<g data-system-content-panel="true" data-panel-column="${column}" data-margin-left="${margins.left}" data-margin-right="${margins.right}" data-panel-height="${panelBottom-panelTop}">${panelShape}</g>`;
    return out.replace(panelToken, panel) + '</g></g>';
  }
  parts.push(rect(-b, -b, w+2*b, h+2*b, source.tiles ? '#ffffff' : pal.background));
  if (source.tiles) {
    source.tiles.forEach((placed, i) => {
      parts.push(tile(placed.system, placed.column, placed.x, placed.y, `module-${i}`, placed.height));
    });
  } else if (systemsOnly) {
    const samples = systemSamples(p.ship), sample = samples.find(s => s.id === p.sample) || samples[0];
    if (sample) (['left', 'core', 'right'] as const).forEach((column, i) => parts.push(tile(sample.system, column, 15 + geometry.offsets[column], 4, `sample-${i}`)));
  } else {
    const frameLeft = 28, frameRight = 201, frameTop = 11, frameBottom = 139;
    const quartersSquareSize = 17.5, quartersWidth = quartersSquareSize*1.5, medCell = quartersSquareSize/2;
    const safeInset = 3;
    const quartersSquareTop = h-safeInset-quartersSquareSize;
    const featureTracking = 1.5*CARD_UNIT_MM;
    const quartersHeadingSize = p.labelSize;
    const quartersHeadingWidth = measure('QUARTERS', quartersHeadingSize, true, d.parameters.titleWeight)+7*featureTracking;
    const quartersHeadingInk = measure.ink?.('QUARTERS', quartersHeadingSize, d.parameters.titleWeight) ?? { ascent: quartersHeadingSize*.75, descent: quartersHeadingSize*.2 };
    const quartersHeadingBaseline = quartersSquareTop-.8-quartersHeadingInk.descent;
    const quartersTop = quartersHeadingBaseline-quartersHeadingInk.ascent-2.5;
    const leftColumnRight = frameLeft+geometry.widths.left-2*p.railInset;
    const quartersCenter = Math.max(frameLeft+1+quartersHeadingWidth/2, (frameLeft+leftColumnRight-10)/2-12)-1.5;
    const quartersSquareX = quartersCenter-quartersHeadingWidth/2;
    const medX = quartersSquareX+quartersWidth+.8;
    const medLabelX = medX+medCell+1.2;
    const medbayInk = measure.ink?.('MEDBAY', p.sizeLabelSize, d.parameters.titleWeight)?.ascent ?? p.sizeLabelSize*.75;
    const quartersBackgroundRight = medLabelX+medbayInk+2.5;
    const quartersBackgroundCut = p.diagonalCut;
    const quartersGap = p.crossGap+p.line;
    const featureScale = 25.4/300;
    const featureOffsetX = safeInset-FEATURE_LAYOUT.reactor.x*featureScale;
    const featureLabelGap = 1;
    const sidebarRight = featureOffsetX+Math.max((FEATURE_LAYOUT.reactor.x+REACTOR_WIDTH)*featureScale, (FEATURE_LAYOUT.front.x+SHIELD_WIDTH)*featureScale)+featureLabelGap+p.labelSize+1;
    parts.push(`<path data-console-dark-l="true" d="${roundedContour([[-b,-b],[sidebarRight,-b],[sidebarRight,quartersTop-quartersBackgroundCut],[sidebarRight+quartersBackgroundCut,quartersTop],[quartersBackgroundRight-quartersBackgroundCut,quartersTop],[quartersBackgroundRight,quartersTop+quartersBackgroundCut],[quartersBackgroundRight,h+b],[-b,h+b]], cornerRadius, true)}" fill="${pal.dark}"/>`);
    const framePath = `M${frameLeft} ${frameTop}H${w+b}M${quartersBackgroundRight+quartersGap} ${frameBottom}H${w+b}`;
    parts.push(`<g data-console-framework="true"><path d="${framePath}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/>`);
    for (const x of [frameLeft, frameRight]) for (const y of [frameTop, frameBottom]) {
      if (x === frameLeft && y === frameBottom) continue;
      // The reactor divider has a right-facing T: no rail or cross arm to its left.
      const crossPath = `M${x === frameLeft ? x : x-p.cross} ${y}H${x+p.cross}M${x} ${y-p.cross}V${y+p.cross}`;
      consoleRailMasks.push(`<path d="${crossPath}" fill="none" stroke="#000000" stroke-width="${p.line+2*p.crossGap}" stroke-linecap="square"/>`);
      parts.push(`<g data-frame-junction="${x === frameLeft ? 'right-facing-t' : 'cross'}"><path d="${crossPath}" fill="none" stroke="${pal.background}" stroke-width="${p.line+2*p.crossGap}" stroke-linecap="square"/><path d="${crossPath}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/></g>`);
    }
    parts.push('</g>');
    // Mirror the card's L geometry, not the glyphs: the upright attaches to the
    // right rail and the class band extends left. All type remains physical size.
    const cp = d.parameters, unit = CARD_UNIT_MM;
    const upright = (cp.symbolWidth + cp.symbolUprightExtra + 40) * unit;
    const gap = cp.titleGap * unit, bandTop = frameTop - 2*unit - .8;
    const bandHeight = p.classBandHeight, bandBottom = bandTop + bandHeight;
    const titleY = bandTop - gap;
    const cap = measure.ink?.('O', p.headingSize, cp.titleWeight) ?? { ascent: p.headingSize*.75, descent: 0 };
    const symbolTop = titleY - cap.ascent - .3;
    const match = (source.ship ? ship.description || ship.label || entry.name : entry.name).match(/^(.*?)\s*·\s*Size\s+(.+)$/i);
    const className = (match?.[1] || ship.description || ship.label || (source.ship ? '' : entry.name)).toUpperCase();
    const sizeLabel = match?.[2] || (source.ship?.presetId === entry.id ? entry.name.match(/Size\s+(.+)$/i)?.[1] : '') || '';
    const cutWidth = cp.barThickness * unit, slant = bandHeight * Math.tan(Math.PI/6);
    const categoryX = upright + cutWidth*5.5 + p.headingSize*.25;
    const categoryWidth = measure(className, p.featureSize, true, cp.subtitleWeight);
    const bandEnd = categoryX + categoryWidth + p.headingSize*.25 + slant;
    const shape = roundedContour([[0,symbolTop],[upright,symbolTop],[upright,bandTop],[bandEnd,bandTop],[bandEnd-slant,bandBottom],[0,bandBottom]],0);
    consoleRailMasks.push(`<g transform="translate(${frameRight} 0) scale(-1 1)"><path d="${shape}" fill="#000000" stroke="#000000" stroke-width="${2*p.crossGap+p.line}"/></g>`);
    const headerPartStart = parts.length;
    parts.push(`<g data-console-title="mirrored-overdrive"><g transform="translate(${frameRight} 0) scale(-1 1)"><path d="${shape}" fill="${pal.background}" stroke="${pal.background}" stroke-width="${2*p.crossGap+p.line}"/>`);
    // Round the positive white pieces, so the diagonal gaps are genuine negative space.
    const titlePieces: Point[][] = [
      [[0,symbolTop],[upright,symbolTop],[upright,bandTop],[upright-slant,bandBottom],[0,bandBottom]],
    ];
    for (let i=0; i<2; i++) {
      const from = upright+i*cutWidth*2.25+cutWidth, to = upright+(i+1)*cutWidth*2.25;
      titlePieces.push([[from,bandTop],[to,bandTop],[to-slant,bandBottom],[from-slant,bandBottom]]);
    }
    const last = upright+cutWidth*5.5;
    titlePieces.push([[last,bandTop],[bandEnd,bandTop],[bandEnd-slant,bandBottom],[last-slant,bandBottom]]);
    titlePieces.forEach((points,i) => parts.push(`<path data-console-title-piece="${i}" d="${roundedContour(points)}" fill="${pal.text}"/>`));
    parts.push('</g>');
    const classInk = measure.ink?.(className, p.featureSize, cp.subtitleWeight) ?? { ascent: p.featureSize*.75, descent: p.featureSize*.2 };
    const classHeight = classInk.ascent + classInk.descent;
    const classBaseline = bandTop+(bandHeight-classHeight)/2+classInk.ascent;
    if (classHeight > bandHeight) warnings.push('Class text exceeds the class band height. Increase the band height.');
    parts.push(`<text data-console-class="true" x="${frameRight-categoryX}" y="${classBaseline}" text-anchor="end" fill="${pal.background}" font-family="StudioHeading" font-weight="${cp.subtitleWeight}" font-size="${p.featureSize}">${esc(className)}</text>`);
    const title = (source.ship ? ship.name : d.content.console.title || ship.name).toUpperCase();
    const titleRight = frameRight-upright-gap;
    parts.push(text(titleRight, titleY, title, p.headingSize, true, pal.accent, 'end'));
    if (sizeLabel) {
      const captionInk = measure.ink?.('SIZE', p.sizeLabelSize, cp.titleWeight) ?? { ascent: p.sizeLabelSize*.75, descent: p.sizeLabelSize*.2 };
      const numberInk = measure.ink?.(sizeLabel, p.headingSize, cp.titleWeight) ?? { ascent: p.headingSize*.75, descent: p.headingSize*.2 };
      const sizeBlockHeight = captionInk.ascent+captionInk.descent+.35+numberInk.ascent+numberInk.descent;
      const captionBaseline = symbolTop+(bandBottom-symbolTop-sizeBlockHeight)/2+captionInk.ascent;
      const numberBaseline = captionBaseline+captionInk.descent+.35+numberInk.ascent;
      parts.push(`<g data-console-size="inside-upright">${text(frameRight-upright/2, captionBaseline, 'SIZE', p.sizeLabelSize, true, pal.background, 'middle')}${text(frameRight-upright/2, numberBaseline, sizeLabel, p.headingSize, true, pal.background, 'middle')}</g>`);
    }
    parts.push('</g>');
    const headerParts = parts.splice(headerPartStart);
    if (measure(title, p.headingSize, true, cp.titleWeight) > titleRight-frameLeft-gap) warnings.push('Ship title exceeds the header width at its physical size.');
    if (bandEnd > frameRight-frameLeft) warnings.push('Ship class band exceeds the header width at its physical size.');
    const scale = 25.4 / 300;
    function outlineLabel(label: string, x: number, y: number, attribute: string) {
      const ink = measure.ink?.(label, p.labelSize, cp.titleWeight) ?? { ascent: p.labelSize*.75, descent: p.labelSize*.2 };
      // Rotated glyph ink starts 1 mm beyond the black feature silhouette.
      const baseline = -featureLabelGap - ink.descent;
      return `<g ${attribute} transform="translate(${x} ${y}) rotate(90)">`
        + text(0, baseline, label, p.labelSize, true, pal.text, 'middle', featureTracking) + '</g>';
    }
    function shield(side: 'front' | 'rear', segments: number[]) {
      const box = FEATURE_LAYOUT[side];
      let drawing = `<path d="${SHIELD_OUTLINE}" fill="${pal.dark}"/>`;
      const enabledHexes = shieldSteps(segments).flatMap((step,index) => step === 'disabled' ? [] : [SHIELD_HEXES[side === 'front' ? 8-index : index]]);
      // Round the union outline, never individual touching cells (which would leave seams).
      const outline = polygonUnionPath(enabledHexes);
      for (const contour of outline.split('Z').filter(part => part.trim())) {
        const numbers = contour.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
        const points: Point[] = [];
        for (let i=0;i<numbers.length;i+=2) points.push([numbers[i],numbers[i+1]]);
        drawing += `<path d="${roundedContour(points, cornerRadius/scale)}" fill="${pal.background}"/>`;
      }
      shieldSteps(segments).forEach((step, index) => {
        const c = SHIELD_CENTRES[side === 'front' ? 8-index : index];
        if (step === 'off') drawing += `<path d="M${c.x-14} ${c.y-14}l28 28m-28 0l28 -28" stroke="${pal.text}" stroke-width="9"/>`;
        if (step === 'recharge') drawing += `<path transform="translate(${c.x} ${c.y})" data-shield-energy="true" d="M4 -23L-16 5H-2L-6 24L17 -5H3Z" fill="${energyColor}"/>`;
      });
      parts.push(`<g transform="translate(${box.x*scale+featureOffsetX} ${box.y*scale}) scale(${scale})">${drawing}</g>`);
      parts.push(outlineLabel(`${side.toUpperCase()} SHIELD`, (box.x+SHIELD_WIDTH)*scale+featureOffsetX, (box.y+SHIELD_HEIGHT/2)*scale, `data-shield-label="${side}"`));
    }
    shield('front', ship.shields.front); shield('rear', ship.shields.rear);
    const reactor = FEATURE_LAYOUT.reactor;
    parts.push(`<g transform="translate(${reactor.x*scale+featureOffsetX} ${reactor.y*scale}) scale(${scale})"><path data-reactor-silhouette="true" d="${REACTOR_OUTLINE}" fill="${pal.background}"/></g>`);
    const rx = (reactor.x + REACTOR_WIDTH/2)*scale+featureOffsetX, ry = (reactor.y + REACTOR_HEIGHT/2)*scale;
    parts.push(text(rx, ry, /(?:stats|profile) pending/i.test(ship.reactor.rules) ? '?' : String(ship.reactor.circles), 8, true, pal.text, 'middle'), production(rx, ry+5.5, ship.reactor.rules.match(/production\s*:\s*(\d+)/i)?.[1] ?? '?'));
    parts.push(outlineLabel('REACTOR', (reactor.x+REACTOR_WIDTH)*scale+featureOffsetX, ry, 'data-reactor-label="dark-sidebar"'));
    const crewSize = p.labelSize;
    const crewInk = measure.ink?.('CREW', crewSize, cp.titleWeight) ?? { ascent: crewSize*.75, descent: crewSize*.2 };
    const frameCornerCut = p.diagonalCut;
    const quartersPartStart = parts.length;
    parts.push(`<g data-quarters-panel="true">`
      + text(quartersCenter, quartersHeadingBaseline, 'QUARTERS', quartersHeadingSize, true, pal.text, 'middle', featureTracking)
      + `<rect data-quarters-token-area="true" x="${quartersSquareX}" y="${quartersSquareTop}" width="${quartersWidth}" height="${quartersSquareSize}" rx="${cornerRadius}" fill="${pal.background}"/>`
      + text(quartersSquareX+1, quartersSquareTop+1+crewInk.ascent, `CREW: ${/(?:stats|profile) pending/i.test(ship.quarters.rules) ? '?' : crewCapacityFromRules(ship.quarters.rules)}`, crewSize, true, pal.text));
    const medCount = Math.max(0, Math.min(2, ship.quarters.med_bay));
    const medTop = quartersSquareTop+(quartersSquareSize-medCount*medCell)/2;
    if (medCount) parts.push(`<rect data-medbay-token-area="true" x="${medX}" y="${quartersSquareTop}" width="${medCell}" height="${quartersSquareSize}" rx="${cornerRadius}" fill="${pal.background}"/>`);
    for (let i = 0; i < medCount; i++) {
      const mx = medX+medCell/2, my = medTop+(i+.5)*medCell;
      parts.push(medBayCross(mx,my,pal.text));
    }
    parts.push(`<g data-medbay-label="true" transform="translate(${medLabelX} ${quartersSquareTop+quartersSquareSize/2}) rotate(90)">${text(0, 0, 'MEDBAY', p.sizeLabelSize, true, pal.text, 'middle', featureTracking)}</g></g>`);
    const quartersParts = parts.splice(quartersPartStart);
    const sample = !source.ship && p.sample ? systemSamples(p.ship).find(s => s.id === p.sample)?.system : undefined;
    function fittedOption(ref: Ship['sections']['left'][number], index: number, column: Ship['sections']['left']) {
      if (ref.kind === 'system') return ref.system;
      const filled = source.fitting ? source.fitting === 'custom' && ref.selectedIndex != null
        : p.filled && index === column.findIndex(slot => slot.kind === 'slot');
      return filled ? sample ?? ref.options[ref.selectedIndex ?? 0] : undefined;
    }
    const cargo = cargoLabel(ship, fittedOption);
    const edgeLabelWidth = Math.max(...['BOARDING', cargo, 'CHARACTERS'].map(label => measure(label, p.featureSize, true, cp.titleWeight))) + 4;
    const edgePadding = 10 * CARD_UNIT_MM;
    // Align the actual uppercase glyph ink to the safe boundary, not the font em box.
    const pagePadding = safeInset;
    const edgeInk = (label: string) => measure.ink?.(label, p.featureSize, cp.titleWeight) ?? { ascent: p.featureSize*.75, descent: p.featureSize*.2 };
    const boardingBaseline = pagePadding + edgeInk('BOARDING').ascent;
    const boardingBottom = boardingBaseline + edgeInk('BOARDING').descent + edgePadding;
    const cargoBaseline = h-pagePadding-edgeInk(cargo).descent;
    const cargoTop = cargoBaseline-edgeInk(cargo).ascent-edgePadding;
    const charactersX = w-pagePadding-edgeInk('CHARACTER').descent;
    const charactersLeft = charactersX-edgeInk('CHARACTER').ascent-edgePadding;
    // Matching 45-degree chamfers on the exposed corners; bleed edges stay square.
    const taperedBox = (x: number, y: number, width: number, height: number, edge: 'top' | 'bottom' | 'left' | 'right' | 'both', fill: string) => {
      const cut = Math.min(frameCornerCut, width/3, height/3);
      const tl = edge === 'top' || edge === 'left' || edge === 'both' ? cut : 0;
      const tr = edge === 'top' || edge === 'right' || edge === 'both' ? cut : 0;
      const bl = edge === 'bottom' || edge === 'left' || edge === 'both' ? cut : 0;
      const br = edge === 'bottom' || edge === 'right' || edge === 'both' ? cut : 0;
      return `<path data-tapered-edge="${edge}" d="${roundedContour([[x+tl,y],[x+width-tr,y],[x+width,y+tr],[x+width,y+height-br],[x+width-br,y+height],[x+bl,y+height],[x,y+height-bl],[x,y+tl]], cornerRadius, true)}" fill="${fill}"/>`;
    };
    // The outer system rails replace the old reactor/characters dividers.
    // Keep physical tile widths; distribute the recovered space between columns.
    const columnStart = frameLeft-p.railInset;
    const boardingCenter = columnStart + geometry.widths.left/2;
    parts.push(`<g data-edge-band="boarding" data-label-width="${edgeLabelWidth}">` + taperedBox(boardingCenter-edgeLabelWidth/2, -b, edgeLabelWidth, boardingBottom+b, 'bottom', organizerFill) + text(boardingCenter, boardingBaseline, 'BOARDING', p.featureSize, true, onLight, 'middle') + '</g>');
    const connectingBands: { column: string; side: string; x: number; top: number; bottom: number }[] = [];
    const railJunctions: string[] = [];
    const continuousRails: string[] = [];
    (['left', 'core', 'right'] as const).forEach(column => {
      const x = columnStart + geometry.offsets[column], columnWidth = geometry.widths[column];
      const bandPadding = 1.5;
      const heights = ship.sections[column].map(ref => (ref.kind === 'slot'
        ? ref.options.some(option => option.kind === 'engine')
        : ref.system.kind === 'engine') ? systemSize.engineHeight : systemSize.height);
      const stackHeight = heights.reduce((sum, height) => sum+height, 0) + Math.max(0, heights.length-1);
      const minTop = frameTop+quartersGap+bandPadding;
      const bottomLimit = (column === 'left' ? quartersTop : frameBottom)-quartersGap-bandPadding;
      // All stacks share the frame's center; only the quarters constrain the left one.
      const centeredTop = (frameTop+frameBottom-stackHeight)/2;
      const stackTop = Math.max(minTop, Math.min(centeredTop, bottomLimit-stackHeight));
      let y = stackTop;
      parts.push(`<g data-column-layout="${column}" data-stack-top="${stackTop}" data-stack-height="${stackHeight}" data-bottom-limit="${bottomLimit}"/>`);
      for (const [side, railX] of [['left', x+p.railInset], ['right', x+columnWidth-p.railInset]] as const) {
        const outer = (column === 'left' && side === 'left') || (column === 'right' && side === 'right');
        continuousRails.push(`<path data-continuous-rails="${column}" data-rail-edge="${outer ? 'outer' : 'inner'}" d="M${railX} ${outer ? -b : frameTop}V${column === 'left' && side === 'left' ? quartersTop-quartersGap : outer || (column === 'core' && side === 'left') || (column === 'left' && side === 'right') ? h+b : frameBottom}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/>`);
        if (!outer) for (const [railY, direction] of [[frameTop, 1], [frameBottom, -1]] as const) {
          const junction = ((column === 'core' && side === 'left') || (column === 'left' && side === 'right')) && direction === -1
            ? `M${railX-p.cross} ${railY}H${railX+p.cross}M${railX} ${railY-p.cross}V${railY+p.cross}`
            : `M${railX-p.cross} ${railY}H${railX+p.cross}M${railX} ${railY}V${railY+direction*p.cross}`;
          railJunctions.push(`<g data-inner-junction="${direction === 1 ? 'down' : 'up'}"><path d="${junction}" fill="none" stroke="${pal.background}" stroke-width="${p.line+2*p.crossGap}" stroke-linecap="square"/><path d="${junction}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/></g>`);
        }
      }
      ship.sections[column].forEach((ref, j) => {
        const system = fittedOption(ref, j, ship.sections[column]);
        const fittedSlot = ref.kind === 'slot' && !!system;
        const height = heights[j];
        const occupied = ref.kind === 'system' || (fittedSlot && !!system);
        // Empty and fitted slots now share continuous side bands.
        const extension = 0;
        if (p.markers) {
          parts.push(`<g data-console-bar="${occupied ? 'occupied' : 'empty'}" data-extension="${extension}" data-column="${column}"/>`);
        }
        if (ref.kind === 'system' || fittedSlot) { if (system) parts.push(tile(system, column, x, y, `${column}-${j}`, height)); }
        else {
          const label = ref.label.toUpperCase();
          const ink = measure.ink?.(label, p.featureSize, cp.titleWeight) ?? { ascent: p.featureSize*.75, descent: p.featureSize*.2 };
          const centerX = x+columnWidth/2, centerY = y+height/2;
          const labelWidth = measure(label, p.featureSize, true, cp.titleWeight);
          // Match visible glyph starts, including the different side bearings at each size.
          const labelInkLeft = measure.ink?.(label, p.featureSize, cp.titleWeight)?.left ?? 0;
          const microInkLeft = measure.ink?.('SYSTEM SLOT', p.miniSize, cp.titleWeight)?.left ?? 0;
          const microX = centerX-labelWidth/2-labelInkLeft+microInkLeft;
          const labelHeight = ink.ascent+ink.descent;
          const utility = ref.label.trim().toLowerCase() === 'utility';
          const horizontalPad = utility ? 4 : 2.5, verticalPad = utility ? 3 : 2.2;
          const slotLeft = p.markers && column !== 'right' ? x+p.railInset : centerX-labelWidth/2-horizontalPad;
          const slotRight = p.markers && column !== 'left' ? x+columnWidth-p.railInset : centerX+labelWidth/2+horizontalPad;
          const corners = !p.markers ? 'both' : column === 'left' ? 'right' : column === 'right' ? 'left' : 'both';
          const slotTop = centerY-labelHeight/2-verticalPad, slotBottom = centerY+labelHeight/2+verticalPad;
          const cut = frameCornerCut;
          const leftBandEdge = slotLeft+p.markerWidth, rightBandEdge = slotRight-p.markerWidth;
          const leftJoin = column !== 'right', rightJoin = column !== 'left';
          const slotPoints: Point[] = [
            ...(leftJoin ? [[slotLeft,slotTop-cut],[leftBandEdge,slotTop-cut],[leftBandEdge+cut,slotTop]] : [[slotLeft,slotTop+cut],[slotLeft+cut,slotTop]]) as Point[],
            ...(rightJoin ? [[rightBandEdge-cut,slotTop],[rightBandEdge,slotTop-cut],[slotRight,slotTop-cut],[slotRight,slotBottom+cut],[rightBandEdge,slotBottom+cut],[rightBandEdge-cut,slotBottom]] : [[slotRight-cut,slotTop],[slotRight,slotTop+cut],[slotRight,slotBottom-cut],[slotRight-cut,slotBottom]]) as Point[],
            ...(leftJoin ? [[leftBandEdge+cut,slotBottom],[leftBandEdge,slotBottom+cut],[slotLeft,slotBottom+cut]] : [[slotLeft+cut,slotBottom],[slotLeft,slotBottom-cut]]) as Point[],
          ];
          const slotShape = p.markers
            ? `<path data-slot-diagonal-join="true" data-join-corners="${column === 'core' ? 4 : 2}" d="${roundedContour(slotPoints)}" fill="${pal.light}"/>`
            : taperedBox(slotLeft, slotTop, slotRight-slotLeft, slotBottom-slotTop, corners, pal.light);
          // Fixed physical brackets and vector symbols, independent of the slot label.
          const bracketWidth = 36*CARD_UNIT_MM, bracketHeight = 36*CARD_UNIT_MM;
          const innerWidth = 22, bracketLeft = centerX-innerWidth/2, bracketRight = centerX+innerWidth/2;
          const upperY = slotTop-.6-bracketHeight, lowerY = slotBottom+.6;
          const headingSize = 16*CARD_UNIT_MM, detailSize = 6*CARD_UNIT_MM;
          const bracketPath = `M${bracketLeft-bracketWidth} ${upperY+bracketHeight}H${bracketLeft}V${upperY}M${bracketRight+bracketWidth} ${upperY+bracketHeight}H${bracketRight}V${upperY}M${bracketLeft-bracketWidth} ${lowerY}H${bracketLeft}V${lowerY+bracketHeight}M${bracketRight+bracketWidth} ${lowerY}H${bracketRight}V${lowerY+bracketHeight}`;
          const warningY = upperY+.1;
          const badgeWidth = DECORATION_BADGE.width*CARD_UNIT_MM;
          const badgeHeight = (DECORATION_BADGE.height+DECORATION_BADGE.fontSize)*CARD_UNIT_MM;
          const idX = bracketRight-.6-badgeWidth, idY = lowerY+(bracketHeight-badgeHeight)/2;
          const warningX = bracketLeft+.4+badgeWidth+.4;
          const errorBadge = (bx: number, by: number) => `<g data-missing-system-id="true" transform="translate(${bx} ${by})"><rect width="${badgeWidth}" height="${badgeHeight}" rx="${DECORATION_BADGE.radius*CARD_UNIT_MM}" fill="${pal.background}" stroke="${pal.light}" stroke-width="${DECORATION_BADGE.stroke*CARD_UNIT_MM}"/><text transform="translate(${badgeWidth/2} ${badgeHeight/2}) rotate(90)" text-anchor="middle" dominant-baseline="central" fill="${pal.light}" font-family="StudioHeading" font-weight="700" font-size="${DECORATION_BADGE.fontSize*CARD_UNIT_MM}">E02</text></g>`;
          parts.push(`<g data-empty-slot-decoration="true" data-bracket-width="${bracketWidth}">`
            + `<path data-empty-slot-brackets="true" d="${bracketPath}" fill="none" stroke="${pal.light}" stroke-width="${p.line}"/>`
            + errorBadge(bracketLeft+.4, upperY+(bracketHeight-badgeHeight)/2)
            + `<g data-missing-system-warning="true" transform="translate(${warningX} ${warningY})"><path d="M1.32 .18Q1.55 -.18 1.78 .18L3 2.42Q3.2 2.8 2.78 2.8H.32Q-.1 2.8 .1 2.42Z" fill="${pal.light}"/><path d="M1.55 .65V1.92" stroke="${pal.background}" stroke-width=".48"/><rect x="1.31" y="2.15" width=".48" height=".48" fill="${pal.background}"/></g>`
            + text(bracketRight-.6, upperY+1.05, 'MISSING SYSTEM', headingSize, true, pal.light, 'end')
            + text(bracketRight-.6, upperY+2, 'PLEASE SELECT FROM THE', detailSize, true, pal.light, 'end')
            + text(bracketRight-.6, upperY+2.75, 'AVAILABLE OPTIONS', detailSize, true, pal.light, 'end')
            + text(bracketLeft+.6, lowerY+1.05, 'NO SYSTEM ID', headingSize, true, pal.light)
            + text(bracketLeft+.6, lowerY+2, 'SELECT A SYSTEM TO PREVENT', detailSize, true, pal.light)
            + text(bracketLeft+.6, lowerY+2.75, 'CATASTROPHIC FAILURE', detailSize, true, pal.light)
            + errorBadge(idX, idY) + '</g>');
          parts.push(`<g data-slot-label="${esc(ref.label)}" data-slot-connected="${p.markers ? column : 'none'}">`
            + slotShape
            + text(centerX, centerY+(ink.ascent-ink.descent)/2, label, p.featureSize, true, onLight, 'middle')
            + `<g data-slot-micro-label="true">${text(microX, centerY+labelHeight/2+.35+p.miniSize*.75, 'SYSTEM SLOT', p.miniSize, true, onLight)}</g></g>`);
        }
        y += height + 1;
      });
      if (p.markers && heights.length) for (const side of column === 'core' ? ['left', 'right'] : [column]) connectingBands.push({ column, side, x: x+(side === 'left' ? p.railInset : columnWidth-p.railInset-p.markerWidth), top: stackTop-bandPadding, bottom: y-1+bandPadding });
      if (stackTop+stackHeight > bottomLimit) warnings.push(`${column}: systems extend into the lower console area.`);
    });
    // Continuous bands are single SVG contours, without masking or overpainted cutouts.
    const bands = connectingBands.map(band => {
      const cut = Math.min(frameCornerCut, p.markerWidth/3);
      const l = band.side === 'right' ? cut : 0;
      const r = band.side === 'left' ? cut : 0;
      const x = band.x, end = x+p.markerWidth, top = band.top, bottom = band.bottom;
      const outline = roundedContour([[x+l,top],[end-r,top],[end,top+r],[end,bottom-r],[end-r,bottom],[x+l,bottom],[x,bottom-l],[x,top+l]]);
      return `<g data-continuous-bar="${band.column}" data-bar-top="${top}" data-bar-bottom="${bottom}"><path data-band-contour="true" d="${outline}" fill="${pal.light}" fill-rule="evenodd"/></g>`;
    });
    parts.push(`<defs><mask id="${prefix}-console-rails" maskUnits="userSpaceOnUse" x="${-b}" y="${-b}" width="${w+2*b}" height="${h+2*b}">${rect(-b, -b, w+2*b, h+2*b, '#ffffff')}${consoleRailMasks.join('')}</mask></defs>`);
    parts.push(...bands, `<g mask="url(#${prefix}-console-rails)">${continuousRails.join('')}</g>`, ...quartersParts, ...consoleChevrons, ...railJunctions);
    const cargoWidth = edgeLabelWidth*2.2;
    const cargoCenter = (frameLeft+geometry.offsets.core+frameRight)/2;
    parts.push(`<g data-edge-band="cargo" data-label-width="${cargoWidth}">` + taperedBox(cargoCenter-cargoWidth/2, cargoTop, cargoWidth, h+b-cargoTop, 'top', organizerFill) + text(cargoCenter, cargoBaseline, cargo, p.featureSize, true, onLight, 'middle') + '</g>');
    const characterCenter = (frameTop+frameBottom)/2;
    const characterHalfText = measure('CHARACTER', p.featureSize, true, cp.titleWeight)/2;
    // Keep each whole tab inside the frame, matching its clearance from the right rail.
    const characterFrameGap = Math.max(0, charactersLeft-frameRight);
    const characterPitch = Math.max(0, Math.min(2.5*25.4,
      (frameBottom-frameTop-edgeLabelWidth)/2-characterFrameGap,
      characterCenter-pagePadding-characterHalfText, h-pagePadding-characterHalfText-characterCenter));
    for (const [index, centerY] of [characterCenter-characterPitch, characterCenter, characterCenter+characterPitch].entries()) {
      parts.push(`<g data-edge-band="characters" data-character-slot="${index+1}" data-label-width="${edgeLabelWidth}" data-center-y="${centerY}">` + taperedBox(charactersLeft, centerY-edgeLabelWidth/2, w+b-charactersLeft, edgeLabelWidth, 'left', organizerFill) + `<g transform="translate(${charactersX} ${centerY}) rotate(-90)">${text(0, 0, 'CHARACTER', p.featureSize, true, onLight, 'middle')}</g></g>`);
    }
    // The class label and its clearance always occlude decorations, including junction masks.
    parts.push(...headerParts);
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w+2*b}mm" height="${h+2*b}mm" viewBox="${-b} ${-b} ${w+2*b} ${h+2*b}" role="img" aria-label="${systemsOnly ? 'Left center right systems' : 'Ship console'}"><defs><style>${assets.css}</style></defs>${parts.join('')}</svg>`, warnings: [...new Set(warnings)], imageFrame: undefined, width: w+2*b, height: h+2*b, rounded: false };
}
