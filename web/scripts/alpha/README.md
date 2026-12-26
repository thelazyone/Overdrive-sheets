# Overdrive 0.8F print proofs

Run from Overdrive-sheets/web with Node 22, Python 3.10+, Chrome, the web dependencies and the adjacent overdrive-book checkout.

```powershell
python -m pip install --target ../tmp/alpha-lib psd-tools==1.24.0 PyMuPDF
npm run print:alpha
```

The PDFs, Alpha previews and proof-notes.txt are written to ../output/alpha-08F. Print at actual size, single-sided. The first two sheets are imposed sideways on portrait A4. Consoles trim to 210 × 148 mm and poker cards to 88 × 63 mm, with 2 mm bleed. Cut the counters along the grey lines or use the contrasting marks outside the single 8 mm grid. Each fleet gets 12 generic trackers and 24 Damage counters. Crew and Energy counts include fleet-specific spares on the second sheet when needed. The colour edition uses green 4.9 mm squares, gold 5.7 mm circles, purple hexagons and red crosses. The printer-friendly PDFs use grayscale throughout with solid black counter symbols. Spare pieces do not increase the starting Crew or Energy.

The generator writes a vertical Mosaic.pdf and Mosaic.png with all sheets in their printed portrait orientation. Proofs-light.pdf combines the same A4 sheets at 110 dpi with bookmarks by fleet and edition. Use the individual packs for full-quality printing. Run `python scripts/alpha/mosaic.py` from web to refresh these previews from existing PDFs.

## Inputs

- OVERDRIVE_ART defaults to D:/Drive/Overdrive. OVERDRIVE_CHROME can point to another Chromium executable.
- Read-only sources are Images/ship_tokens.psd (300 dpi, December 2026 layout), Cards Images/Overdrive.overdrive.json, the linked card art, Sheets presets and the two terrain PNGs from the book. Keep the PSD layer names and registration unchanged. The generator uses the unlettered capital renders, erases baked escort labels, places new vector labels and crosses, and separates the near-black background at luminance 12 and closes hairline gaps for flat grey silhouettes.
- Edit fleets.ts for proof rosters, templates and modular choices. Single-ship Sheets JSON saved under Alpha Fleets as glass.json, entropy.json, scarcity.json, letter.json, things.json or course.json overrides that fitting. Keep the preset ID and selected options in the export. Same-key PNGs can replace the token art on its existing canvas with no text or crosses.
- Add top-down mission renders in Alpha Fleets as incursor_01.png through incursor_04.png, patrol_01.png through patrol_04.png, liner.png, distress.png, debris.png, stash_01.png, stash_02.png or target_01.png through target_03.png. The 100 mm Tech Outpost and its three 30 mm Tech Turrets are drawn directly in layout.ts. The bundled art in scripts/alpha/art supplies three Targets, four Ship Debris markers, the Drifting Liner, the Ship in Distress, both Cargo Stashes, four Patrol Craft, four Comm Stations and six Tech Incursors (05 and 06 reuse views 01 and 02) unless overridden. The four 30 × 50 mm Comm Stations use separate portrait renders named comm_station_01.png through comm_station_04.png. Black or transparent backgrounds work. Centre the stem, leave the bottom label clear and keep the ship facing up. Each image fits its assigned marker. Until then the PDF has labelled stand-ins.
- The two Overdrive PDFs review all 17 active designs grouped by Trait. Sheet 3 uses the three cards from each of the Fleet's two traits in fleets.ts plus Energy Surge and Truce. OVERDRIVE_DECK can point to an alternate saved document for proofing. Missing illustrations use the shared [IMAGE TO COME] placeholder. A missing rules card gets a write-in. Each Platform type has a card on sheet 4. Use a die for each Beacon. Both Squadron tokens are beside the console on sheet 2 for Alpha and Beta and on sheet 1 for Gamma. Sheet 4 holds the second Capital Ship token for Alpha and Beta, or the Salvager for Gamma. All counter grids are on sheet 2. The saved 08F deck includes the approved profiles. Printing reapplies the fields in profiles.ts to a parsed copy, leaving the external file intact. Keep those fields in sync with edits to the saved cards. The separate prepare-deck.ts script writes a numbered deck copy and Card-index.tsv to the output folder.
- Reserve only, excluded from print and the active deck — Backup Shields (Combat Phase). Restore one fully depleted Shield of a Capital Ship to its maximum value.

## Before release

See [the release checklist](RELEASE-CHECKLIST.md) for pending profiles, decisions and component checks. No 0.7 white-background components are imported.
