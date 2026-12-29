import os,glob,json
o=["BoltPreview uses these open source components. Their full licenses follow.\nO BoltPreview usa estes componentes de código aberto. As licenças completas seguem abaixo.\n"]
for p in ['pdfjs-dist','three','docx-preview','jszip','xlsx','occt-import-js','libheif-js','rhino3dm','marked','pptx-preview','@imagemagick/magick-wasm','fflate']:
    d='node_modules/'+p;j=json.load(open(d+'/package.json'));o.append('\n'+'='*70+f"\n{p} {j['version']} ({j.get('license')}) https://www.npmjs.com/package/{p}\n")
    for f in sorted(set(glob.glob(d+'/LICENSE*')+glob.glob(d+'/NOTICE')+glob.glob(d+'/license*')+glob.glob(d+'/dist/license*')+(glob.glob(d+'/libheif-wasm/LICENSE') if 'heif' in p else []))):
        if os.path.isfile(f):o.append(open(f,errors='replace').read())
o.append('\nMicrosoft Edge WebView2 Loader (c) Microsoft Corporation\n')
open('build/LICENCAS.txt','w',encoding='utf-8-sig',newline='\r\n').write('\n'.join(o))
