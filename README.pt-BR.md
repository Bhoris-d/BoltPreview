# BoltPreview

[English](README.md)

Prévia de arquivos com a barra de espaço no Windows, como o Quick Look do Mac.
Selecione um arquivo no Explorador, aperte espaço e veja na hora.

![Tela de boas-vindas](images/welcome-pt.png)

## O que abre

Imagens (inclusive RAW, PSD, HEIC, EXR), PDF, Illustrator, InDesign, Word, Excel, PowerPoint, 3D (STEP, IGES, STL, OBJ, 3MF, FBX, GLB, 3DM), vídeo, áudio, texto, código, fontes e ZIP.

## Idiomas

Português, inglês, espanhol, italiano, alemão, chinês simplificado, japonês, coreano e russo. O BoltPreview segue o idioma do Windows, e você pode trocar no menu do ícone perto do relógio.

Para corrigir uma tradução, edite `i18n/strings.txt` e rode `python3 i18n/build.py`.

## Plugins

Outros formatos podem ser adicionados por plugins, que rodam isolados. O repositório traz um exemplo que abre desenhos DXF.
Veja [como criar o seu](PLUGINS.pt-BR.md).

![Tela de plugins](images/plugins-pt.png)

## Teclas

| Tecla | Ação |
|---|---|
| Espaço | Abre e fecha a prévia |
| Setas | Passa para outro arquivo |
| ↑ ↓ depois de clicar na prévia | Passa as páginas do documento (← → continuam trocando de arquivo) |
| Ctrl + roda do mouse | Dá zoom nos documentos. Em fotos e 3D, só a roda |
| Enter | Abre no programa padrão |
| Esc | Fecha |

## Estado do projeto

Versão 1.8.1. Funcionando no Windows. Se algum arquivo não abrir, avise em Issues.

## Como gerar o instalador (Linux)

Precisa de Node.js, Python 3 com `ziglang` (0.17.1), ImageMagick, NSIS e do `webview2-com-sys` (0.39.1) baixado pelo Cargo, de onde vem o `WebView2Loader.dll`.

```bash
npm install
python3 i18n/build.py               # traduções
./ui-build.sh                       # interface -> ui/
./build.sh                          # programa  -> build/x64 e build/arm64
cp LICENCAS.txt build/
mkdir -p stage && cp -r ui stage/
makensis setup.nsi                  # build/BoltPreview-Instalador.exe
```

- `src/`: programa Windows (C++)
- `ui-src/`: interface e leitores de formato (JavaScript)
- `i18n/`: traduções
- `plugins/`: plugin de exemplo; `plugins/empacotar.sh` gera o `.boltplugin`
- `test/`: testes

## Autor e uso

Desenvolvido por **Bruno Silva**. © 2026.
Software de uso pessoal e interno. Venda e distribuição externa proibidas.

Os componentes de terceiros seguem as próprias licenças, listadas em `LICENCAS.txt`.
O plugin de exemplo `plugins/dxf` tem licença MIT.
