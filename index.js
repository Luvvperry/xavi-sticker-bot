// index.js — Bot de stickers CON SONIDO para WhatsApp.
// Conecta con QR (multi-file auth, la sesión queda guardada en ./auth).
// Envía un video con la leyenda "!sonido" y el bot devuelve el sticker animado
// con el sonido del video. Ver todos los comandos con "!ayuda".
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import {
  mediaToSticker,
  sendSoundSticker,
} from './converter.js'

const log = pino({ level: process.env.LOG_LEVEL || 'info' })

const AJUDA = `👋 *Bot de Stickers con Sonido* 🔊

Envía un *video corto* (hasta 10 segundos) con uno de los comandos en la leyenda — o responde a un video con el comando:

• *!sonido* — crea sticker animado *CON EL SONIDO* del video 🎵
• *!sticker* — crea sticker animado normal (sin sonido)

*Sonido de otro archivo:*
• Responde a un video o GIF con *!sonido* enviando un *audio/voz* junto, o envía el audio respondiendo al video — el bot usa ese sonido en el sticker.

• *!ayuda* — muestra esta ayuda
• *!ping* — prueba si el bot está vivo

Tip: el sonido suena cuando la persona *toca el sticker* (llega silenciado por defecto). Funciona en el WhatsApp con stickers de sonido (Android 2.26.48.10+ / iOS 2.26.48.23+).`

function textOf(msg) {
  const m = msg.message
  if (!m) return ''
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  ).trim()
}

function quotedMsg(msg) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo
  if (!ctx?.quotedMessage) return null
  return { key: { remoteJid: msg.key.remoteJid, id: ctx.stanzaId, fromMe: false, participant: ctx.participant }, message: ctx.quotedMessage }
}

function mediaOf(msg) {
  const m = msg.message
  if (!m) return null
  if (m.videoMessage) return { kind: 'video', msg }
  if (m.imageMessage) return { kind: 'image', msg }
  if (m.audioMessage || m.pttMessage) return { kind: 'audio', msg }
  return null
}

async function download(msgObj) {
  return downloadMediaMessage(msgObj, 'buffer', {})
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['StickerSonido Bot', 'Chrome', '1.0'],
    syncFullHistory: false,
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n📱 Escanea el QR con WhatsApp (Dispositivos vinculados):\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      console.log('✅ Conectado a WhatsApp como', sock.user?.id)
      console.log('💬 Envía un video con la leyenda !sonido para probar.')
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      const loggedOut = code === DisconnectReason.loggedOut
      console.log('❌ Conexión cerrada.', loggedOut ? 'Sesión expirada — borra la carpeta ./auth y escanea el QR de nuevo.' : 'Reintentando en 5s...')
      if (!loggedOut) setTimeout(start, 5000)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue
      const jid = msg.key.remoteJid
      if (!jid || jid === 'status@broadcast') continue
      const text = textOf(msg).toLowerCase()
      if (!text) continue

      try {
        if (text === '!ping') {
          await sock.sendMessage(jid, { text: '🏓 ¡pong! Bot de stickers con sonido en línea.' }, { quoted: msg })
          continue
        }
        if (['!ayuda', '!help', '!menu', '!comandos'].includes(text)) {
          await sock.sendMessage(jid, { text: AJUDA }, { quoted: msg })
          continue
        }
        if (text !== '!sonido' && text !== '!som' && text !== '!sticker') continue

        // Medio: en el propio mensaje o en el mensaje respondido
        let target = mediaOf(msg)
        let audioBuffer = null
        if (!target) {
          const q = quotedMsg(msg)
          if (q) target = mediaOf(q)
        }
        // Audio aparte: el propio mensaje es audio y responde a un video/GIF
        if (mediaOf(msg)?.kind === 'audio') {
          const q = quotedMsg(msg)
          const qMedia = q && mediaOf(q)
          if (qMedia && (qMedia.kind === 'video' || qMedia.kind === 'image')) {
            audioBuffer = await download(msg)
            target = qMedia
          }
        }

        if (!target) {
          await sock.sendMessage(jid, { text: '❌ Envía un video (o responde a un video) con el comando *!sonido*.' }, { quoted: msg })
          continue
        }

        const mediaBuffer = await download(target.msg)

        if (text === '!sticker') {
          const stickerMsg = await mediaToSticker(mediaBuffer)
          await sock.sendMessage(jid, stickerMsg, { quoted: msg })
          continue
        }

        // !sonido — necesita animación (video, GIF o WebP animado) + sonido
        if (target.kind === 'image' && !audioBuffer) {
          const mime = target.msg.message?.imageMessage?.mimetype || ''
          if (mime !== 'image/gif') {
            await sock.sendMessage(jid, { text: '❌ Para sticker *con sonido* envía un *video* con la leyenda *!sonido*, o un GIF + un audio. Una foto no tiene sonido ni animación — usa *!sticker* para fotos.' }, { quoted: msg })
            continue
          }
        }

        await sock.sendMessage(jid, { text: '⏳ Creando tu sticker con sonido... (tarda unos segundos)' }, { quoted: msg })

        const sound = audioBuffer
          ? await sendSoundSticker(sock, jid, mediaBuffer, {
              mediaExt: target.kind === 'video' ? '.mp4' : '.gif',
              audioBuffer,
              audioExt: '.ogg',
            })
          : await sendSoundSticker(sock, jid, mediaBuffer, {
              mediaExt: target.kind === 'video' ? '.mp4' : '.gif',
            })

        log.info({ jid }, 'sticker con sonido enviado')
      } catch (err) {
        log.error(err, 'fallo al procesar comando')
        await sock
          .sendMessage(jid, { text: '❌ No pude crear el sticker. Prueba un video más corto (hasta 10s) y con sonido. Error: ' + (err?.message || err) }, { quoted: msg })
          .catch(() => {})
      }
    }
  })
}

start().catch((err) => {
  console.error('Fallo al iniciar el bot:', err)
  process.exit(1)
})
