# BoltPreview

[Português](README.pt-BR.md)

Preview files on Windows with the space bar, like Quick Look on the Mac.
Select a file in File Explorer, press Space and see it right away.

![BoltPreview welcome screen](images/welcome-en.png)

## What it opens

Images (including RAW, PSD, HEIC and EXR), PDF, Illustrator, InDesign, Word, Excel, PowerPoint, 3D (STEP, IGES, STL, OBJ, 3MF, FBX, GLB, 3DM), video, audio, text, code, fonts and ZIP.

Some design files show only the preview image stored inside them.

## Keys

| Key | Action |
|---|---|
| Space | Opens and closes the preview |
| Arrows | Go to another file |
| ↑ ↓ after clicking the preview | Go through the pages of the document (← → still change files) |
| Ctrl + mouse wheel | Zooms in documents. In photos and 3D, just the wheel |
| Enter | Opens in the default app |
| Esc | Closes |

Drag the window edges to resize it. BoltPreview remembers the size for each kind of file.

## Languages

English, Portuguese, Spanish, Italian, German, Simplified Chinese, Japanese, Korean and Russian. BoltPreview follows the Windows language, and you can change it in the tray menu.

To fix a translation, edit `i18n/strings.txt` and run `python3 i18n/build.py`.

## Plugins

Plugins add new formats and run isolated. The repository includes an example that opens DXF drawings.
See [how to write one](PLUGINS.md).

![Plugins screen](images/plugins-en.png)

## Status

Version 1.8.1. Working on Windows. If a file does not open, please report it in Issues.

## Building the installer (Linux)

You need Node.js, Python 3 with `ziglang` (0.17.1), ImageMagick, NSIS, and `webview2-com-sys` (0.39.1) downloaded by Cargo, which provides `WebView2Loader.dll`.

```bash
npm install
python3 i18n/build.py               # translations
./ui-build.sh                       # interface -> ui/
./build.sh                          # program   -> build/x64 and build/arm64
cp LICENCAS.txt build/
mkdir -p stage && cp -r ui stage/
makensis setup.nsi                  # build/BoltPreview-Instalador.exe
```

- `src/`: Windows program (C++)
- `ui-src/`: interface and file viewers (JavaScript)
- `i18n/`: translations
- `plugins/`: sample plugin
- `test/`: tests

Code comments are in Portuguese.

## Author and use

Developed by **Bruno Silva**. © 2026.
For personal and internal use. Sale and external distribution are prohibited.

Third-party components keep their own licenses, listed in `LICENCAS.txt`. The sample plugin in `plugins/dxf` is MIT licensed.
