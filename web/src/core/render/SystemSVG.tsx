import { normalizeShieldGenerator } from '../schema';
import { SystemShieldTrackSVG, systemShieldTrackHeight } from "./SystemShieldTrackSVG";
/**
 * Ported from `python/src/system.py::create_system`.
 *
 * Renders a single system tile as SVG. The tile's width is fixed to
 * {@link TILE_WIDTH}; the height is computed from content and exposed by
 * {@link layoutSystem} so the ship-level layout can pack tiles vertically
 * without a second pass.
 *
 * Key structural pieces (top to bottom):
 *   1. Title (ALL CAPS, Eurostile Extended Bold, centered)
 *   2. Rules (Titillium SemiBold, centered, optional)
 *   3. Special content for `engine` kinds
 *   4. Areas: cost column (energy/crew icons) + content column
 *      (weapon/engine symbol + optional firing arc + description)
 *   5. Bottom-right chevron with hull/electronics/life-support icons
 *   6. Top-left chevron with weapon/main icons
 *   7. Black border rectangle around the whole tile
 */

import { For, type JSX } from "solid-js";
import type { Area, System } from "../schema";
import { publicAsset } from "../../publicPath";
import {
  cssFont,
  FONT_EUROSTILE,
  FONT_TITILLIUM,
  ICON_SIZE,
  ENGINE_SLOT_SIZE,
  TILE_COMBAT_NUMBER_SIZE,
  TILE_DESCRIPTION_SIZE,
  TILE_HEIGHT,
  TILE_SUBTITLE_SIZE,
  TILE_TITLE_SIZE,
  TILE_WIDTH,
} from "./constants";
import { measureText } from "./measure";
import { wrapText } from "./wrap";
import {
  TILE_CORNER_CUT,
  tileOutlinePath,
  type TileCorner,
} from "./sheetLayout";
import {
  WeaponSymbolSVG,
  weaponSymbolHeight,
  weaponSymbolWidth,
} from "./WeaponSymbolSVG";
import {
  EngineSymbolSVG,
  engineSymbolHeight,
  engineSymbolWidth,
} from "./EngineSymbolSVG";
import { FiringArcSVG } from "./FiringArcSVG";

// ---------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------

const VERTICAL_MARGIN = Math.floor(TILE_HEIGHT * 0.02);
const HORIZONTAL_MARGIN = Math.floor(TILE_WIDTH * 0.02);
const VERTICAL_SPACING = Math.floor(TILE_HEIGHT * 0.01);
const BORDER_WIDTH = 8;

const DEG = (v: string | undefined) => (v ?? "").replace(/\u00c2\u00b0/g, "\u00b0");

function fixDegrees(s: string): string {
  return s.replace(/\u00c2\u00b0/g, "\u00b0");
}

function renderTitle(system: System, effectiveWidth: number, y: number) {
  const font = cssFont(TILE_TITLE_SIZE, FONT_EUROSTILE);
  const text = system.name.toUpperCase();
  const { height } = measureText(text, font);
  const el = (
    <text
      x={effectiveWidth / 2}
      y={y}
      text-anchor="middle"
      dominant-baseline="hanging"
      style={{ font, fill: "black" }}
    >
      {text}
    </text>
  );
  // Pillow's textbbox height doesn't include descent nicely; the Python
  // treats the measured height as the advance. Use ascent+descent.
  return { el, height };
}

function renderRules(system: System, effectiveWidth: number, y: number) {
  const hasTopLeftIcons = system.weapon || system.main;
  const hasRules = system.rules && system.rules.trim().length > 0;
  if (!hasRules) {
    if (hasTopLeftIcons) return { el: null, height: 8 * VERTICAL_SPACING };
    return { el: null, height: 0 };
  }

  const font = cssFont(TILE_SUBTITLE_SIZE, FONT_TITILLIUM);
  const text = fixDegrees(system.rules!);
  const lines = wrapText(text, font, effectiveWidth - 20);
  const lineHeight = TILE_SUBTITLE_SIZE + 4;

  const el = (
    <g>
      <For each={lines}>
        {(line, i) =>
          line ? (
            <text
              x={effectiveWidth / 2}
              y={y + i() * lineHeight}
              text-anchor="middle"
              dominant-baseline="hanging"
              style={{ font, fill: "black" }}
            >
              {line}
            </text>
          ) : null
        }
      </For>
    </g>
  );

  const total = lines.length * lineHeight - 4;
  return { el, height: Math.max(total + VERTICAL_SPACING, 5 * VERTICAL_SPACING) };
}

