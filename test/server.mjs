// Imita o lado Windows (mesmas rotas e tamanhos de pedaço) para testar a interface no Chromium.
import http from 'http'; import fs from 'fs'; import path from 'path';
export const docs = {}; const UI = new URL('../ui/', import.meta.url).pathname, conv = process.env.CONV || '/home/claude/espiar/test/out/';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp4': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg' };
export const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.slice(1).split('?')[0]), k = u[1] === '/' ? u[0] : 0, no = () => { r.writeHead(404); r.end(); };
  if (u === 'plugins.json') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify(fs.existsSync('/tmp/plug') ? fs.readdirSync('/tmp/plug').map(id => ({ id, manifest: fs.readFileSync(`/tmp/plug/${id}/plugin.json`, 'utf8') })) : [])); }
  if (k === 'p') { const f = '/tmp/plug/' + u.slice(2); if (!fs.existsSync(f)) return no(); r.writeHead(200, { 'content-type': 'application/octet-stream' }); return r.end(fs.readFileSync(f)); }
  if (!k) { const f = UI + (u || 'index.html'); if (!fs.existsSync(f)) return no(); r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); return r.end(fs.readFileSync(f)); }
  const p = docs[parseInt(u.slice(2))]; if (!p) return no();
  if (k === 'f') { const S = fs.statSync(p).size, h = { 'content-type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' }; const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); if (!m) { r.writeHead(200, h); return r.end(fs.readFileSync(p)); }
    const a = +m[1]; if (a >= S) { r.writeHead(416, { 'content-range': `bytes */${S}` }); return r.end(); } const n = Math.min(m[2] ? m[2] - a + 1 : 2 << 20, 16 << 20, S - a), b = Buffer.alloc(n), fd = fs.openSync(p); fs.readSync(fd, b, 0, n, a); fs.closeSync(fd); r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${a + n - 1}/${S}`, 'content-length': n }); return r.end(b); }
  if (k === 'd') { const L = fs.readdirSync(p, { withFileTypes: true }).map(e => [e.name, e.isDirectory() ? -1 : fs.statSync(p + '/' + e.name).size]); r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ files: L.filter(x => x[1] >= 0).length, dirs: L.filter(x => x[1] < 0).length, total: L.reduce((a, x) => a + Math.max(0, x[1]), 0), list: L })); }
  const c = conv + path.basename(p) + '.' + k; if (!fs.existsSync(c)) return no(); r.writeHead(200, { 'content-type': 'image/bmp', 'cache-control': 'no-store' }); r.end(fs.readFileSync(c));
});
