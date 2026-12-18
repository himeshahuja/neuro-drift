import { CONE_R, type Point, type Track } from '../game/track'
import { RAYS, RAY_LEN, type Car, type Race } from '../game/sim'
import type { Genome } from '../game/nn'

type Ctx = CanvasRenderingContext2D
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string }

import { tokens as T } from '../design/tokens'

/** A `#RRGGBB` token with an alpha. */
export const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
/** Bloodline paint: the car's inherited hue, muted to sit on the forest track. */
export const paint = (hue: number, light = 64) => `hsl(${hue} 42% ${light}%)`

const GROUND = T.cardstock
const ASPHALT = T.forest

function centrePath(ctx: Ctx, track: Track) {
  ctx.beginPath()
  track.center.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.closePath()
}

// Everything that only changes with the track: grass, kerbs, asphalt, start line, cones.
export function drawTrack(ctx: Ctx, track: Track, seed = 1) {
  // The ground is plain cardstock: the Paper grain gives it texture.
  void seed
  ctx.fillStyle = GROUND
  ctx.fillRect(0, 0, track.W, track.H)

  ctx.lineJoin = ctx.lineCap = 'round'
  centrePath(ctx, track)
  ctx.lineWidth = track.width + 8
  ctx.strokeStyle = T.cardstockDeep
  ctx.stroke()
  ctx.setLineDash([12, 12])
  ctx.strokeStyle = T.ink
  ctx.lineCap = 'butt'
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineWidth = track.width
  ctx.strokeStyle = ASPHALT
  ctx.stroke()
  ctx.setLineDash([10, 16])
  ctx.lineWidth = 1.5
  ctx.strokeStyle = alpha(T.cardstock, 0.14)
  ctx.stroke()
  ctx.setLineDash([])

  // Chequered start line across the track.
  const { x, y, angle } = track.start
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  const sq = track.width / 8
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 ? T.ink : T.cardstock
      ctx.fillRect(-sq + col * sq, -track.width / 2 + row * sq, sq, sq)
    }
  }
  ctx.restore()

  for (const c of track.cones) drawCone(ctx, c.x, c.y)
}

function drawCone(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = T.ink
  ctx.beginPath()
  ctx.arc(x, y, CONE_R - 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = T.cardstockDeep
  ctx.beginPath()
  ctx.arc(x, y, CONE_R - 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = T.cardstock
  ctx.beginPath()
  ctx.arc(x, y, CONE_R - 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = T.ink
  ctx.beginPath()
  ctx.arc(x, y, 2.5, 0, Math.PI * 2)
  ctx.fill()
}

function carBody(ctx: Ctx, car: Car, fill: string) {
  ctx.save()
  ctx.translate(car.x, car.y)
  ctx.rotate(car.angle)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(-8, -4.5, 16, 9, 2)
  ctx.fill()
  ctx.fillStyle = alpha(T.forestDeep, 0.6)
  ctx.fillRect(0.5, -3.2, 3.5, 6.4)
  ctx.restore()
}

export function drawSkids(ctx: Ctx, cars: Car[]) {
  for (const car of cars) {
    if (!car.alive || car.speed < 140 || Math.abs(car.steer) < 0.6) continue
    const c = Math.cos(car.angle), s = Math.sin(car.angle)
    ctx.fillStyle = alpha(T.forestDeep, 0.35)
    for (const side of [-3.5, 3.5]) {
      ctx.fillRect(car.x - c * 7 - s * side - 1, car.y - s * 7 + c * side - 1, 2, 2)
    }
  }
}

export function drawCars(ctx: Ctx, race: Race, leader: Car | null, player: Car | null) {
  for (const car of race.cars) {
    if (!car.alive && !car.finished) carBody(ctx, car, alpha(T.forestMoss, 0.45))
  }
  for (const car of race.cars) {
    if ((car.alive || car.finished) && car !== leader) carBody(ctx, car, paint(car.hue))
  }
  if (leader) {
    ctx.lineWidth = 1
    for (let i = 0; i < RAYS.length; i++) {
      const a = leader.angle + RAYS[i], d = leader.sensors[i] * RAY_LEN
      const hx = leader.x + Math.cos(a) * d, hy = leader.y + Math.sin(a) * d
      ctx.strokeStyle = alpha(T.cardstock, 0.35)
      ctx.beginPath()
      ctx.moveTo(leader.x, leader.y)
      ctx.lineTo(hx, hy)
      ctx.stroke()
      ctx.fillStyle = leader.sensors[i] < 0.25 ? T.spark : alpha(T.cardstock, 0.8)
      ctx.fillRect(hx - 2, hy - 2, 4, 4)
    }
    // The leader is the one spark on the track.
    ctx.strokeStyle = T.spark
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(leader.x, leader.y, 15, 0, Math.PI * 2)
    ctx.stroke()
    carBody(ctx, leader, paint(leader.hue, 70))
  }
  if (player) {
    carBody(ctx, player, player.alive ? T.cardstock : alpha(T.cardstock, 0.3))
    ctx.fillStyle = T.cardstock
    ctx.font = '500 11px Jost, sans-serif'
    ctx.textAlign = 'center'
    ctx.letterSpacing = '2px'
    ctx.fillText('YOU', player.x, player.y - 13)
    ctx.letterSpacing = '0px'
  }
}

export function drawParticles(ctx: Ctx, particles: Particle[]) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life)
    ctx.fillStyle = p.color
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
  }
  ctx.globalAlpha = 1
}

