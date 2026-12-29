// Imagem composta do PSD -> RGBA, reduzida para no máximo 4000 px.
onmessage = ({ data: { data: d, W, H, ch, depth, mode, big, pal } }) => {
  try {
    const comp = d[0] << 8 | d[1], B = depth / 8, row = W * B, n = mode === 4 ? 4 : mode === 3 ? 3 : 1, hasA = ch > n && mode !== 2, use = n + (hasA ? 1 : 0), step = Math.max(1, Math.ceil(Math.max(W, H) / 4000)), w = Math.floor(W / step), h = Math.floor(H / step);
    if (comp > 1) throw Error('compressão ' + comp);
    const planes = Array.from({ length: use }, () => new Uint8Array(w * h)), line = new Uint8Array(row); let p = 2; const lens = [];
    if (comp) { for (let i = 0; i < ch * H; i++) { lens.push(big ? (d[p] << 24 | d[p + 1] << 16 | d[p + 2] << 8 | d[p + 3]) >>> 0 : d[p] << 8 | d[p + 1]); p += big ? 4 : 2; } }
    for (let c = 0; c < use; c++) for (let y = 0; y < H; y++) {
      const need = y % step === 0 && y / step < h, len = comp ? lens[c * H + y] : row;
      if (need) {
        let s = line; if (comp) { let q = p, o = 0; const e = p + len; while (q < e && o < row) { let k = d[q++]; if (k < 128) { k++; line.set(d.subarray(q, q + Math.min(k, row - o)), o); q += k; o += k; } else if (k > 128) { k = 257 - k; line.fill(d[q++], o, o + k); o += k; } } } else s = d.subarray(p, p + row);
        const out = planes[c], b = y / step * w; for (let x = 0; x < w; x++) out[b + x] = s[x * step * B];
      } p += len;
    }
    const px = new Uint8ClampedArray(w * h * 4), [a, b2, c2, k] = planes; let alpha = false;
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      if (mode === 3) { px[j] = a[i]; px[j + 1] = b2[i]; px[j + 2] = c2[i]; } else if (mode === 4) { const K = k[i] / 255; px[j] = a[i] * K; px[j + 1] = b2[i] * K; px[j + 2] = c2[i] * K; }
      else if (mode === 2) { px[j] = pal[a[i]]; px[j + 1] = pal[256 + a[i]]; px[j + 2] = pal[512 + a[i]]; } else px[j] = px[j + 1] = px[j + 2] = a[i];
      const A = hasA && mode === 3 && ch === 4 ? planes[n][i] : 255; px[j + 3] = A; if (A < 255) { alpha = true; if (A) for (let q = 0; q < 3; q++) px[j + q] = (px[j + q] - 255 + A) * 255 / A; }
    }
    postMessage({ px, w, h, alpha }, [px.buffer]);
  } catch (e) { postMessage({ error: String(e) }); }
};
