// Plugins: cada um é uma pasta com plugin.json + main.js. Roda num worker isolado, sem rede, sem DOM e sem acesso ao app;
// recebe só o arquivo aberto e devolve dados, que os leitores do próprio BoltPreview desenham.
import { t as tr, pick } from './i18n.js';
import { el, size, fetchAll, fetchRange } from './util.js';
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/, FILE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*){0,4}$/, TYPES = /\.(js|json|wasm|txt|md|png|jpg|svg|bin|data|csv)$/i, VERSAO_API = 1;
let list, map;
const arr = v => Array.isArray(v) ? v : [];
export function check(m) {   // valida o plugin.json
  if (!m || typeof m !== 'object') throw { friendly: tr('badManifest') };
  if (!ID.test(m.id || '')) throw { friendly: tr('badId') };
  if (m.api !== VERSAO_API) throw { friendly: tr('badApi') };
  const ext = arr(m.extensions).map(e => String(e).toLowerCase().replace(/^\./, '')).filter(e => /^[a-z0-9_-]{1,16}$/.test(e)); if (!ext.length) throw { friendly: tr('noExt') };
  return { id: m.id, name: (pick(m.name) || m.id).slice(0, 60), version: String(m.version || '').slice(0, 20), author: String(m.author || '').slice(0, 60), license: String(m.license || '').slice(0, 40), description: pick(m.description).slice(0, 240), extensions: ext };
}
export async function installed(fresh) {
  if (list && !fresh) return list; list = []; map = {};
  try { for (const { id, manifest } of await (await fetch('plugins.json')).json()) try { const m = check(JSON.parse(manifest)); if (m.id !== id) continue; list.push(m); for (const e of m.extensions) map[e] ??= m; } catch {} } catch {}
  return list;
}
export const forExt = async e => { await installed(); return map[e]; };

const PRELUDE = `(() => { const g = globalThis, post = g.postMessage.bind(g), wait = new Map(); let n = 0, fn;
for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'postMessage']) { for (let o = g; o; o = Object.getPrototypeOf(o)) try { delete o[k]; } catch {} try { Object.defineProperty(g, k, { value: k === 'importScripts' ? () => { throw Error('bloqueado'); } : k === 'navigator' ? Object.freeze({ userAgent: 'BoltPreview', language: 'pt-BR', hardwareConcurrency: 4 }) : undefined, configurable: false, writable: false }); } catch {} }
const call = (op, a) => new Promise((ok, no) => { wait.set(++n, [ok, no]); post({ op, n, a }); });
g.BoltPreview = Object.freeze({ api: 1, preview(f) { fn = f; }, asset: p => call('asset', [p]) });
g.addEventListener('message', async e => { e.stopImmediatePropagation(); const d = e.data; if (d.n) { const w = wait.get(d.n); wait.delete(d.n); return d.error ? w[1](Error(d.error)) : w[0](d.v); }
  try { if (!fn) throw Error('o main.js não chamou BoltPreview.preview'); const r = await fn(Object.freeze({ ...d.file, bytes: () => call('bytes', []), read: (a, b) => call('read', [a, b]) })); post({ op: 'done', r }); } catch (x) { post({ op: 'done', error: String(x && x.message || x) }); } }); })();\n`;
const asset = async (id, p) => { if (!FILE.test(p)) throw Error('caminho inválido'); const r = await fetch(`p/${id}/${p}`); if (!r.ok) throw Error('arquivo do plugin não encontrado: ' + p); return r.arrayBuffer(); };

