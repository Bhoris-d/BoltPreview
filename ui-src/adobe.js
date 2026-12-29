// Arquivos Adobe que não são imagem: páginas do InDesign, projetos do Premiere/After Effects/Audition, paletas e pincéis.
import { t, num } from './i18n.js';
import { zoomable, el, fetchAll, size, thumb } from './util.js';
import { app } from './any.js';
const latin = u => new TextDecoder('latin1').decode(u), base = p => p.split(/[\\/]/).pop(), unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&amp;/g, '&');
const uniq = a => [...new Set(a.filter(Boolean))];

export function summary(c, kind, groups) {
  groups = groups.filter(g => g[1].length); if (!groups.length) throw Error('vazio');
  const d = el('div', 'fold'), h = el('div', 'card'), t = el('div'), i = new Image(), ul = el('ul', 'rows'); i.src = c.url('n'); i.alt = ''; i.onerror = () => i.remove();
  t.append(el('h1', '', c.m.name), el('p', '', `${kind} · ${size(c.m.size)}`)); h.append(i, t);
  for (const [name, list] of groups) { ul.append(el('li', 'sec', `${name} (${num(list.length)})`)); for (const x of list.slice(0, 400)) { const li = el('li'); li.append(el('span', '', x), el('span')); li.firstChild.title = x; ul.append(li); } if (list.length > 400) ul.append(el('li', '', t('more', { n: list.length - 400 }))); }
  d.append(h, ul); c.show(d, 620, 520, 'doc'); c.badge('');
}
async function gunzip(u, max = 250e6) { const r = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), P = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; P.push(value); if ((n += value.length) > max) { r.cancel(); break; } } return new Blob(P).text(); }

