import { useEffect, useReducer, useRef, useState } from 'react'
import { RACE_LAPS } from './game/sim'
import { World } from './view/World'
import { Button, Paper } from './design'

type Dir = 'up' | 'down' | 'left' | 'right'
const KEYMAP: Record<string, Dir> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
}
const fmt = (t: number) => (t === Infinity ? '—' : `${t.toFixed(2)}s`)

/** A HUD value that replays its flash animation each time `count` goes up. */
function Flash({ count, className, children }: { count: number; className: string; children: React.ReactNode }) {
  return <p key={count} className={`${className}${count ? ' flash' : ''}`}>{children}</p>
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const brain = useRef<HTMLCanvasElement>(null)
  const chart = useRef<HTMLCanvasElement>(null)
  const world = useRef<World | null>(null)
  const [speed, setSpeedState] = useState(1)
  const [drawing, setDrawingState] = useState(false)
  const [driving, setDriving] = useState(false)
  const [flashes, setFlashes] = useState({ lap: 0, gen: 0 })
  const [, tick] = useReducer((x: number) => x + 1, 0)

  const setSpeed = (s: number) => { world.current!.speed = s; setSpeedState(s) }
  const setDrawing = (on: boolean) => { world.current!.drawing = on; setDrawingState(on) }
  const setPlayer = (on: boolean) => {
    const w = world.current!
    if (on && !w.player) setSpeed(1)
    w.setPlayer(on)
    setDriving(!!w.player)
  }

  useEffect(() => {
    const w = new World(canvas.current!, brain.current!, chart.current!)
    world.current = w
    w.onFlash = (what) => setFlashes((f) => ({ ...f, [what]: f[what] + 1 }))
    w.layout()
    const onResize = () => w.layout()
    const onKeyDown = (e: KeyboardEvent) => {
      const k = KEYMAP[e.code]
      if (!k) return
      e.preventDefault()
      if (!w.player) { w.speed = 1; setSpeedState(1); w.setPlayer(true); setDriving(true) }
      w.keys.add(k)
    }
    const onKeyUp = (e: KeyboardEvent) => { const k = KEYMAP[e.code]; if (k) w.keys.delete(k) }
    const onBlur = () => w.keys.clear()
    addEventListener('resize', onResize)
    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    addEventListener('blur', onBlur)

    let last = performance.now()
    let hudAt = 0
    let raf = 0
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      w.frame(dt)
      if (now - hudAt > 100) { hudAt = now; tick() }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      removeEventListener('keydown', onKeyDown)
      removeEventListener('keyup', onKeyUp)
      removeEventListener('blur', onBlur)
    }
  }, [])

  const w = world.current
  const race = w?.race
  const leader = race?.leader()

  return (
    <Paper>
      <canvas
        ref={canvas}
        className={`world${drawing ? ' drawing' : ''}`}
        aria-label="Race track"
        onPointerDown={(e) => w?.pointerDown(e)}
        onPointerMove={(e) => w?.pointerMove(e)}
        onPointerUp={() => { if (w?.pointerUp()) setDrawing(false) }}
      />

      <header className="hud">
        <h1 className="label"><span className="label__mark" />Neuro Drift</h1>
        <p className="hud__label">Generation</p>
        <Flash count={flashes.gen} className="gen">{race?.gen ?? 1}</Flash>
        <dl className="stats">
          <div><dt>Racing</dt><dd>{race ? `${race.alive}/${race.cars.length}` : '120/120'}</dd></div>
          <div><dt>Finished</dt><dd>{race?.finished ?? 0}</dd></div>
          <div><dt>Best lap</dt><dd key={flashes.lap} className={flashes.lap ? 'flash' : ''}>{fmt(race?.bestLap ?? Infinity)}</dd></div>
          <div><dt>Leader lap</dt><dd>{leader ? `${Math.min(RACE_LAPS, leader.laps + 1)}/${RACE_LAPS}` : `${RACE_LAPS}/${RACE_LAPS}`}</dd></div>
          {driving && <div><dt>You</dt><dd>{fmt(w?.playerBest ?? Infinity)}</dd></div>}
        </dl>
      </header>

      <nav className="controls" aria-label="Controls">
        <div className="seg" role="group" aria-label="Speed">
          {[1, 5, 25].map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>
          ))}
        </div>
        <Button variant="secondary" onClick={() => { setDrawing(false); w?.newTrack() }}>New track</Button>
        <Button variant={drawing ? 'primary' : 'secondary'} aria-pressed={drawing} onClick={() => setDrawing(!drawing)}>Draw</Button>
        <Button variant={driving ? 'primary' : 'secondary'} aria-pressed={driving} data-drive onClick={() => setPlayer(!driving)}>Drive</Button>
        <Button variant="secondary" onClick={() => w?.restart()}>Restart</Button>
      </nav>

      <aside className="panel brain-panel">
        <p className="label">Leader's brain</p>
        <canvas ref={brain} className="brain" />
      </aside>
      <aside className="panel chart-panel">
        <p className="label">Laps per generation</p>
        <canvas ref={chart} className="chart" />
        <ul className="chart-key">
          <li><i className="key key--best" />Best</li>
          <li><i className="key key--mean" />Mean</li>
        </ul>
      </aside>
    </Paper>
  )
}
