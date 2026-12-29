import { t as tr, num } from './i18n.js';
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const size = n => { if (n < 1024) return n + ' B'; const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; do { n /= 1024; i++; } while (n >= 1024 && i < 3); return num(n, n < 10 ? 1 : 0) + ' ' + u[i]; };
export async function fetchRange(c, a, b) { if (c.data) return c.data.slice(a, b + 1); const r = await fetch(c.url('f'), { headers: { Range: `bytes=${a}-${b}` } }); if (!r.ok) throw Error('leitura ' + r.status); return new Uint8Array(await r.arrayBuffer()); }
export async function fetchAll(c, max = 400e6) {
  if (c.data) return c.data.slice();
  if (c.m.size > max) throw { friendly: tr('tooBig') };
  const out = new Uint8Array(c.m.size), P = 8 << 20;
  for (let o = 0; o < out.length;) { if (!c.live()) throw Error('cancelado'); const p = await fetchRange(c, o, Math.min(o + P, out.length) - 1); if (!p.length) break; out.set(p, o); o += p.length; }
  return out;
}
export function decodeText(u) {
  if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u);
  let n = u.length; while (n > 0 && n > u.length - 4 && (u[n - 1] & 0xC0) === 0x80) n--; if (n > 0 && u[n - 1] >= 0xC0) n--; // não corta um caractere no meio
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u.length > 1e6 ? u.subarray(0, n) : u); } catch { return new TextDecoder('windows-1252').decode(u); }
}
// Workers a partir de blob: não dependem de o WebView interceptar o carregamento do worker.
const src = {};
export async function worker(file, type) { src[file] ??= fetch(file).then(r => r.blob()).then(b => URL.createObjectURL(new Blob([b], { type: 'text/javascript' }))); return new Worker(await src[file], { type }); }
export async function ask(c, file, msg, transfer = [], ms = 90000) {
  const w = await worker(file); return new Promise((ok, no) => {
    const end = f => v => { clearTimeout(t); w.terminate(); f(v); }, t = setTimeout(() => end(no)({ friendly: tr('tooSlow') }), ms); c.off.push(() => { clearTimeout(t); w.terminate(); });
    w.onmessage = e => e.data?.error ? end(no)(Error(e.data.error)) : end(ok)(e.data); w.onerror = e => end(no)(e); w.postMessage(msg, transfer);
  });
}
export async function thumb(c, note) {
  const img = new Image(); img.src = c.url('t');
  try { await img.decode(); } catch { return false; }
  if (img.naturalWidth < 200) return false;
  const d = el('div', 'img'); d.append(img); if (c.show(d, img.naturalWidth, img.naturalHeight)) c.badge(note || tr('winThumb') + ' · ' + size(c.m.size)); return true;
}
export const wic = (c, load) => load(c, c.url('i'), { wait: true, alpha: /tif|dds|png|emf|wmf/.test(c.ext) });   // leitor do próprio Windows
// Ctrl + roda (ou pinça no touchpad) e Ctrl + / - / 0: zoom que mantém no lugar o ponto sob o cursor. Com zoom, dá para arrastar.
export function zoomable(c, sc, apply, { max = 6, keep, note = '' } = {}) {
  let z = 1; const to = (nz, x, y) => {
    nz = Math.max(.5, Math.min(max, nz)); if (Math.abs(nz - 1) < .03) nz = 1; if (nz === z) return; const r = sc.getBoundingClientRect(); x ??= r.left + r.width / 2; y ??= r.top + r.height / 2;
    const mx = x - r.left, my = y - r.top, k = nz / z, sx = sc.scrollLeft, sy = sc.scrollTop, back = keep?.(x, y); z = nz; apply(z);
    if (back) back(); else sc.scrollTo((sx + mx) * k - mx, (sy + my) * k - my); sc.classList.toggle('grab', z > 1); c.badge(z === 1 ? note : Math.round(z * 100) + '%');
  };
  sc.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); to(z * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * (Math.abs(e.deltaY) < 40 ? .01 : .0018)), e.clientX, e.clientY); }, { passive: false });
  c.zoomKey = d => to(d ? z * 1.2 ** d : 1); return () => z;
}
export function dragScroll(sc) { sc.addEventListener('pointerdown', e => { if (e.button || !sc.classList.contains('grab')) return; const x = e.clientX + sc.scrollLeft, y = e.clientY + sc.scrollTop, mv = v => sc.scrollTo(x - v.clientX, y - v.clientY), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }); }
