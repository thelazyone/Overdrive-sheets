# Layout Studio

Independent SolidJS/Vite entry at `web/studio/index.html`, built to
`dist/studio/index.html`. Uses the repository's existing Pages base; no service,
database, external font request, or separate hosting registration is needed.

## Authoring and export

- Controls edit a single design with separate text/artwork per layout. Changing
  layouts sets their suggested orientation; format and styling remain shared.
- Five trait PNGs are imported directly from the repo root. Their alpha channels
  mask the chosen text color, including black symbols in print mode.
- Orbitron variable (400–900) is bundled under `fonts/` with its OFL license, downloaded from
  Google Fonts. Titillium Web Regular/Bold reuse the repository-root font files.
- Color and printer-friendly palettes retain independent edits. Printer-Friendly mode omits artwork while retaining trait symbols. Open omits every text label and the barcode.
- Local storage autosaves the draft. Large images can exceed browser storage;
  the save-status text reports failures. Save design exports all layouts and
  embedded artwork as JSON. Open design validates version, fields and image types.
- SVG export includes fonts and trait/artwork images as data URLs. Decoration is
  vector; supplied trait PNGs and uploaded artwork remain raster. Text remains
  editable text, not outlined paths; SVG editors vary in embedded-font support.
- PNG uses pixel dimensions equivalent to 300 dpi at the chosen physical size
  (e.g. 88 × 63 mm gives 1039 × 744 px). Browser canvas PNG metadata may report
  96 dpi; assign the displayed physical size when placing it in print software.
- Print / PDF opens the browser print dialog with a card-sized page and zero
  margins. Print at 100% / actual size, with background graphics enabled and
  headers/footers disabled. Printer drivers may override custom paper sizes.
  Bleed area adds 5 mm on all sides to SVG, PNG and print exports. The preview
  shows a cyan cut boundary; Safe area marks 3 mm inside the cut edge. Guides
  are preview-only. There are no printed crop marks or multi-card imposition.
- Body text wraps at measured font widths and reports overflow. Overflow lines
  are omitted from exports, so resolve the warning before printing. Very wide
  custom formats are intended for Open; narrow text layouts show a warning.

## Code

`model.ts` owns format presets, draft validation and defaults; `render.ts` builds
SVG from a design and injected text-measure function; `assets.ts` embeds local
assets; `App.tsx` owns controls, local drafts and file actions. Coordinates are
normalized to a 1000-unit long edge. Card corners are fixed at 3 mm, sheets are square. Frame inset shifts all
four rails; Title inset adds extra top clearance. Cross spacing is the clear
gap between cross tips and rail endpoints. Only physical dimensions use
millimetres; other controls are relative design units. Sample copy is placeholder
content, not an authored game roster.

Run `npm run build` and `npm run test:studio` from `web/`.

Content is collapsible. Typography contains Frame, Title and Body subsections. Title groups the symbol
controls with title size and horizontal offset; Body groups body size, line
spacing and weight. Artwork share, upload and alignment live in the separate Image frame section. Character and Overdrive
image/effect dividers use the same crosses and gaps as the outer frame and
extend to the bleed edges.
Title inset defaults to 70 (range 0–150); the title sits above the top crosses,
with a horizontal offset beside a vector L. Its top follows the fitted title's
capital O ink height; three cuts at 30 degrees from vertical follow the capital I
ink width, with white intervals 1.25 times that width. The category band fits its
text and ends at the same angle. Cross spacing controls frame clearance.
An optional uploaded logo fits inside the upright. Legacy symbol geometry
settings remain readable in saved designs; automatic geometry replaces them.

Title spacing and weight are editable. Title fitting includes tracking; the L
and cuts use the fitted title metrics at the selected font weight. Cutouts
overshoot both band edges to avoid antialiased seams.

Cross clearance follows the two arms, with no square knockout. Cross size
does not affect title or trait positions. Title gap from L applies equally
beside the upright and above the lower band; letter spacing is separate.

Image margin insets artwork from frame rails and masks the L silhouette with
the same clearance. Images retain rectangular fitting beneath the mask. L arm
thickness controls both the upright width and band height. The built-in greater
than mark is enlarged, with its microtext left-aligned beneath it.

Style contains Image frame, Frame, Title and Body subsections. Title includes
independent diagonal bar thickness and subtitle size controls. The L is always
aligned to the left frame rail; legacy symbol offsets are ignored.

