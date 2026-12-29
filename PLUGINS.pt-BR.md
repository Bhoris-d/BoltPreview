# Como criar um plugin para o BoltPreview

[English](PLUGINS.md)

Um plugin ensina o BoltPreview a abrir um formato novo. Ele é uma pasta com dois arquivos:

```
meu-plugin/
  plugin.json   quem é o plugin e o que ele abre
  main.js       o código
```

Compacte o **conteúdo** da pasta em ZIP e troque a extensão para `.boltplugin`. Para instalar, selecione o arquivo no Explorador, aperte espaço e clique em **Instalar plugin**.

## plugin.json

```json
{
  "api": 1,
  "id": "meu-plugin",
  "name": "Meu plugin",
  "version": "1.0.0",
  "author": "Seu nome",
  "license": "MIT",
  "description": "O que ele mostra.",
  "extensions": ["abc", "xyz"]
}
```

- `api`: sempre `1`.
- `id`: de 2 a 40 letras minúsculas, números ou hífen. Instalar outro plugin com o mesmo `id` atualiza o anterior.
- `name` e `description` podem ser um texto ou um por idioma: `{ "en": "…", "pt": "…" }`.
- `extensions`: extensões sem ponto. O plugin tem prioridade sobre o leitor do BoltPreview; se falhar, o BoltPreview tenta o leitor dele.

## main.js

```js
BoltPreview.preview(async file => {
  const texto = new TextDecoder().decode(await file.bytes());
  return { type: 'file', format: 'txt', data: texto.toUpperCase() };
});
```

### O que o plugin recebe

| Item | O que é |
|---|---|
| `file.name`, `file.extension`, `file.size` | Nome, extensão e tamanho em bytes |
| `file.dark` | `true` se o Windows está no modo escuro |
| `await file.bytes()` | O arquivo inteiro (`Uint8Array`) |
| `await file.read(inicio, fim)` | Só um trecho, de até 16 MB; bom para arquivos grandes |
| `await BoltPreview.asset('dados.bin')` | Um arquivo que veio junto com o plugin (`ArrayBuffer`) |

### O que o plugin devolve

| Tipo | Exemplo |
|---|---|
| Arquivo convertido | `{ type: 'file', format: 'svg', data }`: qualquer formato que o BoltPreview já abre, como `pdf`, `png`, `svg`, `stl`, `glb`, `csv`, `txt` e `html` |
| Imagem em pixels | `{ type: 'pixels', width, height, data, alpha: true }`: RGBA, 4 bytes por pixel |
| Lista | `{ type: 'list', title: 'Projeto', groups: [{ name: 'Camadas', items: ['Fundo', 'Texto'] }] }` |

Para avisar que não conseguiu abrir, use `throw Error('motivo')`.

## Limites de segurança

O plugin roda isolado: sem internet, sem acesso à janela, a outros arquivos do computador ou a outros plugins. Ele tem 60 segundos para responder e é encerrado quando a pessoa troca de arquivo. WebAssembly é permitido.

Um `.boltplugin` só pode conter arquivos `.js`, `.json`, `.wasm`, `.txt`, `.md`, `.png`, `.jpg`, `.svg`, `.bin`, `.data` e `.csv`, com nomes sem espaços nem acentos.

O isolamento protege o computador, mas não garante que a prévia esteja correta. Instale plugins de quem você confia.

## Exemplo

`plugins/dxf` é curto e comentado, bom para começar. `plugins/empacotar.sh` gera o `.boltplugin`.
