import zipfile,json
b=dict(api=1,id='mau',name='<img src=x onerror=alert(1)>Mau',version='1',extensions=['mau','png'])
def z(n,m,js,**x):
    with zipfile.ZipFile('p/'+n,'w') as o:
        o.writestr('plugin.json',json.dumps(m) if isinstance(m,dict) else m);o.writestr('main.js',js)
        for k,v in x.get('f',{}).items():o.writestr(k,v)
z('traversal.boltplugin',b,'',f={'../../fora.js':'x'});z('exe.boltplugin',b,'',f={'virus.exe':'x'});z('id_ruim.boltplugin',{**b,'id':'../x'},'');z('json_ruim.boltplugin','{nao','');z('normal_html.boltplugin',b,'')
p=['0\nSECTION\n2\nENTITIES']
def e(t,*c):p.append('0\n'+t+''.join(f'\n{k}\n{v}' for k,v in c))
e('LWPOLYLINE',(70,1),(10,0),(20,0),(10,120),(20,0),(10,120),(20,80),(10,0),(20,80));e('CIRCLE',(10,60),(20,40),(40,18));e('ARC',(10,60),(20,40),(40,28),(50,300),(51,60));e('LINE',(10,0),(20,0),(11,120),(21,80));e('TEXT',(10,8),(20,66),(40,8),(1,'PEÇA <A>'));p.append('0\nENDSEC\n0\nEOF')
open('p/chapa.dxf','w',encoding='cp1252').write('\n'.join(p));open('p/dado.mau','w').write('oi')
