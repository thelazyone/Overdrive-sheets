import { SheetShellFrame, ShellSeparator } from './SheetShellFrame';
import { StyledSheetSVG } from './core/render/StyledSheetSVG';
import { styledModularPages, type SheetColorMode } from './core/render/styledSheet';
import { styledSheetJpeg } from './core/render/styledSheetExport';
import { statsPending } from "./presets/charterTemplates";
/**
 * Two-pane editor shell.
 *
 * Left pane:
 *   - Ship `name` (always editable — templates are meant to be renamed).
 *   - Customize toggle.
 *   - In customize mode: `description` and `label` also editable.
 *   - Section list (CORE + LEFT / CENTER / RIGHT columns). Each slot
 *     row carries an inline `<select>` to pick which duplicated option is
 *     installed.
 *   - Inspector panel below the list — visible only in customize mode:
 *       - Slot row   → list of system options (add / remove / duplicate / edit).
 *       - Inline row → full system fields editor (name, rules, areas, etc.).
 *
 * Right pane: live <ShipSVG /> preview.
 *
 * Each tab remembers the last Template choice (`presetId`). Session state is
 * written to localStorage (debounced) so names, descriptions, labels, slot
 * picks, inspector selection, and customize mode survive a full page reload.
 *
 * Important Solid gotcha: do NOT name any prop `ref` on a component - Solid
 * treats `ref={}` as its DOM-ref-forwarding special attribute. Every
 * system-reference prop below is named `sysRef`.
 */

import {
  For,
  Show,
  batch,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  onCleanup,
  type JSX,
} from "solid-js";
import {
  cloneSystem,
  exportFleetDocument,
  exportShipDocument,
  parseShipDocument,
  parseShipsFromImport,
  resolveRef,
  SystemSchema,
  type Area,
  type PresetCatalogEntry,
  type Ship,
  type System,
  type SystemRef,
} from "./core/schema";
import { baseLibrary } from "./core/library/loadBaseLibrary";
import { ShipLibraryProvider, useShipLibrary } from "./core/shipLibraryContext";
import { ShipSVG, type SheetMode } from "./core/render/ShipSVG";
import {
  buildPrintSheetJpegs,
  sheetCountForShip,
} from "./core/render/printJobs";
import { ModularTilesSVG } from "./core/render/ModularTilesSVG";
import { modularPagesFor } from "./core/render/modularTiles";
import {
  columnsOverSlotCap,
  modularOversizedSystems,
  overflowingColumns,
} from "./core/render/modularMetrics";
import { MODULAR_MAX_SLOTS_PER_COLUMN } from "./core/render/sheetLayout";
import {
  buildFleetPdfFromJpegs,
  fleetPdfPageGeometry,
  sheetRasterWidthPxForFormat,
  type FleetPdfPageFormat,
} from "./core/render/exportFleetPdf";
import { imageArchive } from "./core/imageArchive";
import { rasterizeShipSheetToJpegBlob } from "./core/render/exportSheetImage";
import { waitForFonts } from "./core/render/measure";
import { applyClassCargo, DEFAULT_PRESET_ID, PRESETS, refreshDamageProfiles } from "./presets";

const PRESET_CATALOG: PresetCatalogEntry[] = PRESETS.map((p) => ({
  id: p.id,
  raw: p.data,
}));

interface ShipTabState {
  id: string;
  presetId: string;
  ship: Ship;
  selected: string | null;
  customize: boolean;
}

type ShipUpdater = (fn: (s: Ship) => Ship) => void;

/** Top-level `{ ships: [...] }` fleet file — use fleet load, not single-ship load. */
function looksLikeFleetDocument(raw: unknown): boolean {
  return (
    raw != null &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    Array.isArray((raw as Record<string, unknown>).ships)
  );
}

function newTabFromPreset(presetId: string): ShipTabState {
  const entry = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const ship = parseShipDocument(entry.data);
  return {
    id: crypto.randomUUID(),
    presetId: entry.id,
    ship: { ...ship, presetId: entry.id },
    selected: null,
    customize: false,
  };
}

/** Keep the ship title (`name`) when swapping templates; class line (`description`) and template label come from the new preset. */
function mergeShipIdentityOntoPreset(
  prev: Ship | undefined,
  presetShip: Ship,
  presetKey: string,
): Ship {
  const merged = prev
    ? {
        ...presetShip,
        name: prev.name,
      }
    : presetShip;
  return { ...merged, presetId: presetKey };
}

/** Ensures exported JSON carries tab preset id when the ship blob lacks it. */
function shipWithPresetFromTab(tab: ShipTabState): Ship {
  return {
    ...tab.ship,
    presetId: tab.ship.presetId ?? tab.presetId,
  };
}

const EDITOR_STORAGE_KEY = "overdrive-sheets-editor-v1";
const EDITOR_STORAGE_VERSION = 2;

interface PersistedEditorPayload {
  version: number;
  tabs: ShipTabState[];
  activeTabId: string;
}

function canUseLocalStorage(): boolean {
  return typeof localStorage !== "undefined";
}

