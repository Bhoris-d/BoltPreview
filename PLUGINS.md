# How to write a BoltPreview plugin

[Português](PLUGINS.pt-BR.md)

A plugin teaches BoltPreview to open a new format. It is a folder with two files:

```
my-plugin/
  plugin.json   what the plugin is and what it opens
  main.js       the code
```

Zip the **contents** of the folder and change the extension to `.boltplugin`. To install it, select the file in File Explorer, press Space and click **Install plugin**.

## plugin.json

```json
{
  "api": 1,
  "id": "my-plugin",
  "name": "My plugin",
  "version": "1.0.0",
  "author": "Your name",
  "license": "MIT",
  "description": "What it shows.",
  "extensions": ["abc", "xyz"]
}
```

- `api`: always `1`.
- `id`: 2 to 40 lowercase letters, digits or hyphens. Installing another plugin with the same `id` updates the previous one.
- `name` and `description` can be plain text or one text per language: `{ "en": "…", "pt": "…" }`.
- `extensions`: without the dot. A plugin takes priority over BoltPreview's own viewer; if it fails, BoltPreview tries its own viewer.

## main.js

```js
BoltPreview.preview(async file => {
  const text = new TextDecoder().decode(await file.bytes());
  return { type: 'file', format: 'txt', data: text.toUpperCase() };
});
```

### What the plugin receives

| Item | Meaning |
|---|---|
| `file.name`, `file.extension`, `file.size` | Name, extension and size in bytes |
| `file.dark` | `true` when Windows is in dark mode |
| `await file.bytes()` | The whole file (`Uint8Array`) |
| `await file.read(start, end)` | Only a part, up to 16 MB; useful for large files |
| `await BoltPreview.asset('data.bin')` | A file shipped with the plugin (`ArrayBuffer`) |

### What the plugin returns

| Type | Example |
|---|---|
| Converted file | `{ type: 'file', format: 'svg', data }`: any format BoltPreview already opens, such as `pdf`, `png`, `svg`, `stl`, `glb`, `csv`, `txt` and `html` |
| Raw pixels | `{ type: 'pixels', width, height, data, alpha: true }`: RGBA, 4 bytes per pixel |
| List | `{ type: 'list', title: 'Project', groups: [{ name: 'Layers', items: ['Background', 'Text'] }] }` |

If the file can't be opened, use `throw Error('reason')`.

## Safety limits

Plugins run isolated: no internet, and no access to the window, to other files on the computer or to other plugins. They have 60 seconds to answer and are stopped when the user moves to another file. WebAssembly is allowed.

A `.boltplugin` may only contain `.js`, `.json`, `.wasm`, `.txt`, `.md`, `.png`, `.jpg`, `.svg`, `.bin`, `.data` and `.csv` files, with no spaces or accents in their names.

Isolation protects the computer, but it doesn't guarantee that the preview is correct. Install plugins only from people you trust.

## Example

`plugins/dxf` is short and commented, a good starting point. `plugins/empacotar.sh` builds the `.boltplugin`.
