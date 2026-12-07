import assert from 'node:assert/strict';
import {fleetPdfPageGeometry, buildFleetPdfFromJpegs} from '../src/core/render/exportFleetPdf';
const full = fleetPdfPageGeometry('a4');
const cropped = fleetPdfPageGeometry('a4',{cropPage:true,pageScalePercent:91});
assert.equal(full.width,210); assert.equal(full.height,297);
assert.equal(cropped.width,191.1); assert.equal(cropped.height,270.27);
assert.equal(full.drawW,cropped.drawW); assert.equal(full.drawH,cropped.drawH);
assert.ok(Math.abs(cropped.x+cropped.rotatedWidth/2-cropped.width/2)<1e-8);
assert.throws(()=>fleetPdfPageGeometry('a4',{cropPage:true,pageScalePercent:60}));
assert.throws(()=>fleetPdfPageGeometry('a4',{cropPage:true,pageScalePercent:NaN}));
console.log('Console PDF geometry passes: one A5 image, centered on full or cropped paper, no artwork scaling.');

// Exercise the real PDF writer with a JPEG fixture when supplied.
if (process.argv[2]) {
  const {readFileSync,writeFileSync,mkdirSync} = await import('node:fs');
  (globalThis as any).FileReader = class {
    result = ''; onload?: () => void;
    async readAsDataURL(blob: Blob) { this.result = 'data:image/jpeg;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64'); this.onload?.(); }
  };
  const jpeg = new Blob([readFileSync(process.argv[2])],{type:'image/jpeg'});
  mkdirSync('../tmp/pdfs',{recursive:true});
  for (const cropPage of [false,true]) {
    const pdf = await buildFleetPdfFromJpegs([jpeg,jpeg],'a4',0,1,{cropPage,pageScalePercent:91});
    writeFileSync(`../tmp/pdfs/console-${cropPage?'cropped':'a4'}.pdf`,Buffer.from(await pdf.arrayBuffer()));
  }
}
