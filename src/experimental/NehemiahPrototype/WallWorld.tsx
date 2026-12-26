import { useEffect, useRef, useState, type MouseEvent } from 'react'
import styles from './WallWorld.module.css'
import missionBackground from './assets/transparent/mission-background.png'
import childAsset from './assets/transparent/child-transparent.png'
import mascotAsset from './assets/transparent/mascot-transparent.png'
import nehemiahAsset from './assets/transparent/nehemiah-transparent.png'
import { speak, stopSpeaking } from './speak'
import { addCart, addStone, createGap, createGate, deliverPile, removeStone, shouldHint } from './wallLogic'
import type { WallStageResult } from './wallProgress'
import type { MissionStage, WallSummary } from './types'

const WALK_MS = 500
const COUNT = ['um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez']
const HINT = 'Conte os espaços que faltam.'

// Posições em porcentagem da cena: x a partir da esquerda, y a partir de baixo.
interface Spot { x: number; y: number }
const START: Spot = { x: 50, y: 20 }
const BY_WALL: Spot = { x: 16, y: 26 }
const pileSpot = (index: number): Spot => ({ x: 12.5 + index * 25, y: 17 })
const HEAP: Spot = { x: 27, y: 17 }
const CART: Spot = { x: 73, y: 17 }

function Stones({ count }: { count: number }) {
  return <span className={styles.cluster} aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} className={styles.stone} />)}</span>
}

const now = () => Date.now()

