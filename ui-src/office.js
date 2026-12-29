import { t as tr, locale, dateFormat } from './i18n.js';
import { renderAsync } from 'docx-preview'; import { zoomable, dragScroll, el, fetchAll, ask, decodeText } from './util.js';
export async function docx(c) {
  const u = await fetchAll(c, 150e6), root = el('div', 'doc'), sh = root.attachShadow({ mode: 'open' }), css = el('style'), st = el('div'), body = el('div'); css.textContent = '.docx-wrapper{background:none!important;padding:16px!important}.docx-wrapper>section.docx{box-shadow:0 1px 5px #0003!important;margin-bottom:14px!important}:host{color-scheme:light;color:#000}'; sh.append(st, css, body);
  await renderAsync(new Blob([u]), body, st, { useBase64URL: true, renderAltChunks: false, experimental: false }); const p = body.querySelector('section'); const w = p ? parseFloat(p.style.width) * (/pt$/.test(p.style.width) ? 96 / 72 : 1) || 794 : 794;
  if (!c.show(root, w + 48, c.m.sh, 'doc')) return; let z = 1; const fit = () => { body.style.zoom = Math.max(.4, Math.min(2.2, (root.clientWidth - 6) / (w + 34))) * z; }, ro = new ResizeObserver(fit); zoomable(c, root, v => { z = v; fit(); }); dragScroll(root); ro.observe(root); c.off.push(() => ro.disconnect());
}
export async function pptx(c) {
  const { init } = await import('pptx-preview'), u = await fetchAll(c, 300e6); if (!c.live()) return; const root = el('div', 'ppt'), box = el('div'); root.append(box);
  const W = Math.min(960, Math.round(c.m.sw * .7)), v = init(box, { width: W, height: Math.round(W * 9 / 16) }); c.off.push(() => { try { v.destroy?.(); } catch {} }); await v.preview(u.buffer); const s = box.querySelectorAll('.pptx-preview-slide-wrapper'); if (!s.length) throw Error('pptx');
  if (!c.show(root, W + 14, s[0].offsetHeight || W * 9 / 16 + 40, 'doc')) return; const wr = box.querySelector('.pptx-preview-wrapper'); if (wr) { wr.style.height = 'auto'; wr.style.background = 'none'; wr.style.overflow = 'visible'; }
  const h = parseFloat(s[0].style.height) || W * 9 / 16; c.fit(W + 14, Math.min(h * (s.length > 1 ? 1.25 : 1) + 20, c.m.sh), 'doc'); let z = 1; const fit = () => { box.style.zoom = (root.clientWidth - 2) / (W + 2) * z; }, ro = new ResizeObserver(fit); zoomable(c, root, v => { z = v; fit(); }); dragScroll(root); ro.observe(root); c.off.push(() => ro.disconnect()); c.sub(tr('slides', { n: s.length }));
}
const col = n => { let s = ''; for (n++; n; n = (n - 1) / 26 | 0) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
export async function sheet(c) {
  const csv = /^(csv|tsv)$/.test(c.ext), u = await fetchAll(c, 120e6), r = await ask(c, 'xlsx.worker.js', csv ? { text: decodeText(u.subarray(0, 4e6)) } : { u, dateFormat, sep: ['group', 'decimal'].map(k => new Intl.NumberFormat(locale).formatToParts(12345.6).find(p => p.type === k).value) }, csv ? [] : [u.buffer], 60000); if (!c.live()) return;
  const root = el('div', 'sheet'), t = el('div', 't'), tabs = el('div', 'tabs'); root.append(t); if (r.length > 1) root.append(tabs);
  const show = i => { const s = r[i], tb = el('table'), hd = el('tr'); hd.append(el('th')); for (let x = 0; x < s.cols; x++) hd.append(el('th', '', col(x))); tb.append(hd);
    s.rows.forEach((row, y) => { const tr = el('tr'); tr.append(el('th', '', y + 1)); for (let x = 0; x < s.cols; x++) { const v = row[x], td = el('td', v?.[1] ? 'n' : '', v ? v[0] : ''); if (v?.[0].length > 45) td.title = v[0]; if (v?.[2]) { if (v[2][0] > 1) td.colSpan = v[2][0]; if (v[2][1] > 1) td.rowSpan = v[2][1]; } if (v !== 0) tr.append(td); } tb.append(tr); });
    t.replaceChildren(tb); if (!s.rows.length) t.replaceChildren(el('div', 'note', tr('emptySheet'))); if (s.more) t.append(el('div', 'note', tr('firstRows', { n: s.rows.length }))); t.scrollTo(0, 0); [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j)); };
  r.forEach((s, i) => { const b = el('button', '', s.name); b.onclick = () => show(i); tabs.append(b); }); let z = 1; zoomable(c, t, v => { z = v; if (t.firstChild) t.firstChild.style.zoom = v; }, { max: 4 }); const show0 = show, f = Math.max(0, r.findIndex(s => s.rows.length)); [...tabs.children].forEach((b, i) => b.onclick = () => { show0(i); t.firstChild.style.zoom = z; }); show(f); const s = r[f]; c.show(root, Math.max(620, Math.min(1200, s.cols * 105 + 60)), Math.max(300, Math.min(760, s.rows.length * 27 + 80)), 'doc');
}
