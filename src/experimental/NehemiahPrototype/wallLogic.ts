export type Rng = () => number

export interface GapState { target: number; piles: number[]; used: number[]; placed: number; misses: number; done: boolean }
export interface GateState { target: number; cart: boolean; loose: number; misses: number; done: boolean }

const between = (min: number, max: number, rng: Rng) => min + Math.floor(rng() * (max - min + 1))

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = between(0, i, rng)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function createGap(rng: Rng = Math.random): GapState {
  const target = between(6, 10, rng)
  const sizes = [2, 3, 4, 5, 6]
  const pairs = sizes.flatMap((a) => sizes.filter((b) => b > a && a + b === target).map((b) => [a, b]))
  const pair = pairs[between(0, pairs.length - 1, rng)]
  const others = shuffle(sizes.filter((v) => !pair.includes(v)), rng).slice(0, 2)
  return { target, piles: shuffle([...pair, ...others], rng), used: [], placed: 0, misses: 0, done: false }
}

export function deliverPile(s: GapState, index: number): { state: GapState; result: 'partial' | 'done' | 'bounced' | 'reset' | 'ignored' } {
  const size = s.piles[index]
  if (s.done || size === undefined || s.used.includes(index)) return { state: s, result: 'ignored' }

  const placed = s.placed + size
  if (placed > s.target) return { state: { ...s, misses: s.misses + 1 }, result: 'bounced' }

  const used = [...s.used, index]
  if (placed === s.target) return { state: { ...s, used, placed, done: true }, result: 'done' }

  const someFits = s.piles.some((v, i) => !used.includes(i) && placed + v <= s.target)
  if (!someFits) return { state: { ...s, used: [], placed: 0, misses: s.misses + 1 }, result: 'reset' }
  return { state: { ...s, used, placed }, result: 'partial' }
}

export function createGate(rng: Rng = Math.random): GateState {
  return { target: between(11, 19, rng), cart: false, loose: 0, misses: 0, done: false }
}

const total = (s: GateState) => (s.cart ? 10 : 0) + s.loose

function settle(next: GateState): { state: GateState; result: 'partial' | 'done' } {
  const done = total(next) === next.target
  return { state: { ...next, done }, result: done ? 'done' : 'partial' }
}

export function addCart(s: GateState): { state: GateState; result: 'partial' | 'done' | 'bounced' | 'ignored' } {
  if (s.done || s.cart) return { state: s, result: 'ignored' }
  if (10 + s.loose > s.target) return { state: { ...s, misses: s.misses + 1 }, result: 'bounced' }
  return settle({ ...s, cart: true })
}

export function addStone(s: GateState): { state: GateState; result: 'partial' | 'done' | 'ignored' } {
  if (s.done || s.loose >= 9) return { state: s, result: 'ignored' }
  return settle({ ...s, loose: s.loose + 1 })
}

export function removeStone(s: GateState): GateState {
  if (s.done || s.loose === 0) return s
  return { ...s, loose: s.loose - 1 }
}

export function shouldHint(s: { misses: number }): boolean {
  return s.misses >= 2
}
