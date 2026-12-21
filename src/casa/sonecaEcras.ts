// Os ecrãs do Soneca, desenhados num canvas: o MMO no monitor do PC, a bola na TV da sala e o Z do sono.
import * as THREE from 'three'

/**
 * o ecrã do PC com o MMO a correr (um jogo de fantasia qualquer): terceira pessoa, o boneco dele à frente de um
 * bicho com a barra de vida, números de dano a subir, barras de vida e mana, minimapa, chat e a barra de skills
 */
export function ecraJogo() {
  const W = 512
  const H = 294
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const chat = ['[Guild] Kael: alguém para a dungeon?', '[Trade] Vendo Lapis +5', '[Party] Soneca: buffs!', '[Guild] Nyx: gg', '[Shout] procura-se healer']
  const desenhar = (t: number, aJogar: boolean) => {
    // céu, montanhas e chão
    const ceu = x.createLinearGradient(0, 0, 0, H * 0.55)
    ceu.addColorStop(0, '#5d7fb8')
    ceu.addColorStop(1, '#c9b48a')
    x.fillStyle = ceu
    x.fillRect(0, 0, W, H)
    x.fillStyle = '#6a6f88'
    x.beginPath()
    x.moveTo(0, 150)
    for (let i = 0; i <= 8; i++) x.lineTo(i * 64, 110 + ((i * 37) % 45))
    x.lineTo(W, 160)
    x.lineTo(0, 160)
    x.fill()
    const chao = x.createLinearGradient(0, 150, 0, H)
    chao.addColorStop(0, '#5d7a3a')
    chao.addColorStop(1, '#3c5424')
    x.fillStyle = chao
    x.fillRect(0, 150, W, H - 150)
    // caminho de terra
    x.fillStyle = '#8a7350'
    x.beginPath()
    x.moveTo(230, 150)
    x.lineTo(280, 150)
    x.lineTo(380, H)
    x.lineTo(130, H)
    x.fill()
    // árvores ao fundo
    for (const [ax, ay, r] of [
      [60, 160, 22],
      [110, 150, 16],
      [420, 158, 24],
      [470, 150, 15],
    ]) {
      x.fillStyle = '#4a3624'
      x.fillRect(ax - 3, ay, 6, 22)
      x.fillStyle = '#2f5a2a'
      x.beginPath()
      x.arc(ax, ay - r * 0.4, r, 0, 7)
      x.fill()
    }
    // o bicho: um javali-demónio roxo que salta quando leva
    const leva = aJogar ? Math.max(0, Math.sin(t * 6)) : 0
    const bx = 300
    const by = 178 - leva * 4
    x.fillStyle = '#5b3a6e'
    x.beginPath()
    x.ellipse(bx, by, 34, 20, 0, 0, 7)
    x.fill()
    x.fillStyle = '#e8e0d0'
    x.beginPath()
    x.moveTo(bx - 30, by + 2)
    x.lineTo(bx - 44, by - 8)
    x.lineTo(bx - 30, by - 4)
    x.fill()
    x.fillStyle = '#ff3a3a'
    x.fillRect(bx - 22, by - 8, 4, 4)
    x.fillStyle = '#3a2448'
    for (const px of [-20, -6, 10, 22]) x.fillRect(bx + px, by + 14, 6, 12)
    // barra de vida do bicho, por cima
    const vida = aJogar ? 1 - ((t * 0.07) % 1) : 0.8
    x.fillStyle = '#000a'
    x.fillRect(bx - 36, by - 42, 72, 7)
    x.fillStyle = '#d83a3a'
    x.fillRect(bx - 35, by - 41, 70 * vida, 5)
    x.fillStyle = '#ffe9a0'
    x.font = 'bold 10px sans-serif'
    x.textAlign = 'center'
    x.fillText('Javali Sombrio Nv. 47', bx, by - 46)
    // o boneco dele de costas, com a espada a dar
    const gx = 220
    const gy = 236
    const golpe = aJogar ? Math.sin(t * 6) : 0
    x.fillStyle = '#2b2b3a'
    x.fillRect(gx - 14, gy - 40, 28, 42) // capa
    x.fillStyle = '#8a8fa0'
    x.fillRect(gx - 12, gy - 52, 24, 16) // ombreiras
    x.fillStyle = '#d9b48a'
    x.beginPath()
    x.arc(gx, gy - 58, 9, 0, 7)
    x.fill()
    x.fillStyle = '#3a2a1a'
    x.beginPath()
    x.arc(gx, gy - 60, 9, Math.PI, 0)
    x.fill()
    x.save()
    x.translate(gx + 14, gy - 40)
    x.rotate(-0.9 + golpe * 0.8)
    x.fillStyle = '#c8d4e8'
    x.fillRect(-2, -46, 4, 46)
    x.fillStyle = '#c9a227'
    x.fillRect(-7, -2, 14, 4)
    x.restore()
    x.fillStyle = '#7cf'
    x.font = 'bold 9px sans-serif'
    x.fillText('Soneca', gx, gy - 74)
    // números de dano a subir
    if (aJogar) {
      for (let i = 0; i < 3; i++) {
        const f = (t * 0.9 + i / 3) % 1
        x.globalAlpha = 1 - f
        x.fillStyle = i === 1 ? '#ffd23a' : '#fff'
        x.font = `bold ${i === 1 ? 16 : 12}px sans-serif`
        x.fillText(String([1287, 4410, 980][i] + Math.floor(t) * 7), bx + (i - 1) * 26, by - 52 - f * 40)
      }
      x.globalAlpha = 1
    }
    // vida e mana (canto de cima à esquerda) e minimapa (à direita)
    x.textAlign = 'left'
    x.fillStyle = '#000a'
    x.fillRect(8, 8, 150, 34)
    x.fillStyle = '#c33'
    x.fillRect(12, 12, 142 * (0.7 + 0.1 * Math.sin(t * 0.3)), 10)
    x.fillStyle = '#36c'
    x.fillRect(12, 26, 142 * (0.45 + 0.2 * Math.sin(t * 0.5 + 1)), 10)
    x.fillStyle = '#000b'
    x.beginPath()
    x.arc(W - 44, 44, 34, 0, 7)
    x.fill()
    x.strokeStyle = '#c9a227'
    x.lineWidth = 3
    x.stroke()
    x.fillStyle = '#4d7a3a'
    x.beginPath()
    x.arc(W - 44, 44, 30, 0, 7)
    x.fill()
    x.fillStyle = '#ff3'
    x.fillRect(W - 46, 42, 4, 4)
    x.fillStyle = '#f33'
    x.fillRect(W - 36, 34, 3, 3)
    // chat
    x.fillStyle = '#0008'
    x.fillRect(8, H - 92, 200, 62)
    x.font = '9px sans-serif'
    const k = Math.floor(t / 2.5)
    for (let i = 0; i < 5; i++) {
      x.fillStyle = ['#8f8', '#fc6', '#6cf', '#8f8', '#f9c'][(i + k) % 5]
      x.fillText(chat[(i + k) % chat.length], 12, H - 80 + i * 11)
    }
    // barra de skills, com uma a recarregar
    const sx = W / 2 - 130
    for (let i = 0; i < 10; i++) {
      x.fillStyle = '#111'
      x.fillRect(sx + i * 26, H - 26, 24, 22)
      x.fillStyle = ['#a33', '#36a', '#3a6', '#a83', '#83a', '#3aa', '#aa3', '#a55', '#55a', '#5a5'][i]
      x.fillRect(sx + i * 26 + 2, H - 24, 20, 18)
      const cd = aJogar ? (t * 0.8 + i * 0.37) % 1 : 1
      if (cd < 0.6) {
        x.fillStyle = '#000a'
        x.fillRect(sx + i * 26 + 2, H - 24, 20, 18 * (1 - cd / 0.6))
      }
    }
    tex.needsUpdate = true
  }
  desenhar(0, false)
  return { tex, desenhar }
}

