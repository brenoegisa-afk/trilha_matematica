import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { triggerConfetti } from '../utils/confetti';
import { getSavedProfiles, updateProfile } from '../utils/saveSystem';
import { useGame } from '../context/GameContext';
import { SubjectService } from '../core/game/SubjectService';
import { CurriculumEngine } from '../core/learning/CurriculumEngine';
import { LearningAttemptService } from '../core/services/LearningAttemptService';
import styles from './Arena.module.css';

// Mesma ideia do CardModal (Trilha/Batalha): variar o tom do erro para não
// cansar a criança com a mesma frase sempre, sem nunca usar "Errou!".
const WRONG_MESSAGES = [
    'Quase! A resposta era',
    'Essa foi difícil! Era',
    'Vamos lembrar: era',
];

// Isolado do corpo do componente para não disparar o lint de pureza do
// React Compiler (Math.random não pode ser chamado durante o render).
function pickWrongMessage(): string {
    return WRONG_MESSAGES[Math.floor(Math.random() * WRONG_MESSAGES.length)];
}

export default function Arena() {
    const navigate = useNavigate();
    const location = useLocation();
    const { players: contextPlayers, selectedGrade, currentSubjectId } = useGame();
    const subjectService = useMemo(() => new SubjectService(), []);

    const [gameState, setGameState] = useState<'start' | 'playing' | 'end'>('start');
    const [timeLeft, setTimeLeft] = useState(60);
    const [score, setScore] = useState(0);
    const [streak, setStreak] = useState(0);
    const [currentQ, setCurrentQ] = useState<any>(null);
    const [feedback, setFeedback] = useState<'none' | 'correct' | 'wrong'>('none');
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [wrongMessage, setWrongMessage] = useState(WRONG_MESSAGES[0]);
    const [selectedProfileId, setSelectedProfileId] = useState<string>('');
    const questionShownAt = useRef(Date.now());
    const learningSessionId = useRef(crypto.randomUUID());

    useEffect(() => {
        // A Arena trabalha apenas com os jogadores autenticados na aventura
        // atual. Perfis soltos do localStorage podem ser de outra turma/ano e
        // não podem determinar a dificuldade desta sessão.
        if (contextPlayers.length > 0 && (!selectedProfileId || !contextPlayers.some(p => p.id === selectedProfileId))) {
            setSelectedProfileId(contextPlayers[0].id);
        }
    }, [contextPlayers, selectedProfileId, location.state]);


    const generateQuestion = useCallback(() => {
        const player = contextPlayers.find(p => p.id === selectedProfileId);
        if (!player) return;
        // Verde é apenas a estética da Arena; não deve prender a criança em
        // operações básicas. O motor escolhe um nó elegível e alterna eixos.
        setCurrentQ(subjectService.getQuestion(
            currentSubjectId,
            selectedGrade,
            'Green',
            player,
            undefined,
            { balanceAcrossSkills: true }
        ));
        questionShownAt.current = Date.now();
        setFeedback('none');
        setSelectedOption(null);
    }, [contextPlayers, currentSubjectId, selectedGrade, selectedProfileId, subjectService]);

    useEffect(() => {
        if (gameState === 'playing' && timeLeft > 0) {
            const timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
            return () => clearInterval(timer);
        } else if (timeLeft === 0) {
            setGameState('end');
            // Save Progress
            if (selectedProfileId && score > 0) {
                const savedProfile = getSavedProfiles().find(profile => profile.id === selectedProfileId);
                const starsToAdd = Math.floor(score / 100); // 1 star per 100 points in Arena
                updateProfile(selectedProfileId, {
                    totalScore: (savedProfile?.totalScore || 0) + score,
                    stars: (savedProfile?.stars || 0) + starsToAdd,
                    gamesPlayed: (savedProfile?.gamesPlayed || 0) + 1
                });
            }
        }
    }, [gameState, timeLeft, selectedProfileId, score, contextPlayers]);

    const startGame = () => {
        if (!selectedProfileId) {
            alert("Selecione um jogador primeiro!");
            return;
        }
        setScore(0);
        setStreak(0);
        setTimeLeft(60);
        setGameState('playing');
        generateQuestion();
    };

    const handleAnswer = (answer: string) => {
        const player = contextPlayers.find(p => p.id === selectedProfileId);
        if (!player || !currentQ) return;
        const isCorrect = answer === currentQ.answer;
        const previousAttempts = currentQ.nodeId
            ? (player.nodeMastery?.[currentQ.nodeId]?.attempts || 0)
            : 0;
        void LearningAttemptService.record({
            attemptId: crypto.randomUUID(),
            sessionId: learningSessionId.current,
            studentId: player.id,
            classId: player.class_id,
            gameMode: 'arena',
            nodeId: currentQ.nodeId,
            skillId: currentQ.skillId,
            questionRef: currentQ.questionRef || currentQ.id || currentQ.nodeId || currentQ.skillId,
            generatorVersion: currentQ.nodeId ? 'curriculum-v1' : 'legacy-v1',
            itemFormat: 'multiple_choice',
            selectedResponse: answer,
            isCorrect,
            responseLatencyMs: Date.now() - questionShownAt.current,
            attemptNumber: previousAttempts + 1,
            hintCount: 0,
            supportLevel: 'none',
            occurredAt: new Date().toISOString()
        });
        if (currentQ.nodeId) {
            const result = CurriculumEngine.updateNodeMastery(player, currentQ.nodeId, isCorrect, isCorrect ? undefined : answer);
            player.nodeMastery = result.nodeMastery;
            updateProfile(player.id, { nodeMastery: result.nodeMastery });
        }
        setSelectedOption(answer);
        if (isCorrect) {
            const newStreak = streak + 1;
            const multiplier = Math.min(3, 1 + (newStreak * 0.2));
            setScore(prev => prev + Math.floor(100 * multiplier));
            setStreak(newStreak);
            setFeedback('correct');
            triggerConfetti();
            setTimeout(generateQuestion, 500);
        } else {
            setStreak(0);
            setFeedback('wrong');
            setWrongMessage(pickWrongMessage());
            // Tempo real pra ler a resposta certa antes de trocar de pergunta —
            // 800ms era rápido demais até pra um adulto, quanto mais uma criança
            // aprendendo (achado da auditoria do plano pedagógico, item 1.3).
            setTimeout(generateQuestion, 1800);
        }
    };

    if (gameState === 'start') {
        return (
            <div className={styles.arenaContainer}>
                <div className={styles.startCard}>
                    <h1>⚡ Arena de Velocidade</h1>
                    <p>Quem vai desafiar o cronômetro hoje?</p>

                    <div className={styles.profileSelector}>
                        <label>Escolha o Jogador:</label>
                        <select
                            value={selectedProfileId}
                            onChange={(e) => setSelectedProfileId(e.target.value)}
                            className={styles.select}
                        >
                            <option value="">Selecione...</option>
                            {contextPlayers.map(p => (
                                <option key={p.id} value={p.id}>{p.name} (⭐ {p.score})</option>
                            ))}
                        </select>
                    </div>

                    <div className={styles.bonusInfo}>
                        <span>Acertos seguidos = Super Combo! 🔥</span>
                    </div>

                    <button onClick={startGame} className={styles.startBtn} disabled={!selectedProfileId}>
                        COMEÇAR!
                    </button>
                    <button onClick={() => navigate('/hub')} className={styles.backBtn}>Voltar</button>
                </div>
            </div>
        );
    }

    if (gameState === 'end') {
        const playerName = contextPlayers.find(p => p.id === selectedProfileId)?.name || 'Campeão';
        return (
            <div className={styles.arenaContainer}>
                <div className={styles.endCard}>
                    <h1>Tempo Esgotado! ⏱️</h1>
                    <div className={styles.finalScore}>
                        <span>Mandou bem, {playerName}!</span>
                        <h2>{score} PONTOS</h2>
                        <small>+ {Math.floor(score / 100)} ⭐ Estrelas Coletadas</small>
                    </div>
                    <div className={styles.actions}>
                        <button onClick={startGame} className={styles.retryBtn}>Jogar de Novo</button>
                        <button onClick={() => navigate('/hub')} className={styles.hubBtn}>Voltar ao Portal</button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.arenaContainer}>
            <div className={styles.hud}>
                <div className={styles.timer}>⏱️ {timeLeft}s</div>
                <div className={styles.scoreBoard}>
                    <div className={styles.pointLabel}>PONTOS</div>
                    <div className={styles.pointValue}>{score}</div>
                </div>
                {streak >= 2 && <div className={styles.streakBadge}>COMBO x{(1 + (streak * 0.2)).toFixed(1)} 🔥</div>}
            </div>

            {currentQ && (
                <div className={`${styles.questionCard} ${feedback !== 'none' ? styles[feedback] : ''}`}>
                    <div className={styles.questionText}>{currentQ.question}</div>
                    <div className={styles.optionsGrid}>
                        {currentQ.options.map((opt: string, i: number) => {
                            const isCorrectOption = opt === currentQ.answer;
                            const isSelectedOption = opt === selectedOption;
                            let optionClass = styles.optionBtn;
                            if (feedback === 'wrong' && isCorrectOption) optionClass += ` ${styles.correctReveal}`;
                            if (feedback === 'wrong' && isSelectedOption && !isCorrectOption) optionClass += ` ${styles.wrongSelected}`;
                            return (
                                <button
                                    key={i}
                                    onClick={() => handleAnswer(opt)}
                                    className={optionClass}
                                    disabled={feedback !== 'none'}
                                >
                                    {opt}
                                </button>
                            );
                        })}
                    </div>
                    {feedback === 'wrong' && (
                        <div className={styles.feedbackMsg}>
                            {wrongMessage} <strong>{currentQ.answer}</strong>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

