import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGame } from '../../context/GameContext'
import { LearningAttemptService } from '../../core/services/LearningAttemptService'
import { updateProfile } from '../../utils/saveSystem'
import { wallOutcome, wallStudent, type WallStageResult } from './wallProgress'
import styles from './NehemiahPrototype.module.css'
import WallWorld from './WallWorld'
import type { JourneyRegion, PrototypeScreen, WallSummary } from './types'
import missionBackground from './assets/transparent/mission-background.png'
import childAsset from './assets/transparent/child-transparent.png'
import mascotAsset from './assets/transparent/mascot-transparent.png'
import nehemiahAsset from './assets/transparent/nehemiah-transparent.png'
import wall3Asset from './assets/transparent/wall-3-transparent.png'

const regions: JourneyRegion[] = [
  { id: 'wall', title: 'Muro dos Números', mentor: 'Neemias', icon: '🧱', available: true, className: 'wallRegion' },
  { id: 'barn', title: 'Celeiro do Planejamento', mentor: 'José', icon: '🌾', available: false, className: 'barnRegion' },
  { id: 'path', title: 'Caminho da Coragem', mentor: 'Davi', icon: '🛤️', available: false, className: 'pathRegion' },
  { id: 'garden', title: 'Jardim da Sabedoria', mentor: 'Ester', icon: '🌿', available: false, className: 'gardenRegion' },
  { id: 'camp', title: 'Acampamento da Organização', mentor: 'Noé', icon: '⛺', available: false, className: 'campRegion' },
]

function Character({ kind, celebrating = false }: { kind: 'child' | 'mascot' | 'nehemiah'; celebrating?: boolean }) {
  const data = {
    child: { src: childAsset, className: styles.childHero, label: 'Pequena aventureira apontando para o muro' },
    mascot: { src: mascotAsset, className: styles.fox, label: 'Lumi, a pequena raposa mascote' },
    nehemiah: { src: nehemiahAsset, className: styles.nehemiah, label: 'Representação artística infantil de Neemias segurando um plano da construção' },
  }[kind]
  return <div className={`${data.className} ${celebrating ? styles.celebrating : ''}`} role="img" aria-label={data.label}><img className={styles.characterAsset} src={data.src} alt="" aria-hidden="true" /></div>
}

function HistoryModal({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => closeRef.current?.focus(), [])
  return <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className={styles.historyModal} role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className={styles.modalSeal} aria-hidden="true">📜</div><p className={styles.eyebrow}>História bíblica</p>
      <h2 id="history-title">Neemias e a reconstrução</h2>
      <p>Neemias soube que Jerusalém estava com os muros destruídos. Ele pediu autorização para retornar, reuniu o povo e organizou a reconstrução.</p>
      <p className={styles.fictionNote}><strong>Sobre esta missão:</strong> a atividade matemática é uma aventura educativa criada especialmente para o jogo e inspirada nessa história.</p>
      <small>Inspirado em Neemias 2–6.</small><button ref={closeRef} className={styles.primaryButton} onClick={onClose}>Voltar à missão</button>
    </section>
  </div>
}

function JourneyMap({ onEnter, onBack }: { onEnter: () => void; onBack?: () => void }) {
  const [notice, setNotice] = useState('')
  return <main className={styles.mapScreen}>
    {onBack && <button className={styles.backButton} onClick={onBack}>← Voltar ao jogo</button>}
    <div className={styles.mapSky} aria-hidden="true"><span /><span /><span /></div>
    <header className={styles.mapHeader}><p className={styles.brand}>Trilha dos Campeões</p><h1>Caminhos da Sabedoria</h1><p>Escolha uma região e comece uma jornada de aprendizagem.</p></header>
    <section className={styles.journeyMap} aria-label="Mapa das jornadas">
      <div className={styles.river} aria-hidden="true" /><div className={styles.mapPath} aria-hidden="true" />
      {regions.map((region) => <button key={region.id} className={`${styles.region} ${styles[region.className]} ${region.available ? styles.availableRegion : styles.lockedRegion}`} onClick={() => region.available ? onEnter() : setNotice('Em breve, uma nova jornada de sabedoria.')} aria-label={`${region.title}, ${region.mentor}. ${region.available ? 'Disponível' : 'Bloqueada, em breve'}`}>
        <span className={styles.regionIcon} aria-hidden="true">{region.icon}</span><strong>{region.title}</strong><span>{region.mentor}</span><small>{region.available ? 'Jogar agora' : '🔒 Em breve'}</small>
      </button>)}
      <div className={styles.mapVillage} aria-hidden="true"><i /><i /><i /></div>
    </section>
    <div className={styles.mapFooter}><p>✦ Cada missão é inspirada em uma história e em uma virtude bíblica.</p><div className={`${styles.mapNotice} ${notice ? styles.noticeVisible : ''}`} role="status">{notice}</div></div>
  </main>
}

