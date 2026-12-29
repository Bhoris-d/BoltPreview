#!/bin/bash
# ui-src -> ui (o que vai junto do .exe)
set -e; cd "$(dirname "$0")"; E=node_modules/.bin/esbuild; N=node_modules; mkdir -p ui/pdf ui/3dm
$E ui-src/main.js --bundle --format=esm --splitting --minify --legal-comments=none --outdir=ui --chunk-names=c-[name]-[hash] --target=chrome110 --log-level=warning
$E ui-src/{psd,heif,occt,xlsx,magick}.worker.js --bundle --format=iife --platform=browser --minify --external:fs --external:path --external:crypto --external:url --external:module --external:worker_threads --external:node:fs --external:node:path --define:process.versions.node=undefined --outdir=ui --target=chrome110 --log-level=error
cp ui-src/index.html ui-src/app.css ui-src/logo.svg ui/; cp $N/pdfjs-dist/build/pdf.worker.min.mjs ui/pdf.worker.js; cp $N/@imagemagick/magick-wasm/dist/x86/magick.wasm ui/magick.wasm; cp $N/occt-import-js/dist/occt-import-js.wasm ui/occt.wasm; cp $N/rhino3dm/rhino3dm.js $N/rhino3dm/rhino3dm.wasm ui/3dm/
cp -r $N/pdfjs-dist/cmaps $N/pdfjs-dist/wasm $N/pdfjs-dist/iccs ui/pdf/; mkdir -p ui/pdf/fonts; cp $N/pdfjs-dist/standard_fonts/* ui/pdf/fonts/; du -sh ui; ls -la ui | awk '{print $5,$9}'
