// Sample BoltPreview plugin: reads a text DXF and returns an SVG.
// Exemplo de plugin do BoltPreview: lê um DXF de texto e devolve um SVG.
BoltPreview.preview(async file => {
  const text = new TextDecoder('windows-1252').decode(await file.bytes());
  if (text.startsWith('AutoCAD Binary')) throw Error('Binary DXF is not supported');
  const lines = text.split(/\r?\n/), pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i]), lines[i + 1].trim()]);

  // Collect the entities / separa as entidades da seção ENTITIES
  let inside = false, cur = null; const ents = [];
  for (const [code, value] of pairs) {
    if (code === 2 && value === 'ENTITIES') { inside = true; continue; }
    if (!inside) continue;
    if (code === 0) { if (value === 'ENDSEC') break; ents.push(cur = { type: value, v: [] }); } else if (cur) cur.v.push([code, value]);
  }

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const out = [];
  const see = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, -y); y1 = Math.max(y1, -y); };
  const num = (e, c) => Number(e.v.find(p => p[0] === c)?.[1] ?? 0), rad = a => a * Math.PI / 180;
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const poly = (pts, closed) => { pts.forEach(p => see(...p)); if (pts.length > 1) out.push(`<path d="M${pts.map(p => `${p[0]} ${-p[1]}`).join('L')}${closed ? 'Z' : ''}"/>`); };
  let old = null;
  for (const e of ents) {
    if (e.type === 'LINE') poly([[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)]]);
    else if (e.type === 'CIRCLE') { const x = num(e, 10), y = num(e, 20), r = num(e, 40); see(x - r, y - r); see(x + r, y + r); out.push(`<circle cx="${x}" cy="${-y}" r="${r}"/>`); }
    else if (e.type === 'ARC') { const x = num(e, 10), y = num(e, 20), r = num(e, 40), a = num(e, 50); let b = num(e, 51); if (b <= a) b += 360; const n = Math.max(2, Math.ceil((b - a) / 4)); poly(Array.from({ length: n + 1 }, (_, i) => { const t = rad(a + (b - a) * i / n); return [x + r * Math.cos(t), y + r * Math.sin(t)]; })); }
    else if (e.type === 'LWPOLYLINE') { const pts = []; for (const [c, v] of e.v) if (c === 10) pts.push([Number(v), 0]); else if (c === 20 && pts.length) pts[pts.length - 1][1] = Number(v); poly(pts, num(e, 70) & 1); }
    else if (e.type === 'POLYLINE') old = { pts: [], closed: num(e, 70) & 1 };
    else if (e.type === 'VERTEX' && old) old.pts.push([num(e, 10), num(e, 20)]);
    else if (e.type === 'SEQEND' && old) { poly(old.pts, old.closed); old = null; }
    else if (e.type === 'TEXT' || e.type === 'MTEXT') { const x = num(e, 10), y = num(e, 20), h = num(e, 40) || 1, s = (e.v.find(p => p[0] === 1)?.[1] || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;|[{}]/g, ''); see(x, y); see(x + s.length * h * .6, y + h); out.push(`<text x="${x}" y="${-y}" font-size="${h}">${esc(s)}</text>`); }
  }
  if (!out.length) throw Error('No 2D drawing found');
  const w = (x1 - x0) || 1, h = (y1 - y0) || 1, m = Math.max(w, h) * .04, line = Math.max(w, h) / 700;
  return { type: 'file', format: 'svg', data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}" width="${1000 * w / Math.max(w, h)}" height="${1000 * h / Math.max(w, h)}"><rect x="${x0 - m}" y="${y0 - m}" width="${w + 2 * m}" height="${h + 2 * m}" fill="#fff"/><g fill="none" stroke="#111" stroke-width="${line}" stroke-linejoin="round" stroke-linecap="round">${out.join('').replace(/<text/g, '<text fill="#111" stroke="none" font-family="sans-serif"')}</g></svg>` };
});
