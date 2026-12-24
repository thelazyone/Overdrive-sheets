import { z } from "zod";

/**
 * Ship + system schema for **Overdrive Sheets 0.1** (web).
 *
 * - {@link SystemRef}: inline `{ kind: "system", system }` or `{ kind: "slot",
 *   options }` (optional `selectedIndex` for live web preview only; preset JSON
 *   omits it so installs start empty).
 * - {@link parseShipDocument} is the only entry point for loaded JSON (optional
 *   preset catalog restores slot refs from flattened exports via template match).
 * - Optional on-disk {@link SystemLibrary} is for the editor’s “clone from
 *   library” helper only, not for resolving slots at runtime.
 */

// ---------------------------------------------------------------------------
// Small primitives
// ---------------------------------------------------------------------------

export const CostSchema = z
  .object({
    energy: z.number().int().nonnegative().optional(),
    crew: z.number().int().nonnegative().optional(),
  })
  .default({});
export type Cost = z.infer<typeof CostSchema>;

export const ShootSchema = z.object({
  damage: z.number().int(),
  range: z.union([z.string(), z.number()]),
  "arc-start": z.number().int().min(0).max(8).optional(),
  "arc-end": z.number().int().min(0).max(8).optional(),
});
export type Shoot = z.infer<typeof ShootSchema>;

export const EngineActionSchema = z.object({
  speed: z.union([z.string(), z.number()]),
  steer: z.string().optional(),
});
export type EngineAction = z.infer<typeof EngineActionSchema>;

/**
 * An action (a.k.a. "area") performed from a system. Matches the existing
 * JSON shape: optional name + description, plus one of `shoot`/`engine`,
 * plus a cost block.
 */
export const AreaSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  // Directional non-weapon actions can have an arc without damage/range stats.
  arc: z.object({ start: z.number().int().min(0).max(8), end: z.number().int().min(0).max(8), directions: z.boolean().optional() }).optional(),
  shoot: ShootSchema.optional(),
  engine: EngineActionSchema.optional(),
  cost: CostSchema,
});
export type Area = z.infer<typeof AreaSchema>;

// ---------------------------------------------------------------------------
// Systems
// ---------------------------------------------------------------------------

export const SpeedSlotSchema = z.object({
  speed: z.union([z.string(), z.number()]),
  rotation: z.string(),
});
export type SpeedSlot = z.infer<typeof SpeedSlotSchema>;

/** Fields common to every system kind. */
const SystemBaseSchema = z.object({
  cargoBonus: z.number().int().nonnegative().optional(),
  name: z.string(),
  rules: z.string().optional(),
  shieldTrack: z.array(z.enum(["off", "recharge", "external"])).min(1).max(3).optional(),
  areas: z.array(AreaSchema).default([]),
  // Top-left chevron flags
  weapon: z.boolean().default(false),
  main: z.boolean().default(false),
  // Bottom-right chevron flags
  hull: z.boolean().default(false),
  electronics: z.boolean().default(false),
  life_support: z.boolean().default(false),
});

export const GenericSystemSchema = SystemBaseSchema.extend({
  kind: z.literal("generic"),
});
export type GenericSystem = z.infer<typeof GenericSystemSchema>;

export const EngineSystemSchema = SystemBaseSchema.extend({
  kind: z.literal("engine"),
  speed_slots: z.array(SpeedSlotSchema).default([]),
});
export type EngineSystem = z.infer<typeof EngineSystemSchema>;

/** Fixed features cannot be selected, removed, or damaged as systems. */
const FeatureSchema = z.object({ name: z.string(), rules: z.string().default("") });
export const QuartersSchema = FeatureSchema.extend({ med_bay: z.number().int().nonnegative().default(0) });
// Reactors remain vulnerable to energy damage; the hit threshold is deliberately unspecified.
export const ReactorSchema = FeatureSchema.extend({ circles: z.number().int().nonnegative().default(0) });
const ShieldTrackSchema = z.array(z.number().int().nonnegative()).default([]).refine(
  values => values.reduce((sum, n) => sum + n + 1, 0) <= 8,
  "A shield track has eight charge positions plus off.",
);
export const ShieldsSchema = FeatureSchema.extend({ front: ShieldTrackSchema, rear: ShieldTrackSchema });
export const SystemSchema = z.discriminatedUnion("kind", [GenericSystemSchema, EngineSystemSchema]);
export type System = z.infer<typeof SystemSchema>;

