import { type Point, type Track, buildTrack, pathLength, randomTrack, resample, toggleCone } from '../game/track'
import { type Car, DT, Race, type RaceEvent, SIZES, drive, makeCar } from '../game/sim'
import { type Particle, drawBrain, drawCars, drawChart, drawParticles, drawSkids, drawStroke, drawTrack, paint } from './render'
import { tokens as T } from '../design/tokens'

type Dir = 'up' | 'down' | 'left' | 'right'

/**
 * The race and everything drawn over it: the cached track and skid layers,
 * crash particles, the circuit being drawn, and the car the visitor drives.
 */
export class World {
  readonly W: number
  readonly H: number
  track: Track
  trackSeed = Math.floor(Math.random() * 1e9)
  race: Race
  speed = 1
  drawing = false
  stroke: Point[] | null = null
  player: Car | null = null
  playerBest = Infinity
  keys = new Set<Dir>()
  /** Called when a lap record falls or a new generation starts, so the HUD can flash. */
  onFlash: (what: 'lap' | 'gen') => void = () => {}

  private playerClock = 0
  private respawnAt = 0
  private particles: Particle[] = []
  private view = { scale: 1, ox: 0, oy: 0, dpr: 1 }
  private trackLayer = document.createElement('canvas')
  private skidLayer = document.createElement('canvas')
  private skidCtx = this.skidLayer.getContext('2d')!
  private acc = 0

  constructor(private canvas: HTMLCanvasElement, private brain: HTMLCanvasElement, private chart: HTMLCanvasElement) {
    const portrait = innerHeight > innerWidth * 1.1
    this.W = portrait ? 1000 : 1600
    this.H = portrait ? 1600 : 1000
    this.track = buildTrack(randomTrack(this.W, this.H, Math.random), this.W, this.H)
    this.race = new Race(this.track, { rand: Math.random, pop: 120 })
  }

