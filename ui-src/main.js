import { t, t as T, setLang, locale, NAMES } from './i18n.js';
import { fetchRange, el, size, thumb } from './util.js';
import * as plugins from './plugins.js';
const host = m => window.chrome?.webview?.postMessage(m);
const $ = s => document.querySelector(s), stage = $('#stage'), spin = $('#spin'), badge = $('#badge');
let cur = null, seq = 0, spinT;

const K = {};
const reg = (k, s) => s.split(' ').forEach(e => K[e] = k);
reg('img', 'png apng jpg jpeg jfif jpe jif pjpeg pjp mpo gif webp avif bmp dib ico cur svg');
reg('heic', 'heic heif hif heics');
reg('wic', 'tif tiff dds jxr wdp hdp emf wmf');
reg('raw', 'dng cr2 cr3 crw nef nrw arw sr2 srf arq orf ori rw2 rwl raf pef srw raw 3fr fff iiq x3f erf kdc dcr k25 mrw mef mos mdc cap gpr dcs');
reg('any', 'exr hdr rgbe xyze pic jxl jp2 j2k j2c jpc jpf jpx jpm jps tga targa icb vda vst tpic pcx dcx ppm pgm pbm pnm pam pfm phm xcf xpm xbm qoi sgi rgb rgba bw int ras sun sr im8 im24 dpx cin fits fit fts dcm dicom pict pct miff mif jng mng wbmp wbm viff xv vicar palm pdb_ mtv pix rla rle cut art aai dxt1 dxt5 farbfeld ff pcd pcds fax g3 g4 hrz sixel six otb sct mac icn avs ipl ptif tim tm2 rgf wpg pwp sfw aseprite');
reg('eps', 'eps epsf epsi ps ept'); reg('icns', 'icns'); reg('svgz', 'svgz');
reg('indd', 'indd indt idml indb'); reg('prproj', 'prproj'); reg('aep', 'aep aet'); reg('sesx', 'sesx'); reg('swatch', 'ase aco'); reg('abr', 'abr');
reg('app', 'mogrt dn fla xfl sbsar spp kra ora sketch procreate afdesign afphoto afpub af cdr cdt xd fig clip csp skp blend mdp sai2 pxd pxm bip ksp c4d max psp pspimage pdn cpt vsdx');
reg('psd', 'psd psb psdt'); reg('pdf', 'pdf ai ait');
reg('model', 'stl obj 3mf glb gltf fbx ply step stp iges igs brep 3dm');
reg('video', 'mp4 m4v mov webm mkv ogv'); reg('audio', 'mp3 m4a aac wav flac ogg opus');
reg('docx', 'docx docm dotx'); reg('sheet', 'xlsx xlsm xlsb xls ods csv tsv'); reg('pptx', 'pptx pptm ppsx');
reg('text', 'txt log ini cfg conf json xml yml yaml toml js mjs ts tsx jsx css scss py c cpp h hpp cs java kt swift go rs php rb lua sql sh bat cmd ps1 reg srt vtt tex gcode nc eps_ env gitignore vue ino mtl usda ics vcf bib properties cube xmp lrtemplate aepx jsx jsxbin icml');
reg('md', 'md markdown'); reg('html', 'html htm'); reg('zip', 'zip'); reg('plugin', 'boltplugin'); reg('font', 'ttf otf woff woff2');

const lazy = {
  pdf: () => import('./pdf.js'), model: () => import('./model.js'), docx: () => import('./office.js'), sheet: () => import('./office.js'), pptx: () => import('./office.js'),
  heic: () => import('./image.js'), psd: () => import('./image.js'), img: () => import('./image.js'), wic: () => import('./image.js'),
  raw: () => import('./any.js'), any: () => import('./any.js'), eps: () => import('./any.js'), app: () => import('./any.js'), icns: () => import('./any.js'), svgz: () => import('./any.js'),
  ...Object.fromEntries(['indd', 'prproj', 'aep', 'sesx', 'swatch', 'abr'].map(k => [k, () => import('./adobe.js')])),
  plugin: async () => plugins,
  md: () => import('./text.js'), html: () => import('./text.js'), text: () => import('./text.js'), zip: () => import('./text.js'), font: () => import('./text.js'),
};

function clear() { cur?.off.forEach(f => { try { f(); } catch {} }); cur = null; clearTimeout(spinT); spin.hidden = true; }