// ---------------------------------------------------------------------------
// Special-kind content blocks
// ---------------------------------------------------------------------------

function renderEngine(system: Extract<System, { kind: "engine" }>, y: number) {
  const slots =
    system.speed_slots.length > 0
      ? system.speed_slots
      : [
          { speed: "0-1", rotation: "90\u00b0" },
          { speed: "1-2", rotation: "45\u00b0" },
          { speed: "2-3", rotation: "0\u00b0" },
        ];

  const slotSize = ENGINE_SLOT_SIZE;
  const slotSpacing = 40;
  const totalWidth = slots.length * slotSize + (slots.length - 1) * slotSpacing;
  const startX = (TILE_WIDTH - totalWidth) / 2;
  const slotY = y + 15;

  const el = (
    <g>
      {slots.map((slot, i) => {
        const sx = startX + i * (slotSize + slotSpacing);
        const engineW = engineSymbolWidth();
        const engineH = engineSymbolHeight(DEG(slot.rotation));
        const symbolX = sx + (slotSize - engineW) / 2;
        const symbolY = slotY + (slotSize - engineH) / 2;
        return (
          <g>
            <image
              href={publicAsset("resources/engine_slot.png")}
              x={sx}
              y={slotY}
              width={slotSize}
              height={slotSize}
            />
            <EngineSymbolSVG
              speed={slot.speed}
              steer={DEG(slot.rotation)}
              x={symbolX}
              y={symbolY}
            />
          </g>
        );
      })}
    </g>
  );

  return { el, height: slotSize };
}

// ---------------------------------------------------------------------------
// Areas (cost column + content column)
// ---------------------------------------------------------------------------

interface ActionLayout {
  el: JSX.Element;
  contentHeight: number;
}

function renderAction(area: Area, contentX: number, maxDescWidth: number): ActionLayout {
  const descFont = cssFont(TILE_DESCRIPTION_SIZE, FONT_TITILLIUM);
  const combatSize = TILE_COMBAT_NUMBER_SIZE;
  const elements: JSX.Element[] = [];
  let contentHeight = 0;

  // Non-weapon actions put the standard arc after their action text.
  if (area.arc && !area.shoot && !area.engine) {
    const arcSize = 80;
    const gap = 20;
    const lines = wrapText(fixDegrees(area.description ?? ""), descFont, maxDescWidth-arcSize-gap-30);
    const lineHeight = TILE_DESCRIPTION_SIZE+4;
    const textHeight = Math.max(0, lines.length*lineHeight-4);
    const textWidth = Math.max(0, ...lines.map(line=>measureText(line,descFont).width));
    const height = Math.max(arcSize,textHeight);
    return {contentHeight:height, el:<g>
      {lines.map((line,i)=><text x={contentX} y={(height-textHeight)/2+i*lineHeight}
        dominant-baseline="hanging" style={{font:descFont,fill:"black"}}>{line}</text>)}
      <FiringArcSVG arcStart={area.arc.start} arcEnd={area.arc.end} size={arcSize}
        x={contentX+textWidth+gap} y={(height-arcSize)/2} />
    </g>};
  }

  // Weapon or engine symbol.
  let weaponWidth = 0;
  if (area.shoot) {
    weaponWidth = weaponSymbolWidth(area.shoot.range);
    elements.push(
      <WeaponSymbolSVG
        damage={area.shoot.damage}
        range={area.shoot.range}
        x={contentX}
        y={0}
      />
    );
    contentHeight = Math.max(contentHeight, weaponSymbolHeight());
  } else if (area.engine) {
    weaponWidth = engineSymbolWidth();
    const steer = area.engine.steer;
    elements.push(
      <EngineSymbolSVG
        speed={area.engine.speed}
        steer={steer ? DEG(steer) : undefined}
        x={contentX}
        y={0}
        fontSize={combatSize}
      />
    );
    contentHeight = Math.max(contentHeight, engineSymbolHeight(steer, combatSize));
  }

  // Directional actions share the arc diagram without a weapon symbol.
  let arcWidth = 0;
  const arc = area.arc ?? (area.shoot?.["arc-start"] !== undefined && area.shoot?.["arc-end"] !== undefined
    ? {start: area.shoot["arc-start"], end: area.shoot["arc-end"], directions: false} : undefined);
  const arcSize = 80;
  if (arc) {
    arcWidth = arcSize;
    const arcX = contentX + (weaponWidth > 0 ? weaponWidth + 20 : 0);
    const arcY = Math.max(0, (contentHeight - arcSize) / 2);
    elements.push(<FiringArcSVG arcStart={arc.start} arcEnd={arc.end}
      size={arcSize} x={arcX} y={arcY} />);
    contentHeight = Math.max(contentHeight, arcSize);
  }

  // Description.
  if (area.description && area.description.length > 0) {
    const descText = fixDegrees(area.description);
    const descX =
      contentX +
      (weaponWidth > 0 ? weaponWidth + 20 : 0) +
      (arcWidth > 0 ? arcWidth + 10 : 0);
    const availableWidth =
      maxDescWidth -
      (weaponWidth > 0 ? weaponWidth + 20 : 0) -
      (arcWidth > 0 ? arcWidth + 10 : 0);
    const lines = wrapText(descText, descFont, availableWidth - 30);
    const lineHeight = TILE_DESCRIPTION_SIZE + 4;
    const totalTextHeight = lines.length * lineHeight - 4;

    let descY: number;
    if (area.shoot || area.engine || area.arc) {
      descY = 0;
    } else {
      const baselineOffset = Math.floor(TILE_DESCRIPTION_SIZE / 4);
      descY = (60 - totalTextHeight) / 2 - baselineOffset;
    }

    elements.push(
      <g>
        {lines.map((line, i) => (
          <text
            x={descX}
            y={descY + i * lineHeight}
            dominant-baseline="hanging"
            style={{ font: descFont, fill: "black" }}
          >
            {line}
          </text>
        ))}
      </g>
    );

    contentHeight = Math.max(
      contentHeight,
      area.shoot || area.engine || area.arc ? totalTextHeight : 60
    );
  }

  return { el: <g>{elements}</g>, contentHeight };
}