Style > Decoration controls shared mini-text size (default 4) and
Left decoration strip width. The strip reserves artwork space, wraps adaptive
vertical placeholder lines to the right of the rotated card ID, interrupts the left rail behind
the ID, and places two 2-unit outlined boxes near the image divider.

The ID starts just below the L. Both it and the vertical microtext lines
share the same top edge. Mini text uses tight, single-size line spacing.

Decoration controls are flat within their section. Mini text size ranges from
2 to 6 and remains fixed as the strip changes width. The number of vertical
lines adapts down to one. Their right ink edge meets the image-margin boundary,
so Image margin alone determines the gap to the artwork.

Left decoration text is editable per layout under Style > Decoration and saved
with the design. Older drafts receive the default RPA identity notice. Decoration text clips to the available columns without an overflow warning. The two rounded boxes have equal clearances from
the left and bottom rails and render with background fills above the crosses.

Character and Overdrive lower text panels reserve a right decoration column,
with editable three-line text, a vector RPA mark reconstructed from the supplied
592×614 reference, a title-derived 64-bit FNV-1a code and a decorative barcode
encoding that code (not a standard scanner format). Equal titles share a code;
hash collisions remain possible. Width is editable under Decoration, along with
trait size and spacing. The L upright can be thickened independently of its band.
Left badges are rounded vertical rectangles labeled 03 and 42.

The left card ID and decoration text begin six units below the L, independent
of Image margin. Character omits the bottom rail and bottom crosses; vertical
rails continue to the edge. Its barcode starts at the former bottom-rail
position (height minus Frame inset) and extends through bleed. The edition
text aligns its ink top to that same position.

Traits has its own Style subsection for selection, size, spacing and its top
barcode toggle. Decoration contains editable top and bottom text plus independent
barcode toggles. Top text defaults to FULL SPECTRUM OVERDRIVE at mini-text size;
bottom edition text retains size 12. Short edge barcodes encode 42 and 08 as
decorative binary patterns without printed number labels. Top barcodes reach
the upper bleed boundary, and the bottom barcode reaches the lower boundary.

Edge barcodes touch the inside of their frame rails and use the RPA dark color.
Mini-text weight is adjustable, with bundled Titillium regular, semibold and
bold faces. Mini-text lines use 1.15× spacing.

Startup defaults come from preset.ts, transcribed from the supplied Guild Attaché
JSON (including all parameter, format, palette and content values). The supplied
gunship_exploration.jpg is bundled unchanged and loaded for the initial Character
artwork. Parameter reset restores the preset settings. This preset uses a new
local-draft key; later reloads preserve edits, while the previous key remains
untouched. Geometry tests use a fixed reference fixture plus preset assertions.

Objective uses its own horizontal panel split (33% image by default), a bottom
rail with the edition label knocked into it, and a circular 1–5 shield with a
value-derived upper barcode. It has no bottom barcode or RPA identity group.
Image margin controls both panels’ outer clearance; Body > Text frame margin
controls inner text padding. Text frame color follows the accent until overridden;
black or white text is chosen by contrast. Its artwork is separate from Character.


### Layout-specific controls

| Control group | Character | Object | Overdrive | Vessel | Open |
| --- | --- | --- | --- | --- | --- |
| Traits and trait barcode | Yes | No | One trait | No | No |
| Trait spacing | Yes | No | No | No | No |
| Shield value and barcode | No | Yes | No | Yes | No |
| Artwork share | Yes | No | Yes | Yes | No |
| Diagonal panel and text panel colour/margin | No | Yes | No | No | No |
| Left decoration width / hide frame above | Yes | Yes | No | Yes | No |
| RPA group, width and right notice | Yes | No | Yes | No | No |
| Bottom barcode | Yes | No | No | Yes | No |
| Title, body, image and decoration sections | Yes | Yes | Yes | Yes | No |
| Top-left continuation | Yes | Yes | Yes | Yes | No |

Open exposes only its background and frame-detail palette colours. Controls applicable to a layout remain visible when their content is empty or their related feature is temporarily disabled. Printer-friendly rendering still overrides body panel colours to white and black.


### Console & systems

Console is a layout in the same Studio and a tab under the desktop Style Builder.
The console previews the first modular slot in each column fitted by default, leaving
the lower-left Utility empty on Pirate Scoop. System typography,
rails, position markers, costs, damage symbols and barcodes share one renderer for
fixed systems, fitted slot previews and loose tiles. Select a catalog hull and sample
system below the fitted-slots checkbox; Default systems uses each top slot's
selected/default first option. Selecting a sample applies it to those three slots and does
not edit the roster or author a loadout. The canonical ship presets remain read-only.

