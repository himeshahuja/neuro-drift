import { describe, expect, it } from 'vitest'
import { buildTrack, nearestIndex, onTrack, pathLength, randomTrack, toggleCone } from '../src/game/track'
import { Race } from '../src/game/sim'
import { forward, makeActs, weightCount } from '../src/game/nn'

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const W = 1600, H = 1000

describe('network', () => {
  it('has the right shape and is deterministic', () => {
    expect(weightCount([8, 10, 2])).toBe(9 * 10 + 11 * 2)
    const zero = new Float32Array(weightCount([2, 2]))
    expect([...forward([2, 2], zero, [1, 1], makeActs([2, 2]))]).toEqual([0, 0])
  })
})

describe('track', () => {
  const track = buildTrack(randomTrack(W, H, mulberry32(7)), W, H)

  it('starts on the asphalt, keeps the infield off it, and wraps indices', () => {
    expect(track.n).toBeGreaterThan(300)
    expect(onTrack(track, track.start.x, track.start.y)).toBe(true)
    expect(onTrack(track, 2, 2)).toBe(false)
    expect(onTrack(track, W / 2, H / 2)).toBe(false)
    const last = track.center[track.n - 1]
    expect(nearestIndex(track, last.x, last.y, 0)).toBe(track.n - 1)
    expect(Math.abs(pathLength(track.center) / track.n - 6)).toBeLessThan(0.5)
  })

  it('cones block the asphalt and lift again', () => {
    const mid = track.center[Math.floor(track.n / 2)]
    expect(toggleCone(track, mid.x, mid.y)).toBe(true)
    expect(onTrack(track, mid.x, mid.y)).toBe(false)
    expect(toggleCone(track, mid.x, mid.y)).toBe(true)
    expect(onTrack(track, mid.x, mid.y)).toBe(true)
  })
})

describe('evolution', () => {
  it('learns to lap the track within 30 generations', () => {
    const track = buildTrack(randomTrack(W, H, mulberry32(7)), W, H)
    const race = new Race(track, { rand: mulberry32(1), pop: 80 })
    let record = Infinity
    while (race.gen <= 30 && record === Infinity) {
      for (const ev of race.step()) if (ev.type === 'record') record = Math.min(record, ev.time)
    }
    expect(record).toBeLessThan(Infinity)
  }, 60_000)

  it('only ends a generation when nobody is still racing', () => {
    const r = new Race(buildTrack(randomTrack(W, H, mulberry32(3)), W, H), { rand: mulberry32(2), pop: 40 })
    for (let gen = r.gen; r.gen < 15;) {
      const t = r.t
      r.step()
      if (r.gen !== gen) {
        expect(t).toBeLessThan(119)
        gen = r.gen
      }
    }
  }, 60_000)
})
