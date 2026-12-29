// Formatos de imagem que o navegador não abre: decide o caminho mais rápido para cada um.
import { t, t as T } from './i18n.js';
import { el, ask, worker, fetchAll, fetchRange, thumb, wic } from './util.js';
import { present, load } from './image.js';
import { forExt, run } from './plugins.js';

// ---------- ImageMagick ----------
let mw, seq = 0, idle; const wait = new Map();
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!wait.size && mw) { mw.then(w => w.terminate()); mw = null; } }, 15000); };   // sem uso por 15 s: devolve a memória
export async function magick(c, u, fmt, ms = 90000) {
  clearTimeout(idle); let first; if (!mw) { mw = worker('magick.worker.js'); first = await (await fetch('magick.wasm')).arrayBuffer(); }
  const w = await mw, id = ++seq; w.onmessage = e => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); };
  const kill = () => { if (wait.delete(id)) { w.terminate(); mw = null; wait.clear(); } }; c.off.push(kill);   // trocou de arquivo no meio: interrompe na hora
  const r = await new Promise((ok, no) => { const t = setTimeout(() => { kill(); no({ friendly: T('tooSlow') }); }, ms); wait.set(id, d => { clearTimeout(t); rest(); d.error ? no(Error(d.error)) : ok(d); }); w.postMessage({ id, u, fmt, wasm: first }, first ? [first] : []); });
  if (!c.live()) throw Error('cancelado'); return r;
}
function paint(c, r) { const cv = el('canvas'); cv.width = r.w; cv.height = r.h; cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(r.px, r.w, r.h), 0, 0); present(c, cv, r.w, r.h, { alpha: r.alpha, dims: false }); c.sub(`${r.W} × ${r.H}`); return true; }
const FMT = { jpe: 'JPEG', j2c: 'J2K', jpf: 'JP2', jpx: 'JP2', jpm: 'JPM', rgbe: 'HDR', xyze: 'HDR', pic: '', tpic: 'TGA', pict: 'PICT', pct: 'PCT', fit: 'FITS', dicom: 'DCM', dib: 'BMP', rle: '', ff: 'FARBFELD', im8: 'SUN', im24: 'SUN', bw: 'SGI', rgb: 'SGI', rgba: 'SGI', int: 'SGI', g3: 'G3', g4: 'G4', wbm: 'WBMP', sr: 'SUN', pnm: 'PNM', aseprite: 'ASEPRITE' };
export async function any(c) {   // o conteúdo manda mais que a extensão
  const u = await fetchAll(c, 600e6), s = sniff(u), f = s ? s[1] || '' : /^(dib|bmp)$/.test(c.ext) ? 'DIB' : FMT[c.ext] ?? c.ext.toUpperCase(); return paint(c, await magick(c, u, f));
}