function loadPersistedEditorState(): PersistedEditorPayload | null {
  if (!canUseLocalStorage()) return null;
  try {
    const raw = localStorage.getItem(EDITOR_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PersistedEditorPayload>;
    if ((data.version !== 1 && data.version !== EDITOR_STORAGE_VERSION) || !Array.isArray(data.tabs)) return null;

    const tabs: ShipTabState[] = [];
    for (const tab of data.tabs) {
      if (!tab || typeof tab !== "object") continue;
      const t = tab as Partial<ShipTabState>;
      if (t.ship == null || typeof t.presetId !== "string") continue;
      const ship = parseShipDocument(t.ship);
      applyClassCargo(ship, t.presetId);
      if (data.version === 1) refreshDamageProfiles(ship, t.presetId);
      tabs.push({
        id:
          typeof t.id === "string" && t.id.length > 0 ? t.id : crypto.randomUUID(),
        presetId: t.presetId.trim() !== "" ? t.presetId : DEFAULT_PRESET_ID,
        ship,
        selected:
          typeof t.selected === "string"
            ? t.selected
            : t.selected === null
              ? null
              : null,
        customize: !!t.customize,
      });
    }
    if (tabs.length === 0) return null;

    const activeTabId =
      typeof data.activeTabId === "string" &&
      tabs.some((x) => x.id === data.activeTabId)
        ? data.activeTabId
        : tabs[0]!.id;

    return { version: EDITOR_STORAGE_VERSION, tabs, activeTabId };
  } catch {
    return null;
  }
}

function persistEditorState(tabs: ShipTabState[], activeTabId: string): void {
  if (!canUseLocalStorage()) return;
  try {
    const payload: PersistedEditorPayload = {
      version: EDITOR_STORAGE_VERSION,
      tabs,
      activeTabId,
    };
    localStorage.setItem(EDITOR_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}

export function App(): JSX.Element {
  const [fontsReady] = createResource(async () => {
    await waitForFonts();
    return true;
  });

  const persisted = loadPersistedEditorState();
  const initialTabs =
    persisted?.tabs ?? [newTabFromPreset(DEFAULT_PRESET_ID)];
  const initialActive =
    persisted?.activeTabId &&
    initialTabs.some((x) => x.id === persisted.activeTabId)
      ? persisted.activeTabId
      : initialTabs[0]!.id;

  const [tabs, setTabs] = createSignal<ShipTabState[]>(initialTabs);
  const [activeTabId, setActiveTabId] = createSignal(initialActive);
  const [error, setError] = createSignal<string | null>(null);

  const [fleetPrintOpen, setFleetPrintOpen] = createSignal(false);
  const [fleetPrintBusy, setFleetPrintBusy] = createSignal(false);
  /** Tab id → include in PDF (all true when dialog opens). */
  const [fleetPrintInclude, setFleetPrintInclude] = createSignal<
    Record<string, boolean>
  >({});
  const [fleetPrintFormat, setFleetPrintFormat] =
    createSignal<FleetPdfPageFormat>("a4");
  const [fleetPrintMode, setFleetPrintMode] = createSignal<SheetMode>("custom");
  /** Right-pane preview: finished sheet, or the modular console + cut-outs. */
  const [previewMode, setPreviewMode] = createSignal<SheetMode>("custom");
  const matchModularHeight = () => true;
  let savedSheetStyle: { enabled?: boolean; color?: SheetColorMode; bleed?: boolean } = {};
  try { savedSheetStyle = JSON.parse(localStorage.getItem('overdrive-sheet-style-v1') || '{}') || {}; } catch { /* Use defaults for invalid storage. */ }
  const styledSheets = () => true;
  const [sheetWarnings, setSheetWarnings] = createSignal<Record<string, string[]>>({});
  const reportSheetWarnings = (key: string, notes: string[]) => setSheetWarnings(previous => ({...previous, [key]: notes}));
  const visibleSheetWarnings = () => [...new Set([...(sheetWarnings().console || []), ...(previewMode() === 'modular' ? modularPreviewPages().flatMap((_, i) => sheetWarnings()[`page-${i}`] || []) : [])])];
  const [sheetBleed, setSheetBleed] = createSignal(savedSheetStyle.bleed === true);
  const [sheetColor, setSheetColor] = createSignal<SheetColorMode>(['color','print','low-color'].includes(savedSheetStyle.color || '') ? savedSheetStyle.color! : 'color');
  createEffect(() => { try { localStorage.setItem('overdrive-sheet-style-v1', JSON.stringify({enabled: styledSheets(), color: sheetColor(), bleed: sheetBleed()})); } catch { /* In-memory controls still work. */ } });
  const [fleetPrintProgress, setFleetPrintProgress] = createSignal<
    { done: number; total: number } | null
  >(null);

  createEffect(() => {
    if (!fleetPrintOpen()) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !fleetPrintBusy()) {
        setFleetPrintOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    onCleanup(() => document.removeEventListener("keydown", onKey));
  });

  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(() => {
    const t = tabs();
    const id = activeTabId();
    if (persistTimer !== undefined) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = undefined;
      persistEditorState(t, id);
    }, 300);
  });

  const activeTab = createMemo(() => tabs().find((t) => t.id === activeTabId()));

  const patchActiveTab = (patch: Partial<ShipTabState>) => {
    const id = activeTabId();
    setTabs((ts) =>
      ts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    );
  };

  const setShip = (fn: (s: Ship) => Ship) => {
    const id = activeTabId();
    setTabs((ts) =>
      ts.map((t) => (t.id === id ? { ...t, ship: fn(t.ship) } : t)),
    );
  };

  const applyPresetToActive = (presetKey: string) => {
    try {
      const entry = PRESETS.find((p) => p.id === presetKey) ?? PRESETS[0];
      const prevShip = activeTab()?.ship;
      const presetShip = parseShipDocument(entry.data);
      patchActiveTab({
        presetId: presetKey,
        ship: mergeShipIdentityOntoPreset(prevShip, presetShip, presetKey),
        selected: null,
      });
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    }
  };

  const onReloadPreset = () => {
    const t = activeTab();
    if (!t) return;
    applyPresetToActive(t.presetId);
  };

  const addShipTab = () => {
    const t = newTabFromPreset(DEFAULT_PRESET_ID);
    batch(() => {
      setTabs((ts) => [...ts, t]);
      setActiveTabId(t.id);
      setError(null);
    });
  };

  const closeShipTab = (tabId: string) => {
    const ts = tabs();
    if (ts.length <= 1) return;
    const idx = ts.findIndex((t) => t.id === tabId);
    const nextTabs = ts.filter((t) => t.id !== tabId);
    batch(() => {
      setTabs(nextTabs);
      if (activeTabId() === tabId) {
        const adj = ts[idx - 1] ?? ts[idx + 1];
        if (adj) setActiveTabId(adj.id);
      }
      setError(null);
    });
  };

  const onUploadShipJSON = (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(reader.result as string);
        if (looksLikeFleetDocument(raw)) {
          throw new Error(
            'This file is a fleet (it has a top-level "ships" array). Use “Load fleet” next to +.',
          );
        }
        const ship = parseShipDocument(raw, PRESET_CATALOG);
        patchActiveTab({
          ship,
          presetId: ship.presetId ?? DEFAULT_PRESET_ID,
          selected: null,
        });
        setError(null);
      } catch (e: any) {
        setError(e?.message ?? String(e));
      }
    };
    reader.readAsText(file);
    input.value = "";
  };

  const onDownloadShipJSON = () => {
    const t = activeTab();
    if (!t) return;
    const flat = exportShipDocument(shipWithPresetFromTab(t));
    const blob = new Blob([JSON.stringify(flat, null, 2)], {
      type: "application/json",
    });
    triggerDownload(blob, slugify(t.ship.name) + ".json");
  };

  const onFleetUpload = (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(reader.result as string);
        const ships = parseShipsFromImport(raw, PRESET_CATALOG);
        const next: ShipTabState[] = ships.map((ship) => ({
          id: crypto.randomUUID(),
          presetId: ship.presetId ?? DEFAULT_PRESET_ID,
          ship,
          selected: null,
          customize: false,
        }));
        batch(() => {
          setTabs(next);
          setActiveTabId(next[0]!.id);
          setError(null);
        });
      } catch (e: any) {
        setError(e?.message ?? String(e));
      }
    };
    reader.readAsText(file);
    input.value = "";
  };

  const fleetDownloadFilename = (): string => {
    const ships = tabs().map((t) => t.ship);
    const first = slugify(ships[0]?.name || "fleet");
    return `fleet_${first}_${ships.length}_ships.json`;
  };

  const onFleetDownload = () => {
    const ships = tabs().map(shipWithPresetFromTab);
    const doc = exportFleetDocument(ships);
    const blob = new Blob([JSON.stringify(doc, null, 2)], {
      type: "application/json",
    });
    triggerDownload(blob, fleetDownloadFilename());
  };

  const [imageDownloadBusy, setImageDownloadBusy] = createSignal(false);
  const onDownloadImage = async () => {
    const t = activeTab();
    if (!t) return;
    const wrap = document.querySelector(".ship-preview-wrapper") as HTMLElement | null;
    if (!wrap?.querySelector("svg") || imageDownloadBusy()) return;
    const mode = previewMode();
    const name = slugify(t.ship.name);
    setImageDownloadBusy(true);
    try {
      if (mode === "modular") {
        const pages = await buildPrintSheetJpegs([t.ship], mode, {
          matchModularHeight: matchModularHeight(), styled: styledSheets(), color: sheetColor(), bleed: sheetBleed(), jpegQuality: 0.94,
        });
        const archive = await imageArchive(pages.map((blob, index) => ({
          name: index === 0 ? `${name}_card.jpg` : `${name}_modules_${index}.jpg`, blob,
        })));
        triggerDownload(archive, `${name}_modular.zip`);
      } else {
        const blob = styledSheets() ? await styledSheetJpeg(t.ship, mode, sheetColor(), { bleed: sheetBleed() }) : await rasterizeShipSheetToJpegBlob();
        triggerDownload(blob, name + ".jpg");
      }
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setImageDownloadBusy(false);
    }
  };

  const [fleetCropPage, setFleetCropPage] = createSignal(false);
  const [fleetPagePercent, setFleetPagePercent] = createSignal(91);
  const fleetPageGeometry = () => {
    try { return fleetPdfPageGeometry(fleetPrintFormat(), {cropPage:fleetCropPage(), pageScalePercent:fleetPagePercent()}); }
    catch { return undefined; }
  };
  const openFleetPrintDialog = () => {
    const next: Record<string, boolean> = {};
    for (const t of tabs()) next[t.id] = true;
    setFleetPrintInclude(next);
    setFleetPrintFormat("a4");
    setFleetPrintMode("custom");
    setFleetPrintProgress(null);
    setFleetPrintOpen(true);
    setError(null);
  };

  const toggleFleetPrintInclude = (tabId: string) => {
    setFleetPrintInclude((m) => ({ ...m, [tabId]: !m[tabId] }));
  };

  /** Cut-out pages for the active ship, only computed while previewing them. */
  const modularPreviewPages = createMemo(() => {
    const t = activeTab();
    if (!t || previewMode() !== "modular" || !fontsReady()) return [];
    return styledSheets() ? styledModularPages(t.ship, undefined, sheetBleed()) : modularPagesFor(t.ship);
  });

  /** Warns when the fixed tile size no longer suits this ship's layout. */
  const modularPreviewNote = createMemo(() => {
    const t = activeTab();
    if (!t || previewMode() !== "modular" || !fontsReady()) return null;
    if (styledSheets()) return null;
    const notes: string[] = [];

    const oversized = modularOversizedSystems(t.ship);
    if (oversized.length > 0) {
      const worst = oversized.reduce((a, b) => (b.needed > a.needed ? b : a));
      notes.push(
        `${oversized.length} system${oversized.length > 1 ? "s are" : " is"} taller than the tile box (worst: “${worst.name}” needs ${worst.needed} vs ${worst.box}) — raise MODULAR_SECTION_TILE_HEIGHT.`,
      );
    }

    const overflowing = overflowingColumns(t.ship, matchModularHeight());
    if (overflowing.length > 0) {
      notes.push(
        overflowing
          .map(
            (f) =>
              `${f.column} column runs ${f.overflow} units past the space below it`,
          )
          .join("; ") + ".",
      );
    }

    const overCap = columnsOverSlotCap(t.ship);
    if (overCap.length > 0) {
      notes.push(
        `${overCap.join(" / ")} column${overCap.length > 1 ? "s have" : " has"} more than ${MODULAR_MAX_SLOTS_PER_COLUMN} slots.`,
      );
    }

    return notes.length > 0 ? notes.join(" ") : null;
  });

  /** Total A5 sheets the current selection + mode will produce. */
  const fleetPrintSheetCount = (): number => {
    const mode = fleetPrintMode();
    return tabs()
      .filter((t) => fleetPrintInclude()[t.id] !== false)
      .reduce((n, t) => n + sheetCountForShip(t.ship, mode, styledSheets()), 0);
  };

  const onGenerateFleetPdf = async () => {
    const sel = tabs().filter((t) => fleetPrintInclude()[t.id]);
    if (sel.length === 0) {
      setError("Select at least one ship for the PDF.");
      return;
    }
    setFleetPrintBusy(true);
    setFleetPrintProgress(null);
    setError(null);
    try {
      const format = fleetPrintFormat();
      const mode = fleetPrintMode();
      const blobs = await buildPrintSheetJpegs(
        sel.map((t) => t.ship),
        mode,
        {
          containerWidthPx: 1200,
          targetWidthPx: sheetRasterWidthPxForFormat(format),
          matchModularHeight: matchModularHeight(), styled: styledSheets(), color: sheetColor(),
          onProgress: (done, total) => setFleetPrintProgress({ done, total }),
        },
      );
      const pdf = await buildFleetPdfFromJpegs(blobs, format, 0, 1, {cropPage:fleetCropPage(), pageScalePercent:fleetPagePercent()});
      const suffix = mode === "modular" ? "_modular" : "";
      const filename =
        sel.length === 1
          ? `${slugify(sel[0]!.ship.name)}_sheet${suffix}.pdf`
          : `fleet_${slugify(sel[0]!.ship.name)}_${sel.length}_ships${suffix}.pdf`;

      const outcome = await saveBlobWithSaveAsDialog(pdf, filename);
      if (outcome === "saved" || outcome === "fallback") {
        setFleetPrintOpen(false);
      }
      if (outcome === "fallback") {
        setError(
          "PDF was saved to your default downloads folder. Use Chrome or Edge for a “Save as” dialog where you pick the folder and file name.",
        );
      }
    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setFleetPrintBusy(false);
      setFleetPrintProgress(null);
    }
  };

  const selection = (): { path: string; sysRef: SystemRef } | null => {
    const t = activeTab();
    const path = t?.selected ?? null;
    if (!t || !path) return null;
    const sysRef = getRefByPath(t.ship, path);
    return sysRef ? { path, sysRef } : null;
  };

  // Clicking a row only selects it for the inspector in customize mode. In
  // default mode, slots are picked directly via the inline dropdown in the
  // row and inline systems are not interactive.
  const onRowClick = (path: string, _sysRef: SystemRef) => {
    const t = activeTab();
    if (!t || !t.customize) return;
    const id = activeTabId();
    setTabs((ts) =>
      ts.map((tab) => {
        if (tab.id !== id) return tab;
        const next = tab.selected === path ? null : path;
        return { ...tab, selected: next };
      }),
    );
  };

  return (
    <ShipLibraryProvider value={() => baseLibrary}>
    <main class="small-screen-notice" aria-labelledby="small-screen-title">
      <div>
        <h1 id="small-screen-title">Please use a computer screen</h1>
        <p>Sorry, this version of Overdrive Sheets only works on computer-sized screens.
          This screen or window is too small to use the editor comfortably.</p>
        <p>Open it on a desktop or laptop, or make your browser window larger.</p>
      </div>
    </main>
    <div class="app">
      <div class="ship-tabs-bar">
        <div class="ship-tabs-scroll" role="tablist" aria-label="Ships">
          <For each={tabs()}>
            {(t) => (
              <div
                class="ship-tab"
                classList={{
                  active: t.id === activeTabId(),
                }}
                role="presentation"
              >
                <button
                  type="button"
                  class="ship-tab-main"
                  role="tab"
                  aria-selected={t.id === activeTabId()}
                  onClick={() => setActiveTabId(t.id)}
                  title={t.ship.name}
                >
                  <span class="ship-tab-label">{t.ship.name.trim() || "Untitled ship"}</span>
                </button>
                <Show when={tabs().length > 1}>
                  <button
                    type="button"
                    class="ship-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeShipTab(t.id);
                    }}
                    title="Close this ship"
                  >
                    X
                  </button>
                </Show>
              </div>
            )}
          </For>
        </div>
        <button
          type="button"
          class="ship-tab-add"
          onClick={addShipTab}
          title="New ship tab"
        >
          +
        </button>
        <span class="fleet-junction-anchor" aria-hidden="true"/>
        <div class="ship-tab-fleet-tools">
          <label class="btn ship-tab-fleet-btn">
            Load fleet
            <input
              type="file"
              accept="application/json,.json"
              style={{ display: "none" }}
              onChange={onFleetUpload}
            />
          </label>
          <button
            type="button"
            class="ship-tab-fleet-btn"
            onClick={onFleetDownload}
            title="Save all ships as one fleet JSON file"
          >
            Save fleet
          </button>
          <button
            type="button"
            class="ship-tab-fleet-btn"
            onClick={openFleetPrintDialog}
            disabled={!fontsReady()}
            title={
              !fontsReady()
                ? "Loading fonts…"
                : "Export selected ships as a multi-page PDF"
            }
          >
            Print fleet
          </button>
        </div>
      </div>

      <div class="app-main">
      <SheetShellFrame/>
      <div class="pane left-pane">
        <ShipHeaderEditor
          ship={activeTab()!.ship}
          customize={!!activeTab()?.customize}
          onChange={(patch) => setShip((s) => ({ ...s, ...patch }))}
        />
        <div class="toolbar">
          <div class="toolbar-row toolbar-template-row">
            <label for="preset-select" class="toolbar-label">Vessel class</label>
            <select
              id="preset-select"
              value={activeTab()?.presetId ?? DEFAULT_PRESET_ID}
              onChange={(e) => applyPresetToActive(e.currentTarget.value)}
              title="Load preset"
            >
              <For each={PRESETS}>{(p) => <option value={p.id}>{p.name}</option>}</For>
            </select>
            <button
              type="button"
              class="btn-icon"
              onClick={onReloadPreset}
              title="Reload template (discards customizations)"
            >
              Clear
            </button>
          </div>
          <div class="toolbar-row toolbar-ship-actions-row">
            <label class="btn">
              Load
              <input
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={onUploadShipJSON}
              />
            </label>
            <button type="button" onClick={onDownloadShipJSON}>
              Save
            </button>
            <button type="button" onClick={onDownloadImage} disabled={imageDownloadBusy() || !fontsReady()}>
              {imageDownloadBusy() ? "Preparing…" : "Download"}
            </button>
          </div>
        </div>

        <Show when={error()}>
          <div class="error-banner">{error()}</div>
        </Show>



        <div
          class="section-list"
          classList={{ "section-list-expanded": !activeTab()?.customize }}
        >
          <SectionList
            ship={activeTab()!.ship}
            modular={previewMode() === 'modular'}
            customize={!!activeTab()?.customize}
            selected={activeTab()?.selected ?? null}
            onSelect={onRowClick}
            onShip={(fn) => setShip(fn)}
          />
        </div>

        <Show when={activeTab()?.customize}>
          <div class="inspector">
            <Show
              when={selection()}
              fallback={
                <div class="inspector-empty">
                  Select any row to edit its details.
                </div>
              }
            >
              {(sel) => (
                <Inspector
                  path={sel().path}
                  sysRef={sel().sysRef}
                  customize={!!activeTab()?.customize}
                  onShip={(fn) => setShip(fn)}
                />
              )}
            </Show>
          </div>
        </Show>
        <div class="sidebar-mode-dock"><ShellSeparator/>          <div class="toolbar-row toolbar-modes-row">
            <div class="preview-switch-row"><label class="modular-switch"><input type="checkbox" role="switch" checked={previewMode() === 'modular'} onChange={e => setPreviewMode(e.currentTarget.checked ? 'modular' : 'custom')}/><span class="switch-track" aria-hidden="true"/><span>Modular</span></label><label class="modular-switch"><input type="checkbox" role="switch" checked={sheetBleed()} onChange={e => setSheetBleed(e.currentTarget.checked)}/><span class="switch-track" aria-hidden="true"/><span>Bleed</span></label></div>
            <div class="color-mode-switch" role="radiogroup" aria-label="Sheet color mode" style={{'--selected-position': sheetColor() === 'color' ? 0 : sheetColor() === 'low-color' ? 1 : 2}}>
              <span class="color-switch-thumb" aria-hidden="true"/>
              <For each={[{value:'color',label:'Color',name:'Full color'}, {value:'low-color',label:'Low Color',name:'Low Color'}, {value:'print',label:'Print',name:'Printer friendly'}] as const}>{option =>
                <label classList={{selected: sheetColor() === option.value}}>
                  <input type="radio" name="sheet-color-mode" aria-label={option.name} value={option.value} checked={sheetColor() === option.value} onChange={() => setSheetColor(option.value)}/>
                  <span>{option.label}</span>
                </label>
              }</For>
            </div>
          </div>
