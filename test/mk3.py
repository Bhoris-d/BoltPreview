# amostras Adobe montadas à mão conforme a estrutura de cada formato
import gzip,struct,zipfile,base64,io,numpy as np
from PIL import Image,ImageDraw
def jp(t,s=(300,420),c='#dfe7ff'):
    i=Image.new('RGB',s,c);d=ImageDraw.Draw(i);d.text((40,60),t,fill='black',font_size=40);d.rectangle([40,150,s[0]-40,s[1]-60],fill='#1f5eff');b=io.BytesIO();i.save(b,'JPEG');return base64.b64encode(b.getvalue()).decode()
pg=lambda n:'<xmp:PageInfo><rdf:Seq>'+''.join(f'<rdf:li><xmpTPg:PageNumber>{k+1}</xmpTPg:PageNumber><xmpGImg:image>{jp("Pag "+str(k+1))}</xmpGImg:image></rdf:li>' for k in range(n))+'</rdf:Seq></xmp:PageInfo>'
H=b'\x06\x06\xed\xf5\xd8\x1d\x46\xe5\xbd\x31\xef\xe7\xfe\x74\xb7\x1dDOCUMENT'+b'\0'*4000
open('a/revista.indd','wb').write(H+pg(6).encode());open('a/uma.indd','wb').write(H+pg(1).encode())
z=zipfile.ZipFile('a/livro.idml','w',8);z.writestr('mimetype','x');z.writestr('META-INF/metadata.xml',f'<x><xmp:Thumbnails><xmpGImg:image>{jp("IDML")}</xmpGImg:image></xmp:Thumbnails></x>');z.close()
x='<?xml version="1.0"?><PremiereData>'+''.join(f'<Sequence ObjectUID="{i}" ClassID="q" Version="11"><Node><Properties/></Node><Name>Seq &amp; corte {i}</Name></Sequence>' for i in range(4))+''.join(f'<Media ObjectUID="m{i}"><ActualMediaFilePath>D:\\Video\\take_{i%30}.mov</ActualMediaFilePath><FilePath>D:\\Video\\take_{i%30}.mov</FilePath><ConformedAudioPath>x.cfa</ConformedAudioPath></Media>' for i in range(90))+'</PremiereData>'
gzip.open('a/filme.prproj','wb').write(x.encode())
ch=lambda k,b:k+struct.pack('>I',len(b))+b+b'\0'*(len(b)&1)
li=lambda t,*b:ch(b'LIST',t+b''.join(b))
it=lambda t,n,*b:li(b'Item',ch(b'idta',struct.pack('>H',t)+b'\0'*30),ch(b'Utf8',n.encode()),*b)
al=li(b'Als2',ch(b'alas',b'{"fullpath":"C:\\\\clips\\\\fundo.mp4","platform":"x"}'))
f=li(b'Fold',it(1,'Pré-comps',li(b'Sfdr',it(4,'Título animado',li(b'Layr',ch(b'Utf8',b'camada'))))),it(4,'Comp principal'),it(7,'-_0_/-',li(b'Pin ',al)),it(7,'Sólido azul'))
b=b'Egg!'+ch(b'svap',b'\0'*4)+f;open('a/abertura.aep','wb').write(b'RIFX'+struct.pack('>I',len(b))+b+b'<xmp/>')
open('a/podcast.sesx','w').write('<?xml version="1.0"?><!DOCTYPE sesx><sesx version="1.9"><session sampleRate="48000"><tracks><audioTrack id="1"><trackParameters><name>Voz</name></trackParameters></audioTrack><audioTrack id="2"><trackParameters><name>Trilha</name></trackParameters></audioTrack></tracks></session><files><file absolutePath="C:\\a\\voz.wav" id="0"/></files></sesx>')
def nm(s):e=(s+'\0');return struct.pack('>H',len(e))+e.encode('utf-16be')
B=lambda t,b:struct.pack('>HI',t,len(b))+b
q=[B(0xC001,nm('Marca'))]+[B(1,nm(n)+m+struct.pack(f'>{len(v)}f',*v)+b'\0\2') for n,m,v in[('Laranja',b'RGB ',(1,.4,.1)),('Azul',b'CMYK',(1,.6,0,.1)),('Cinza',b'Gray',(.5,)),('Lab verm.',b'LAB ',(.54,80,67)),('Verde',b'RGB ',(.1,.7,.3))]]+[B(0xC002,b'')]
open('a/marca.ase','wb').write(b'ASEF'+struct.pack('>HHI',1,0,len(q))+b''.join(q))
C=[(0,65535,20000,0,0,'Coral'),(1,30000,60000,60000,0,'HSB azul'),(2,0,65535,65535,65535,'Ciano'),(7,5400,8000,6700,0,'Lab verm.'),(8,5000,0,0,0,'Cinza')]
o=struct.pack('>HH',1,5)+b''.join(struct.pack('>5H',*k[:5]) for k in C)+struct.pack('>HH',2,5)+b''.join(struct.pack('>5H',*k[:5])+struct.pack('>I',len(k[5])+1)+(k[5]+'\0').encode('utf-16be') for k in C);open('a/cores.aco','wb').write(o)
s=b''
for k,(w,h) in enumerate([(200,200),(90,160)]):
    Y,X=np.mgrid[0:h,0:w];a=(255*np.clip(1-np.hypot((X-w/2)/(w/2),(Y-h/2)/(h/2)),0,1)).astype('uint8');d=b'\0'*301+struct.pack('>4iHB',0,0,h,w,8,0)+a.tobytes();s+=struct.pack('>I',len(d))+d+b'\0'*(-len(d)%4)
open('a/pinceis.abr','wb').write(struct.pack('>HH',6,2)+b'8BIMsamp'+struct.pack('>I',len(s))+s)
im=open('f/transp.png','rb').read()
for n,k in[('a/lower.mogrt','thumb.png'),('a/tela.xd','preview.png'),('a/cena.dn','thumbnail.png')]:
    z=zipfile.ZipFile(n,'w');z.writestr('definition.json','{}');z.writestr(k,im);z.close()
from reportlab.pdfgen import canvas
c=canvas.Canvas('a/sempdf.ai',pagesize=(612,400),pageCompression=0);c.drawString(50,300,'This is an Adobe Illustrator File that was saved without PDF Content.');c.save()
t=open('a/sempdf.ai','rb').read();open('a/sempdf.ai','wb').write(t+b'\n%<xmpGImg:image>'+jp('AI',(256,256)).encode()+b'</xmpGImg:image>\n')
c=canvas.Canvas('a/pranchetas.ai',pagesize=(500,300))
for i in range(3):c.setFillColorRGB(.2*i,.4,1);c.circle(250,150,90,fill=1);c.showPage()
c.save();open('a/modelo.psdt','wb').write(open('f/rgb.psd','rb').read())
