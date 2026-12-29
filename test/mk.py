import os,struct,numpy as np,csv
from PIL import Image,ImageDraw
def pic(w,h):
    y,x=np.mgrid[0:h,0:w]; a=np.stack([x*255//w,y*255//h,(x+y)*255//(w+h)],-1).astype('uint8'); im=Image.fromarray(a); d=ImageDraw.Draw(im); d.ellipse([w*.3,h*.3,w*.6,h*.7],fill=(255,90,40)); d.rectangle([0,0,w*.1,h*.1],fill='white'); return im
pic(6000,4000).save('foto24mp.jpg',quality=90)
e=Image.Exif(); e[274]=6; pic(1600,1000).save('rot6.jpg',exif=e); pic(1600,1000).save('rot6.tif',exif=e)
im=pic(800,600).convert('RGBA'); m=Image.new('L',im.size,0); ImageDraw.Draw(m).ellipse([100,50,700,550],fill=255); im.putalpha(m); im.save('transp.png'); im.save('transp.tif'); im.save('anim.webp')
open('icone.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>document.title=1</script><circle cx="12" cy="12" r="10" fill="teal"/></svg>')
# PSD RGB RLE com seção de camadas falsa de 3 MB
def rle(row):
    o=b'';i=0
    while i<len(row):
        j=i
        while j+1<len(row) and row[j+1]==row[i] and j-i<127:j+=1
        if j-i>=2:o+=bytes([257-(j-i+1),row[i]]);i=j+1
        else:
            k=i
            while k<len(row) and k-i<128 and not(k+2<len(row) and row[k]==row[k+1]==row[k+2]):k+=1
            o+=bytes([k-i-1])+row[i:k];i=k
    return o
def psd(n,im,mode,cmp):
    A=np.array(im);H,W,C=A.shape;f=b'8BPS'+struct.pack('>H6xHIIHH',1,C,H,W,8,mode)+struct.pack('>II',0,0)+struct.pack('>I',3000000)+b'\7'*3000000+struct.pack('>H',cmp)
    if cmp:
        R=[rle(A[y,:,c].tobytes()) for c in range(C) for y in range(H)];f+=b''.join(struct.pack('>H',len(r)) for r in R)+b''.join(R)
    else:f+=b''.join(A[:,:,c].tobytes() for c in range(C))
    open(n,'wb').write(f)
psd('rgb.psd',pic(1500,900),3,1);cm=pic(900,700).convert('CMYK');psd('cmyk.psd',Image.fromarray(255-np.array(cm)),4,0)
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
c=canvas.Canvas('doc12.pdf',pagesize=A4)
for i in range(12):
    c.setFont('Helvetica-Bold',32);c.drawString(70,740,f'Pagina {i+1}');c.setFont('Times-Roman',12)
    for l in range(40):c.drawString(70,700-l*15,'Relatorio de produto, linha de texto de exemplo para a previa. '*1)
    c.showPage()
c.save();c=canvas.Canvas('logo.ai',pagesize=(500,300));c.setFillColorRGB(.1,.4,1);c.circle(250,150,90,fill=1);c.save()
from pptx import Presentation
from pptx.util import Inches
p=Presentation()
for i in range(3):
    s=p.slides.add_slide(p.slide_layouts[1]);s.shapes.title.text=f'Slide {i+1}: Lançamentos';s.placeholders[1].text='Primeiro ponto\nSegundo ponto'
    s.shapes.add_picture('transp.png',Inches(6),Inches(3.5),width=Inches(3))
p.save('deck.pptx')
from docx import Document
d=Document();d.add_heading('Relatório de Prototipagem',0);d.add_paragraph('Texto com acentuação e um parágrafo comum. '*20)
t=d.add_table(3,3);t.style='Light Grid Accent 1'
for r in t.rows:
    for q in r.cells:q.text='célula'
d.add_picture('transp.png');d.add_paragraph('Fim. '*300);d.save('relatorio.docx')
import openpyxl,datetime
w=openpyxl.Workbook();s=w.active;s.title='Vendas';s.append(['Produto','Data','Valor','Margem'])
for i in range(2000):s.append([f'Produto {i}',datetime.date(2026,1+i%12,15),i*12.5,.1234])
for r in range(2,2002):s.cell(r,3).number_format='#,##0.00';s.cell(r,4).number_format='0.0%'
s2=w.create_sheet('Resumo');s2['A1']='Título mesclado';s2.merge_cells('A1:C1');s2.append(['a',1,2]);w.save('vendas.xlsx')
csv.writer(open('dados.csv','w',encoding='cp1252',newline=''),delimiter=';').writerows([['Peça','Preço'],['Botão','1.234,56'],['Ação','10,00']])
def box(n=60):
    import math
    T=[];
    for i in range(n):
        for j in range(n):
            P=lambda u,v:((60+20*math.cos(v))*math.cos(u),(60+20*math.cos(v))*math.sin(u),20*math.sin(v));a,b=2*math.pi/n*i,2*math.pi/n*j;h=2*math.pi/n
            q=[P(a,b),P(a+h,b),P(a+h,b+h),P(a,b+h)];T+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    return T
T=box();open('anel.stl','wb').write(b' '*80+struct.pack('<I',len(T))+b''.join(struct.pack('<12fH',0,0,1,*sum(t,()),0) for t in T))
open('cubo.obj','w').write('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nv 0 0 2\nv 1 0 2\nv 1 1 2\nv 0 1 2\nf 1 4 3 2\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n')
import zipfile
v=''.join(f'<vertex x="{x}" y="{y}" z="{z}"/>' for x,y,z in[(0,0,0),(40,0,0),(40,30,0),(0,30,0),(0,0,10),(40,0,10),(40,30,10),(0,30,10)]);f=''.join(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a,b,c in[(0,2,1),(0,3,2),(4,5,6),(4,6,7),(0,1,5),(0,5,4),(1,2,6),(1,6,5),(2,3,7),(2,7,6),(3,0,4),(3,4,7)])
z=zipfile.ZipFile('peca.3mf','w');z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>');z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>');z.writestr('3D/3dmodel.model',f'<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>{v}</vertices><triangles>{f}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>');z.close()
z=zipfile.ZipFile('pacote.zip','w',8);[z.write(x) for x in('dados.csv','relatorio.docx','logo.ai')];z.close()
open('notas.txt','w').write('Reunião de segunda\nItens: prótese, ação\n'*30);open('mini.json','w').write('{"a":[1,2,{"b":"ç"}]}');open('leia.md','w').write('# Título\n\nTexto **forte** e [link](https://a.com)\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');open('pag.html','w').write('<h1>Olá</h1><script>document.body.innerHTML="RUIM"</script><img src="http://example.com/x.png">')
open('peca.sldprt','wb').write(os.urandom(5000));open('quebrado.pdf','wb').write(b'%PDF-1.4 lixo');open('vazio.xyz','w');open('sem_ext','w').write('texto sem extensão');open('pasta/a.txt','w').write('x'*2000)
