import { build } from 'vite';
import { writeFileSync } from 'node:fs';
await build({
  configFile:false, publicDir:false,
  build:{outDir:'../tmp/alpha-print',emptyOutDir:false,
    lib:{entry:'scripts/alpha/layout.ts',name:'AlphaPrint',formats:['iife'],fileName:()=> 'layout.js'}}
});
writeFileSync('../tmp/alpha-print/index.html','<!doctype html><meta charset="utf-8"><body><script src="layout.js"></script>');
