// Leitor universal (ImageMagick em WebAssembly). Fica vivo entre arquivos para não recarregar 15 MB.
import { initializeImageMagick, ImageMagick, MagickReadSettings, ColorSpace } from '@imagemagick/magick-wasm';
let ready;
onmessage = async ({ data: { id, u, fmt, wasm } }) => {
  try {
    await (ready ??= initializeImageMagick(new Uint8Array(wasm))); const s = new MagickReadSettings(); if (fmt) s.format = fmt;
    const r = ImageMagick.read(u, s, im => {
      const W = im.width, H = im.height; try { im.autoOrient(); } catch {}
      if (im.colorSpace !== ColorSpace.sRGB) im.colorSpace = ColorSpace.sRGB;
      const k = 4000 / Math.max(im.width, im.height); if (k < 1) im.resize(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
      const w = im.width, h = im.height, px = new Uint8ClampedArray(im.getPixels(p => p.toByteArray(0, 0, w, h, 'RGBA'))); return { w, h, W: w > h === W > H ? W : H, H: w > h === W > H ? H : W, px, alpha: im.hasAlpha };
    });
    postMessage({ id, ...r }, [r.px.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