export async function run(c, p, raw) {
  const code = await asset(p.id, 'main.js'), url = URL.createObjectURL(new Blob([PRELUDE, code], { type: 'text/javascript' })), w = new Worker(url); let t;
  const end = () => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); }; c.off.push(end);
  const r = await new Promise((ok, no) => { t = setTimeout(() => no(Error('demorou mais de 60 s')), 60000); w.onerror = e => no(Error(e.message));
    w.onmessage = async ({ data: d }) => { if (d.op === 'done') return d.error ? no(Error(d.error)) : ok(d.r); let v, error; try { v = d.op === 'asset' ? await asset(p.id, String(d.a[0])) : d.op === 'bytes' ? (raw ? raw.slice() : await fetchAll(c, 600e6)) : d.op === 'read' ? (raw ? raw.slice(d.a[0], d.a[1]) : await fetchRange(c, +d.a[0], +d.a[1] - 1)) : null; } catch (e) { error = String(e?.friendly || e?.message || e); } w.postMessage({ n: d.n, v, error }); };
    w.postMessage({ file: { name: c.m.name, extension: c.ext, size: raw ? raw.length : c.m.size, dark: c.dark } }); }).finally(end);
  if (!c.live()) return; return draw(c, r);
}
async function draw(c, r) {
  if (!r || typeof r !== 'object') throw Error('o plugin não devolveu uma prévia'); const u8 = d => d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new TextEncoder().encode(String(d ?? ''));
  if (r.type === 'pixels') { const w = r.width | 0, h = r.height | 0, px = u8(r.data); if (w < 1 || h < 1 || w * h > 1e8 || px.length !== w * h * 4) throw Error('imagem com tamanho errado'); const cv = el('canvas'); cv.width = w; cv.height = h; cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); return (await import('./image.js')).present(c, cv, w, h, { alpha: !!r.alpha }); }
  if (r.type === 'list') return (await import('./adobe.js')).summary(c, String(r.title || tr('content')).slice(0, 80), arr(r.groups).slice(0, 30).map(g => [String(g.name), arr(g.items).slice(0, 5000).map(String)]));
  if (r.type === 'file') { const f = String(r.format || '').toLowerCase(), d = u8(r.data); if (!/^[a-z0-9]{1,8}$/.test(f)) throw Error('formato inválido'); const u = URL.createObjectURL(new Blob([d], { type: f === 'svg' ? 'image/svg+xml' : '' })), old = c.url; c.off.push(() => URL.revokeObjectURL(u)); c.data = d; c.m = { ...c.m, size: d.length }; c.ext = f; c.url = k => k === 'f' ? u : old(k); return c.builtin(f); }
  throw Error('tipo de prévia desconhecido: ' + r.type);
}

// ---------- instalação: o espaço num .boltplugin mostra o que é e oferece instalar ----------
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const info = m => [[m.version && tr('pVersion', { v: m.version }), m.author && tr('pAuthor', { v: m.author }), m.license && tr('pLicense', { v: m.license })].filter(Boolean).join(' · '), tr('opens', { v: m.extensions.map(e => '.' + e).join(', ') })];
export async function plugin(c) {
  const { unzipSync } = await import('fflate'); let z, m; try { z = unzipSync(await fetchAll(c, 120e6)); } catch { throw { friendly: tr('brokenZip') }; }
  const files = Object.entries(z).filter(([n]) => !n.endsWith('/') && !/(^|\/)(__MACOSX|\.DS_Store)/.test(n)); const bad = files.find(([n]) => !FILE.test(n) || !TYPES.test(n)); if (bad) throw { friendly: tr('badFile', { f: bad[0].slice(0, 80) }) };
  if (!z['plugin.json'] || !z['main.js']) throw { friendly: tr('missing') }; try { m = JSON.parse(new TextDecoder().decode(z['plugin.json'])); } catch { throw { friendly: tr('badManifest') }; } m = check(m);
  const old = (await installed(true)).find(p => p.id === m.id), d = el('div', 'hi'), b = el('button', 'go', old ? tr('update') : tr('install')), row = el('div', 'row'); d.append(el('h1', '', m.name)); if (m.description) d.append(el('p', '', m.description)); for (const t of info(m)) if (t) d.append(el('p', 'fine', t)); if (old) d.append(el('p', 'fine', tr('current', { v: old.version })));
  d.append(el('p', 'fine', tr('isolated'))); row.append(b); d.append(row); c.kind = '';
  b.onclick = async () => { b.disabled = true; b.textContent = tr('installing'); c.host('plugin-inicio|' + m.id); for (const [n, u] of files) { let o = 0; do { c.host(`plugin-arquivo|${m.id}|${n}|${b64(u.subarray(o, o + 1572864))}`); o += 1572864; await new Promise(r => setTimeout(r)); } while (o < u.length); } c.host('plugin-fim|' + m.id); };
  c.show(d, 560, 380, 'doc');
}
export async function screen(stage, host, note) {
  const L = await installed(true), d = el('div', 'plug'), top = el('div', 'hi'), row = el('div', 'row'), a = el('button', 'alt', tr('openFolder')), g = el('button', 'go', tr('close')); top.append(el('h1', '', tr('plugins'))); if (note) top.append(el('p', 'by', note));
  top.append(el('p', '', L.length ? tr('another') : tr('none'))); const ul = el('ul', 'rows');
  for (const m of L) { const li = el('li'), t = el('div'), x = el('button', '', tr('remove')); t.append(el('b', '', m.name)); for (const s of info(m)) if (s) t.append(el('p', '', s)); x.setAttribute('aria-label', `${tr('remove')}: ${m.name}`); let sure = false; x.onclick = () => { if (!sure) { sure = true; x.textContent = tr('confirm'); x.classList.add('warn'); return; } host('plugin-remover|' + m.id); }; li.append(t, x); ul.append(li); }
  a.onclick = () => host('plugin-pasta'); g.onclick = () => host('close'); row.append(a, g); const bot = el('div', 'hi'); bot.append(row); d.append(top, ul, bot); stage.replaceChildren(d);
}
