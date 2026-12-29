import init from 'occt-import-js';
onmessage = async ({ data: { ext, u, wasm } }) => { try {
  const o = await init({ wasmBinary: wasm }), opt = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: .001, angularDeflection: .5 };
  const r = /^(step|stp)$/.test(ext) ? o.ReadStepFile(u, opt) : ext === 'brep' ? o.ReadBrepFile(u, opt) : o.ReadIgesFile(u, opt); if (!r.success) throw Error('CAD');
  const meshes = r.meshes.map(m => ({ p: new Float32Array(m.attributes.position.array), n: m.attributes.normal && new Float32Array(m.attributes.normal.array), i: new Uint32Array(m.index.array), c: m.color })); postMessage({ meshes }, meshes.flatMap(m => [m.p.buffer, m.i.buffer]));
} catch (e) { postMessage({ error: String(e) }); } };
