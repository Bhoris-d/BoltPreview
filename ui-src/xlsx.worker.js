import * as X from 'xlsx';
onmessage = ({ data: { u, text, dateFormat, sep = [',', '.'] } }) => { try {
  const N = 600, M = 80, o = { sheetRows: N + 1, cellNF: false, cellHTML: false, cellFormula: false, dateNF: dateFormat }, wb = text != null ? X.read(text, { ...o, type: 'string', raw: true }) : X.read(u, { ...o, type: 'array' });
  const vis = wb.SheetNames.filter((n, i) => !wb.Workbook?.Sheets?.[i]?.Hidden && wb.Sheets[n]);
  postMessage(vis.map(name => { const s = wb.Sheets[name], full = s['!fullref'] || s['!ref']; if (!s['!ref']) return { name, cols: 0, rows: [] };
    const e = X.utils.decode_range(s['!ref']).e, tot = X.utils.decode_range(full).e.r + 1, R = Math.min(e.r + 1, N), rows = []; let cols = 0, last = 0;
    for (let y = 0; y < R; y++) { const row = []; for (let x = 0; x <= Math.min(e.c, M - 1); x++) { const c = s[X.utils.encode_cell({ r: y, c: x })]; if (c && c.t !== 'z') { let w = String(c.w ?? c.v ?? ''); if (c.t === 'n' && /^[^a-z/:]*\d[^a-z/:]*$/i.test(w.replace('R$', ''))) w = w.replace(/[.,]/g, k => k === '.' ? sep[1] : sep[0]); row[x] = [w, c.t === 'n' ? 1 : 0]; if (row[x][0]) { cols = Math.max(cols, x + 1); last = y + 1; } } } rows.push(row); }
    rows.length = last; for (const m of s['!merges'] || []) { if (m.s.r >= last || m.s.c >= cols) continue; const er = Math.min(m.e.r, last - 1), ec = Math.min(m.e.c, cols - 1); for (let y = m.s.r; y <= er; y++) for (let x = m.s.c; x <= ec; x++) if (y !== m.s.r || x !== m.s.c) rows[y][x] = 0; (rows[m.s.r][m.s.c] ||= ['', 0])[2] = [ec - m.s.c + 1, er - m.s.r + 1]; }
    return { name, cols, rows, more: tot > R && last === R }; }));
} catch (e) { postMessage({ error: String(e) }); } };
