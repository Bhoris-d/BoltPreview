import zipfile,gzip,base64,io,struct,numpy as np
from PIL import Image
im=Image.open('../f/transp.png');b=lambda i,f,**k:(lambda s:(i.save(s,f,**k),s.getvalue())[1])(io.BytesIO())
png=b(im,'PNG');jpg=b(im.convert('RGB').resize((1600,1200)),'JPEG');sm=b(im.convert('RGB').resize((256,192)),'JPEG')
def z(n,**f):
    with zipfile.ZipFile(n,'w') as o:
        for k,v in f['f'].items():o.writestr(k,v)
z('t.kra',f={'mimetype':'application/x-krita','mergedimage.png':png,'preview.png':sm});z('t.ora',f={'Thumbnails/thumbnail.png':png,'mergedimage.png':png});z('t.sketch',f={'document.json':'{}','previews/preview.png':png});z('t.procreate',f={'QuickLook/Thumbnail.png':png});z('t.cdr',f={'previews/thumbnail.png':png,'content/root.dat':'x'})
open('t.afdesign','wb').write(b'\0\xffKA'+b'\1'*500+png+b'\2'*99);open('t.indd','wb').write(b'\x06\x06\xed\xf5'+b'\0'*999+b'<xmpGImg:image>'+base64.b64encode(sm).replace(b'\n',b'&#xA;')+b'</xmpGImg:image>');open('t.blend','wb').write(b'BLENDER-v400nada')
im.resize((512,512)).save('t.icns');gzip.open('t.svgz','wb').write(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><rect width="40" height="30" fill="tomato"/><circle cx="20" cy="15" r="9"/></svg>')
# RAW simulado: TIFF com orientacao 6 + JPEG grande embutido (como NEF/ARW)
open('embutido.nef','wb').write(b'II*\0'+struct.pack('<IH',8,1)+struct.pack('<HHIHH',0x112,3,1,6,0)+b'\0'*4+b'\5'*3000+sm+b'\7'*5000+jpg+b'\0'*900)
open('sem_extensao_jpg','wb').write(jpg);open('sem_extensao_exr','wb').write(open('t.exr','rb').read());open('trocado.jpg','wb').write(open('t.jp2','rb').read())
eps=b'''%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 300 200
%%EndComments
0.1 0.4 1 setrgbcolor 150 100 80 0 360 arc fill 1 setgray /Helvetica-Bold findfont 40 scalefont setfont 105 88 moveto (EPS) show
showpage
%%EOF
''';open('t.eps','wb').write(eps);open('antigo.ai','wb').write(eps);open('t.ps','wb').write(eps)
tif=b(im.convert('RGB'),'TIFF');bad=b'%!PS-Adobe-3.0 EPSF-3.0\nerrooo\n';open('dos.eps','wb').write(b'\xC5\xD0\xD3\xC6'+struct.pack('<6IH',30,len(eps),0,0,30+len(eps),len(tif),0xffff)+eps+tif);open('so_previa.eps','wb').write(b'\xC5\xD0\xD3\xC6'+struct.pack('<6IH',30,len(bad),0,0,30+len(bad),len(tif),0xffff)+bad+tif)
try:
    from pidng.core import RAW2DNG,DNGTags,Tag
    from pidng.defs import *
    W,H=1200,800;y,x=np.mgrid[0:H,0:W];raw=((x*3+y)%4096).astype(np.uint16);t=DNGTags();t.set(Tag.ImageWidth,W);t.set(Tag.ImageLength,H);t.set(Tag.TileWidth,W);t.set(Tag.TileLength,H);t.set(Tag.Orientation,Orientation.Horizontal);t.set(Tag.PhotometricInterpretation,PhotometricInterpretation.Color_Filter_Array);t.set(Tag.SamplesPerPixel,1);t.set(Tag.BitsPerSample,16);t.set(Tag.CFARepeatPatternDim,[2,2]);t.set(Tag.CFAPattern,CFAPattern.RGGB);t.set(Tag.BlackLevel,0);t.set(Tag.WhiteLevel,4095);t.set(Tag.ColorMatrix1,[[19549,10000],[-7877,10000],[-2582,10000],[-5724,10000],[10121,10000],[1917,10000],[-1267,10000],[-110,10000],[6621,10000]]);t.set(Tag.CalibrationIlluminant1,CalibrationIlluminant.D65);t.set(Tag.AsShotNeutral,[[1,1],[1,1],[1,1]]);t.set(Tag.DNGVersion,DNGVersion.V1_4);t.set(Tag.DNGBackwardVersion,DNGVersion.V1_2);t.set(Tag.Make,'X');t.set(Tag.Model,'Y')
    r=RAW2DNG();r.options(t,path='',compress=False);r.convert(raw,filename='real')
except Exception as e:print('dng',e)