function Introduction({ onStart, onBack, onHistory }: { onStart: () => void; onBack: () => void; onHistory: () => void }) {
  return <main className={styles.introScreen}>
    <button className={styles.backButton} onClick={onBack}>← Voltar ao mapa</button>
    <section className={styles.introCard}>
      <div className={styles.introScene}><img className={styles.sceneBackground} src={missionBackground} alt="Cidade antiga de pedra entre colinas, sob um céu claro" /><div className={styles.introMentor}><Character kind="nehemiah" /></div><div className={styles.introFox}><Character kind="mascot" /></div></div>
      <div className={styles.introCopy}><p className={styles.eyebrow}>Primeira missão</p><h1>Neemias e o<br />Muro dos Números</h1>
        <div className={styles.dialogueStack}><p>“Olá! Eu sou Neemias. Quando soube que os muros de Jerusalém estavam destruídos, orei, planejei e ajudei o povo a reconstruí-los.”</p><p>“Hoje, vamos participar de uma missão inspirada nessa história. Precisamos organizar as pedras para completar uma parte do muro.”</p><strong>“Você pode me ajudar?”</strong></div>
        <p className={styles.educationalNote}>Aventura educativa inspirada na história de Neemias.</p><div className={styles.introActions}><button className={styles.primaryButton} onClick={onStart}>Começar missão →</button><button className={styles.secondaryButton} onClick={onHistory}>📜 Conhecer a história</button></div>
      </div>
    </section>
  </main>
}

function Completion({ summary, onReplay, onMap, onHistory }: { summary: WallSummary; onReplay: () => void; onMap: () => void; onHistory: () => void }) {
  const units = summary.gate - 10
  return <main className={styles.completeScreen}><div className={styles.confetti} aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} />)}</div><section className={styles.completeCard}><div className={styles.completeScene}><img className={styles.sceneBackground} src={missionBackground} alt="Cidade antiga de pedra entre colinas, sob um céu claro" /><img className={styles.completeWall} src={wall3Asset} alt="Muro reconstruído com a passagem aberta" /><div className={styles.completeFox}><Character kind="mascot" celebrating /></div></div><div className={styles.completeCopy}><p className={styles.eyebrow}>Jornada da Sabedoria</p><h1>Missão concluída!</h1><p className={styles.completeLead}>Você ajudou a organizar as pedras e reconstruir uma parte do muro.</p><div className={styles.learningCard}><h2>Hoje você descobriu:</h2><ul><li><span>{summary.gap}</span> {summary.parts.join(' + ')} formam {summary.gap};</li><li><span>10</span> 10 unidades formam 1 dezena;</li><li><span>{summary.gate}</span> {summary.gate} é formado por 1 dezena e {units} {units === 1 ? 'unidade' : 'unidades'}.</li></ul></div><p className={styles.virtue}>🌿 <strong>Virtude da missão:</strong> organização e perseverança.</p><blockquote>“Você observou, organizou e tentou novamente. Um grande trabalho é construído passo a passo.”<cite>— Neemias, mentor da missão</cite></blockquote><div className={styles.completeActions}><button className={styles.primaryButton} onClick={onReplay}>↻ Jogar novamente</button><button className={styles.secondaryButton} onClick={onMap}>🗺 Voltar aos Caminhos</button><button className={styles.textButton} onClick={onHistory}>📜 Conhecer mais sobre Neemias</button></div></div></section></main>
}

export default function NehemiahPrototype() {
  const [screen, setScreen] = useState<PrototypeScreen>('map'); const [historyOpen, setHistoryOpen] = useState(false); const [summary, setSummary] = useState<WallSummary | null>(null); const title = useMemo(() => screen === 'map' ? 'Caminhos da Sabedoria' : screen === 'complete' ? 'Missão concluída' : 'Neemias e o Muro dos Números', [screen])
  const navigate = useNavigate()
  const { players } = useGame()
  const student = wallStudent(players)
  const sessionId = useRef(crypto.randomUUID())
  const saveStage = (result: WallStageResult) => {
    // Lê o estado atual: a etapa 3 parte do que a etapa 1 acabou de gravar.
    const current = wallStudent(useGame.getState().players)
    if (!current) return
    const { attempt, nodeMastery } = wallOutcome(current, result, { attemptId: crypto.randomUUID(), sessionId: sessionId.current })
    useGame.setState(state => ({ players: state.players.map(p => p.id === current.id ? { ...p, nodeMastery } : p) }))
    updateProfile(current.id, { nodeMastery })
    void LearningAttemptService.record(attempt)
  }
  useEffect(() => { document.title = `${title} | Trilha dos Campeões`; window.scrollTo({ top: 0, behavior: 'smooth' }) }, [screen, title])
  return <div className={styles.prototypeShell}>{screen === 'map' && <JourneyMap onEnter={() => setScreen('intro')} onBack={student ? () => navigate('/setup') : undefined} />}{screen === 'intro' && <Introduction onStart={() => setScreen('mission')} onBack={() => setScreen('map')} onHistory={() => setHistoryOpen(true)} />}{screen === 'mission' && <WallWorld onStage={saveStage} onExit={() => setScreen('map')} onComplete={(result) => { setSummary(result); setScreen('complete') }} />}{screen === 'complete' && summary && <Completion summary={summary} onReplay={() => setScreen('mission')} onMap={() => setScreen('map')} onHistory={() => setHistoryOpen(true)} />}{historyOpen && <HistoryModal onClose={() => setHistoryOpen(false)} />}</div>
}
