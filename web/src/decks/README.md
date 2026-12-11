# Overdrive Decks

Desktop companion to Layout Studio. The existing web studio remains a separate
GitHub Pages entry; the desktop build reuses its SolidJS controls, fonts, SVG
renderer and text measurement. No server or Node installation is needed to run
the packaged Windows executable.

## Running and packaging

From `web/`:

```text
npm install
npm run test:studio
npm run test:decks
npm run desktop:build
npm run desktop:start
npm run desktop:pack
```

The portable app is written to `web/release/Overdrive-Decks-0.0.1-Windows.exe`.
No signing certificate is configured. Desktop builds use relative asset URLs and
currently share `web/dist` with the web build; run the appropriate build before
launching or deploying. `npm run build` still builds the original web tools.

For frontend development, Vite serves `/desktop/`; file actions are enabled only
inside Electron. An unpackaged Electron process can use
`OVERDRIVE_DESKTOP_URL=http://127.0.0.1:5176/desktop/` for live development.

## Documents and editing

An `.overdrive.json` document contains all four decks (Character, Object,
Overdrive and Vessel), independent shared styles, card content, quantities, image
placement, paper, bleed and color mode. Stable UUIDs identify cards independently
of their titles. These are authoring documents, not a new canonical ship roster;
no automatic synchronization with game rules or the sandbox is implied.

Style Builder reuses the studio for the selected deck. Its example card provides
preview content; deck cards inherit visual parameters and decorative text, while
their own titles, rules, stats and artwork are edited in Deck Builder. Only one
card opens at a time. New, duplicate, delete and undo-last-delete are available.
Ctrl+B (or Cmd+B) wraps or unwraps a selected rules/keywords passage in `**`.

Artwork is a local file reference or a bundled-example reference. Images are
resolved into memory for rendering/export and are not copied into the document.
Moving an image requires choosing its replacement. Local PNG/JPEG/WebP files up
to 8 MB are supported. Zoom 100% covers the image frame; zoom, rotation and X/Y
offsets are saved per card. Drag the cropped artwork preview in the left sidebar
to position it, or focus it and use arrow keys (Shift for larger nudges).
Offsets are percentages of the frame dimensions.
Offsets range from −1000% to +1000%. The full original image is scaled and moved
behind the frame; cover fitting never discards pixels before panning or rotation.
Sheet zoom (50–300%, with Fit sheet reset) changes only the on-screen preview,
not the document's physical card sizes or exported PDF.
Vessel PNG linework retains its transparent alpha and automatic dark-background
inversion. Printer-Friendly omits artwork and keeps text and frame symbols.

Save writes the complete document through a temporary sibling file and rename.
Open validates the document before replacing the current one. Unsaved changes
are guarded on document replacement and window close. There is no disk autosave;
use Save to persist changes.

## Sheets and PDF

`sheets.ts` arranges physical-size cards without scaling. Portrait cards rotate
90 degrees for efficient landscape placement. Poker cards fit 2 × 4 on A4 with
5 mm bleed. US Letter fits 2 × 3 at 5 mm bleed, or 2 × 4 at 3 mm bleed. Other
formats calculate their actual capacity; oversized cards report that they do not
fit. Quantities expand into copies and overflow creates more pages.

Cut marks align with trim edges and appear only in the paper's outer margins,
outside every card and its bleed. They are guillotine alignment marks, not lines
drawn through artwork. Print at actual size, without fit-to-page; the narrow
margins of an eight-card sheet may require borderless printing to retain all
outer marks. Double-sided backs and duplex calibration are not implemented.

Export deck PDF prints the selected deck's sheets through Chromium's native PDF
export with physical CSS page sizes, embedded fonts and vector SVG graphics.
Missing images, unavailable formats and text overflow block export. Printer-
Friendly export does not require image files. Export is per selected deck;
Save includes every deck and style.

## Code boundaries

- `model.ts`: versioned Zod document schema, card IDs, styles/content separation.
- `sheets.ts`: page geometry, card placement, rotation and crop marks.
- `App.tsx`: deck UI, image cache, native bridge calls and editor state.
- `../studio/measure.ts` and `text-editing.ts`: shared font metrics and bold edits.
- `../../electron/`: isolated Electron main/preload, native dialogs and filesystem.

The renderer has no Node access. The preload exposes only specific operations;
IPC verifies its caller. Artwork access is limited to paths selected through the
picker or referenced by a document opened through the picker. Image signatures,
types and sizes are checked before returning data. Remote navigation and new
windows are blocked.

Use Card / Sheet in Deck Builder to preview the selected list card or the imposed pages. Collapsing a card keeps it selected; each view retains its own zoom. PDF export always uses the full deck sheets.

The desktop app reopens the last successfully opened or saved document on startup (the saved file, not unsaved edits). Document, artwork, PDF and card-export dialogs remember their last folders in the app's local preferences. Missing or invalid recent documents leave a new document available with an error message. Card view exports the selected card as SVG or PNG at 300/600 DPI using the same export code as Style Builder.

Preview rendering waits for 250 ms without edits; new edits cancel the pending refresh. Editing and saving remain immediate. Card/PDF exports wait for the current preview, preventing stale output.

Builder tab, card-type subtab and Card/Sheet preview choice are remembered across restarts. SVG generation replaces invalid XML control characters from pasted text with spaces so PNG exports remain decodable.

Each sheet has an Export page PDF button. It exports only that page, retaining the paper size, bleed, and cut marks; Export deck PDF still exports every page.

Individual sheets also export as PNG at 300 or 600 DPI, using the selected A4/Letter dimensions and preserving bleed and crop marks.

Console & systems is available under Style Builder. Its shared style is stored in the document separately from the four card decks; it does not create console cards in Deck Builder.

Workspace and selected tabs (including Console & systems) persist across refreshes in browser local storage and desktop preferences. This navigation memory is separate from document saving.

Vessel cards have independent Normal action and Charged action checkboxes, each with collapsible attack settings. Disabled actions retain their values. One enabled action is centered; two are stacked with the charged action below in an accent-colored band, reversed attack colors, and a vertical CHARGE label. Existing documents keep their normal action enabled and charge disabled.

Character reference roster (2026-12-07): new documents include Guild Attaché plus
Comms Officer, Artillery Expert, Quartermaster, Machinist, Medic, Mechanic, and
Reactor Specialist. The seven crew effects follow the supplied reference;
Gunner and Charismatic Officer are omitted. All start with artwork unset and
retain the original image frame, decorated divider, and lower rules panel.
Medic has a Med Bay slot using the console cross and an 8.75 mm token square.
Load crew reference cards merges the seven crew entries into an existing document, preserving other characters, artwork and styles; it removes only Gunner and Charismatic Officer.
The Med Bay slot checkbox is editable per card.

Crop outer margins uses PDF page size (%) rather than trimming to the tightest
card bounds. It scales the page boundary only; the card artwork, placement,
spacing and pagination stay unchanged. Default 95% retains the eight-card A4
layout with 5 mm bleed, keeping all bleed still inside the page. Fit compensation
shows 100 divided by the page fraction. Crops intersecting any card trim are
reported and block export; reduce bleed or increase the percentage to resolve.
These percentages describe PDF geometry, not a guarantee about printer settings.

Crop alignment lines extend from the current PDF edge to 0.15 mm before the bleed. If the chosen page crop removes an outer margin completely, that edge has no space for a mark; lines never cross into the cards or bleed.

Portrait cards packed sideways on a sheet are shown upright by rotating only the sheet preview. PDF, SVG and PNG exports retain the portrait paper orientation and the existing crop dimensions.