function renderCostSymbols(cost: { energy?: number; crew?: number }) {
  const energyCount = cost.energy ?? 0;
  const crewCount = cost.crew ?? 0;
  const total = energyCount + crewCount;
  if (total === 0) return { el: null as JSX.Element, height: 0, width: 0 };

  const symbolSize = ICON_SIZE;
  const gap = 10;

  // Same pairing layout as python/src/system.py::generate_cost_symbols:
  // pairs stacked vertically, last odd one centered.
  const symbols: Array<"energy" | "crew"> = [];
  for (let i = 0; i < energyCount; i++) symbols.push("energy");
  for (let i = 0; i < crewCount; i++) symbols.push("crew");

  const rows: Array<{ left?: "energy" | "crew"; right?: "energy" | "crew"; single?: boolean }> = [];
  let idx = 0;
  while (idx < symbols.length) {
    if (symbols.length - idx >= 2) {
      rows.push({ left: symbols[idx], right: symbols[idx + 1] });
      idx += 2;
    } else {
      rows.push({ left: symbols[idx], single: true });
      idx += 1;
    }
  }

  const height = rows.length * symbolSize + (rows.length - 1) * gap;
  const width = symbolSize * 2 + gap;

  const hrefFor = (s: "energy" | "crew") =>
    s === "energy"
      ? publicAsset("resources/energy_symbol.png")
      : publicAsset("resources/crew_symbol.png");

  const el = (
    <g>
      {rows.map((row, i) => {
        const y = i * (symbolSize + gap);
        if (row.single) {
          return (
            <image
              href={hrefFor(row.left!)}
              x={(width - symbolSize) / 2}
              y={y}
              width={symbolSize}
              height={symbolSize}
            />
          );
        }
        return (
          <g>
            <image
              href={hrefFor(row.left!)}
              x={0}
              y={y}
              width={symbolSize}
              height={symbolSize}
            />
            <image
              href={hrefFor(row.right!)}
              x={symbolSize + gap}
              y={y}
              width={symbolSize}
              height={symbolSize}
            />
          </g>
        );
      })}
    </g>
  );

  return { el, height, width };
}

