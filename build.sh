#!/bin/bash
# Gera build/x64 e build/arm64 (BoltPreview.exe + WebView2Loader.dll) a partir de src/
set -e
cd "$(dirname "$0")"
WV=$(ls -d ~/.cargo/registry/src/*/webview2-com-sys-*)
if [ ! -f src/app.ico ]; then
cat > /tmp/i.svg <<S
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect x="12" y="12" width="232" height="232" rx="54" fill="#1F5EFF"/><path d="M76 52h72l36 36v104a14 14 0 0 1-14 14H76a14 14 0 0 1-14-14V66a14 14 0 0 1 14-14z" fill="#fff"/><path d="M148 52l36 36h-28a8 8 0 0 1-8-8z" fill="#b9ccff"/><path d="M130 96l-36 46h25l-9 40 40-50h-26z" fill="#1F5EFF"/></svg>
S
convert -background none /tmp/i.svg -define icon:auto-resize=256,64,48,32,24,20,16 src/app.ico; fi
mkdir -p obj
(cd src && python3 -m ziglang rc /:auto-includes gnu /fo ../obj/app.res app.rc)
for p in x64:x86_64 arm64:aarch64; do d=build/${p%%:*}; mkdir -p $d
 python3 -m ziglang c++ -target ${p##*:}-windows-gnu -std=c++20 -Os -s -municode -Wl,--subsystem,windows -o $d/BoltPreview.exe src/main.cpp obj/app.res \
  -lole32 -loleaut32 -luuid -lshell32 -lshlwapi -luser32 -lgdi32 -ladvapi32 -ldwmapi -lwindowscodecs -lpropsys -lcomctl32 -lgdiplus -lcrypt32
 cp $WV/${p%%:*}/WebView2Loader.dll $d/; done
ls -la build/*