export async function prproj(c) {
  const u = await fetchAll(c), x = u[0] === 0x1F ? await gunzip(u) : new TextDecoder().decode(u); if (!c.live()) return;
  const seq = [...x.matchAll(/<Sequence Object(?:UID|ID)="[^>]*>([\s\S]*?)<\/Sequence>/g)].map(m => /<Name>([^<]*)<\/Name>/.exec(m[1])?.[1]).map(s => s && unx(s));
  const med = [...x.matchAll(/<(?:ActualMediaFilePath|FilePath)>([^<]+)</g)].map(m => base(unx(m[1]))).filter(f => /\.\w{2,5}$/.test(f) && !/\.(cfa|pek|ims|prproj)$/i.test(f));
  summary(c, t('premiere'), [[t('sequences'), uniq(seq)], [t('media'), uniq(med)]]);
}
export async function aep(c) {   // RIFX: LIST Item > idta (tipo) + Utf8 (nome)
  const u = await fetchAll(c), d = new DataView(u.buffer), T = new TextDecoder(), tag = p => String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]), comps = [], dirs = [], foot = [], files = [];
  if (tag(0) !== 'RIFX') throw Error('aep');
  const walk = (p, end, item, deep) => { while (p + 8 <= end) { const k = tag(p), n = Math.min(d.getUint32(p + 4), end - p - 8), q = p + 8;
    if (k === 'LIST' && deep < 60) { const t = tag(q); if (t !== 'btdk') walk(q + 4, q + n, t === 'Item' ? {} : t === 'Layr' ? null : item, deep + 1); }
    else if (k === 'idta' && item) item.t = d.getUint16(q);
    else if (k === 'Utf8' && item?.t && !item.done) { item.done = 1; const s = T.decode(u.subarray(q, q + n)); if (s && s !== '-_0_/-') (item.t === 4 ? comps : item.t === 1 ? dirs : foot).push(s); }
    else if (k === 'alas') { const m = /"fullpath"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(T.decode(u.subarray(q, q + n))); if (m) files.push(base(JSON.parse(`"${m[1]}"`))); }
    p = q + n + (n & 1); } };
  walk(12, Math.min(u.length, 8 + d.getUint32(4)), null, 0); summary(c, t('aftereffects'), [[t('comps'), uniq(comps)], [t('media'), uniq([...files, ...foot])], [t('foldersTitle'), uniq(dirs)]]);
}
export async function sesx(c) {
  const x = new TextDecoder().decode(await fetchAll(c)), D = new DOMParser().parseFromString(x, 'text/xml'), tr = [...D.querySelectorAll('audioTrack trackParameters > name, videoTrack trackParameters > name, busTrack trackParameters > name')].map(n => n.textContent), f = [...D.querySelectorAll('files > file')].map(n => base(n.getAttribute('relativePath') || n.getAttribute('absolutePath') || ''));
  const hz = +D.querySelector('session')?.getAttribute('sampleRate'); summary(c, t('audition') + (hz ? ` · ${num(hz / 1000, 1)} kHz` : ''), [[t('tracks'), tr], [t('audioFiles'), uniq(f)]]);
}
// ---------- InDesign: uma imagem por página, quando o documento foi salvo com prévias ----------
export async function indd(c) {
  let u = await fetchAll(c, 1.2e9), xml; if (u[0] === 0x50 && u[1] === 0x4B) { const { unzipSync } = await import('fflate'); const z = unzipSync(u, { filter: f => f.name === 'META-INF/metadata.xml' }); xml = z['META-INF/metadata.xml'] ? latin(z['META-INF/metadata.xml']) : ''; } else xml = latin(u);
  const all = s => [...s.matchAll(/<xmpGImg:image>([\s\S]*?)<\/xmpGImg:image>|xmpGImg:image="([^"]*)"/g)].map(m => (m[1] || m[2]).replace(/&#xA;|\s/g, '')), info = /<xmp:PageInfo>[\s\S]*?<\/xmp:PageInfo>/g; let L = []; for (const m of xml.matchAll(info)) { const a = all(m[0]); if (a.length >= L.length) L = a; }   // a última versão gravada é a atual
  if (L.length < 1) { const a = all(xml); if (a.length) L = [a.sort((x, y) => y.length - x.length)[0]]; } if (!L.length) return app(c);
  const im = (await Promise.all(L.slice(0, 300).map(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; try { await i.decode(); return i; } catch { return null; } }))).filter(Boolean); if (!c.live()) return; if (!im.length || (im.length === 1 && im[0].naturalWidth < 200 && await thumb(c))) return im.length ? undefined : app(c);
  const d = el('div', 'pgs'), W = im[0].naturalWidth, H = im[0].naturalHeight, h = im.length > 1 ? 330 : 560; d.style.setProperty('--h', h + 'px');
  im.forEach((i, n) => { const f = el('figure'); i.alt = t('page', { i: n + 1 }); f.append(i); if (im.length > 1) f.append(el('figcaption', '', n + 1)); d.append(f); });
  zoomable(c, d, z => d.style.setProperty('--h', h * z + 'px'), { max: 4 });
  if (!c.show(d, im.length > 1 ? Math.min(4, im.length) * (h * W / H + 18) + 60 : h * W / H + 48, im.length > 1 ? (im.length > 4 ? 740 : 420) : 610, 'doc')) return; c.sub(t('pages', { n: im.length })); c.badge(t('embedded'));
}
// ---------- paletas de cores ----------
const hx = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const cmyk = (c, m, y, k) => [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
function lab(L, a, b) { const y = (L + 16) / 116, x = y + a / 500, z = y - b / 200, f = t => t ** 3 > .008856 ? t ** 3 : (t - 16 / 116) / 7.787, X = .9642 * f(x), Y = f(y), Z = .8249 * f(z); return [3.1339 * X - 1.6169 * Y - .4906 * Z, -.9788 * X + 1.9161 * Y + .0335 * Z, .0719 * X - .229 * Y + 1.4052 * Z].map(v => v <= .0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - .055); }
const pct = v => Math.round(v * 100);
export async function swatch(c) {
  const u = await fetchAll(c), d = new DataView(u.buffer), out = [], str = (p, n) => { let s = ''; for (let i = 0; i < n; i++) { const k = d.getUint16(p + i * 2); if (k) s += String.fromCharCode(k); } return s; };
  if (d.getUint32(0) === 0x41534546) { let p = 12; for (let n = d.getUint32(8); n-- && p + 6 <= u.length;) { const t = d.getUint16(p), len = d.getUint32(p + 2), q = p + 6; p = q + len; if (t === 0xC001) out.push({ g: str(q + 2, d.getUint16(q)) }); if (t !== 1) continue;
      const nl = d.getUint16(q), name = str(q + 2, nl), o = q + 2 + nl * 2, m = String.fromCharCode(...u.subarray(o, o + 4)).trim(), f = i => d.getFloat32(o + 4 + i * 4);
      if (m === 'RGB') out.push({ name, rgb: [f(0), f(1), f(2)] }); else if (m === 'CMYK') out.push({ name, rgb: cmyk(f(0), f(1), f(2), f(3)), x: `C${pct(f(0))} M${pct(f(1))} Y${pct(f(2))} K${pct(f(3))}` }); else if (m === 'LAB') out.push({ name, rgb: lab(f(0) * 100, f(1), f(2)) }); else if (m === 'Gray') out.push({ name, rgb: [f(0), f(0), f(0)] }); } }
  else if (c.ext === 'aco') { const read = (p, v2) => { const n = d.getUint16(p + 2), L = []; p += 4; for (let i = 0; i < n && p + 10 <= u.length; i++) { const m = d.getUint16(p), w = [2, 4, 6, 8].map(o => d.getUint16(p + o)), A = d.getInt16(p + 4), B = d.getInt16(p + 6); p += 10; let name = ''; if (v2) { const k = d.getUint32(p); name = str(p + 4, k); p += 4 + k * 2; }
        const F = w.map(x => x / 65535); let e; if (m === 0) e = { rgb: F.slice(0, 3) }; else if (m === 2) { const q = F.map(x => 1 - x); e = { rgb: cmyk(...q), x: `C${pct(q[0])} M${pct(q[1])} Y${pct(q[2])} K${pct(q[3])}` }; } else if (m === 7) e = { rgb: lab(w[0] / 100, A / 100, B / 100) }; else if (m === 8) { const g = 1 - w[0] / 10000; e = { rgb: [g, g, g] }; } else if (m === 1) { const [H, S, V] = F, k = i => { const t = (i + H * 6) % 6; return V - V * S * Math.max(0, Math.min(t, 4 - t, 1)); }; e = { rgb: [k(5), k(3), k(1)] }; } if (e) L.push({ name, ...e }); } return [L, p]; };
    const [a, p] = read(0, d.getUint16(0) === 2); let b = []; if (p + 4 < u.length && d.getUint16(p) === 2) b = read(p, true)[0]; out.push(...(b.length ? b : a)); }
  else { const { any } = await import('./any.js'); return any(c); }   // .ase também é o formato do Aseprite
  const N = out.filter(o => o.rgb).length; if (!N) throw Error('paleta'); const r = el('div', 'sw'); for (const o of out) { if (o.g != null) { r.append(el('h2', '', o.g)); continue; } const f = el('figure'), b = el('div'); b.style.background = hx(o.rgb); f.append(b, el('b', '', o.name || hx(o.rgb)), el('span', '', o.x || hx(o.rgb))); f.title = `${o.name} ${hx(o.rgb)}`; r.append(f); }
  c.show(r, Math.min(820, Math.max(520, N * 128 + 40)), Math.min(700, Math.ceil(N / 6) * 132 + 60), 'doc'); c.sub(t('colors', { n: N }));
}
// ---------- pincéis do Photoshop ----------
export async function abr(c) {
  const u = await fetchAll(c), d = new DataView(u.buffer), v = d.getUint16(0), sub = d.getUint16(2), out = []; if (v < 6) throw { friendly: t('oldBrush') }; let p = 4, s = -1, e = 0;
  while (p + 12 <= u.length) { const n = d.getUint32(p + 8); if (latin(u.subarray(p, p + 8)) === '8BIMsamp') { s = p + 12; e = s + n; break; } p += 12 + n; } if (s < 0) throw { friendly: t('noBrush') };
  while (s + 4 < e && out.length < 200) { const n = d.getUint32(s), q = s + 4; s = q + (n + 3 & ~3); let o = q + (sub === 1 ? 47 : 301); if (o + 19 > e) continue; const [t, l, b, r] = [0, 4, 8, 12].map(k => d.getInt32(o + k)), W = r - l, H = b - t, B = d.getUint16(o + 16) / 8, z = u[o + 18]; if (W < 1 || H < 1 || W > 9000 || H > 9000 || ![1, 2].includes(B)) continue; o += 19;
    const row = W * B, px = new Uint8Array(row * H); if (!z) px.set(u.subarray(o, o + row * H)); else { let a = o + H * 2; for (let y = 0; y < H; y++) { const E = a + d.getUint16(o + y * 2); let w = y * row; const w1 = w + row; while (a < E && w < w1) { let k = u[a++]; if (k < 128) { k++; px.set(u.subarray(a, a + Math.min(k, w1 - w)), w); a += k; w += k; } else if (k > 128) { k = 257 - k; px.fill(u[a++], w, Math.min(w1, w + k)); w += k; } } a = E; } }
    const g = Math.max(1, Math.max(W, H) / 180), cv = el('canvas'); cv.width = Math.max(1, W / g | 0); cv.height = Math.max(1, H / g | 0); const x = cv.getContext('2d'), im = x.createImageData(cv.width, cv.height), ink = c.dark ? 242 : 20; for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) { const k = (j * cv.width + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = ink; im.data[k + 3] = px[(j * g | 0) * row + (i * g | 0) * B]; } x.putImageData(im, 0, 0); out.push([cv, `${W} px`]); }
  if (!out.length) throw { friendly: t('noBrush') }; const r = el('div', 'sw br'); for (const [cv, t] of out) { const f = el('figure'), b = el('div'); b.append(cv); f.append(b, el('span', '', t)); r.append(f); } c.show(r, Math.min(820, Math.max(520, out.length * 128 + 40)), Math.min(700, Math.ceil(out.length / 6) * 132 + 60), 'doc'); c.sub(t('brushes', { n: out.length }));
}