/** Correct the old saved generator display as well as fresh template copies. */
export function normalizeShieldGenerator(system: System): System {
  if (system.kind !== 'generic' || system.name.trim().toLowerCase() !== 'shield generator') return system;
  return {...system, rules: '', shieldTrack: ['external', 'external']};
}


// ---------------------------------------------------------------------------
// Slot / inline-system reference
// ---------------------------------------------------------------------------

/**
 * A slot lists full {@link System} copies (preset templates). Preset JSON usually
 * omits `selectedIndex` (defaults to null); the web app may set it for preview.
 * `label` is editor-only metadata (shown in the web UI); exported flat ship JSON
 * omits slot objects.
 */
export const SlotSchema = z.object({
  kind: z.literal("slot"),
  /** Short name for this slot in the editor (e.g. "Weapon"). */
  label: z.string().default(""),
  options: z.array(SystemSchema).default([]),
  selectedIndex: z.number().int().min(0).nullable().default(null),
});
export type Slot = z.infer<typeof SlotSchema>;

function normalizeSlot(s: Slot): Slot {
  const n = s.options.length;
  let idx = s.selectedIndex;
  if (n === 0) idx = null;
  else if (idx != null && (idx < 0 || idx >= n)) idx = null;
  return { ...s, selectedIndex: idx };
}

/** Either an inline system or a slot holding duplicated system options. */
export const SystemRefSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("system"), system: SystemSchema }),
  SlotSchema,
]);
export type SystemRef = z.infer<typeof SystemRefSchema>;

/**
 * Dashed-box text on the ship SVG when {@link resolveRef} returns null (e.g. no
 * option picked for a slot). Uses the slot’s `label` when set.
 */
export function placeholderTextForUnresolvedRef(ref: SystemRef): string {
  if (ref.kind === "slot") {
    const t = ref.label.trim();
    if (t) {
      const u = t.toUpperCase();
      return u.length > 22 ? `${u.slice(0, 20)}…` : u;
    }
    return "SLOT";
  }
  return "EMPTY";
}

// ---------------------------------------------------------------------------
// Ship
// ---------------------------------------------------------------------------

export const ShipSchema = z.object({
  /** Class value only. Fitting bonuses are derived, never saved in this number. */
  cargoCapacity: z.number().int().nonnegative().optional(),
  /** The ship's in-game name, shown at the top of the sheet. Templates ship
   *  this as e.g. "Unnamed Ship" so users rename their instance. */
  name: z.string().default("Unnamed Ship"),
  /** Short text shown below the name on the sheet (e.g. ship class). */
  description: z.string().default(""),
  /** Human-readable template name shown in the preset dropdown; optional. */
  label: z.string().default(""),
  /** Editor preset id — saved with exports so imports can reload slot layout. */
  presetId: z.string().optional(),
  shields: ShieldsSchema,
  reactor: ReactorSchema,
  quarters: QuartersSchema,
  sections: z.object({
    left: z.array(SystemRefSchema).default([]),
    core: z.array(SystemRefSchema).default([]),
    right: z.array(SystemRefSchema).default([]),
  }),
});
export type Ship = z.infer<typeof ShipSchema>;

/** Only systems actually printed on the console contribute to its total. */
export function cargoLabel(ship: Ship, fitted: (ref: SystemRef, index: number, column: SystemRef[]) => System | null | undefined = resolveRef): string {
  if (ship.cargoCapacity == null) return "CARGO (?)";
  let total = ship.cargoCapacity;
  for (const column of Object.values(ship.sections)) {
    column.forEach((ref, i) => {
      const system = ref.kind === "system" ? ref.system : fitted(ref, i, column);
      total += system?.cargoBonus ?? 0;
    });
  }
  return 'CARGO (' + total + ')';
}