Console settings are saved in Studio JSON/local drafts and in desktop documents as
`consoleStyle`; older files receive defaults. Console output is A5 landscape; Systems
output is a 210 × 38 mm comparison strip. SVG and PNG export both files; print includes
both layouts as separate pages. There is no export-layout selector or extra preview strip. Standard
tile and engine sizes derive from the existing sheet geometry. Shield and reactor
mask outlines reuse the physical builder geometry. Text overflow produces warnings.
The existing console builder and its print jobs retain their original style; this
is the new style-authoring view, not a replacement fleet/loadout editor.

Validate with `npm run build`, `npm run desktop:build`, `npm run test:studio`,
`npm run test:decks`, and `npx tsx scripts/test-console-studio.ts`.

System style defaults now derive from the Guild Attaché card preset's 1000-unit
hierarchy at tile scale: title/body, medium position labels, mini text, line weight,
cross size and clearance. Existing non-default size edits survive migration. Position
labels knock out and overlap their side/bottom rail like the Character card ID.
Console rails use the text palette (white in colour mode, dark in print mode).
Empty-slot line extension controls how far the two rail ends enter unfilled targets;
occupied tiles never receive this extension. Cross and mini-text sizes remain editable.

Correction: the extension control applies to thick vertical positional bars, above
and below the tile at its left/centre/right marker. Bars and thin rails use Light
detail, not Text white. Empty bars extend inward from both edges, capped to retain
a 2 mm central gap; occupied tiles expose only the outside connection. Thin rails
no longer extend into empty targets. Frame defaults match the 88 mm Guild Attaché
card physically: 0.264 mm stroke, 0.792 mm cross half-arm, 0.616 mm clearance.
Older untouched frame defaults migrate; custom frame values remain editable.

Physical-size correction: all system type roles now use the same 88/1000 mm unit
as the Guild Attaché card, including title (4.752 mm), body (3.168 mm), ID label
(2.288 mm) and mini text (0.44 mm). No automatic title shrinking; insufficient
space is reported. Existing console drafts migrate once to this physical baseline.

Console framework: light-detail vertical dividers separate reactor/content/characters;
horizontal rails separate header/content/cargo. Reactor-side intersections omit the
left arm (right-facing T). Reactor and cargo panel backgrounds are transparent to
the console background. The Overdrive title L is mirrored onto the right divider,
with normal readable text, ship class in the light band and size underneath. Class
band height is editable independently of the physical type sizes. Long title/class
content warns rather than shrinking.

Shield-track and reactor silhouettes retain Light-detail outlines at the shared physical stroke width. The taller class band contains both class and a smaller Size label (1.232 mm by default), with an independent size-label control.

Boarding, characters and cargo use black-on-white edge bands. Characters is centered between header/cargo rails. Reactor text uses the position-label size and masks its outline. System titles and ship class share the same size control. The compact class band defaults to 5.28 mm with a 1.584 mm Size label.

Requisite costs repeat one circle/square per energy/crew, without numeric labels. Both shapes use double the shared rail stroke and four inward arrowheads. The first action overlaps the top rail with background clearance; later actions use their own separator rails.

System titles sit above the top rail with a text knockout. The bottom rail and bottom crosses are removed, while bottom position/damage details remain. Side-rail insets migrate to half their previous distance. Console columns use equal gaps between each other and both vertical frame dividers; Boarding follows the first column center.

Slot targets have no dashed border. Labels are centered by ink bounds; Utility uses a compact light-gray backing with black text. Column bars and thin rails continue through inter-system gaps to page/bleed edges behind the tiles. Small boundary overlaps prevent hairline seams; empty-slot bar extension still controls the exposed inward ends.

Correction: only vertical system bars/rails continue between systems, bounded by the console header and cargo frame rails. Horizontal system rails stay within each tile.

Outer system side rails now align exactly with the former reactor and characters divider positions; separate vertical frame paths are removed. Tile widths stay fixed while space is redistributed between columns. Thick bar ends clear the frame crosses, Quarters on the left, and the class band on the upper right.

Edge labels share a 2.5 mm page-side text clearance, with four additional card units of inner padding. Their two exposed corners and both ends of gray column bars use matching 45-degree chamfers. Bar end clearance is increased by 1 mm, and the console title upright gains eight card units of thickness.

