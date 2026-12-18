# 🔊 Bot de Figurinhas com Som para WhatsApp

Bot que transforma vídeos em **figurinhas animadas COM SOM** no WhatsApp.
Você manda um vídeo com a legenda `!som` e o bot devolve a figurinha com o
som do vídeo — a pessoa toca na figurinha e o som toca (o som fica mutado
por padrão e toca quando toca na figurinha).

> Figurinha com som é um recurso novo do WhatsApp (dezembro de 2026, em
> liberação gradual). Quem recebe precisa de um WhatsApp com o recurso
> ativado (Android 2.26.48.10+ / iOS 2.26.48.23+). O som toca até 3 vezes
> em loop quando a pessoa toca na figurinha.

## Como funciona (por dentro)

Uma figurinha com som **não** é um arquivo só. São dois arquivos enviados
juntos numa mensagem `audioStickerMessage`:

1. **WebP animado 512×512** (a figurinha, com metadados EXIF do pacote e o
   `sound-sha256` — o hash do áudio)
2. **Áudio Ogg Opus mono 48 kHz** (o som, até 10 s, até ~256 KB)

O bot usa as melhores ferramentas atuais do GitHub para isso:

| Ferramenta | Para quê | Por quê |
|---|---|---|
| **[@whiskeysockets/baileys](https://github.com/WhiskeySockets/Baileys) 7.2.4** | Conexão com o WhatsApp (multi-device, via QR) | A biblioteca padrão da comunidade; a versão 7.2.4 já traz utilitários nativos de figurinha com som (`wrapSoundSticker`, `readStickerSound`) |
| **[wa-sound-sticker](https://github.com/alkhrzmy/wa-sound-sticker) 1.0.1** | Converter vídeo → WebP animado + Opus e enviar a `audioStickerMessage` | Feita só para isso: aplica o patch do protobuf em memória (sem tocar em `node_modules`), gera o EXIF com `sound-sha256`, tem CLI para testar sem WhatsApp |
| **[wa-sticker-formatter](https://github.com/AlenVelocity/wa-sticker-formatter) 5.0.0** | Figurinhas normais (sem som) | A mais usada e mantida; a versão 5.1.0 com som ainda não foi publicada no npm (só existe no GitHub), por isso o som fica com a `wa-sound-sticker` |
| **ffmpeg** | Converter vídeo e áudio | Precisa estar instalado no sistema |

Alternativas avaliadas e descartadas: `whatsapp-web.js` (precisa de navegador/
Puppeteer, mais pesado e mais frágil), `raditted/whatsapp-sound-sticker`
(bot pronto, mas edita `node_modules` com patch manual no `postinstall` —
mais frágil a cada update do Baileys), `baileys-rec` (fork do Baileys com
som embutido, mas menos adotado que o Baileys oficial).

## Requisitos

- **Node.js 20.9 ou mais novo** (`node --version`)
- **ffmpeg** instalado e no PATH (`ffmpeg -version`)
  - Ubuntu/Debian: `sudo apt install ffmpeg`
  - macOS: `brew install ffmpeg`
  - Windows: `winget install ffmpeg`
- Um celular com WhatsApp para escanear o QR code

## Instalação e execução

```sh
cd whatsapp-sticker-bot
npm install
npm start
```

Na primeira vez o terminal mostra um **QR code**. No celular:

1. Abra o WhatsApp → **Configurações → Aparelhos conectados → Conectar aparelho**
2. Escaneie o QR code que aparece no terminal
3. Quando aparecer `✅ Conectado ao WhatsApp`, o bot já está no ar

A sessão fica salva na pasta `./auth` — nas próximas vezes não precisa
escanear de novo. Se a sessão expirar, apague a pasta `./auth` e rode
`npm start` novamente.

> ⚠️ Rode o bot no seu computador ou num servidor/VPS com internet normal.
> Ele precisa de uma conexão WebSocket direta com os servidores do WhatsApp.
> Redes com proxy que intercepta TLS (como a deste ambiente de testes) não
> deixam o WebSocket conectar — o bot sobe, mas não chega no QR.

## Comandos (en español)

Envía para o bot (ou num grupo onde ele está) um vídeo, foto ou GIF:

| Comando | O que faz |
|---|---|
| `!sonido` (legenda de um vídeo) | Cria figurinha animada **com o som do vídeo** 🎵 |
| `!sonido` (resposta a um vídeo) | A mesma coisa, respondendo o vídeo |
| `!sonido` + áudio (responda a um vídeo/GIF enviando um áudio junto) | Cria a figurinha com **esse áudio** (mp3, ogg, voz, etc.) |
| `!sticker` (legenda de foto, GIF ou vídeo) | Figurinha normal, sem som |
| `!ayuda` | Mostra a ajuda |
| `!ping` | Testa se o bot está vivo |

`!som` também funciona como apelido de `!sonido`.

Regras: vídeo de até **10 segundos**. A figurinha fica com no máximo
~1 MB. Foto parada não vira figurinha com som (não tem animação nem som)
— para foto, use `!sticker`.

## Personalizar

```sh
STICKER_PACK="Risada do Xavi" STICKER_AUTHOR="Xavi" npm start
```

O nome do pacote e o autor aparecem quando alguém toca na figurinha.

## Testar a conversão sem o WhatsApp

O projeto já vem com um vídeo de teste (`sample.mp4`, 3 s com som):

```sh
npm run test-convert
# ou com outro vídeo/áudio:
node test-convert.js meu-video.mp4 minha-musica.mp3
```

A saída vai para `./out/`:

- `sticker.webp` — a figurinha animada (512×512)
- `sound.ogg` — o áudio Opus

Também dá para converter direto pelo CLI da lib:

```sh
npx wa-sound-sticker convert --image video.mp4 --video-audio --out ./out
npx wa-sound-sticker inspect --file ./out/sticker.webp
```

## Estrutura

```
whatsapp-sticker-bot/
├── index.js          # bot: conexão Baileys (QR), comandos !som / !sticker / !ajuda / !ping
├── converter.js      # conversão e envio (wa-sound-sticker + wa-sticker-formatter)
├── test-convert.js   # teste do pipeline sem WhatsApp
├── sample.mp4        # vídeo de teste (3 s, com som)
├── out/              # saída do teste: sticker.webp + sound.ogg
├── package.json
└── auth/             # sessão do WhatsApp (criada no 1º uso, não commitar)
```

## Problemas comuns

- **QR não aparece / conexão fecha em loop:** a rede bloqueia o WebSocket
  do WhatsApp (proxy, firewall). Rode numa rede normal ou num VPS.
- **`ffmpeg not found`:** instale o ffmpeg (veja Requisitos).
- **A figurinha chega sem som no celular de alguém:** o WhatsApp dessa
  pessoa ainda não tem o recurso liberado (liberação gradual por conta).
- **Vídeo muito longo:** o bot corta em 10 s; mande um vídeo mais curto
  para manter a qualidade.
- **Sessão expirou (`loggedOut`):** apague `./auth` e escaneie o QR de novo.