export function cloneSystem(system: System): System {
  return SystemSchema.parse(JSON.parse(JSON.stringify(system)));
}

function normalizeShipRefs(ship: Ship): Ship {
  const norm = (r: SystemRef): SystemRef =>
    r.kind === "slot" ? normalizeSlot({...r, options:r.options.map(normalizeShieldGenerator)}) : {...r, system:normalizeShieldGenerator(r.system)};
  return {
    ...ship,
    sections: {
      left: ship.sections.left.map(norm),
      core: ship.sections.core.map(norm),
      right: ship.sections.right.map(norm),
    },
  };
}

/** Values of {@link System.kind} — distinct from {@link SystemRef.kind}. */
const BARE_SYSTEM_KINDS = new Set<string>([
  "generic",
  "engine",
]);

function isSystemRefDiscriminator(kind: unknown): boolean {
  return kind === "system" || kind === "slot";
}

/**
 * {@link exportShipDocument} flattens each {@link SystemRef} to a bare
 * {@link System} (`kind: "generic"` …). Parsed ships in the editor must be
 * `{ kind: "system", system }` or `{ kind: "slot", … }`; wrap legacy flat blobs.
 */
function coerceSystemRefFromImport(val: unknown): unknown {
  if (val == null || typeof val !== "object" || Array.isArray(val)) return val;
  const o = val as Record<string, unknown>;
  if (isSystemRefDiscriminator(o.kind)) return val;
  if (typeof o.kind === "string" && BARE_SYSTEM_KINDS.has(o.kind)) {
    return { kind: "system", system: val };
  }
  return val;
}

function coerceImportedShipShape(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  // Upgrade legacy inline/slot features. Empty selections use the first option.
  for (const key of ["shields", "reactor", "quarters"] as const) {
    let value: any = out[key] ?? (key === "quarters" ? out.mess : undefined);
    if (value?.kind === "system") value = value.system;
    if (value?.kind === "slot") value = value.options?.[value.selectedIndex ?? 0] ?? value.options?.[0];
    if (value && typeof value === "object") {
      value = { ...value };
      if (key === "quarters") value.name = "Quarters";
    }
    out[key] = value;
  }
  delete out.mess;
  const sections = out.sections;
  if (sections != null && typeof sections === "object" && !Array.isArray(sections)) {
    const sec = sections as Record<string, unknown>;
    const nextSec: Record<string, unknown> = { ...sec };
    for (const side of ["left", "core", "right"] as const) {
      const arr = nextSec[side];
      if (Array.isArray(arr)) {
        nextSec[side] = arr.map((item) => coerceSystemRefFromImport(item));
      }
    }
    out.sections = nextSec;
  }
  return out;
}

/** Entries mapping preset ids to canonical nested ship JSON (slots + options). */
export interface PresetCatalogEntry {
  id: string;
  raw: unknown;
}

function resolveTemplateShipFromCatalog(
  label: string,
  presetId: string,
  catalog: PresetCatalogEntry[],
): Ship | null {
  let entry: PresetCatalogEntry | undefined;
  if (presetId) {
    entry = catalog.find((e) => e.id === presetId);
  }
  if (!entry && label) {
    entry = catalog.find((e) => {
      const raw = e.raw as Record<string, unknown>;
      const presetLabel =
        typeof raw.label === "string" && raw.label.trim()
          ? raw.label.trim()
          : "";
      return presetLabel === label || e.id === label;
    });
  }
  if (!entry) return null;
  return parseShipDocumentBare(entry.raw);
}

/** Inner parse without catalog merge (preset files & recursion guard). */
function parseShipDocumentBare(raw: unknown): Ship {
  const base =
    raw == null || typeof raw !== "object" || Array.isArray(raw)
      ? {}
      : (raw as Record<string, unknown>);
  const coerced = coerceImportedShipShape(base);
  return normalizeShipRefs(ShipSchema.parse(coerced));
}