</div>
      </div>

      <div
        class="pane right-pane"
        classList={{ "right-pane-modular": previewMode() === "modular" }}
      >
        <div class="preview-scroll" classList={{"preview-scroll-modular": previewMode() === "modular"}}>
        {/* Keep this the FIRST .ship-preview-wrapper — "Download Image"
            rasterizes whatever that selector finds. */}
        <div class="ship-preview-wrapper">
          <Show when={fontsReady()}>
            <Show when={styledSheets()} fallback={            <ShipSVG
              ship={activeTab()!.ship}
              responsive
              mode={previewMode()}
              matchModularHeight={matchModularHeight()}
            />}>
              <StyledSheetSVG ship={activeTab()!.ship} mode={previewMode()} color={sheetColor()} bleed={sheetBleed()} onWarnings={notes => reportSheetWarnings('console', notes)}/>
            </Show>
          </Show>
        </div>
        <Show when={fontsReady() && previewMode() === "modular"}>
          <For each={modularPreviewPages()}>
            {(page, i) => (
              <div class="modular-tiles-preview">
                <Show when={styledSheets()} fallback={                <ModularTilesSVG
                  page={page}
                  shipName={activeTab()!.ship.name}
                  pageIndex={i()}
                  pageCount={modularPreviewPages().length}
                  responsive
                />}>
                  <StyledSheetSVG ship={activeTab()!.ship} mode="modular" color={sheetColor()} bleed={sheetBleed()} page={page} onWarnings={notes => reportSheetWarnings(`page-${i()}`, notes)}/>
                </Show>
              </div>
            )}
          </For>
          <Show when={modularPreviewNote()}>
            <p class="modular-preview-note">{modularPreviewNote()}</p>
          </Show>
        </Show>
        </div>
        <Show when={visibleSheetWarnings().length}><aside class="sheet-layout-status" aria-label="Layout notes" role="status"><span>Layout notes</span><For each={visibleSheetWarnings()}>{note => <p>{note}</p>}</For></aside></Show>
      </div>
      </div>

      <Show when={fleetPrintOpen()}>
        <div
          class="modal-backdrop"
          role="presentation"
          onClick={() => {
            if (!fleetPrintBusy()) setFleetPrintOpen(false);
          }}
        >
          <div
            class="fleet-print-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fleet-print-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="fleet-print-title" class="fleet-print-title">
              Print fleet
            </h2>
            <div class="fleet-print-body">
              <div class="fleet-print-list-wrap">
                <ul class="fleet-print-list" role="listbox" aria-multiselectable>
                  <For each={tabs()}>
                    {(t) => (
                      <li class="fleet-print-row">
                        <label class="fleet-print-check-label">
                          <input
                            type="checkbox"
                            checked={fleetPrintInclude()[t.id] !== false}
                            disabled={fleetPrintBusy()}
                            onChange={() => toggleFleetPrintInclude(t.id)}
                          />
                          <span>{t.ship.name.trim() || "Untitled ship"}</span>
                        </label>
                      </li>
                    )}
                  </For>
                </ul>
              </div>
              <div class="fleet-print-side">
                <label class="fleet-print-format-label">
                  <span>Print mode</span>
                  <select
                    value={fleetPrintMode()}
                    disabled={fleetPrintBusy()}
                    onChange={(e) =>
                      setFleetPrintMode(e.currentTarget.value as SheetMode)
                    }
                  >
                    <option value="custom">Custom loadout (one sheet per ship)</option>
                    <option value="modular">Modular class (blank console + tiles)</option>
                  </select>
                </label>
                <p class="fleet-print-mode-hint">
                  {fleetPrintMode() === "modular"
                    ? "Slots print as uniform blank spaces; every slot option prints as a cut-out tile sized to fit any of them. Fixed systems stay printed on the console."
                    : "Each ship prints as one finished sheet with its current loadout."}
                </p>
                <label class="fleet-print-format-label">
                  <span>Page format</span>
                  <select
                    value={fleetPrintFormat()}
                    disabled={fleetPrintBusy()}
                    onChange={(e) =>
                      setFleetPrintFormat(e.currentTarget.value as FleetPdfPageFormat)
                    }
                  >
                    <option value="a4">A4 portrait · one rotated console per page</option>
                    <option value="letter">US Letter portrait · one rotated console per page</option>
                  </select>
                </label>
                <label class="fleet-print-check-label">
                  <input type="checkbox" checked={fleetCropPage()} disabled={fleetPrintBusy()} onChange={e => setFleetCropPage(e.currentTarget.checked)}/>
                  Crop outer margins (printer compensation)
                </label>
                <Show when={fleetCropPage()}>
                  <label class="fleet-print-format-label"><span>PDF page size (% of paper)</span>
                    <input type="number" min="76" max="100" step="0.1" value={fleetPagePercent()} disabled={fleetPrintBusy()} onInput={e => setFleetPagePercent(e.currentTarget.valueAsNumber)}/>
                  </label>
                  <p class="fleet-print-mode-hint">Only the blank page border is cropped; the console stays A5. Use this when your printer automatically fits the PDF. 91% is a starting point for the previous printer’s roughly 9% shrinkage; adjust after measuring a print.</p>
                </Show>
                <p class="fleet-print-mode-hint">{fleetPageGeometry() ? `PDF page: ${fleetPageGeometry()!.width.toFixed(1)} × ${fleetPageGeometry()!.height.toFixed(1)} mm. One A5 console or tile sheet rotated 90° per page; artwork is not scaled.` : 'The page size must fit the unchanged A5 console.'}</p>
                <div class="fleet-print-sheet-count">
                  {fleetPrintSheetCount()} sheet
                  {fleetPrintSheetCount() === 1 ? "" : "s"} to print
                </div>
                <div class="fleet-print-buttons">
                  <button
                    type="button"
                    class="fleet-print-primary"
                    disabled={fleetPrintBusy() || !fleetPageGeometry()}
                    onClick={onGenerateFleetPdf}
                  >
                    {fleetPrintBusy()
                      ? fleetPrintProgress()
                        ? `Rendering ${fleetPrintProgress()!.done}/${fleetPrintProgress()!.total}…`
                        : "Generating…"
                      : "Generate PDF"}
                  </button>
                  <button
                    type="button"
                    disabled={fleetPrintBusy()}
                    onClick={() => setFleetPrintOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Show>
    </div>
    </ShipLibraryProvider>
  );
}