export function drawStroke(ctx: Ctx, pts: Point[]) {
  if (pts.length < 2) return
  ctx.strokeStyle = T.ink
  ctx.lineWidth = 4
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.beginPath()
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.stroke()
}

// The leader's brain: inputs on the left, steer and throttle on the right.
export function drawBrain(ctx: Ctx, w: number, h: number, sizes: number[], genome: Genome | null | undefined, acts: Float32Array[] | undefined) {
  ctx.clearRect(0, 0, w, h)
  if (!genome) return
  const padX = 14, padY = 12
  const pos = sizes.map((n, l) => Array.from({ length: n }, (_, i) => ({
    x: padX + (l / (sizes.length - 1)) * (w - padX * 2),
    y: padY + (n === 1 ? 0.5 : i / (n - 1)) * (h - padY * 2),
  })))
  let k = 0
  for (let l = 1; l < sizes.length; l++) {
    for (let j = 0; j < sizes[l]; j++) {
      k++
      for (let i = 0; i < sizes[l - 1]; i++) {
        const wgt = genome[k++]
        const signal = Math.abs(wgt * acts![l - 1][i])
        ctx.strokeStyle = alpha(wgt > 0 ? T.forest : T.forestMoss, Math.min(0.85, 0.08 + signal * 0.4))
        ctx.lineWidth = Math.min(2.5, 0.4 + Math.abs(wgt) * 0.6)
        ctx.beginPath()
        ctx.moveTo(pos[l - 1][i].x, pos[l - 1][i].y)
        ctx.lineTo(pos[l][j].x, pos[l][j].y)
        ctx.stroke()
      }
    }
  }
  for (let l = 0; l < sizes.length; l++) {
    for (let i = 0; i < sizes[l]; i++) {
      const a = acts![l][i], p = pos[l][i]
      ctx.fillStyle = T.cardstock
      ctx.beginPath()
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = alpha(a >= 0 ? T.forest : T.forestMoss, 0.2 + Math.abs(a) * 0.8)
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

// Best and mean laps per generation.
export function drawChart(ctx: Ctx, w: number, h: number, history: Race['history']) {
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = alpha(T.ink, 0.3)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, h - 0.5)
  ctx.lineTo(w, h - 0.5)
  ctx.stroke()
  if (history.length < 2) return
  const top = Math.max(1, ...history.map(p => p.best))
  const line = (key: 'best' | 'mean', color: string, width: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    history.forEach((p, i) => {
      const x = (i / (history.length - 1)) * (w - 2) + 1
      const y = h - 2 - (p[key] / top) * (h - 6)
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
    })
    ctx.stroke()
  }
  line('mean', T.forestMoss, 1.25)
  line('best', T.forest, 2)
}