function matchTrimmed(a: string, b: string): boolean {
  return a.trim() === b.trim();
}

function resolvedImportedSystem(importedRef: SystemRef): System | null {
  if (importedRef.kind === "system") return importedRef.system;
  return resolveRef(importedRef);
}

function mergeSystemRefs(templateRef: SystemRef, importedRef: SystemRef | undefined): SystemRef {
  if (!importedRef) {
    if (templateRef.kind === "slot") {
      return normalizeSlot({ ...templateRef, selectedIndex: null });
    }
    return templateRef;
  }

  const flat = resolvedImportedSystem(importedRef);

  if (templateRef.kind === "slot") {
    if (!flat) {
      return normalizeSlot({ ...templateRef, selectedIndex: null });
    }
    const idx = templateRef.options.findIndex((opt) =>
      matchTrimmed(opt.name, flat.name),
    );
    const selectedIndex = idx >= 0 ? idx : null;
    return normalizeSlot({ ...templateRef, selectedIndex });
  }

  if (!flat) {
    return templateRef;
  }
  return { kind: "system", system: cloneSystem(flat) };
}

function mergeSectionRefs(
  templateRefs: SystemRef[],
  importedRefs: SystemRef[],
): SystemRef[] {
  return templateRefs.map((tRef, i) =>
    mergeSystemRefs(tRef, importedRefs[i]),
  );
}

/**
 * Apply exported hull fields + flattened refs onto the preset skeleton so slots
 * and dropdown selections match what was saved.
 */
function mergeFlatImportedOntoTemplate(templateShip: Ship, imported: Ship): Ship {
  return {
    ...templateShip,
    presetId: imported.presetId ?? templateShip.presetId,
    name: imported.name,
    description: imported.description,
    label: imported.label,
    sections: {
      left: mergeSectionRefs(templateShip.sections.left, imported.sections.left),
      core: mergeSectionRefs(templateShip.sections.core, imported.sections.core),
      right: mergeSectionRefs(templateShip.sections.right, imported.sections.right),
    },
  };
}

/**
 * Parse and validate ship JSON. Unknown top-level keys (e.g. old tooling
 * fields) are stripped by Zod. Coerces out-of-range slot `selectedIndex` to
 * `null`. Accepts flattened exports ({@link exportShipDocument}) where each ref
 * is a bare {@link System}.
 *
 * When {@link catalog} is provided and `presetId` / `label` identifies a preset,
 * flattened imports are merged onto that preset's slot layout; each slot picks
 * the option whose {@link System.name} matches the exported system name.
 */
export function parseShipDocument(
  raw: unknown,
  catalog?: PresetCatalogEntry[],
): Ship {
  const base =
    raw == null || typeof raw !== "object" || Array.isArray(raw)
      ? {}
      : (raw as Record<string, unknown>);

  const presetIdHint =
    typeof base.presetId === "string" ? base.presetId.trim() : "";
  const labelHint =
    typeof base.label === "string" ? base.label.trim() : "";

  let templateShip: Ship | null = null;
  if (catalog?.length && (presetIdHint || labelHint)) {
    templateShip = resolveTemplateShipFromCatalog(
      labelHint,
      presetIdHint,
      catalog,
    );
  }

  const coerced = coerceImportedShipShape(base);
  const importedParsed = ShipSchema.parse(coerced);

  if (!templateShip) {
    return normalizeShipRefs(importedParsed);
  }

  const merged = mergeFlatImportedOntoTemplate(templateShip, importedParsed);
  return normalizeShipRefs(merged);
}

// ---------------------------------------------------------------------------
// Library (editor: clone premade systems into a slot)
// ---------------------------------------------------------------------------

/** Runtime-validated library shape: `{ [id]: System }`. */
export const SystemLibrarySchema = z.record(z.string(), SystemSchema);
export type SystemLibrary = z.infer<typeof SystemLibrarySchema>;

/**
 * Merges multiple library objects (e.g. several JSON files). Throws if the same
 * id appears in more than one part.
 */