// ---------- prévia embutida (JPEG/PNG dentro do arquivo) ----------
function jpegs(u) {
  const out = [], n = u.length; for (let i = u.indexOf(0xFF); i >= 0 && i < n - 4; i = u.indexOf(0xFF, i + 1)) {
    if (u[i + 1] !== 0xD8 || u[i + 2] !== 0xFF) continue; let p = i + 2, o = 0, sof = null;
    for (let k = 0; k < 60 && p < n - 9 && u[p] === 0xFF; k++) { const m = u[p + 1], L = u[p + 2] << 8 | u[p + 3]; if (m === 0xDA || L < 2) break;
      if (m === 0xE1 && u[p + 4] === 0x45 && u[p + 5] === 0x78) o = tiffOrient(u.subarray(p + 10, p + 2 + L)); if (m === 0xC0 || m === 0xC1 || m === 0xC2) { sof = [u[p + 7] << 8 | u[p + 8], u[p + 5] << 8 | u[p + 6]]; p += 2 + L; break; } if (m === 0xC3) break; p += 2 + L; }
    if (sof && sof[0] > 32 && sof[1] > 32) { out.push({ w: sof[0], h: sof[1], at: i, o, type: 'image/jpeg' }); i = p; } } return out;
}
function pngs(u) { const out = [], d = new DataView(u.buffer, u.byteOffset, u.length); for (let i = u.indexOf(0x89); i >= 0 && i < u.length - 33; i = u.indexOf(0x89, i + 1)) if (d.getUint32(i) === 0x89504E47 && d.getUint32(i + 4) === 0x0D0A1A0A) out.push({ w: d.getUint32(i + 16), h: d.getUint32(i + 20), at: i, o: 1, type: 'image/png' }); return out; }
function tiffOrient(u) { try { const d = new DataView(u.buffer, u.byteOffset, u.length), le = u[0] === 0x49, o = d.getUint32(4, le); for (let i = 0, n = d.getUint16(o, le); i < n; i++) if (d.getUint16(o + 2 + i * 12, le) === 0x112) return d.getUint16(o + 10 + i * 12, le); } catch {} return 0; }
function orientOf(u, ext) { if (ext === 'cr3') { for (let i = 0; i < Math.min(u.length, 1 << 20); i++) if (u[i] === 67 && u[i + 1] === 77 && u[i + 2] === 84 && u[i + 3] === 49) return tiffOrient(u.subarray(i + 4)); return 0; } return (u[0] === 0x49 && u[1] === 0x49) || (u[0] === 0x4D && u[1] === 0x4D) ? tiffOrient(u) : 0; }
async function embedded(c, u, { min = 200, orient = 0, note } = {}) {
  const all = [...jpegs(u), ...pngs(u)].sort((a, b) => b.w * b.h - a.w * a.h);
  for (const e of all.slice(0, 4)) { if (Math.max(e.w, e.h) < min) break; const url = URL.createObjectURL(new Blob([u.subarray(e.at)], { type: e.type })); c.off.push(() => URL.revokeObjectURL(url));
    const im = new Image(); im.src = url; try { await im.decode(); } catch { continue; } if (!c.live()) return true;
    let node = im, w = im.naturalWidth, h = im.naturalHeight; if (orient > 1 && !e.o) { const sw = orient > 4, cv = el('canvas'); cv.width = sw ? h : w; cv.height = sw ? w : h; const g = cv.getContext('2d'); g.setTransform(...({ 2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, h, 0], 7: [0, -1, -1, 0, h, w], 8: [0, -1, 1, 0, 0, w] }[orient] || [1, 0, 0, 1, 0, 0])); g.drawImage(im, 0, 0); node = cv; w = cv.width; h = cv.height; }
    present(c, node, w, h, { alpha: e.type === 'image/png' }); if (note) c.badge(note); return true; }
  return false;
}
// ---------- RAW: a foto que a própria câmera gravou aparece na hora; sem ela, revela o RAW ----------
export async function raw(c) {
  const u = await fetchAll(c, 900e6), orient = orientOf(u, c.ext); if (await embedded(c, u, { min: 1400, orient })) return;
  const quick = await embedded(c, u, { min: 160, orient }); if (quick) c.busy(true);
  try { paint(c, await magick(c, u, c.ext === 'raw' || c.ext === 'gpr' ? 'DNG' : c.ext.toUpperCase())); } catch (e) { if (!c.live()) return; try { await wic(c, load); } catch { if (!quick) throw { friendly: t('noCamera') }; } } finally { c.busy(false); }
}
// ---------- EPS / PostScript: o desenho completo fica a cargo de um plugin; aqui só a prévia guardada no arquivo ----------
export async function eps(c) {
  let u = await fetchAll(c, 300e6), tif; const p = c.kind !== 'plugin' && await forExt('eps'); if (p) try { return await run(c, p, u); } catch { if (!c.live()) return; }   // ex.: .ai antigo, que por dentro é PostScript
  const d = new DataView(u.buffer, u.byteOffset, u.length); if (d.getUint32(0) === 0xC5D0D3C6) { const [a, n, , , t, tn] = [4, 8, 12, 16, 20, 24].map(o => d.getUint32(o, true)); if (tn) tif = u.slice(t, t + tn); u = u.slice(a, a + n); }
  if (tif) return paint(c, await magick(c, tif, 'TIFF')); if (await xmp(c, u) || await thumb(c)) return; throw { friendly: t('needPlugin') };
}
// ---------- arquivos de programas gráficos: usa a prévia que eles guardam dentro ----------
async function xmp(c, u) { const m = [...new TextDecoder('latin1').decode(u).matchAll(/<xmpGImg:image>([\s\S]*?)<\/xmpGImg:image>/g)].map(x => x[1]).sort((a, b) => b.length - a.length)[0]; if (!m) return false; try { const s = atob(m.replace(/&#xA;|\s/g, '')); return embedded(c, Uint8Array.from(s, x => x.charCodeAt(0)), { min: 60, note: t('embedded') }); } catch { return false; } }
export const aiThumb = async c => await xmp(c, await fetchAll(c, 900e6)) || thumb(c, t('aiNoPdf'));
const PICK = [/mergedimage\.png$/i, /previews?\/preview\.(png|jpg)$/i, /QuickLook\/(Preview|Thumbnail)\.(png|jpg)$/i, /(^|\/)(preview|thumbnail|thumb)[^/]*\.(png|jpe?g|webp|bmp)$/i, /previews?\/[^/]*\.(png|jpg|bmp)$/i];
async function zipped(c, u) {
  const { unzipSync } = await import('fflate'); let names = []; unzipSync(u, { filter: f => { names.push(f.name); return false; } }); let pick; for (const r of PICK) if (pick = names.find(n => r.test(n))) break; if (!pick) return false;
  const b = unzipSync(u, { filter: f => f.name === pick })[pick], url = URL.createObjectURL(new Blob([b])); c.off.push(() => URL.revokeObjectURL(url)); await load(c, url, { alpha: true, wait: true }); if (!/mergedimage/i.test(pick)) c.badge(t('embedded')); return true;
}
export async function app(c) {
  const u = await fetchAll(c, 1.2e9); try { if (u[0] === 0x50 && u[1] === 0x4B && await zipped(c, u)) return; } catch (e) { if (!c.live()) return; }
  if (await embedded(c, u, { min: 480, note: t('embedded') }) || await xmp(c, u) || await thumb(c) || await embedded(c, u, { min: 100, note: t('embedded') })) return; throw { friendly: t('noEmbedded') };
}
export async function icns(c) { const u = await fetchAll(c); if (!await embedded(c, u, { min: 16 })) { if (!await thumb(c)) throw { friendly: t('noIcon') }; } }
export async function svgz(c) { const s = new Blob([await fetchAll(c)]).stream().pipeThrough(new DecompressionStream('gzip')), url = URL.createObjectURL(new Blob([await new Response(s).arrayBuffer()], { type: 'image/svg+xml' })); c.off.push(() => URL.revokeObjectURL(url)); return load(c, url, { alpha: true, vector: true, dims: false }); }
// Sem extensão conhecida: reconhece pelo conteúdo.
export function sniff(h) {
  const s = String.fromCharCode(...h.subarray(0, 16)), a = (o, t) => s.startsWith(t, o); if (a(0, '\xFF\xD8\xFF') || a(0, '\x89PNG') || a(0, 'GIF8') || (a(0, 'RIFF') && a(8, 'WEBP')) || a(4, 'ftypavif')) return ['img'];
  if (a(0, '8BPS')) return ['psd']; if (a(4, 'ftyphei') || a(4, 'ftypmif1')) return ['heic']; if (a(0, 'II*\0') || a(0, 'MM\0*')) return ['wic']; if (a(0, '%PDF')) return ['pdf']; if (a(0, '%!PS') || a(0, '\xC5\xD0\xD3\xC6')) return ['eps'];
  for (const [m, f] of [['v/1\x01', 'EXR'], ['#?RAD', 'HDR'], ['DDS ', 'DDS'], ['\xFF\x4F\xFF\x51', 'J2K'], ['\0\0\0\x0CjP  ', 'JP2'], ['\0\0\0\x0CJXL ', 'JXL'], ['\xFF\x0A', 'JXL'], ['qoif', 'QOI'], ['gimp xcf', 'XCF'], ['SIMPLE  =', 'FITS'], ['BM', 'BMP'], ['SDPX', 'DPX'], ['XPDS', 'DPX']]) if (a(0, m)) return ['any', f];
}