/** a bola na TV da sala: o relvado visto da bancada, os jogadores a correr atrás da bola e o marcador */
export function ecraBola() {
  const W = 480
  const H = 276
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const desenhar = (t: number) => {
    // relvado às riscas, em perspetiva (mais estreito ao fundo)
    for (let i = 0; i < 10; i++) {
      x.fillStyle = i % 2 ? '#2f8a3a' : '#38994a'
      const y0 = 40 + (i * (H - 40)) / 10
      x.fillRect(0, y0, W, (H - 40) / 10 + 1)
    }
    x.fillStyle = '#1a2230'
    x.fillRect(0, 0, W, 40)
    // bancada com público aos pontinhos
    for (let i = 0; i < 160; i++) {
      x.fillStyle = ['#c33', '#fc3', '#eee', '#36c'][i % 4]
      x.fillRect((i * 37) % W, 6 + ((i * 13) % 30), 3, 3)
    }
    x.strokeStyle = '#ffffffcc'
    x.lineWidth = 2
    x.beginPath()
    x.moveTo(W / 2, 40)
    x.lineTo(W / 2, H)
    x.stroke()
    x.beginPath()
    x.ellipse(W / 2, 160, 60, 30, 0, 0, 7)
    x.stroke()
    x.strokeRect(-2, 110, 60, 100)
    x.strokeRect(W - 58, 110, 60, 100)
    // a bola anda de um lado para o outro e os jogadores vão atrás
    const bx = W / 2 + Math.sin(t * 0.7) * 170 + Math.sin(t * 2.3) * 20
    const by = 160 + Math.sin(t * 1.1) * 60
    for (let i = 0; i < 12; i++) {
      const equipa = i % 2
      const px = bx + Math.sin(t * 0.9 + i * 1.7) * (40 + i * 9) + (equipa ? 30 : -30)
      const py = by + Math.cos(t * 0.8 + i * 2.1) * (20 + i * 4)
      x.fillStyle = equipa ? '#f4f4f4' : '#d42a2a'
      x.fillRect(px - 3, py - 10, 7, 10)
      x.fillStyle = '#222'
      x.fillRect(px - 3, py, 2, 5)
      x.fillRect(px + 2, py, 2, 5)
    }
    x.fillStyle = '#fff'
    x.beginPath()
    x.arc(bx, by, 4, 0, 7)
    x.fill()
    // marcador
    const min = Math.floor((t * 2) % 90)
    x.fillStyle = '#000c'
    x.fillRect(10, 48, 178, 24)
    x.fillStyle = '#fff'
    x.font = 'bold 14px sans-serif'
    x.textAlign = 'left'
    x.fillText(`SONECAS ${min > 60 ? 2 : 1} - 1 VIZINHOS`, 16, 65)
    x.fillStyle = '#fc3'
    x.fillText(`${min}'`, 196, 65)
    tex.needsUpdate = true
  }
  desenhar(0)
  return { tex, desenhar }
}

/** um Z para o sono (sprite) */
export function texturaZ() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  x.font = 'bold 52px sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineWidth = 6
  x.strokeStyle = '#1b2440'
  x.strokeText('Z', 32, 34)
  x.fillStyle = '#ffe9a0'
  x.fillText('Z', 32, 34)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
