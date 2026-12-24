import { parseShipDocument, type Ship } from "../core/schema";
import { charterTemplates, prepareConsole } from "./charterTemplates";
import content from "../charter/content.json";
/**
 * Ship presets shown in the "Load preset..." dropdown.
 *
 * Presets live in `web/src/presets/` as static JSON modules so they're
 * validated by `parseShipDocument` when loaded in the app.
 */

import contemplation from "./contemplation_escort_vessel.json";
import opulence from "./opulence_freighter.json";
import providence from "./providence_salvager.json";
import pirateScoop from "./pirate_scoop.json";
import salvation from "./salvation_utility_vessel.json";

export interface PresetEntry {
  id: string;
  /** Display name in the template dropdown. Sourced from the ship's `label`
   *  field (falling back to the id if missing). */
  name: string;
  data: unknown;
}

/** Pick the best label for the dropdown from a preset's JSON data. */
function labelOf(raw: any, fallback: string): string {
  const v = raw?.label;
  return typeof v === "string" && v.length > 0 ? v : fallback;
}

const existingPresets: PresetEntry[] = [
  { id: "pirate_scoop", name: "Pirate Scoop", data: pirateScoop },
  { id: "opulence_freighter", name: labelOf(opulence, "Opulence Freighter"), data: opulence },
  {
    id: "providence_salvager",
    name: labelOf(providence, "Providence Salvager"),
    data: providence,
  },
  {
    id: "contemplation_escort_vessel",
    name: labelOf(contemplation, "Contemplation Escort Vessel"),
    data: contemplation,
  },
  {
    id: "salvation_utility_vessel",
    name: labelOf(salvation, "Salvation Utility Vessel"),
    data: salvation,
  },
];

export const DEFAULT_PRESET_ID = "opulence_freighter";

export const PRESETS: PresetEntry[] = [
  ...existingPresets.map(entry => {
    const hull = content.hulls[`preset:${entry.id}` as keyof typeof content.hulls];
    const className = !hull.className || hull.className === "TBD" ? "" : `${hull.className} `;
    const name = `${className}${hull.role} · Size ${hull.size}`;
    const data = prepareConsole(entry.data);
    data.description = name;
    // Preserve historical label identity for existing exported ships.
    return {...entry, name: `${className.trim() || hull.role} - ${hull.size}`, data};
  }),
  ...charterTemplates(),
];

/** Upgrade old editor tabs and flat alpha overrides without replacing their fittings. */
export function applyClassCargo(ship: Ship, presetId: string) {
  const entry = PRESETS.find(p => p.id === presetId);
  if (!entry) return;
  const template = parseShipDocument(entry.data);
  ship.cargoCapacity = template.cargoCapacity;
  const systems = (s: Ship) => Object.values(s.sections).flat().flatMap(ref =>
    ref.kind === "slot" ? ref.options : [ref.system]);
  const bonuses = systems(template).filter(system => system.cargoBonus != null);
  for (const system of systems(ship)) {
    const source = bonuses.find(option => option.name === system.name);
    if (!source) continue;
    system.cargoBonus = source.cargoBonus;
    if (!system.rules || /^(?:(?:profile|stats) pending|\+\d+ Cargo)/i.test(system.rules)) {
      system.rules = source.rules;
    }
  }
}

// Only replace exact copies of the previous preset systems in existing editor tabs.
export function refreshDamageProfiles(ship: Ship, presetId: string) {
  const prior: Record<string, { hull?: boolean; life_support?: boolean }> =
    presetId === "opulence_freighter" ? {
      "Drone Bay": { hull: false },
      "Barracks": { hull: false },
      "Asteroid Buster": { life_support: false },
      "Dual Flak Battery": { life_support: true },
    } : presetId === "hierarchy_gunship" ? {
      "Forward Effector": { life_support: true },
    } : {};
  if (!Object.keys(prior).length) return;
  const systems = (s: Ship) => Object.values(s.sections).flat().flatMap(ref =>
    ref.kind === "slot" ? ref.options : [ref.system]);
  const template = parseShipDocument(PRESETS.find(p => p.id === presetId)!.data);
  const saved = systems(ship);
  for (const current of systems(template)) {
    if (!Object.prototype.hasOwnProperty.call(prior, current.name)) continue;
    const previous = JSON.stringify({ ...current, ...prior[current.name] });
    for (const system of saved) {
      if (system.name === current.name && JSON.stringify(system) === previous) {
        system.hull = current.hull;
        system.life_support = current.life_support;
      }
    }
  }
}
