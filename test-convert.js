// test-convert.js — testa o pipeline de conversão sem precisar do WhatsApp.
// Uso: node test-convert.js [video.mp4] [audio.mp3]
// Sem argumentos, usa ./sample.mp4 e o áudio do próprio vídeo.
// Usa o CLI da wa-sound-sticker (mesma conversão que o bot usa) e verifica
// a saída: ./out/sticker.webp (animado) e ./out/sound.ogg (Opus).
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'

const input = process.argv[2] || './sample.mp4'
const audioInput = process.argv[3] || null
const outDir = './out'
fs.mkdirSync(outDir, { recursive: true })

if (!fs.existsSync(input)) {
  console.error(`❌ Arquivo não encontrado: ${input}`)
  console.error('   Crie um vídeo de teste, por exemplo:')
  console.error('   ffmpeg -f lavfi -i testsrc=duration=3:size=512x512:rate=15 -f lavfi -i sine=frequency=880:duration=3 -shortest -c:v libx264 -c:a aac sample.mp4')
  process.exit(1)
}

console.log(`🎬 Convertendo ${input}${audioInput ? ` + áudio ${audioInput}` : ' (áudio do vídeo)'}...`)
const t0 = Date.now()
const args = ['wa-sound-sticker', 'convert', '--image', input, '--fit', 'cover', '--pack', 'Figurinhas com Som', '--publisher', 'Xavi Bot', '--out', outDir]
if (audioInput) args.push('--audio', audioInput)
else args.push('--video-audio')

const res = spawnSync('npx', args, { stdio: 'inherit' })
if (res.status !== 0) {
  console.error('❌ Conversão falhou.')
  process.exit(res.status || 1)
}

for (const f of ['sticker.webp', 'sound.ogg']) {
  const p = `${outDir}/${f}`
  if (fs.existsSync(p)) {
    const size = (fs.statSync(p).size / 1024).toFixed(1)
    console.log(`✅ ${p} (${size} KB)`)
    try {
      const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=format_name,duration,size', '-show_entries', 'stream=codec_name,codec_type,width,height', '-of', 'default=noprint_wrappers=1', p], { encoding: 'utf8' })
      console.log(probe.trim().split('\n').map((l) => '   ' + l).join('\n'))
    } catch { /* ffprobe não lê WebP animado em algumas versões; tudo bem */ }
  } else {
    console.log(`⚠️  ${p} não foi gerado (o CLI pode usar outro nome — veja a pasta ${outDir}/)`)
  }
}
console.log(`⏱️  Tempo: ${((Date.now() - t0) / 1000).toFixed(1)}s`)
console.log('ℹ️  No WhatsApp, os dois arquivos vão juntos numa audioStickerMessage (WebP + Opus).')