function open(m) {
  const old = cur, drop = () => { if (!c.dropped) { c.dropped = true; old?.off.forEach(f => { try { f(); } catch {} }); } };
  const g = ++seq, ext = m.dir ? '' : (m.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  const c = cur = {
    m, ext, off: [], url: k => `${k}/${m.id}/${ext ? 'a.' + ext : ''}`,
    live: () => g === seq && cur === c,
    // Tamanho em px do conteúdo; a janela soma a barra e respeita 86% da tela.
    fit(w, h, up) {
      const W = m.sw * .86, H = m.sh * .86 - 44; if (up === 'doc') { w = Math.min(w, W); h = Math.min(h, H); up = 0; } let k = Math.min(1, W / w, H / h); if (up) k = Math.min(W / w, H / h, up);
      host(`size|${m.id}|${Math.round(Math.max(460, w * k))}|${Math.round(Math.max(200, h * k) + 44)}|${c.kind || ''}`);
    },
    show(node, w, h, up) { if (!c.live()) return false; if (w) c.fit(w, h, up); stage.replaceChildren(node); drop(); clearTimeout(spinT); spin.hidden = true; return true; },
    badge(t) { if (c.live()) { badge.textContent = t || ''; badge.hidden = !t; } },
    busy(on) { if (c.live()) spin.hidden = !on; },
    dark: m.dark, host,
  };
  stage.querySelectorAll('video,audio').forEach(v => v.pause());
  document.documentElement.classList.toggle('dark', m.dark); applyLang(m.lang);
  $('#title b').textContent = m.name; $('#title b').title = m.name; $('#title span').textContent = '';
  $('#open').textContent = m.dir || !m.app ? t('open') : t('openWith', { app: m.app.replace(/\.exe$/i, '') });
  $('#nav').hidden = m.count < 2; c.sub = x => { if (c.live()) $('#title span').textContent = (m.count > 1 ? t('ofCount', { i: m.index + 1, n: m.count }) : '') + (x ? (m.count > 1 ? ' · ' : '') + x : ''); }; c.sub();
  badge.hidden = true; clearTimeout(spinT); spin.hidden = true;
  spinT = setTimeout(() => { if (c.live()) { stage.replaceChildren(); drop(); spin.hidden = false; } }, 160); c.off.push(drop);
  run(c, m.dir ? 'folder' : K[ext]).catch(e => { console.warn(e); if (c.live()) card(c, e?.friendly); });
}

// Tipos que compartilham o mesmo tamanho de janela lembrado.
const GROUP = { imagem: 'img heic wic psd raw any svgz', pdf: 'pdf eps indd', '3d': 'model', video: 'video', audio: 'audio', word: 'docx', planilha: 'sheet', slides: 'pptx', texto: 'text md html', lista: 'folder zip prproj aep sesx', paleta: 'swatch abr', grafico: 'app' };
const groupOf = k => Object.keys(GROUP).find(g => GROUP[g].split(' ').includes(k)) || '';
async function run(c, k) {
  c.builtin = f => K[f] && K[f] !== 'plugin' ? builtin(c, K[f]) : Promise.reject(Error('o BoltPreview não abre .' + f));
  const p = k !== 'folder' && k !== 'plugin' && await plugins.forExt(c.ext);
  if (p) { const { ext, m, url } = c; c.kind = 'plugin'; host('tipo|plugin'); try { return await plugins.run(c, p); } catch (e) { console.warn('plugin', p.id, e); if (!c.live()) return; Object.assign(c, { ext, m, url, data: null }); if (!k && ext) return card(c, t('pluginFailed', { name: p.name })); } }   // falhou: tenta o leitor do próprio app
  return builtin(c, k);
}
async function builtin(c, k) {
  if (c.kind !== 'plugin') { c.kind = groupOf(k); if (c.kind) host('tipo|' + c.kind); }
  if (k === 'folder') return folder(c);
  if (k === 'video' || k === 'audio') return media(c, k);
  if (k) return (await lazy[k]())[k](c);
  if (c.m.size === 0) return card(c, t('empty'));
  if (c.ext && await thumb(c)) return;                         // SolidWorks e outros, quando o Windows tem miniatura
  const head = await fetchRange(c, 0, 4095), U = await lazy.any(), s = U.sniff(head);
  if (s) return s[1] ? (c.ext = s[1].toLowerCase(), U.any(c)) : (await lazy[s[0]]())[s[0]](c);
  if (!head.includes(0) && c.m.size < 5e7) return (await lazy.text()).text(c);
  return card(c);
}
async function card(c, note) {
  const { m } = c, d = el('div', 'card'), img = new Image(), t = el('div'); img.src = c.url('n'); img.alt = ''; img.onerror = () => img.remove();
  t.append(el('h1', '', m.name), el('p', '', (c.ext ? c.ext.toUpperCase() + ' · ' : '') + size(m.size)), el('p', '', T('modified', { date: new Date(m.mtime).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) })));
  if (note) t.append(el('p', '', note)); d.append(img, t); badge.hidden = true; c.kind = ''; c.show(d, 560, 230, 'doc');
}
async function folder(c) {
  const j = await (await fetch(c.url('d'))).json(), d = el('div', 'fold'), h = el('div', 'card'), t = el('div'), img = new Image(); img.src = c.url('n'); img.alt = ''; img.onerror = () => img.remove();
  const n = j.files + j.dirs;
  t.append(el('h1', '', c.m.name), el('p', '', `${T('folders', { n: j.dirs })} · ${T('files', { n: j.files })}${j.files ? ' · ' + T('outside', { size: size(j.total) }) : ''}`)); h.append(img, t);
  const ul = el('ul', 'rows'); j.list.sort((a, b) => (b[1] < 0) - (a[1] < 0) || a[0].localeCompare(b[0], locale, { numeric: true }));
  for (const [name, s] of j.list) { const li = el('li'); li.append(el('span', '', name), el('span', '', s < 0 ? T('folder') : size(s))); ul.append(li); }
  if (n > j.list.length) ul.append(el('li', '', T('more', { n: n - j.list.length }))); d.append(h, ul); c.show(d, 560, n ? 430 : 130, 'doc');
}
function media(c, k) {
  return new Promise((ok, no) => {
    const v = el(k); v.src = c.url('f'); v.controls = true; v.autoplay = true; v.disableRemotePlayback = true; v.setAttribute('controlslist', 'nodownload noplaybackrate');
    c.off.push(() => { v.pause(); v.removeAttribute('src'); v.load(); });
    v.onerror = async () => { if (!c.live()) return ok(); if (await thumb(c, t('noVideo'))) return ok(); no({ friendly: t('noMedia') }); };
    v.onloadedmetadata = () => {
      if (k === 'video' && !v.videoWidth) return v.onerror();
      if (k === 'video') { c.show(v, v.videoWidth / (devicePixelRatio || 1), v.videoHeight / (devicePixelRatio || 1), 1.5); c.sub(`${v.videoWidth} × ${v.videoHeight}`); }
      else { const d = el('div', 'audio'), i = new Image(); i.src = c.url('n'); i.alt = ''; i.onerror = () => i.remove(); d.append(i, v); c.show(d, 480, 270); }
      v.play().catch(() => {}); ok();
    };
  });
}
const VERSION = '1.8.1';
function about(m) {
  const d = el('div', 'hi'); d.innerHTML = `<img src="logo.svg" width="76" height="76" alt=""><h1>BoltPreview</h1><p>${t('version', { v: VERSION })}</p>
  <p class="by">${t('by', { name: '<b>Bruno Silva</b>' })}</p><p>${t('use1')}<br>${t('use2')}</p>
  <p class="fine">${t('third')}</p><div class="row"><button class="alt">${t('licenses')}</button><button class="go">${t('close')}</button></div>`;
  d.querySelector('.alt').onclick = () => host('licencas'); d.querySelector('.go').onclick = () => host('close'); stage.replaceChildren(d);
}
function welcome(m) {
  clear(); seq++; document.documentElement.classList.toggle('dark', m.dark); applyLang(m.lang);
  $('#title b').textContent = 'BoltPreview'; $('#title span').textContent = ''; $('#open').textContent = ''; $('#nav').hidden = true; badge.hidden = true;
  if (m.view === 'about') return about(m);
  if (m.view === 'plugins') return plugins.screen(stage, host, m.note);
  const d = el('div', 'hi'), key = k => `<kbd>${t(k)}</kbd>`; d.innerHTML = `<h1>${t('hello')}</h1><p>${t('hello2')}</p>
  <dl><dt>${key('kSpace')}</dt><dd>${t('dSpace')}</dd><dt><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></dt><dd>${t('dArrows')}</dd><dt>${key('kClick')} <kbd>↑</kbd> <kbd>↓</kbd></dt><dd>${t('dPages')}</dd><dt>${key('kWheel')}</dt><dd>${t('dWheel')}</dd><dt>${key('kEnter')}</dt><dd>${t('dEnter')}</dd><dt><kbd>Esc</kbd></dt><dd>${t('close')}</dd><dt>${key('kEdges')}</dt><dd>${t('dEdges')}</dd></dl>
  <div class="opts"><label><input type="checkbox" ${m.auto ? 'checked' : ''}>${t('autostart')}</label><select aria-label="${t('language')}"><option value="auto">${t('autoLang')}</option>${Object.entries(NAMES).map(([k, n]) => `<option value="${k}" lang="${k}">${n}</option>`).join('')}</select></div>
  <div class="row"><button class="alt">${t('about')}</button><button class="alt">${t('plugins')}</button><button class="go">${t('gotIt')}</button></div>`;
  const sel = d.querySelector('select'); sel.value = m.langSet || 'auto'; sel.onchange = () => host('idioma|' + sel.value);
  const [s, p] = d.querySelectorAll('.alt'); s.onclick = () => about(m); p.onclick = () => plugins.screen(stage, host); d.querySelector('input').onchange = e => host('auto|' + (e.target.checked ? 1 : 0)); d.querySelector('.go').onclick = () => host('close'); stage.replaceChildren(d);
}

