import { z } from 'zod';
import preset from './preset';
import { PRESETS } from '../presets';
import { parseShipDocument } from '../core/schema';
import { COLUMN_WIDTH, MODULAR_SECTION_TILE_HEIGHT, MODULAR_ENGINE_TILE_HEIGHT } from '../core/render/sheetLayout';

export const systemSize = { width: COLUMN_WIDTH * 25.4 / 300, height: MODULAR_SECTION_TILE_HEIGHT * 25.4 / 300 - 2, engineHeight: MODULAR_ENGINE_TILE_HEIGHT * 25.4 / 300 - 5 };
// Reclaim half the previous inter-column gap, assigning half to the center.
export function consoleSystemGeometry(railInset: number) {
  const oldGap = Math.max(0, (173-3*(systemSize.width-2*railInset))/2);
  const gap = oldGap/2-2*railInset;
  const widths = { left: systemSize.width+oldGap/4, core: systemSize.width+oldGap/2, right: systemSize.width+oldGap/4 };
  return { gap, widths, offsets: { left: 0, core: widths.left+gap, right: widths.left+widths.core+2*gap } };
}
export const consoleShips = PRESETS.map(p => ({ id: p.id, name: p.name, ship: parseShipDocument(p.data) }));
// One physical scale: every matching setting uses the 88 mm / 1000-unit card.
export const CARD_UNIT_MM = 88 / 1000;
const cardUnit = CARD_UNIT_MM;
const cardSize = (value: number) => value * cardUnit;
export const consoleCardDefaults = {
  titleSize: cardSize(preset.parameters.subtitleSize),
  bodySize: 2.8,
  line: .3,
  miniSize: cardSize(preset.parameters.decorationTextSize),
  labelSize: 2.2,
  cross: .9,
  crossGap: .7,
};
export const consoleSchema = z.preprocess(value => {
  if (!value || typeof value !== 'object' || Object.keys(value).length === 0) return value;
  const migrated = { ...value } as Record<string, unknown>;
  if (!('previewRevision' in migrated)) { migrated.filled = true; migrated.sample = ''; }
  if (!('styleRevision' in migrated)) {
    for (const [key, previous] of Object.entries({ titleSize: 2.3, bodySize: 1.9, line: .15 })) {
      if (migrated[key] === previous) migrated[key] = consoleCardDefaults[key as 'titleSize' | 'bodySize' | 'line'];
    }
  }
  if (!('frameRevision' in migrated)) {
    for (const key of ['line', 'cross', 'crossGap'] as const) {
      if (migrated[key] === cardSize(preset.parameters[key]) || (key === 'line' && migrated[key] === .15)) migrated[key] = consoleCardDefaults[key];
    }
  }
  if (!('physicalRevision' in migrated)) {
    // Replace the old component-scaled baseline with the requested shared scale.
    Object.assign(migrated, consoleCardDefaults, { iconSize: cardSize(preset.parameters.traitSize), railInset: cardSize(preset.parameters.inset), headingSize: cardSize(preset.parameters.titleSize), featureSize: cardSize(preset.parameters.subtitleSize) });
  }
  if (!('classBandRevision' in migrated) && migrated.classBandHeight === 48 * CARD_UNIT_MM) migrated.classBandHeight = 72 * CARD_UNIT_MM;
  if (!('labelRevision' in migrated)) {
    migrated.classBandHeight = 60 * CARD_UNIT_MM;
    migrated.sizeLabelSize = 18 * CARD_UNIT_MM;
  }
  if (!('sizeUprightRevision' in migrated) && migrated.classBandHeight === 60*CARD_UNIT_MM) migrated.classBandHeight = 40*CARD_UNIT_MM;
  if (!('railRevision' in migrated) && typeof migrated.railInset === 'number') migrated.railInset /= 2;
  return migrated;
}, z.object({
  sizeUprightRevision: z.literal(1).default(1),
  railRevision: z.literal(1).default(1),
  labelRevision: z.literal(1).default(1),
  classBandRevision: z.literal(1).default(1),
  previewRevision: z.literal(1).default(1),
  physicalRevision: z.literal(1).default(1),
  frameRevision: z.literal(1).default(1),
  styleRevision: z.literal(1).default(1),
  ship: z.string().default('opulence_freighter'), sample: z.string().default(''),
  output: z.enum(['console', 'systems']).default('console'),
  filled: z.boolean().default(true), markers: z.boolean().default(true), barcodes: z.boolean().default(false),
  titleSize: z.number().min(1.6).max(8).default(consoleCardDefaults.titleSize),
  bodySize: z.number().min(1.4).max(5).default(consoleCardDefaults.bodySize),
  iconSize: z.number().min(2).max(6).default(3.5),
  railInset: z.number().min(.5).max(5).default(2),
  line: z.number().min(.08).max(.4).default(consoleCardDefaults.line),
  miniSize: z.number().min(.2).max(1).default(consoleCardDefaults.miniSize),
  labelSize: z.number().min(1).max(2.5).default(consoleCardDefaults.labelSize),
  cross: z.number().min(0).max(1.2).default(consoleCardDefaults.cross),
  crossGap: z.number().min(0).max(1.2).default(consoleCardDefaults.crossGap),
  slotLineBleed: z.number().min(0).max(20).default(6),
  diagonalCut: z.number().min(0).max(2).default(1.2),
  cornerRadius: z.number().min(0).max(.5).default(.3),
  markerWidth: z.number().min(1.5).max(4).default(2.5),
  actionGap: z.number().min(.2).max(2).default(2),
  classBandHeight: z.number().min(3).max(9).default(40 * CARD_UNIT_MM),
  sizeLabelSize: z.number().min(.6).max(2).default(18 * CARD_UNIT_MM),
  headingSize: z.number().min(3).max(8).default(cardSize(preset.parameters.titleSize)),
  featureSize: z.number().min(1.6).max(4).default(3),
  crewColor: z.string().regex(/^#[0-9a-f]{6}$/i).default('#70a83b'),
}));
export function consoleShip(id: string) { return consoleShips.find(s => s.id === id) || consoleShips[0]; }
export function systemSamples(id: string) {
  const ship = consoleShip(id).ship;
  return Object.entries(ship.sections).flatMap(([column, refs]) => refs.flatMap((ref, i) =>
    (ref.kind === 'system' ? [ref.system] : ref.options).map((system, j) => ({ id: `${column}-${i}-${j}`, system }))));
}