Console left divider shifts to 29 mm, with columns/Boarding/cargo redistributed. System barcodes are removed. Engine speed/turn entries use large rounded squares at the existing sheet-builder physical dimensions. System content sits on a Dark-detail panel, inset from the frame and with padding below its content.

Position words and adjacent microtext are removed. Dark content panels have asymmetric side clearance (3/1.2 mm left-column, mirrored on right; 1.8/1.8 mm centre) and an additional 1 mm inner text margin. Engine squares center within the panel; body wrapping uses the reduced content width without shrinking type.

Dark panel bounds are fixed by standard/engine tile height, with a 1.2 mm bottom inset. Footer damage symbols render above the panel. Side margins reclaim removed label space (0.6 mm free side, marker width + 0.5 mm on the bar side; center 0.8 mm both sides), retaining 1 mm internal padding. Content overflow is reported against this fixed area.

Panel lower inset corrected to 3.5 mm, leaving 0.5 mm above bottom position bars. Content starts 0.3 mm higher to retain Flak Battery bottom padding without changing text sizes.

Engine style: empty 8 × 8 mm squares, rotation then speed below each, outside the gray panel. Speed is an accent-filled range arrow followed by a separate chevron with a >-shaped cutout. Engine gray panel uses the display label Change Configuration; canonical ship actions and costs are unchanged.

Engine rotation and speed share a centered row below each empty square; configuration widths determine square spacing. Shooting groups center inside their content panel, including the arc. Shooting range and movement share the same type size and symbol height; damage retains its larger type and square.

Engine gray Change Configuration panel is above the driving controls. Damage types occupy a reserved right-hand column inside gray panels. Free-side and top margins are both 1.2 mm, with 0.7 mm clearance beyond side markers. All type sizes remain unchanged.

Low Color uses the printer-friendly palette and artwork-free layout. Console crew
and energy requisites and shield recharge symbols retain their full-color coding.
Printer-Friendly stays monochrome. Both economical modes share print-palette edits;
light-gray console bands/tabs use white lettering (default gray #606060).

Squadron uses the Object frame and descriptive markings with one full-width artwork
area, without the orange rules panel or shield. The desktop deck starts with
SQN_01-SQN_08: Alpha, Beta, Gamma, Delta, Red, Blue, Gold, Green. Artwork starts
blank; Choose shared image applies one local image to the whole squadron deck.
Older documents gain this deck on opening; existing decks are preserved.

The first Squadron card owns the shared image and all placement settings (zoom,
rotation, offsets, alignment and fit). Other cards follow it on load and after
edits; only the first card exposes image controls. Existing first-card adjustments
are preserved when opening older documents.

Deck sheets default to Crop outer margins. Cards keep their original dimensions,
positions, internal bleed/gutters and pagination (eight poker cards on A4).
Only the exported page boundary is cropped to the outer card cut edges, removing
white margins and outside bleed. At 5 mm bleed this makes a 186 x 282 mm PDF;
at 3 mm bleed it is 182 x 270 mm. The PDF page size, sheet PNG and preview agree.
Disable cropping for the original full A4/Letter page. Existing printScale values
from the superseded enlargement experiment are discarded when opening documents.
Use the printer's Fit to A4 setting for this smaller page. Exact printed size still
depends on that printer's printable area; cropping does not promise calibration.

Vessel stats use two bottom rows: movement, then the shared console damage/range
symbol with keywords alongside it. A larger shield circle sits to the right;
the title no longer reserves space for movement or shields.

Vessel bottom panel is divided at two thirds: a vertically centered action and
keywords on the left, filled yellow movement above the shield on the right.
A future second action would stack below the first; no Charge icon or recharge
rules are implemented yet.

Vessels and console systems share stat-symbols.ts for compact numeric ranges
(no spaces and a half-width en dash), fitted/centered range text, and rounded
movement arrows/chevrons. Each renderer retains its own physical symbol size.

Character portrait experiment (2026-12-09): Style > Image frame > Character layout
switches between Classic (the original horizontal-image design) and Portrait panel
(a tall right portrait with rules alongside). Portrait width is adjustable; image
zoom and offsets still apply. Saved designs without this setting remain Classic.
The shared renderer also exposes this option in the desktop Style Builder. Test
portraits uploaded in the browser remain local draft data, not bundled assets.
Run `./start-studio.ps1` for the live local preview at http://127.0.0.1:5176/studio/.