export default function WallWorld({ onExit, onComplete, onStage }: { onExit(): void; onComplete(summary: WallSummary): void; onStage(result: WallStageResult): void }) {
  const [stage, setStage] = useState<MissionStage>(1)
  const [gap, setGap] = useState(createGap)
  const [gate, setGate] = useState(createGate)
  const [holding, setHolding] = useState<number | null>(null)
  const [cartCount, setCartCount] = useState(0)
  const [spot, setSpot] = useState<Spot>(START)
  const [status, setStatus] = useState('')
  const [soundOn, setSoundOn] = useState(true)
  const soundRef = useRef(true)
  const walkTimer = useRef<number | undefined>(undefined)
  const nextTimer = useRef<number | undefined>(undefined)
  const stageStart = useRef(now())
  const takenBack = useRef(0)

  const instruction = stage === 1 ? `Tragam ${gap.target} pedras!` : stage === 2 ? 'Encham o carrinho com dez pedras.' : `Agora precisamos de ${gate.target} pedras.`
  const hinting = (stage === 1 && shouldHint(gap)) || (stage === 3 && !gate.done && shouldHint(gate))

  useEffect(() => {
    speak(instruction, soundRef.current)
  }, [instruction])

  useEffect(() => () => {
    window.clearTimeout(walkTimer.current)
    window.clearTimeout(nextTimer.current)
    stopSpeaking()
  }, [])

  // `spokenOnly` é o que a Lumi já mostra no balão dela: entra só na fala.
  const say = (text: string, spokenOnly = '') => {
    setStatus(text)
    speak(`${text} ${spokenOnly}`.trim(), soundRef.current)
  }

  // Toques durante uma caminhada são ignorados; a ação acontece na chegada.
  const walkTo = (to: Spot, action?: () => void) => {
    if (walkTimer.current !== undefined) return
    if (to.x === spot.x && to.y === spot.y) return action?.()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setSpot(to)
    walkTimer.current = window.setTimeout(() => {
      walkTimer.current = undefined
      action?.()
    }, still ? 0 : WALK_MS)
  }

  const later = (ms: number, action: () => void) => {
    nextTimer.current = window.setTimeout(action, ms)
  }

  const goToStage = (next: MissionStage) => {
    window.clearTimeout(walkTimer.current)
    walkTimer.current = undefined
    setStatus('')
    setStage(next)
    stageStart.current = now()
  }

  const placeHeld = () => {
    if (gap.done) return
    if (holding === null) return say('Pegue uma pilha primeiro.')
    const { state, result } = deliverPile(gap, holding)
    setGap(state)
    setHolding(null)
    const hint = shouldHint(state) ? HINT : ''
    if (result === 'bounced') return say('Não coube. Tente outra pilha.', hint)
    if (result === 'reset') return say('Vamos tentar de outro jeito.', hint)
    say(`${state.placed} pedras`)
    if (result === 'done') {
      onStage({ stage: 1, misses: state.misses, hinted: shouldHint(state), response: state.used.map((i) => state.piles[i]).join('+'), latencyMs: now() - stageStart.current })
      later(1800, () => goToStage(2))
    }
  }

  const loadCart = () => {
    if (cartCount >= 10) return
    const count = cartCount + 1
    setCartCount(count)
    if (count < 10) return say(COUNT[count - 1])
    say('dez. Dez unidades formam uma dezena.')
    later(3000, () => goToStage(3))
  }

  const finish = (state: typeof gate) => {
    onStage({ stage: 3, misses: state.misses + takenBack.current, hinted: shouldHint(state), response: `1 dezena + ${state.loose}`, latencyMs: now() - stageStart.current })
    say('O portão abriu!')
    later(2500, () => onComplete({ gap: gap.target, parts: gap.used.map((i) => gap.piles[i]), gate: gate.target }))
  }

  const placeCart = () => {
    const { state, result } = addCart(gate)
    setGate(state)
    if (result === 'bounced') return say('Não coube. Tire algumas pedras.', shouldHint(state) ? HINT : '')
    if (result === 'done') return finish(state)
    if (result === 'partial') say('Uma dezena!')
  }

  const placeStone = () => {
    const { state, result } = addStone(gate)
    setGate(state)
    if (result === 'ignored') { if (!gate.done) say('Agora use o carrinho.'); return }
    if (result === 'done') return finish(state)
    say(`${(state.cart ? 10 : 0) + state.loose} pedras`)
  }

  const takeBack = () => {
    const state = removeStone(gate)
    if (state === gate) return
    takenBack.current += 1
    setGate(state)
    say(`${(state.cart ? 10 : 0) + state.loose} pedras`)
  }

  const tapFloor = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * 100
    const y = ((box.bottom - event.clientY) / box.height) * 100
    walkTo({ x: Math.min(92, Math.max(8, x)), y: Math.min(40, Math.max(3, y)) })
  }

  const toggleSound = () => {
    const on = !soundOn
    soundRef.current = on
    setSoundOn(on)
    if (on) speak(instruction, true)
    else stopSpeaking()
  }

  // Muro da etapa 3: os dez primeiros lugares são do carrinho, o resto das pedras soltas.
  const cartStones = gate.cart ? 10 : 0
  const gateSlots = Array.from({ length: gate.target }, (_, i) => {
    if (i < cartStones) return 'cart'
    return i < cartStones + gate.loose ? 'loose' : 'empty'
  })
  const firstEmpty = cartStones + gate.loose

  return <main className={styles.screen}>
    <header className={styles.header}>
      <button type="button" className={styles.tool} onClick={() => speak(`${instruction} ${status}`, soundRef.current)} aria-label="Repetir instrução">↻</button>
      <div className={styles.title}><h1>Muro dos Números</h1><span>Etapa {stage} de 3</span></div>
      <button type="button" className={styles.tool} onClick={toggleSound} aria-pressed={soundOn} aria-label="Som">{soundOn ? '🔊' : '🔇'}</button>
      <button type="button" className={styles.tool} onClick={onExit} aria-label="Sair">↪</button>
    </header>

    <section className={styles.scene} aria-label="Canteiro de reconstrução do muro de Jerusalém">
      <img className={styles.background} src={missionBackground} alt="" />
      <div className={styles.floor} onClick={tapFloor} aria-hidden="true" />

      <div className={styles.top}>
        <div className={styles.talk}>
          <div className={styles.bubble}><img src={nehemiahAsset} alt="Neemias" /><p><strong>{instruction}</strong><span role="status">{status}</span></p></div>
          {hinting && <div className={styles.bubble}><img src={mascotAsset} alt="Lumi" /><p>{HINT}</p></div>}
        </div>

        {stage === 1 && <button type="button" className={`${styles.wall} ${styles.gapWall}`} onClick={() => walkTo(BY_WALL, placeHeld)} aria-label={`Muro: ${gap.placed} de ${gap.target} pedras. Colocar aqui`}>
          {Array.from({ length: gap.target }, (_, i) => <span key={i} className={i < gap.placed ? styles.filled : styles.empty}>{hinting && i >= gap.placed ? i - gap.placed + 1 : ''}</span>)}
        </button>}

        {stage === 2 && <div className={`${styles.wall} ${styles.cartBed}`} aria-label={`Carrinho com ${cartCount} de 10 pedras`}>
          {Array.from({ length: 10 }, (_, i) => <span key={i} className={i < cartCount ? styles.filled : styles.empty} />)}
        </div>}

        {stage === 3 && !gate.done && <div className={`${styles.wall} ${styles.gateWall}`} onClick={() => walkTo(BY_WALL)} aria-label={`Muro: ${firstEmpty} de ${gate.target} pedras`}>
          {gateSlots.map((kind, i) => kind === 'loose'
            ? <button type="button" key={i} className={styles.filled} onClick={(e) => { e.stopPropagation(); walkTo(BY_WALL, takeBack) }} aria-label="Tirar esta pedra" />
            : <span key={i} className={kind === 'cart' ? styles.tenStone : styles.empty}>{hinting && kind === 'empty' ? i - firstEmpty + 1 : ''}</span>)}
        </div>}

        {stage === 3 && gate.done && <div className={styles.gate} role="img" aria-label="Portão aberto"><i /><i /></div>}
      </div>

      {stage === 1 && gap.piles.map((size, i) => !gap.used.includes(i) && i !== holding && <button type="button" key={i} className={styles.pile} style={{ left: `${pileSpot(i).x}%` }} onClick={() => walkTo(pileSpot(i), () => setHolding(i))} aria-label={`Pegar pilha de ${size} pedras`}>
        <Stones count={size} /><b>{size}</b>
      </button>)}

      {stage !== 1 && !gate.done && <button type="button" className={styles.pile} style={{ left: `${HEAP.x}%` }} onClick={() => walkTo(HEAP, stage === 2 ? loadCart : placeStone)} aria-label="Pegar uma pedra">
        <Stones count={6} /><b>1</b>
      </button>}

      {stage === 3 && !gate.cart && <button type="button" className={`${styles.pile} ${styles.cart}`} style={{ left: `${CART.x}%` }} onClick={() => walkTo(CART, placeCart)} aria-label="Levar o carrinho com dez pedras">
        <Stones count={10} /><b>10</b>
      </button>}

      <div className={styles.child} style={{ left: `${spot.x}%`, bottom: `${spot.y}%` }} aria-hidden="true">
        {holding !== null && <span className={styles.carried}><Stones count={gap.piles[holding]} /><b>{gap.piles[holding]}</b></span>}
        <img src={childAsset} alt="" />
      </div>
    </section>
  </main>
}