  layout() {
    const { canvas, W, H, view } = this
    const dpr = Math.min(2, devicePixelRatio || 1)
    const vw = innerWidth, vh = innerHeight
    canvas.width = vw * dpr
    canvas.height = vh * dpr
    view.dpr = dpr
    view.scale = Math.min(vw / W, vh / H)
    view.ox = (vw - W * view.scale) / 2
    view.oy = (vh - H * view.scale) / 2
    for (const layer of [this.trackLayer, this.skidLayer]) {
      layer.width = Math.ceil(W * view.scale * dpr)
      layer.height = Math.ceil(H * view.scale * dpr)
    }
    this.skidCtx.setTransform(view.scale * dpr, 0, 0, view.scale * dpr, 0, 0)
    this.paintTrack()
    for (const c of [this.brain, this.chart]) {
      const r = c.getBoundingClientRect()
      c.width = r.width * dpr
      c.height = r.height * dpr
      c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    this.paintChart()
  }

  paintTrack() {
    const t = this.trackLayer.getContext('2d')!
    t.setTransform(this.view.scale * this.view.dpr, 0, 0, this.view.scale * this.view.dpr, 0, 0)
    drawTrack(t, this.track, this.trackSeed)
  }

  paintChart() {
    const r = this.chart.getBoundingClientRect()
    drawChart(this.chart.getContext('2d')!, r.width, r.height, this.race.history)
  }

  private clearSkids() {
    this.skidCtx.clearRect(0, 0, this.W, this.H)
  }

  useTrack(next: Track) {
    this.track = next
    this.trackSeed = Math.floor(Math.random() * 1e9)
    this.race.setTrack(next)
    if (this.player) this.resetPlayer()
    this.playerBest = Infinity
    this.particles.length = 0
    this.clearSkids()
    this.paintTrack()
  }

  newTrack() {
    this.useTrack(buildTrack(randomTrack(this.W, this.H, Math.random), this.W, this.H))
  }

  restart() {
    this.race.restart()
    this.particles.length = 0
    this.clearSkids()
    this.paintChart()
  }

  setPlayer(on: boolean) {
    if (on && !this.player) {
      this.resetPlayer()
      this.playerBest = Infinity
    } else if (!on) {
      this.player = null
    }
  }

  private resetPlayer() {
    this.player = makeCar(this.track)
    this.playerClock = 0
  }

  private burst(x: number, y: number, color: string, count: number, force: number) {
    for (let i = 0; i < count && this.particles.length < 700; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * force
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: 1.5 + Math.random() * 2.5, color })
    }
  }

  private stepPlayer() {
    const player = this.player!
    this.playerClock += DT
    if (!player.alive) {
      if (this.playerClock >= this.respawnAt) this.resetPlayer()
      return
    }
    const { keys } = this
    const steer = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0)
    const throttle = keys.has('up') ? 1 : keys.has('down') ? -1 : -0.05
    const ev = drive(player, this.track, steer, throttle, this.playerClock)
    if (ev === 'crash') {
      this.burst(player.x, player.y, T.cardstock, 26, 3)
      this.respawnAt = this.playerClock + 0.9
    } else if (ev === 'lap') {
      this.playerBest = Math.min(this.playerBest, player.lastLap)
    }
  }

  private simulate(steps: number) {
    const events: RaceEvent[] = []
    for (let i = 0; i < steps; i++) {
      this.race.step(events)
      if (this.player) this.stepPlayer()
    }
    const crashCount = events.reduce((n, e) => n + (e.type === 'crash' ? 1 : 0), 0)
    const per = crashCount > 40 ? 2 : crashCount > 10 ? 5 : 12
    for (const ev of events) {
      if (ev.type === 'crash') this.burst(ev.x, ev.y, paint(ev.hue, 70), per, 1 + ev.speed / 140)
      else if (ev.type === 'record') this.onFlash('lap')
      else if (ev.type === 'generation') {
        const s = this.skidCtx
        s.save()
        s.globalCompositeOperation = 'destination-out'
        s.fillStyle = 'rgba(0,0,0,0.3)'
        s.fillRect(0, 0, this.W, this.H)
        s.restore()
        this.paintChart()
        this.onFlash('gen')
      }
    }
  }

  /** Advances the race by real time dt (seconds) and draws a frame. */
  frame(dt: number) {
    const { ctx, view, particles, race } = { ctx: this.canvas.getContext('2d')!, view: this.view, particles: this.particles, race: this.race }
    if (!this.stroke) {
      this.acc += dt * 60 * this.speed
      const steps = Math.min(150, Math.floor(this.acc))
      this.acc -= steps
      this.simulate(steps)
    }
    for (const p of particles) {
      p.x += p.vx
      p.y += p.vy
      p.vx *= 0.92
      p.vy *= 0.92
      p.life -= dt * 1.4
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1)

    const leader = race.leader()
    drawSkids(this.skidCtx, race.cars)
    if (this.player) drawSkids(this.skidCtx, [this.player])

    const { dpr, scale, ox, oy } = view
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = T.cardstock
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(this.trackLayer, Math.round(ox * dpr), Math.round(oy * dpr))
    ctx.drawImage(this.skidLayer, Math.round(ox * dpr), Math.round(oy * dpr))
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr)
    drawCars(ctx, race, leader, this.player)
    drawParticles(ctx, particles)
    if (this.stroke) drawStroke(ctx, this.stroke)

    const br = this.brain.getBoundingClientRect()
    drawBrain(this.brain.getContext('2d')!, br.width, br.height, SIZES, leader?.genome, leader?.acts)
    return leader
  }

  // Pointer: draw a new circuit, or drop and lift cones.
  private toWorld(e: PointerEvent | React.PointerEvent) {
    return { x: (e.clientX - this.view.ox) / this.view.scale, y: (e.clientY - this.view.oy) / this.view.scale }
  }

  pointerDown(e: React.PointerEvent) {
    const p = this.toWorld(e)
    if (this.drawing) {
      this.stroke = [p]
      this.canvas.setPointerCapture(e.pointerId)
    } else if (toggleCone(this.track, p.x, p.y)) {
      this.paintTrack()
    }
  }

  pointerMove(e: React.PointerEvent) {
    if (!this.stroke) return
    const p = this.toWorld(e), q = this.stroke[this.stroke.length - 1]
    if (Math.hypot(p.x - q.x, p.y - q.y) > 8) this.stroke.push(p)
  }

  /** Returns true when a finished stroke became the new track. */
  pointerUp(): boolean {
    if (!this.stroke) return false
    const pts = this.stroke
    this.stroke = null
    if (pts.length < 12 || pathLength(pts) < 900) return false
    this.useTrack(buildTrack(resample(pts, 28), this.W, this.H))
    return true
  }
}
