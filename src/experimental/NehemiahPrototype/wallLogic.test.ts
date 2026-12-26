import { describe, expect, it } from 'vitest'
import { addCart, addStone, createGap, createGate, deliverPile, removeStone, shouldHint, type GapState, type GateState } from './wallLogic'

const gap: GapState = { target: 8, piles: [3, 5, 6, 2], used: [], placed: 0, misses: 0, done: false }
const gate: GateState = { target: 14, cart: false, loose: 0, misses: 0, done: false }

describe('buraco do muro', () => {
  it('completa o buraco com duas pilhas', () => {
    const first = deliverPile(gap, 0)
    expect(first.result).toBe('partial')
    expect(deliverPile(first.state, 1)).toMatchObject({ result: 'done', state: { placed: 8, done: true } })
  })

  it('devolve inteira a pilha que não cabe', () => {
    const r = deliverPile(deliverPile(gap, 2).state, 1)
    expect(r).toMatchObject({ result: 'bounced', state: { placed: 6, misses: 1 } })
  })

  it('devolve tudo quando nenhuma pilha restante cabe', () => {
    const r = deliverPile({ ...gap, piles: [5, 6, 4, 4] }, 0)
    expect(r).toMatchObject({ result: 'reset', state: { placed: 0, used: [], misses: 1 } })
  })

  it('ignora pilha usada, inexistente ou buraco já cheio', () => {
    const first = deliverPile(gap, 0).state
    expect(deliverPile(first, 0)).toEqual({ state: first, result: 'ignored' })
    expect(deliverPile(gap, 9).result).toBe('ignored')
    expect(deliverPile(deliverPile(first, 1).state, 2).result).toBe('ignored')
  })

  it('sempre sorteia um buraco que tem solução', () => {
    for (let i = 0; i < 500; i++) {
      const s = createGap()
      expect(s.target).toBeGreaterThanOrEqual(6)
      expect(s.target).toBeLessThanOrEqual(10)
      expect(new Set(s.piles).size).toBe(4)
      expect(s.piles.every((v) => v >= 2 && v <= 6)).toBe(true)
      expect(s.piles.some((a, x) => s.piles.some((b, y) => x !== y && a + b === s.target))).toBe(true)
    }
  })
})

describe('portão', () => {
  it('sorteia de 11 a 19', () => {
    expect(createGate(() => 0).target).toBe(11)
    expect(createGate(() => 0.999).target).toBe(19)
  })

  it('só fecha o portão com o número exato', () => {
    let s: GateState = { ...gate, loose: 6 }
    expect(addCart(s)).toMatchObject({ result: 'bounced', state: { cart: false, misses: 1 } })
    s = removeStone(removeStone(s))
    expect(addCart(s)).toMatchObject({ result: 'done', state: { done: true } })
  })

  it('fecha com a última pedra solta depois do carrinho', () => {
    let s = addCart(gate).state
    for (let i = 0; i < 3; i++) s = addStone(s).state
    expect(addStone(s)).toMatchObject({ result: 'done', state: { loose: 4, done: true } })
  })

  it('aceita no máximo 9 pedras soltas', () => {
    let s = gate
    for (let i = 0; i < 9; i++) s = addStone(s).state
    expect(addStone(s)).toEqual({ state: s, result: 'ignored' })
  })

  it('não muda depois de pronto nem fica negativo', () => {
    const done: GateState = { ...gate, cart: true, loose: 4, done: true }
    expect(removeStone(done)).toBe(done)
    expect(addCart(done).result).toBe('ignored')
    expect(removeStone(gate).loose).toBe(0)
  })
})

it('dá a dica depois de dois erros', () => {
  expect(shouldHint({ misses: 1 })).toBe(false)
  expect(shouldHint({ misses: 2 })).toBe(true)
})