function renderAreas(system: System, yStart: number) {
  const areaMargin = Math.floor(TILE_HEIGHT * 0.02);
  let currentY = yStart + areaMargin;
  const elements: JSX.Element[] = [];

  const costColumnWidth = 150;
  const contentColumnWidth = TILE_WIDTH - 2 * HORIZONTAL_MARGIN - costColumnWidth - 20;
  const contentX = HORIZONTAL_MARGIN + costColumnWidth + 20;

  system.areas.forEach((area, idx) => {
    if (idx > 0) {
      const dividerY = currentY + VERTICAL_SPACING;
      const dividerStart = (TILE_WIDTH - TILE_WIDTH * 0.9) / 2;
      const dividerEnd = dividerStart + TILE_WIDTH * 0.9;
      elements.push(
        <line
          x1={dividerStart}
          y1={dividerY}
          x2={dividerEnd}
          y2={dividerY}
          stroke="black"
          stroke-width={2}
        />
      );
      currentY = dividerY + VERTICAL_SPACING;
    }

    const cost = renderCostSymbols(area.cost ?? {});
    const content = renderAction(area, 0, contentColumnWidth);

    const minAreaHeight = 95;
    let totalHeight = Math.max(minAreaHeight, Math.max(cost.height, content.contentHeight));
    if (system.areas.length === 1) totalHeight = Math.max(totalHeight, 115);

    const verticalOffset = 10;
    const costY = currentY + (totalHeight - cost.height) / 2 + verticalOffset;
    const contentY = currentY + (totalHeight - content.contentHeight) / 2 + verticalOffset;

    if (cost.el) {
      elements.push(
        <g transform={`translate(${HORIZONTAL_MARGIN} ${costY})`}>{cost.el}</g>
      );
    }
    elements.push(
      <g transform={`translate(${contentX} ${contentY})`}>{content.el}</g>
    );

    currentY += totalHeight + VERTICAL_SPACING;
  });

  currentY += Math.floor(areaMargin * 0.7);

  return { el: <g>{elements}</g>, height: currentY - yStart };
}

// ---------------------------------------------------------------------------
// System icons (top-left weapon/main, bottom-right hull/electronics/life)
// ---------------------------------------------------------------------------

function iconList(system: System, flags: Array<{ key: keyof System; href: string }>) {
  return flags.filter((f) => (system as any)[f.key]);
}

function renderTopLeftIcons(system: System, yRef: number, xOffset = 0) {
  const icons = iconList(system, [
    { key: "weapon", href: publicAsset("resources/weapon_icon.png") },
    { key: "main", href: publicAsset("resources/star_icon.png") },
  ]);
  if (icons.length === 0) return null;

  const iconSize = ICON_SIZE;
  const spacing = 10;
  const totalWidth = icons.length * iconSize + (icons.length - 1) * spacing;
  const bgPadding = 10;
  const bgWidth = totalWidth + 2 * bgPadding;
  const bgHeight = iconSize + 2 * bgPadding;
  const bgX = xOffset;
  const bgY = yRef - 6;
  const slopeWidth = Math.floor(bgHeight * 0.577);

  return (
    <g>
      <polygon
        points={`${bgX},${bgY} ${bgX + bgWidth + slopeWidth},${bgY} ${
          bgX + bgWidth
        },${bgY + bgHeight} ${bgX},${bgY + bgHeight}`}
        fill="black"
      />
      {icons.map((icon, i) => (
        <image
          href={icon.href}
          x={bgX + bgPadding + i * (iconSize + spacing)}
          y={bgY + bgPadding}
          width={iconSize}
          height={iconSize}
        />
      ))}
    </g>
  );
}

function renderBottomRightIcons(system: System, y: number) {
  const icons = iconList(system, [
    { key: "hull", href: publicAsset("resources/hull_icon.png") },
    { key: "electronics", href: publicAsset("resources/electric_icon.png") },
    { key: "life_support", href: publicAsset("resources/life_support_icon.png") },
  ]);
  if (icons.length === 0) return { el: null as JSX.Element };

  const iconSize = ICON_SIZE;
  const spacing = 10;
  const totalWidth = icons.length * iconSize + (icons.length - 1) * spacing;
  const bgPadding = 10;
  const bgWidth = totalWidth + 2 * bgPadding;
  const bgHeight = iconSize + 2 * bgPadding;
  const bgX = TILE_WIDTH - bgWidth;
  const bgY = y - bgHeight + 6;
  const slopeWidth = Math.floor(bgHeight * 0.577);

  return {
    el: (
      <g>
        <polygon
          points={`${bgX},${bgY} ${bgX + bgWidth},${bgY} ${bgX + bgWidth},${
            bgY + bgHeight
          } ${bgX - slopeWidth},${bgY + bgHeight}`}
          fill="black"
        />
        {icons.map((icon, i) => (
          <image
            href={icon.href}
            x={bgX + bgPadding + i * (iconSize + spacing)}
            y={bgY + bgPadding}
            width={iconSize}
            height={iconSize}
          />
        ))}
      </g>
    ),
  };
}

