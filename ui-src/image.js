import { el, ask, fetchAll, fetchRange } from './util.js';
import { wic as wicTry } from './util.js';
const dpr = () => devicePixelRatio || 1;

export function present(c, node, w, h, { alpha, vector, dims = true } = {}) {
  const d = el('div', 'img' + (alpha ? ' alpha' : '')); d.append(node);
  const small = Math.max(w, h) < 200; if (!vector) { node.style.width = w / dpr() + 'px'; } else node.style.width = '100%';
  node.style.objectFit = 'contain'; node.draggable = false;
  c.off.push(() => { if (node.tagName === 'CANVAS') node.width = node.height = 0; }); if (!c.show(d, vector ? w : w / dpr(), vector ? h : h / dpr(), vector ? 99 : small ? 1 : 0)) return;
  if (dims) c.sub(`${Math.round(w)} × ${Math.round(h)}`); zoom(c, d, node, w);
}
function zoom(c, box, n, natW) {
  let k = 1, x = 0, y = 0; const base = () => n.offsetWidth;
  const set = () => { const W = box.clientWidth, H = box.clientHeight, w = n.offsetWidth * k, h = n.offsetHeight * k, ox = n.offsetLeft, oy = n.offsetTop;
    x = w <= W ? (W - w) / 2 - ox : Math.min(-ox, Math.max(W - w - ox, x)); y = h <= H ? (H - h) / 2 - oy : Math.min(-oy, Math.max(H - h - oy, y));
    n.style.transform = k === 1 ? '' : `translate(${x}px,${y}px) scale(${k})`; box.classList.toggle('z', k > 1); c.badge(k === 1 ? '' : Math.round(base() * k * dpr() / natW * 100) + '%'); };
  const at = (nk, px, py) => { nk = Math.max(1, Math.min(40, nk)); const r = box.getBoundingClientRect(), mx = px - r.left - n.offsetLeft, my = py - r.top - n.offsetTop; if (k === 1) x = y = 0; x = mx - (mx - x) * nk / k; y = my - (my - y) * nk / k; k = nk; set(); };
  box.addEventListener('wheel', e => { e.preventDefault(); at(k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022)), e.clientX, e.clientY); }, { passive: false });
  box.ondblclick = e => at(k > 1 ? 1 : Math.max(2, natW / dpr() / base()), e.clientX, e.clientY);
  box.onpointerdown = e => { if (k === 1 || e.button) return; const sx = e.clientX - x, sy = e.clientY - y; box.setPointerCapture(e.pointerId); box.onpointermove = v => { x = v.clientX - sx; y = v.clientY - sy; set(); }; box.onpointerup = () => box.onpointermove = null; };
  c.zoomKey = d => { const r = box.getBoundingClientRect(); at(d ? k * 1.25 ** d : 1, r.left + r.width / 2, r.top + r.height / 2); };
  const ro = new ResizeObserver(() => { if (k > 1) set(); }); ro.observe(box); c.off.push(() => ro.disconnect());
}
export async function load(c, src, opt = {}) {
  const i = new Image(); i.src = src; i.alt = ''; c.off.push(() => { i.onload = i.onerror = null; i.removeAttribute('src'); });
  if (opt.wait) await i.decode();
  else await new Promise((ok, no) => { i.onerror = no; const t = setInterval(() => { if (i.naturalWidth) { clearInterval(t); ok(); } }, 4); i.onload = () => { clearInterval(t); ok(); }; c.off.push(() => { clearInterval(t); }); });
  if (!c.live()) return; let w = i.naturalWidth, h = i.naturalHeight; if (!w) { w = 800; h = 600; }
  c.fit(opt.vector ? w : w / dpr(), opt.vector ? h : h / dpr(), opt.vector ? 99 : 0);     // já ajusta a janela enquanto decodifica
  if (opt.blob && w * h > 5e6 && Math.max(w, h) < 16000) {   // foto grande: bitmap próprio, liberado na hora da troca
    try { const bm = await createImageBitmap(opt.blob); if (!c.live()) { bm.close(); return; } const cv = el('canvas'); cv.width = bm.width; cv.height = bm.height; cv.getContext('2d', { willReadFrequently: true }).drawImage(bm, 0, 0); bm.close(); present(c, cv, w, h, opt); return true; } catch {}
  }
  await i.decode().catch(() => {}); present(c, i, w, h, opt); return true;
}
const uni = () => import('./any.js');
const src = async c => { if (!/^(jpe?g|jfif|jpe|png|bmp)$/.test(c.ext) || c.m.size < 4e5) return [c.url('f')]; const b = await (await fetch(c.url('f'))).blob(), u = URL.createObjectURL(b); c.off.push(() => URL.revokeObjectURL(u)); return [u, b]; };
export const img = c => src(c).then(([u, blob]) => c.live() && load(c, u, { blob, alpha: /^(png|apng|svg|webp|gif|ico|avif)$/.test(c.ext), vector: c.ext === 'svg', dims: c.ext !== 'svg' })).catch(async e => { if (!c.live() || c.ext === 'svg') throw e; return (await uni()).any(c); });  // extensão trocada ou variação rara
async function quick(c) { const i = new Image(); i.src = c.url('t'); try { await i.decode(); if (i.naturalWidth > 200 && c.live() && !c.done) { const d = el('div', 'img'); d.append(i); i.style.width = '100%'; i.style.objectFit = 'contain'; c.show(d, i.naturalWidth, i.naturalHeight, 9); return true; } } catch {} return false; }
export async function wic(c) { try { await wicTry(c, load); } catch (e) { if (!c.live()) return; await (await uni()).any(c); } }
export async function heic(c) { try { await heif(c); } catch (e) { if (!c.live()) return; c.done = false; await wicTry(c, load); } }
async function heif(c) {
  quick(c); const buf = await fetchAll(c), r = await ask(c, 'heif.worker.js', buf.buffer, [buf.buffer]); if (!c.live()) return; c.done = true;
  const cv = el('canvas'); cv.width = r.w; cv.height = r.h; cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(r.px, r.w, r.h), 0, 0); present(c, cv, r.w, r.h);
}
// PSD/PSB: lê só o cabeçalho e a imagem achatada no fim do arquivo, pulando as camadas (rápido mesmo com vários GB).
export async function psd(c) { try { await flat(c); } catch (e) { if (!c.live()) return; await (await uni()).any(c); } }
async function flat(c) {
  const h = await fetchRange(c, 0, 65535), v = new DataView(h.buffer), big = v.getUint16(4) === 2;
  if (v.getUint32(0) !== 0x38425053) throw Error('psd'); const ch = v.getUint16(12), H = v.getUint32(14), W = v.getUint32(18), depth = v.getUint16(22), mode = v.getUint16(24);
  const u32 = async o => { const b = o + 8 <= h.length ? h.subarray(o, o + 8) : await fetchRange(c, o, o + 7); const d = new DataView(b.buffer, b.byteOffset, b.length); return [d.getUint32(0), d.getUint32(4)]; };
  let o = 26; const palLen = (await u32(o))[0], palAt = o + 4; o += 4 + palLen; o += 4 + (await u32(o))[0]; const L = await u32(o); o += big ? 8 + L[0] * 4294967296 + L[1] : 4 + L[0];
  if (![1, 2, 3, 4, 8].includes(mode) || ![8, 16].includes(depth) || W * H > 4e8) throw Error('psd');
  const data = new Uint8Array(Math.min(c.m.size - o, 1.5e9)); for (let p = 0; p < data.length;) { if (!c.live()) return; const b = await fetchRange(c, o + p, Math.min(o + p + (8 << 20), c.m.size) - 1); if (!b.length) break; data.set(b, p); p += b.length; }
  const pal = mode === 2 ? await fetchRange(c, palAt, palAt + 767) : null, r = await ask(c, 'psd.worker.js', { data, W, H, ch, depth, mode, big, pal }, [data.buffer]); if (!c.live()) return;
  const cv = el('canvas'); cv.width = r.w; cv.height = r.h; cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(r.px, r.w, r.h), 0, 0); present(c, cv, r.w, r.h, { alpha: r.alpha, dims: false }); c.sub(`${W} × ${H}`);
}
