import { t as tr } from './i18n.js';
import * as P from 'pdfjs-dist';
import { zoomable, dragScroll, el, worker, fetchAll, fetchRange, thumb } from './util.js';
let port; export const warm = () => port ??= worker('pdf.worker.js', 'module').then(w => { P.GlobalWorkerOptions.workerPort = w; return w; });
export async function pdf(c, data) {
  const head = data || await fetchRange(c, 0, 1023); if (!new TextDecoder('latin1').decode(head.subarray(0, 1024)).includes('%PDF')) { if (/^%!PS|^\xC5\xD0/.test(String.fromCharCode(...head.subarray(0, 4)))) return (await import('./any.js')).eps(c); if (await thumb(c)) return; throw { friendly: c.ext === 'ai' ? tr('aiNoPdf') : tr('badPdf') }; }
  await warm(); const opt = { cMapUrl: 'pdf/cmaps/', cMapPacked: true, standardFontDataUrl: 'pdf/fonts/', wasmUrl: 'pdf/wasm/', iccUrl: 'pdf/iccs/', useWorkerFetch: false, isEvalSupported: false, enableXfa: false };
  if (data) opt.data = data; else if (c.m.size > 6e6) { const t = new P.PDFDataRangeTransport(c.m.size, null); t.requestDataRange = (a, b) => fetchRange(c, a, b - 1).then(d => t.onDataRange(a, d)).catch(() => {}); Object.assign(opt, { range: t, rangeChunkSize: 1 << 19, disableAutoFetch: true, disableStream: true }); }
  else opt.data = await fetchAll(c); if (!c.live()) return;
  const task = P.getDocument(opt); c.off.push(() => task.destroy()); task.onPassword = () => { task.destroy(); c.lock = true; };
  let doc; try { doc = await task.promise; } catch (e) { throw c.lock || e?.name === 'PasswordException' ? { friendly: tr('lockedPdf') } : e; }
  const n = doc.numPages, p1 = await doc.getPage(1), v1 = p1.getViewport({ scale: 1 }); if (!c.live()) return;
  if (/^ait?$/.test(c.ext) && !data) { const t = (await p1.getTextContent()).items.map(i => i.str).join(' '); if (/without PDF Content/i.test(t) && await (await import('./any.js')).aiThumb(c)) return; if (!c.live()) return; }
  const root = el('div', 'pdf'), side = el('div', 'thumbs'), main = el('div', 'pages'), multi = n > 1, sz = Array(n).fill([v1.width, v1.height]), big = [], small = []; if (multi) root.append(side); else root.style.gridTemplateColumns = 'minmax(0,1fr)'; root.append(main);
  const dpr = devicePixelRatio || 1; let W = 0;
  const box = (parent, i) => { const d = el('div', 'pg'); d.dataset.i = i; d.style.aspectRatio = `${sz[i][0]}/${sz[i][1]}`; parent.append(d); return d; };
  for (let i = 0; i < n; i++) { big.push(box(main, i)); if (multi) { const b = el('button'); side.append(b); small.push(box(b, i)); b.append(String(i + 1)); b.setAttribute('aria-label', tr('page', { i: i + 1 })); b.onmousedown = e => e.preventDefault(); b.onclick = () => go(i); } }
  async function draw(d, w) {
    if (d.w === w) return; d.w = w; d.job?.cancel(); const i = +d.dataset.i, pg = await doc.getPage(i + 1); if (!c.live() || d.w !== w) return;
    const b = pg.getViewport({ scale: 1 }); if (b.width !== sz[i][0] || b.height !== sz[i][1]) { sz[i] = [b.width, b.height]; for (const x of [big[i], small[i]]) if (x) x.style.aspectRatio = `${b.width}/${b.height}`; }
    let s = w * dpr / b.width; s = Math.min(s, Math.sqrt(24e6 / (b.width * b.height))); const v = pg.getViewport({ scale: s }), cv = el('canvas'); cv.width = Math.ceil(v.width); cv.height = Math.ceil(v.height);
    d.job = pg.render({ canvas: cv, viewport: v }); try { await d.job.promise; } catch (e) { if (e?.name !== 'RenderingCancelledException') d.w = 0; return; } if (d.w === w && c.live()) d.replaceChildren(cv);
  }
  const io = new IntersectionObserver(es => es.forEach(e => { e.target.vis = e.isIntersecting; if (e.isIntersecting) draw(e.target, W); else if (e.target.w) { e.target.job?.cancel(); e.target.w = 0; e.target.replaceChildren(); } }), { root: main, rootMargin: '700px' });
  const is = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && draw(e.target, 88)), { root: side, rootMargin: '200px' });
  let held = 0, zf = 1; const fit = () => { const w = Math.floor((main.clientWidth - 28) * zf); if (w < 40 || w === W) return; W = w; big.forEach(d => { d.style.width = w + 'px'; if (d.vis) draw(d, w); }); };
  let t; const ro = new ResizeObserver(() => { if (!W) fit(); else { big.forEach(d => d.style.width = (main.clientWidth - 28) * zf + 'px'); clearTimeout(t); t = setTimeout(fit, 120); } });
  c.off.push(() => { io.disconnect(); is.disconnect(); ro.disconnect(); clearTimeout(t); });
  zoomable(c, main, z => { zf = z; const w = (main.clientWidth - 28) * z; big.forEach(d => d.style.width = w + 'px'); clearTimeout(t); t = setTimeout(fit, 140); }, { keep: (x, y) => {   // redesenha nítido quando o zoom para
    const p = big.find(d => d.getBoundingClientRect().bottom > y) || big[n - 1], a = p.getBoundingClientRect(), fx = (x - a.left) / a.width, fy = (y - a.top) / a.height; return () => { held = performance.now() + 60; const b = p.getBoundingClientRect(); main.scrollBy(b.left + fx * b.width - x, b.top + fy * b.height - y); }; } }); dragScroll(main);
  const h = c.m.sh * .86 - 44, extra = multi ? 124 : 0, land = v1.width > v1.height; let pw = Math.min(land ? c.m.sw * .7 : (h - 28) * v1.width / v1.height * (multi ? 1.12 : 1), c.m.sw * .8 - extra - 40), ph = Math.min(h, pw * v1.height / v1.width + 28);
  W = 0; const first = draw(big[0], Math.floor(pw)); await Promise.race([first, new Promise(r => setTimeout(r, 400))]); // a 1ª página já aparece pronta
  if (!c.show(root, pw + 28 + extra + 12, ph, 'doc')) return; ro.observe(main); big.forEach(d => io.observe(d)); small.forEach(d => is.observe(d));
  // Vai para uma página. A escolhida fica marcada mesmo quando a rolagem não chega até o topo dela (últimas páginas).
  const light = i => { mark.i = i; side.querySelector('.on')?.classList.remove('on'); const b = side.children[i]; b.classList.add('on'); b.scrollIntoView({ block: 'nearest' }); c.sub(tr('pageOf', { i: i + 1, n })); };
  const go = i => { i = Math.max(0, Math.min(n - 1, i)); held = performance.now() + 250; main.scrollTo({ top: big[i].offsetTop - main.offsetTop - 10 }); light(i); };
  if (multi) c.keys = k => { const i = mark.i || 0, to = { ArrowDown: i + 1, PageDown: i + 1, ArrowUp: i - 1, PageUp: i - 1, Home: 0, End: n - 1 }[k]; if (to == null) return false; go(to); return true; };
  const mark = () => { if (!multi || performance.now() < held) return; const y = main.scrollTop + main.clientHeight * .4 + main.offsetTop; let i = big.findIndex(d => d.offsetTop + d.offsetHeight > y); if (i < 0) i = n - 1; if (i === mark.i) return; light(i); };
  main.onscroll = mark; mark(); if (!multi) c.sub(tr('pages', { n: 1 }));
}
