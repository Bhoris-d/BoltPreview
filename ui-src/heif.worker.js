import libheif from 'libheif-js/wasm-bundle';
onmessage = async ({ data }) => { try {
  const L = typeof libheif === 'function' ? await libheif() : libheif, im = new L.HeifDecoder().decode(new Uint8Array(data))[0]; if (!im) throw Error('heic');
  const w = im.get_width(), h = im.get_height(), px = new Uint8ClampedArray(w * h * 4); for (let i = 3; i < px.length; i += 4) px[i] = 255;
  im.display({ data: px, width: w, height: h }, r => r ? postMessage({ px, w, h }, [px.buffer]) : postMessage({ error: 'heic' }));
} catch (e) { postMessage({ error: String(e) }); } };