export function mergeSystemLibraries(...parts: SystemLibrary[]): SystemLibrary {
  const out: Record<string, System> = {};
  for (const p of parts) {
    for (const id of Object.keys(p)) {
      if (id in out) {
        throw new Error(
          `Duplicate system id "${id}" when merging system libraries.`
        );
      }
      out[id] = p[id]!;
    }
  }
  return out as SystemLibrary;
}

/**
 * Resolve a SystemRef into a concrete System. Slots use `options[selectedIndex]`.
 * Returns null when nothing is selected (caller draws a placeholder).
 */
export function resolveRef(ref: SystemRef): System | null {
  if (ref.kind === "system") return ref.system;
  const idx = ref.selectedIndex;
  if (idx == null || idx < 0 || idx >= ref.options.length) return null;
  return ref.options[idx] ?? null;
}

const EMPTY_SLOT_PLACEHOLDER = SystemSchema.parse({
  kind: "generic",
  name: "(empty slot)",
  rules: "",
  areas: [],
  weapon: false,
  main: false,
  hull: false,
  electronics: false,
  life_support: false,
});

/** Inline refs to {@link System}; empty slots become a placeholder row. */
export function flattenSystemRefForExport(ref: SystemRef): System {
  if (ref.kind === "system") {
    return cloneSystem(ref.system);
  }
  const resolved = resolveRef(ref);
  if (resolved) return cloneSystem(resolved);
  return cloneSystem(EMPTY_SLOT_PLACEHOLDER);
}

/** Flattened ship JSON (no slot objects). Includes optional {@link Ship.presetId}. */
export function exportShipDocument(ship: Ship): Record<string, unknown> {
  const doc: Record<string, unknown> = {
    name: ship.name,
    description: ship.description,
    label: ship.label,
    cargoCapacity: ship.cargoCapacity,
    shields: { ...ship.shields },
    reactor: { ...ship.reactor },
    quarters: { ...ship.quarters },
    sections: {
      left: ship.sections.left.map((r) => flattenSystemRefForExport(r)),
      core: ship.sections.core.map((r) => flattenSystemRefForExport(r)),
      right: ship.sections.right.map((r) => flattenSystemRefForExport(r)),
    },
  };
  if (ship.presetId != null && ship.presetId !== "") {
    doc.presetId = ship.presetId;
  }
  return doc;
}

/** Fleet JSON uses this `format` value so imports can distinguish multi-ship files. */
export const FLEET_DOCUMENT_FORMAT = "overdrive-sheets-fleet" as const;

/**
 * Export one or more ships for download.
 * Single ship stays the legacy flat document for compatibility with older tooling.
 * Multiple ships wrap flattened ships in `{ format, version, ships }`.
 */
export function exportShipsDocument(ships: Ship[]): Record<string, unknown> {
  if (ships.length === 1) {
    return exportShipDocument(ships[0]!);
  }
  return {
    format: FLEET_DOCUMENT_FORMAT,
    version: 1,
    ships: ships.map((s) => exportShipDocument(s)),
  };
}

/**
 * Fleet editor export: always `{ format, version, ships: [...] }`, even for one ship.
 */
export function exportFleetDocument(ships: Ship[]): Record<string, unknown> {
  if (ships.length === 0) {
    throw new Error("Cannot export an empty fleet.");
  }
  return {
    format: FLEET_DOCUMENT_FORMAT,
    version: 1,
    ships: ships.map((s) => exportShipDocument(s)),
  };
}

/**
 * Parse uploaded JSON into one or more ships.
 * Accepts legacy flat ship JSON or `{ ships: [ … ] }` fleet documents.
 */
export function parseShipsFromImport(
  raw: unknown,
  catalog?: PresetCatalogEntry[],
): Ship[] {
  if (raw != null && typeof raw === "object" && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.ships)) {
      const arr = o.ships as unknown[];
      if (arr.length === 0) {
        throw new Error('Fleet document has an empty "ships" array.');
      }
      return arr.map((s) => parseShipDocument(s, catalog));
    }
  }
  return [parseShipDocument(raw, catalog)];
}