// ---------------------------------------------------------------------------
// Ship-level editor (name always, rest only in customize mode)
// ---------------------------------------------------------------------------

function ShipHeaderEditor(props: {
  ship: Ship;
  customize: boolean;
  onChange: (patch: Partial<Ship>) => void;
}) {
  const [nameFocused, setNameFocused] = createSignal(false);
  const [nameAtEnd, setNameAtEnd] = createSignal(true);
  const [nameScroll, setNameScroll] = createSignal(0);
  const trackNameCaret = (input: HTMLInputElement) => {
    setNameAtEnd(input.selectionStart === input.value.length && input.selectionEnd === input.value.length);
    setNameScroll(input.scrollLeft);
  };
  return (
    <div class="ship-header">
      <label class="field">
        <span class="field-label">Vessel name</span>
        <span class="vessel-name-entry" classList={{'underscore-caret': !nameFocused() || nameAtEnd()}}>
          <input
            type="text"
            value={props.ship.name}
            onFocus={e => { setNameFocused(true); trackNameCaret(e.currentTarget); }}
            onBlur={() => setNameFocused(false)}
            onSelect={e => trackNameCaret(e.currentTarget)}
            onScroll={e => setNameScroll(e.currentTarget.scrollLeft)}
            onInput={e => { props.onChange({ name: e.currentTarget.value }); trackNameCaret(e.currentTarget); }}
          />
          <span class="vessel-name-caret-mirror" aria-hidden="true"><span style={{transform: `translateX(-${nameScroll()}px)`}}><span class="vessel-name-ghost">{props.ship.name}</span><span class="vessel-name-underscore">_</span></span></span>
        </span>
      </label>

      <Show when={props.customize}>
        <label class="field">
          <span class="field-label">Description</span>
          <input
            type="text"
            value={props.ship.description}
            onInput={(e) =>
              props.onChange({ description: e.currentTarget.value })
            }
          />
        </label>

        <label class="field">
          <span class="field-label">Template label (dropdown)</span>
          <input
            type="text"
            value={props.ship.label}
            onInput={(e) => props.onChange({ label: e.currentTarget.value })}
          />
        </label>
      </Show>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section list + rows
// ---------------------------------------------------------------------------

type OnSelect = (path: string, sysRef: SystemRef) => void;

interface SectionListProps {
  ship: Ship;
  modular: boolean;
  customize: boolean;
  selected: string | null;
  onSelect: OnSelect;
  onShip: ShipUpdater;
}

function SectionList(props: SectionListProps) {
  let pickerSizer!: HTMLDivElement;
  const [pickerWidth, setPickerWidth] = createSignal(190);
  createEffect(() => {
    const observer = new ResizeObserver(() => setPickerWidth(Math.ceil(pickerSizer.getBoundingClientRect().width)+40));
    observer.observe(pickerSizer);
    onCleanup(() => observer.disconnect());
  });
  const names = () => ['ASTEROID BUSTER', ...Object.values(props.ship.sections).flatMap(refs => refs.flatMap(ref => ref.kind === 'slot' ? ref.options.map(option => option.name.toUpperCase()) : []))];
  const rowCommon = () => ({
    modular: props.modular,
    customize: props.customize,
    selected: props.selected,
    onSelect: props.onSelect,
    onShip: props.onShip,
  });

  return (
    <div class="system-groups" style={{'--system-picker-width': `${pickerWidth()}px`}}>
      <div ref={pickerSizer} class="system-picker-sizer" aria-hidden="true"><For each={names()}>{name => <div>{name}</div>}</For></div>
      <SectionGroup
        title="LEFT"
        refs={props.ship.sections.left}
        section="left"
        {...rowCommon()}
      />
      <SectionGroup
        title="CENTER"
        refs={props.ship.sections.core}
        section="core"
        {...rowCommon()}
      />
      <SectionGroup
        title="RIGHT"
        refs={props.ship.sections.right}
        section="right"
        {...rowCommon()}
      />
    </div>
  );
}

function SectionGroup(props: {
  modular: boolean;
  title: string;
  section: "left" | "core" | "right";
  refs: SystemRef[];
  customize: boolean;
  selected: string | null;
  onSelect: OnSelect;
  onShip: ShipUpdater;
}) {
  return (
    <div class="section-group section-group-divider">
      <ShellSeparator/>
      <h2 class="section-heading">{props.title}</h2>
      <For each={props.refs}>
        {(r, i) => (
          <SystemRow
            modular={props.modular}
            id={`sections.${props.section}[${i()}]`}
            sysRef={r}
            customize={props.customize}
            selected={props.selected}
            onSelect={props.onSelect}
            onShip={props.onShip}
          />
        )}
      </For>
      <Show when={props.refs.length === 0}>
        <div class="system-row"><span class="empty">(empty)</span></div>
      </Show>
    </div>
  );
}

/** Infer a "kind hint" for an empty slot from the first listed option. */
function inferSlotKind(sysRef: SystemRef): System["kind"] | null {
  if (sysRef.kind !== "slot") return null;
  const first = sysRef.options[0];
  return first ? first.kind : null;
}

/** Left-pane title for a slot row: `{label} slot (optionCount)`. */
function formatSlotRowLabel(
  slot: Extract<SystemRef, { kind: "slot" }>,
  canonicalFallback?: string,
): string {
  const base =
    slot.label.trim() ||
    (canonicalFallback?.trim() ?? "") ||
    "Unlabeled";
  return base;
}


function SystemRow(props: {
  modular?: boolean;
  id: string;
  sysRef: SystemRef;
  customize: boolean;
  selected: string | null;
  onSelect: OnSelect;
  onShip: ShipUpdater;
  /** Fallback for slot {@link formatSlotRowLabel} when the slot has no `label`
   *  when a section slot has no label. */
  canonicalLabel?: string;
  /** Canonical kind used for the badge when the slot is empty and we can't
   *  infer from listed options. */
  canonicalKind?: System["kind"];
}) {
  const resolved = () => resolveRef(props.sysRef);
  const isSlot = () => props.sysRef.kind === "slot";
  const isEmptySlot = () => isSlot() && !resolved();
  // Rows are clickable (for inspector selection) only in customize mode.
  // Inline systems are never clickable outside customize mode.
  const isClickable = () => props.customize;

  // Badge: resolved system kind, or for empty slots a kind hint / slot label (not the word "slot").
  const badge = (): string => {
    const r = resolved();
    if (r) return r.kind;
    if (props.sysRef.kind === "slot") {
      const inferred = inferSlotKind(props.sysRef) ?? props.canonicalKind;
      if (inferred) return inferred;
      const lab = props.sysRef.label.trim();
      if (lab) return lab.length > 16 ? `${lab.slice(0, 14)}…` : lab;
      return "—";
    }
    return inferSlotKind(props.sysRef) ?? props.canonicalKind ?? "—";
  };

  // Slots: label and option count. Inline systems: name.
  const label = (): string => {
    if (props.sysRef.kind === "slot") {
      return formatSlotRowLabel(props.sysRef, props.canonicalLabel);
    }
    const r = resolved();
    if (r) return r.name;
    return "(unnamed)";
  };

  const classes = () =>
    [
      "system-row",
      isSlot() ? "is-slot" : "",
      isEmptySlot() ? "is-empty" : "",
      isClickable() ? "is-clickable" : "is-readonly",
      props.selected === props.id ? "selected" : "",
    ]
      .filter(Boolean)
      .join(" ");

  const onRowClick = () => {
    if (!isClickable()) return;
    props.onSelect(props.id, props.sysRef);
  };

  const onPick = (value: string) => {
    props.onShip((s) =>
      withSlotSelectedIndex(
        s,
        props.id,
        value === "" ? null : Number(value),
      ),
    );
  };

  return (
    <div class={classes()} onClick={onRowClick}>
      <Show when={badge() !== "generic" && badge().toLowerCase() !== label().trim().toLowerCase()}><span class="kind">{badge()}</span></Show>
      <span class="name">{label()}</span>
      <Show when={props.sysRef.kind === "slot" ? props.sysRef : null}>
        {(slot) => (
          <Show when={!props.modular} fallback={<span class="row-picker row-picker-modular">MODULAR</span>}>
          <select
            class="row-picker"
            value={
              slot().selectedIndex == null ? "" : String(slot().selectedIndex)
            }
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onPick(e.currentTarget.value);
            }}
            title="Pick installed option"
          >
            <option value="">— none —</option>
            <For each={slot().options}>
              {(sys, i) => (
                <option value={String(i())}>
                  {sys.name || `Option ${i() + 1}`}{statsPending(sys.rules) ? " — Stats pending" : ""}
                </option>
              )}
            </For>
          </select>
          </Show>
        )}
      </Show>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inspector - routes to SlotInspector or InlineEditor based on sysRef.kind.
// Using function-child `<Show>` forms so only the matching branch's component
// is invoked (avoids the eager-fallback trap we hit earlier).
// ---------------------------------------------------------------------------

function Inspector(props: {
  path: string;
  sysRef: SystemRef;
  customize: boolean;
  onShip: ShipUpdater;
}) {
  return (
    <>
      <Show when={props.sysRef.kind === "slot" ? props.sysRef : null}>
        {(slot) => (
          <SlotInspector
            path={props.path}
            sysRef={slot()}
            customize={props.customize}
            onShip={props.onShip}
          />
        )}
      </Show>
      <Show when={props.sysRef.kind === "system" ? props.sysRef : null}>
        {(inline) => (
          <InlineInspector
            path={props.path}
            sysRef={inline()}
            customize={props.customize}
            onShip={props.onShip}
          />
        )}
      </Show>
    </>
  );
}

// ---- Slot --------------------------------------------------------------

function SlotInspector(props: {
  path: string;
  sysRef: Extract<SystemRef, { kind: "slot" }>;
  /** When `sysRef.label` is empty, used in the header (e.g. core-system row). */
  rowFallbackLabel?: string;
  customize: boolean;
  onShip: ShipUpdater;
}) {
  const getLib = useShipLibrary();
  const libraryIdList = createMemo(() => Object.keys(getLib()).sort());
  const [editIdx, setEditIdx] = createSignal<number | null>(null);

  createEffect(() => {
    const s = props.sysRef;
    const n = s.options.length;
    const cur = editIdx();
    if (n === 0) {
      if (cur !== null) setEditIdx(null);
      return;
    }
    if (cur == null || cur < 0 || cur >= n) {
      setEditIdx(0);
    }
  });

  const activeSystem = () => {
    const i = editIdx();
    if (i == null) return null;
    return props.sysRef.options[i] ?? null;
  };

  const patchActive = (next: System) => {
    const i = editIdx();
    if (i == null) return;
    props.onShip((ship) =>
      withRefUpdate(ship, props.path, (r) => {
        if (r.kind !== "slot") return r;
        const options = r.options.map((o, j) => (j === i ? next : o));
        return { ...r, options };
      }),
    );
  };

  const addOptionFromLibrary = (id: string) => {
    if (!id) return;
    const sys = getLib()[id];
    if (!sys) return;
    props.onShip((s) =>
      withRefUpdate(s, props.path, (r) =>
        r.kind === "slot"
          ? { ...r, options: [...r.options, cloneSystem(sys)] }
          : r,
      ),
    );
  };

  const addBlankGeneric = () => {
    const blank = SystemSchema.parse({
      kind: "generic",
      name: "New system",
      rules: "",
      areas: [],
      weapon: false,
      main: false,
      hull: false,
      electronics: false,
      life_support: false,
    });
    props.onShip((s) =>
      withRefUpdate(s, props.path, (r) =>
        r.kind === "slot" ? { ...r, options: [...r.options, blank] } : r,
      ),
    );
  };

  const removeCurrentOption = () => {
    const optIndex = editIdx();
    if (optIndex == null) return;
    props.onShip((s) =>
      withRefUpdate(s, props.path, (r) => {
        if (r.kind !== "slot") return r;
        const options = r.options.filter((_, i) => i !== optIndex);
        let selectedIndex = r.selectedIndex;
        if (selectedIndex === optIndex) selectedIndex = null;
        else if (selectedIndex != null && selectedIndex > optIndex) {
          selectedIndex = selectedIndex - 1;
        }
        return { ...r, options, selectedIndex };
      }),
    );
    setEditIdx((cur) => {
      if (cur == null) return null;
      if (cur === optIndex) return null;
      if (cur > optIndex) return cur - 1;
      return cur;
    });
  };

  const duplicateCurrentOption = () => {
    const optIndex = editIdx();
    if (optIndex == null) return;
    props.onShip((s) =>
      withRefUpdate(s, props.path, (r) => {
        if (r.kind !== "slot") return r;
        const orig = r.options[optIndex];
        if (!orig) return r;
        const copy = cloneSystem(orig);
        const options = [
          ...r.options.slice(0, optIndex + 1),
          copy,
          ...r.options.slice(optIndex + 1),
        ];
        return { ...r, options };
      }),
    );
    setEditIdx((cur) => {
      if (cur == null) return null;
      return cur + 1;
    });
  };

  const optionCount = () => props.sysRef.options.length;
  const selectValue = () => {
    if (optionCount() === 0 || editIdx() == null) return "";
    return String(editIdx());
  };

  const patchSlotLabel = (label: string) => {
    props.onShip((ship) =>
      withRefUpdate(ship, props.path, (r) =>
        r.kind === "slot" ? { ...r, label } : r,
      ),
    );
  };

  const headerTitle = () =>
    formatSlotRowLabel(props.sysRef, props.rowFallbackLabel);

  return (
    <div class="inspector-body">
      <div class="inspector-header">
        <span class="tag">{props.sysRef.label.trim() || "Slot"}</span>
        <span class="title">{headerTitle()}</span>
      </div>
      <div class="inspector-note">
        Pick an option below to view or edit. The row picker sets which one is
        installed on the sheet preview.
      </div>

      <label class="field">
        <span class="field-label">Slot label</span>
        <input
          type="text"
          placeholder="e.g. Weapon"
          value={props.sysRef.label}
          onInput={(e) => patchSlotLabel(e.currentTarget.value)}
        />
      </label>

      <label class="field">
        <span class="field-label">Option</span>
        <select
          value={selectValue()}
          disabled={optionCount() === 0}
          onChange={(e) => {
            const v = e.currentTarget.value;
            setEditIdx(v === "" ? null : Number(v));
          }}
        >
          <Show when={optionCount() === 0}>
            <option value="">— No systems in this slot —</option>
          </Show>
          <For each={props.sysRef.options}>
            {(sys, i) => (
              <option value={String(i())}>
                {sys.name || `Option ${i() + 1}`}{statsPending(sys.rules) ? " — Stats pending" : ""}
              </option>
            )}
          </For>
        </select>
      </label>

      <Show when={props.customize}>
        <div class="inspector-slot-actions add-row">
          <button type="button" class="btn-small" onClick={addBlankGeneric}>
            Add
          </button>
          <button
            type="button"
            class="btn-small"
            disabled={optionCount() === 0}
            onClick={removeCurrentOption}
          >
            Remove
          </button>
          <button
            type="button"
            class="btn-small"
            disabled={optionCount() === 0}
            onClick={duplicateCurrentOption}
          >
            Duplicate
          </button>
          <select
            onChange={(e) => {
              addOptionFromLibrary(e.currentTarget.value);
              e.currentTarget.value = "";
            }}
          >
            <option value="">Add from library…</option>
            <For each={libraryIdList()}>
              {(id) => (
                <option value={id}>
                  {getLib()[id].name} — {id}
                </option>
              )}
            </For>
          </select>
        </div>
      </Show>

      <Show when={activeSystem()}>
        <Show
          when={props.customize}
          fallback={<SystemSummary system={activeSystem()!} />}
        >
          <SystemEditor
            system={activeSystem()!}
            onChange={patchActive}
          />
        </Show>
      </Show>

      <Show when={!activeSystem()}>
        <Show
          when={props.customize}
          fallback={
            <div class="inspector-empty">
              This slot has no system copies yet.
            </div>
          }
        >
          <p class="inspector-hint">
            Use Add or Add from library… to create a system, then edit it below.
          </p>
        </Show>
      </Show>
    </div>
  );
}

// ---- Inline system --------------------------------------------------------

function InlineInspector(props: {
  path: string;
  sysRef: Extract<SystemRef, { kind: "system" }>;
  customize: boolean;
  onShip: ShipUpdater;
}) {
  return (
    <div class="inspector-body">
      <div class="inspector-header">
        <span class="tag tag-inline">inline</span>
        <span class="title">{props.sysRef.system.name || "(unnamed)"}</span>
      </div>
      <Show
        when={props.customize}
        fallback={<SystemSummary system={props.sysRef.system} />}
      >
        <SystemEditor
          system={props.sysRef.system}
          onChange={(s) =>
            props.onShip((ship) =>
              withRefUpdate(ship, props.path, (r) =>
                r.kind === "system" ? { ...r, system: s } : r
              )
            )
          }
        />
      </Show>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SystemSummary (read-only)
// ---------------------------------------------------------------------------

function SystemSummary(props: { system: System }) {
  return (
    <div class="system-summary">
      <div class="row"><span class="k">kind</span><span class="v">{props.system.kind}</span></div>
      <Show when={props.system.rules}>
        <div class="row"><span class="k">rules</span><span class="v">{props.system.rules}</span></div>
      </Show>
      <div class="row">
        <span class="k">traits</span>
        <span class="v">{traitsText(props.system)}</span>
      </div>
      <Show when={props.system.areas && props.system.areas.length > 0}>
        <div class="areas">
          <div class="k">areas</div>
          <For each={props.system.areas}>
            {(a) => (
              <div class="area">
                <div class="area-title">{a.name || "(unnamed)"}</div>
                <Show when={a.description}>
                  <div class="area-desc">{a.description}</div>
                </Show>
                <Show when={a.shoot}>
                  <div class="area-shoot">
                    dmg {a.shoot!.damage} · range {a.shoot!.range} · arc{" "}
                    {a.shoot!["arc-start"]}→{a.shoot!["arc-end"]}
                  </div>
                </Show>
                <Show when={a.cost}>
                  <div class="area-cost">
                    cost: {a.cost!.energy ?? 0} energy
                    {a.cost!.crew != null ? `, ${a.cost!.crew} crew` : ""}
                  </div>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

function traitsText(s: System): string {
  return (
    [
      s.weapon ? "weapon" : null,
      s.electronics ? "electronics" : null,
      s.hull ? "hull" : null,
      s.life_support ? "life-support" : null,
    ]
      .filter(Boolean)
      .join(", ") || "—"
  );
}

// ---------------------------------------------------------------------------
// SystemEditor (customize mode)
// ---------------------------------------------------------------------------

function SystemEditor(props: {
  system: System;
  onChange: (s: System) => void;
}) {
  const patch = (p: Partial<System>) =>
    props.onChange({ ...props.system, ...p } as System);

  const updateArea = (idx: number, next: Area) => {
    const areas = props.system.areas.map((a, i) => (i === idx ? next : a));
    patch({ areas } as Partial<System>);
  };
  const addArea = () => {
    const areas = [
      ...props.system.areas,
      { name: "", description: "", cost: {} } as Area,
    ];
    patch({ areas } as Partial<System>);
  };
  const removeArea = (idx: number) => {
    const areas = props.system.areas.filter((_, i) => i !== idx);
    patch({ areas } as Partial<System>);
  };

  return (
    <div class="system-editor">
      <label class="field">
        <span class="field-label">Name</span>
        <input
          type="text"
          value={props.system.name}
          onInput={(e) => patch({ name: e.currentTarget.value })}
        />
      </label>
      <label class="field">
        <span class="field-label">Rules (short line under name)</span>
        <input
          type="text"
          value={props.system.rules ?? ""}
          onInput={(e) => patch({ rules: e.currentTarget.value })}
        />
      </label>

      <div class="flags">
        <Flag
          label="weapon"
          value={props.system.weapon}
          onToggle={(v) => patch({ weapon: v })}
        />
        <Flag
          label="hull"
          value={props.system.hull}
          onToggle={(v) => patch({ hull: v })}
        />
        <Flag
          label="electronics"
          value={props.system.electronics}
          onToggle={(v) => patch({ electronics: v })}
        />
        <Flag
          label="life support"
          value={props.system.life_support}
          onToggle={(v) => patch({ life_support: v })}
        />
      </div>



      <div class="areas-editor">
        <div class="areas-header">
          <span class="field-label">Areas</span>
          <button type="button" class="btn-small" onClick={addArea}>
            + add area
          </button>
        </div>
        <For each={props.system.areas}>
          {(area, i) => (
            <AreaEditor
              area={area}
              onChange={(a) => updateArea(i(), a)}
              onRemove={() => removeArea(i())}
            />
          )}
        </For>
      </div>
    </div>
  );
}



function Flag(props: {
  label: string;
  value: boolean;
  onToggle: (v: boolean) => void;
}) {
  return (
    <label class="flag">
      <input
        type="checkbox"
        checked={props.value}
        onChange={(e) => props.onToggle(e.currentTarget.checked)}
      />
      <span>{props.label}</span>
    </label>
  );
}

function AreaEditor(props: {
  area: Area;
  onChange: (a: Area) => void;
  onRemove: () => void;
}) {
  const setField = <K extends keyof Area>(key: K, value: Area[K]) =>
    props.onChange({ ...props.area, [key]: value });

  const setCost = (energy: number | undefined, crew: number | undefined) => {
    const cost: any = {};
    if (energy != null) cost.energy = energy;
    if (crew != null) cost.crew = crew;
    props.onChange({ ...props.area, cost });
  };

  return (
    <div class="area-editor">
      <div class="area-editor-top">
        <input
          type="text"
          placeholder="area name"
          value={props.area.name ?? ""}
          onInput={(e) => setField("name", e.currentTarget.value)}
        />
        <button type="button" class="btn-small" onClick={props.onRemove}>
          remove
        </button>
      </div>
      <textarea
        placeholder="description"
        rows="2"
        value={props.area.description ?? ""}
        onInput={(e) => setField("description", e.currentTarget.value)}
      />
      <div class="cost-row">
        <label class="field field-narrow">
          <span class="field-label">energy</span>
          <input
            type="number"
            min="0"
            value={props.area.cost?.energy ?? 0}
            onInput={(e) =>
              setCost(Number(e.currentTarget.value) || 0, props.area.cost?.crew)
            }
          />
        </label>
        <label class="field field-narrow">
          <span class="field-label">crew</span>
          <input
            type="number"
            min="0"
            value={props.area.cost?.crew ?? 0}
            onInput={(e) =>
              setCost(
                props.area.cost?.energy,
                Number(e.currentTarget.value) || 0
              )
            }
          />
        </label>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Path helpers and immutable updates on Ship
// ---------------------------------------------------------------------------

const SECTION_PATH_RE = /^sections\.(left|core|right)\[(\d+)\]$/;

function getRefByPath(ship: Ship, path: string): SystemRef | null {
  const m = path.match(SECTION_PATH_RE);
  if (!m) return null;
  const section = m[1] as "left" | "core" | "right";
  const idx = Number(m[2]);
  return ship.sections[section][idx] ?? null;
}

/** Generic immutable ref updater for any path. */
function withRefUpdate(
  ship: Ship,
  path: string,
  update: (r: SystemRef) => SystemRef
): Ship {

  const m = path.match(SECTION_PATH_RE);
  if (!m) return ship;
  const section = m[1] as "left" | "core" | "right";
  const idx = Number(m[2]);
  const list = ship.sections[section];
  if (idx < 0 || idx >= list.length) return ship;
  const nextList = list.map((r, i) => (i === idx ? update(r) : r));
  return { ...ship, sections: { ...ship.sections, [section]: nextList } };
}

/** Set `selectedIndex` on the slot at `path` (clamped / cleared when invalid). */
function withSlotSelectedIndex(
  ship: Ship,
  path: string,
  idx: number | null,
): Ship {
  return withRefUpdate(ship, path, (r) => {
    if (r.kind !== "slot") return r;
    const n = r.options.length;
    let next = idx;
    if (n === 0) next = null;
    else if (next != null && (next < 0 || next >= n || !Number.isInteger(next))) {
      next = null;
    }
    return { ...r, selectedIndex: next };
  });
}

// ---------------------------------------------------------------------------
// Misc helpers
// ---------------------------------------------------------------------------

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

type SaveAsOutcome = "saved" | "cancelled" | "fallback";

/**
 * Native “Save as” when {@link window.showSaveFilePicker} exists (Chromium);
 * otherwise falls back to a normal download. User cancel → `"cancelled"`.
 */
async function saveBlobWithSaveAsDialog(
  blob: Blob,
  suggestedName: string,
): Promise<SaveAsOutcome> {
  const w = window as Window &
    Partial<{
      showSaveFilePicker: (options?: {
        suggestedName?: string;
        types?: Array<{
          description: string;
          accept: Record<string, string[]>;
        }>;
      }) => Promise<FileSystemFileHandle>;
    }>;

  if (typeof w.showSaveFilePicker === "function") {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: "PDF document",
            accept: { "application/pdf": [".pdf"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return "saved";
    } catch (e: unknown) {
      if (
        e instanceof DOMException &&
        e.name === "AbortError"
      ) {
        return "cancelled";
      }
      if (
        e &&
        typeof e === "object" &&
        "name" in e &&
        (e as { name: string }).name === "AbortError"
      ) {
        return "cancelled";
      }
      console.warn("showSaveFilePicker failed", e);
    }
  }

  triggerDownload(blob, suggestedName);
  return "fallback";
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
