import { t as tr, num } from './i18n.js';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'; import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'; import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'; import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'; import { Rhino3dmLoader } from 'three/examples/jsm/loaders/3DMLoader.js';
import { el, fetchAll, ask, decodeText } from './util.js';
let R; const mat = o => new T.MeshStandardMaterial({ color: 0xb4b9c2, metalness: .15, roughness: .55, side: T.DoubleSide, ...o });
async function parse(c, u) {
  const b = u.buffer, geo = g => { if (!g.attributes.normal) g.computeVertexNormals(); return new T.Mesh(g, mat(g.attributes.color ? { vertexColors: true, color: 0xffffff } : {})); };
  switch (c.ext) {
    case 'stl': { const g = new STLLoader().parse(b); g.deleteAttribute('normal'); return [geo(g), true]; } case 'ply': return [geo(new PLYLoader().parse(b)), true];
    case 'obj': { const o = new OBJLoader().parse(decodeText(u)); o.traverse(m => m.isMesh && (m.material = mat())); return [o, false]; }
    case '3mf': return [new ThreeMFLoader().parse(b), true, 'mm']; case 'fbx': return [new FBXLoader().parse(b, ''), false];
    case 'glb': case 'gltf': return [(await new GLTFLoader().parseAsync(b, '')).scene, false];
    case '3dm': { const l = new Rhino3dmLoader(); l.setLibraryPath('3dm/'); c.off.push(() => l.dispose()); const o = await new Promise((ok, no) => l.parse(b, ok, no)); o.traverse(m => m.isMesh && [m.material].flat().forEach(x => { x.side = T.DoubleSide; if (x.color?.getHex() > 0xeeeeee || x.color?.getHex() === 0) x.color.set(0xb4b9c2); })); return [o, true]; }
    default: {
      const wasm = await (await fetch('occt.wasm')).arrayBuffer(), r = await ask(c, 'occt.worker.js', { ext: c.ext, u, wasm }, [b, wasm], 180000), g = new T.Group();
      for (const m of r.meshes) { const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(m.p, 3)); if (m.n) q.setAttribute('normal', new T.BufferAttribute(m.n, 3)); q.setIndex(new T.BufferAttribute(m.i, 1)); if (!m.n) q.computeVertexNormals(); g.add(new T.Mesh(q, mat(m.c ? { color: new T.Color(...m.c) } : {}))); } return [g, true, 'mm']; }
  }
}
export async function model(c) {
  const u = await fetchAll(c, 300e6); if (!c.live()) return; const [obj, zup, unit] = await parse(c, u); if (!c.live()) return;
  if (!R) { R = new T.WebGLRenderer({ antialias: true, alpha: true }); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; }
  const s = new T.Scene(), w = new T.Group(); w.add(obj); obj.updateMatrixWorld(true); const raw = new T.Box3().setFromObject(obj); if (raw.isEmpty()) throw { friendly: c.ext === '3dm' ? tr('noMesh') : tr('noGeometry') };
  const d = raw.getSize(new T.Vector3()); if (zup) w.rotation.x = -Math.PI / 2; s.add(w); w.updateMatrixWorld(true); const box = new T.Box3().setFromObject(w), mid = box.getCenter(new T.Vector3()), r = box.getBoundingSphere(new T.Sphere()).radius || 1; w.position.sub(mid);
  let tri = 0, hasLight = false; obj.traverse(m => { if (m.isLight) m.visible = false; if (m.isMesh) { const g = m.geometry; tri += (g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (m.isInstancedMesh ? m.count : 1); } });
  s.add(new T.HemisphereLight(0xffffff, 0x5c6372, 1.15)); const cam = new T.PerspectiveCamera(32, 1, r / 200, r * 60), key = new T.DirectionalLight(0xffffff, 2), fill = new T.DirectionalLight(0xdfe8ff, .45); key.position.set(-1.4, 2, 1); fill.position.set(2, .2, .4); cam.add(key, fill); s.add(cam);
  const root = el('div', 'gl'); root.append(R.domElement); cam.position.set(.75, .55, 1).normalize().multiplyScalar(r / Math.sin(16 * Math.PI / 180) * 1.08);
  const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.listenToKeyEvents = () => {};
  let q = 0, alive = true; const draw = () => { q = 0; if (!alive) return; const mv = ctl.update(); R.render(s, cam); if (mv) ask1(); }, ask1 = () => { if (!q && alive) q = requestAnimationFrame(draw); }; ctl.addEventListener('change', ask1);
  const fit = () => { const W = root.clientWidth, H = root.clientHeight; if (!W || !H) return; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H); cam.aspect = W / H; cam.fov = W < H ? 2 * Math.atan(Math.tan(16 * Math.PI / 180) * H / W) * 180 / Math.PI : 32; cam.updateProjectionMatrix(); R.render(s, cam); };
  const ro = new ResizeObserver(fit); c.off.push(() => { alive = false; ro.disconnect(); ctl.dispose(); s.traverse(m => { m.geometry?.dispose(); for (const x of [m.material].flat()) x?.dispose?.(); }); R.renderLists.dispose(); });
  if (!c.show(root, 900, 640)) return; fit(); ro.observe(root); const f = n => num(n, n < 10 ? 2 : 1);
  c.badge(`${f(d.x)} × ${f(d.y)} × ${f(d.z)}${unit ? ' ' + unit : ''} · ${tr('triangles', { n: Math.round(tri) })}`);
}
