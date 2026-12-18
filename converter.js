// converter.js — conversão e envio de figurinhas (com ou sem som).
//
// Stack:
// - Figurinha COM SOM: `wa-sound-sticker` (ffmpeg + sharp). Uma figurinha com
//   som NÃO é um arquivo só: são dois arquivos enviados juntos numa mensagem
//   `audioStickerMessage` (campo 134 do protobuf): um WebP animado 512x512
//   (com EXIF 0x5741 e o sha256 do áudio) + um Ogg Opus mono 48 kHz.
//   A lib faz a conversão, o patch do protobuf do Baileys (em memória, sem
//   tocar em node_modules) e o envio.
// - Figurinha normal: `wa-sticker-formatter` (toMessage, aceito pelo Baileys).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Sticker, StickerTypes } from 'wa-sticker-formatter'
import { installSoundStickerCodec, sendSoundSticker as libSendSoundSticker } from 'wa-sound-sticker'
import { proto } from '@whiskeysockets/baileys'

// Ativa o codec de figurinha com som no Baileys (uma vez, na inicialização).
installSoundStickerCodec(proto)

export const PACK = process.env.STICKER_PACK || 'Figurinhas com Som'
export const AUTHOR = process.env.STICKER_AUTHOR || 'Xavi Bot'

let tmpCounter = 0
async function writeTemp(buffer, ext) {
  const file = path.join(os.tmpdir(), `stickerbot-${process.pid}-${Date.now()}-${tmpCounter++}${ext}`)
  await fs.promises.writeFile(file, buffer)
  return file
}

/**
 * Envia uma figurinha animada COM SOM para o chat.
 * @param {object} sock socket do Baileys
 * @param {string} jid chat de destino
 * @param {Buffer} mediaBuffer vídeo/GIF/imagem recebido
 * @param {object} opts { mediaExt: '.mp4', audioBuffer?: Buffer, audioExt?: '.mp3' }
 *   - sem audioBuffer: usa o áudio do próprio vídeo (useVideoAudio)
 *   - com audioBuffer: usa esse áudio (mp3, ogg, voz, etc.)
 */
export async function sendSoundSticker(sock, jid, mediaBuffer, opts = {}) {
  const mediaPath = await writeTemp(mediaBuffer, opts.mediaExt || '.mp4')
  let audioPath
  try {
    if (opts.audioBuffer) {
      audioPath = await writeTemp(opts.audioBuffer, opts.audioExt || '.mp3')
    }
    await libSendSoundSticker(sock, jid, {
      filePath: mediaPath,
      ...(audioPath ? { audioPath } : { useVideoAudio: true }),
      fit: 'cover',
      packName: PACK,
      publisher: AUTHOR,
      emojis: ['🔊'],
    })
  } finally {
    fs.promises.unlink(mediaPath).catch(() => {})
    if (audioPath) fs.promises.unlink(audioPath).catch(() => {})
  }
}

/** Converte imagem, GIF ou vídeo numa figurinha comum (sem som) para o Baileys. */
export async function mediaToSticker(input, opts = {}) {
  const sticker = new Sticker(input, {
    pack: PACK,
    author: AUTHOR,
    type: StickerTypes.CROPPED,
    quality: 80,
    fps: 15,
    maxDuration: opts.maxDuration || 10,
    categories: ['😂', '🔥'],
  })
  return sticker.toMessage()
}