// ---------------------------------------------------------------------------
// Public: layout + render
// ---------------------------------------------------------------------------

export interface SystemLayout {
  el: JSX.Element;
  width: number;
  height: number;
}

/**
 * @param targetHeight Optional minimum tile height in tile-space units. Modular
 * cut-outs pass their standard box height so the tile's own border fills the
 * box instead of floating at its natural height inside it: the flow content is
 * centred in the extra space and the bottom-right damage chevron re-anchors to
 * the new bottom edge, so a short system still prints as a full-size module.
 *
 * @param corner Cuts a diagonal across the tile's top-left or top-right corner,
 * marking which console column the tile belongs to. The top-left weapon/main
 * chevron shifts inward when that corner is cut so the icons survive.
 */
export function layoutSystem(
  system: System,
  targetHeight?: number,
  corner: TileCorner = "none",
): SystemLayout {
  system = normalizeShieldGenerator(system);
  const effectiveWidth = TILE_WIDTH;

  let y = VERTICAL_MARGIN;
  const parts: JSX.Element[] = [];

  // Title
  const title = renderTitle(system, effectiveWidth, y);
  parts.push(title.el);
  y += title.height + VERTICAL_SPACING;

  // Rules
  const rules = renderRules(system, effectiveWidth, y);
  if (rules.el) parts.push(rules.el);
  y += rules.height;

  // Special content
  if (system.kind === "engine") {
    y += Math.floor(TILE_HEIGHT * 0.03);
    const e = renderEngine(system, y);
    if (e.el) parts.push(e.el);
    y += e.height + VERTICAL_SPACING;
  }

  if (system.shieldTrack) {
    parts.push(<SystemShieldTrackSVG steps={system.shieldTrack} y={y} />);
    y += systemShieldTrackHeight + VERTICAL_SPACING;
  }

  // Areas
  if (system.areas.length > 0) {
    const a = renderAreas(system, y);
    parts.push(a.el);
    y += a.height;
  } else if (system.kind === "generic" && !system.shieldTrack) {
    y += 100; // minimum system height padding (matches Python)
  }

  const naturalHeight = y + VERTICAL_MARGIN;
  const height = Math.max(naturalHeight, targetHeight ?? 0);
  // Spare room when the tile is being stretched to a standard box: the flow
  // content is centred in it, while both chevrons stay in their corners.
  const slack = height - naturalHeight;

  // Bottom-right icons (anchored to the tile's bottom edge)
  const br = renderBottomRightIcons(system, y + slack);

  // Top-left icons (at the top, after title). A cut left corner would slice
  // through them, so push them clear of the diagonal.
  const tl = renderTopLeftIcons(
    system,
    VERTICAL_MARGIN,
    corner === "left" ? TILE_CORNER_CUT : 0,
  );

  const outline = tileOutlinePath(TILE_WIDTH, height, corner, TILE_CORNER_CUT);

  const el = (
    <g>
      <path
        d={outline}
        fill="white"
        stroke="black"
        stroke-width={BORDER_WIDTH}
      />
      <g transform={slack > 0 ? `translate(0 ${slack / 2})` : undefined}>
        {parts}
      </g>
      {br.el}
      {tl}
    </g>
  );

  return { el, width: TILE_WIDTH, height };
}

interface SystemSVGProps {
  system: System;
  x?: number;
  y?: number;
  /** Optional uniform scale factor applied around the top-left. */
  scale?: number;
}

export function SystemSVG(props: SystemSVGProps): JSX.Element {
  const layout = () => layoutSystem(props.system);
  const tx = () => props.x ?? 0;
  const ty = () => props.y ?? 0;
  const s = () => props.scale ?? 1;
  return (
    <g transform={`translate(${tx()} ${ty()}) scale(${s()})`}>
      {layout().el}
    </g>
  );
}