function applyLang(l) {
  if (!setLang(l)) return; const lab = (q, k, tip) => { const e = $(q); e.setAttribute('aria-label', t(k)); if (tip) e.title = t(tip); };
  lab('#x', 'close', 'closeTip'); lab('#full', 'full', 'full'); lab('#prev', 'prev', 'prev'); lab('#next', 'next', 'next'); lab('#spin', 'loading'); $('#open').title = t('openTip');
}
// Documentos que rolam: ↑ ↓ Page Up/Down Home End andam dentro deles; ← → trocam de arquivo.
function scrollKey(k) {
  if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(k)) return false;
  const s = [...stage.querySelectorAll('.pages,.doc,.ppt,.pgs,.sheet .t,pre,.rows,.sw,.font,.plug')].find(x => x.scrollHeight > x.clientHeight + 4); if (!s) return false;
  const page = s.clientHeight * .9, d = { ArrowUp: -70, ArrowDown: 70, PageUp: -page, PageDown: page, Home: -1e9, End: 1e9 }[k]; s.scrollBy({ top: d }); return true;
}
stage.addEventListener('pointerdown', () => host('foco'), true);   // garante que o teclado passe para a prévia
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT' && e.key !== 'Escape') return;
  if (e.ctrlKey && !e.altKey && cur?.zoomKey && ['+', '=', '-', '0'].includes(e.key)) { cur.zoomKey(e.key === '0' ? 0 : e.key === '-' ? -1 : 1); e.preventDefault(); return; }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const onBtn = document.activeElement?.matches?.('button,input,select') && document.activeElement.closest('.hi');
  const k = e.key;
  if (k === 'Escape' || (k === ' ' && !onBtn)) host('close');
  else if (k === 'Enter' && !onBtn) host('open');
  else if (cur && (cur.keys?.(k) || scrollKey(k))) ;
  else if (k === 'ArrowLeft' || k === 'ArrowUp') host('nav|-1');
  else if (k === 'ArrowRight' || k === 'ArrowDown') host('nav|1');
  else if (k === 'f' || k === 'F') host('full'); else return;
  e.preventDefault(); e.stopPropagation();
}, true);
$('#x').onclick = () => host('close'); $('#full').onclick = () => host('full'); $('#open').onclick = () => host('open'); $('#prev').onclick = () => host('nav|-1'); $('#next').onclick = () => host('nav|1');
document.querySelectorAll('#bar button').forEach(b => b.onmousedown = e => { e.stopPropagation(); e.preventDefault(); });
let lastDown = 0;
$('#bar').onmousedown = e => { if (e.button) return; if (e.timeStamp - lastDown < 400) { lastDown = 0; host('full'); } else { lastDown = e.timeStamp; host('move'); } };
document.querySelectorAll('.e').forEach(i => i.onmousedown = () => host('edge|' + i.dataset.e));
document.addEventListener('click', e => { const a = e.composedPath().find(n => n.tagName === 'A'); if (a) { e.preventDefault(); if (/^https?:/i.test(a.href) && !a.href.startsWith(location.origin)) host('url|' + a.href); } }, true);
for (const t of ['dragover', 'drop']) addEventListener(t, e => e.preventDefault());

window.chrome?.webview?.addEventListener('message', ({ data: m }) => {
  if (m.t === 'open') open(m); else if (m.t === 'welcome') welcome(m);
  else if (m.t === 'close') { clear(); seq++; stage.replaceChildren(); badge.hidden = true; }
  else if (m.t === 'ping') host('pong');
  else if (m.t === 'full') document.documentElement.classList.toggle('full', m.on);
});
host('ready');
// Aquece os leitores mais usados para a primeira prévia também ser imediata.
setTimeout(() => { import('./image.js'); import('./pdf.js').then(p => p.warm()); import('./text.js'); }, 300);
setTimeout(() => { import('./office.js'); import('./model.js'); }, 2500);
