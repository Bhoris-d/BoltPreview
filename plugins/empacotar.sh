#!/bin/bash
# Gera o .boltplugin em build/. Um .boltplugin é só um zip com plugin.json e main.js na raiz.
set -e; cd "$(dirname "$0")/.."; P="$PWD"; mkdir -p build
(cd plugins/dxf && zip -q9r "$P/build/DXF-exemplo.boltplugin" .); ls -la build/*.boltplugin
