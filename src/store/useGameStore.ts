import { create } from 'zustand';
import { supabase } from '../utils/supabaseClient';
import { triggerConfetti } from '../utils/confetti';
import { playSfx } from '../utils/sfx';
import type { SaveProfile } from '../utils/saveSystem';
import { saveRemoteProfile, getOrCreateProfile, getGlobalRanking, getSavedProfiles, updateProfile } from '../utils/saveSystem';
import type { User } from '@supabase/supabase-js';

// Pure function engines — no internal state
import { GameEngine } from '../core/game/GameEngine';
import { SkillEngine } from '../core/game/SkillEngine';
import { SubjectService } from '../core/game/SubjectService';
import { XPEngine } from '../core/gamification/XPEngine';
import { loadProgress } from '../core/gamification/playerProgress';
import { StreakEngine } from '../core/gamification/StreakEngine';
import { AchievementEngine } from '../core/gamification/AchievementEngine';
import { BattleEngine } from '../core/game/BattleEngine';
import { MascotEngine } from '../core/game/MascotEngine';
import { SessionService } from '../core/game/SessionService';
import { ReinforcementEngine } from '../core/learning/ReinforcementEngine';
import { CurriculumEngine } from '../core/learning/CurriculumEngine';
import { CurriculumGraph } from '../core/learning/CurriculumGraph';
import { BnccMap } from '../core/learning/BnccMap';
import { normalizeGrade, type Grade, type GradeSelection } from '../core/learning/Grade';
import { LearningAttemptService } from '../core/services/LearningAttemptService';
import { pickRandomLockedOption, cosmeticKey } from '../core/theme/customization';

import type { Player, Tile, TileType, GameStatus, Question, Enemy, Subject, GameState, Mascot, NodeMastery } from '../core/types';

// Nunca incluir secret_code: o hash do PIN não pode chegar ao navegador.
const PROFILE_COLUMNS = 'id, name, stars, equipped_avatar, unlocked_avatars, games_played, total_score, equipped_mascot, unlocked_mascots, equipped_hero, hero_config, streak, class_id, user_id, skills_mastery, srs_reviews, node_mastery, tabuada_mastery';

// Stateful engines that still need instances (contain data catalogs, not game state)
const skillEngine = new SkillEngine();
const subjectService = new SubjectService();
const xpEngine = new XPEngine();
const streakEngine = new StreakEngine();
const achievementEngine = new AchievementEngine();
const mascotEngine = new MascotEngine();

const SELECTED_HERO_KEY = '@TrilhaCampeoes:SelectedHero';
const HERO_CONFIG_KEY = '@TrilhaCampeoes:HeroConfig';
let learningSessionId = crypto.randomUUID();

function readSelectedHero(): string | null {
    try {
        return localStorage.getItem(SELECTED_HERO_KEY);
    } catch {
        return null;
    }
}

function readHeroConfig(): Record<string, string> {
    try {
        const raw = localStorage.getItem(HERO_CONFIG_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

const AVAILABLE_SUBJECTS: Subject[] = [
    { id: 'math', name: 'Matemática', icon: '🔢', description: 'Desafios de números e lógica' },
    { id: 'portuguese', name: 'Português', icon: '📚', description: 'Rimas, letras e histórias' },
    { id: 'science', name: 'Ciências', icon: '🔬', description: 'Descobertas sobre o mundo e a vida' }
];

const EMPTY_GAME_STATE: GameState = {
    players: [],
    currentPlayerIndex: 0,
    tiles: [],
    status: 'setup',
    activeCardType: null,
    activeQuestion: null,
    rolledValue: null,
    answerFeedback: null,
    waitingFeedback: false,
    waitingVictory: null
};

interface GameStoreState {
    // --- Application State ---
    players: Player[];
    currentUser: User | null;
    selectedGrade: Grade;
    currentSubjectId: string;
    availableSubjects: Subject[];
    selectedHeroId: string | null; // herói escolhido na tela de identidade (HeroesMap)
    selectedHeroConfig: Record<string, string>; // customização livre (companheiro, aura)
    
    // --- Game State (single source of truth) ---
    gameState: GameState;
    classConfig?: {
        activeFocusSkill: string | null;
        customQuestions: any[];
    };
    currentPlayerIndex: number;
    tiles: Tile[];
    gameStatus: GameStatus;
    activeCardType: TileType | null;
    activeQuestion: Question | null;
    rolledValue: number | null;
    answerFeedback: 'correct' | 'wrong' | null;
    waitingVictory: { player: Player, mascot: Mascot } | null;
    isSavingSessions: boolean;
    
    // --- Sub-Systems State ---
    currentEnemy: Enemy | null;
    levelUpData: { playerName: string, oldLevel: number, newLevel: number } | null;
    xpNotification: { amount: number } | null;
    nodeUnlockData: { playerName: string, nodeName: string, nodeIcon: string, nextNodeName?: string } | null;
    cosmeticUnlockData: { playerName: string, slotLabel: string, optionLabel: string, emoji: string } | null;

    // --- Actions ---
    setGrade: (grade: GradeSelection) => void;
    setSubject: (id: string) => void;
    selectHero: (heroId: string) => void;
    setHeroConfig: (config: Record<string, string>) => void;
    setCurrentUser: (user: User | null) => void;
    refreshPlayers: () => void;
    applyDiagnosticPlacement: (studentId: string, nodeMastery: Record<string, NodeMastery>) => Promise<void>;
    addPlayer: (name: string, color: string, code?: string, classId?: string, remoteProfile?: Partial<SaveProfile>) => SaveProfile;
    startGame: () => void;
    rollDice: () => number;
    submitAnswer: (answer: string) => void;
    acknowledgeFeedback: () => void;
    acknowledgeVictory: () => void;
    startBattle: () => void;
    startMascotBattle: () => void;
    clearLevelUp: () => void;
    clearXpNotification: () => void;
    clearNodeUnlock: () => void;
    clearCosmeticUnlock: () => void;
    logout: () => void;
    setClassConfig: (activeFocusSkill: string | null, customQuestions: any[]) => void;
    actions: {
        rollDice: () => number;
        submitAnswer: (answer: string) => void;
        acknowledgeFeedback: () => void;
        acknowledgeVictory: () => void;
        startBattle: () => void;
        startMascotBattle: () => void;
        startReinforcement: () => void;
        generateQuestion: (type: TileType) => void;
        start: (players?: Player[]) => void;
    };
}

/**
 * Helper: apply GameState to the flat store fields (backward compatibility).
 * Components read both `gameState.X` and top-level `X` — we keep both in sync.
 */
function flattenGameState(gs: GameState) {
    return {
        gameState: gs,
        players: gs.players.length > 0 ? gs.players : undefined,
        currentPlayerIndex: gs.currentPlayerIndex,
        tiles: gs.tiles,
        gameStatus: gs.status,
        activeCardType: gs.activeCardType,
        activeQuestion: gs.activeQuestion,
        rolledValue: gs.rolledValue,
        answerFeedback: gs.answerFeedback,
        waitingVictory: gs.waitingVictory
    };
}

export const useGameStore = create<GameStoreState>((set, get) => {
    // Guarda a alternativa escolhida entre submitAnswer e advanceTurn (que roda
    // depois, após o feedback), para registrar o distrator no grafo curricular.
    let lastSelectedOption: string | null = null;

    // Anti-chute por tempo: marca quando a questão apareceu e se a resposta veio
    // rápida demais para ter sido lida (provável tap na sorte).
    let questionShownAt = Date.now();
    let lastAnswerTooFast = false;
    const MIN_READ_MS = 800; // abaixo disso, um acerto conta como "baixa confiança"

    /**
     * Update game state using a pure engine function.
     * Replaces the old syncEngine() pattern.
     */
    const updateGame = (newGameState: GameState) => {
        const flat = flattenGameState(newGameState);
        set({
            ...flat,
            players: flat.players || get().players
        });

        // Trigger session saving when game finishes
        if (newGameState.status === 'finished' && !get().isSavingSessions) {
            set({ isSavingSessions: true });
            const playersToSave = newGameState.players;
            
            (async () => {
                console.log("💾 Salvando sessões pedagógicas...");
                for (const player of playersToSave) {
                    // Persiste a progressão do grafo no perfil local (sobrevive ao
                    // fechar/reabrir) e enfileira o sync para a nuvem.
                    updateProfile(player.id, { nodeMastery: player.nodeMastery || {} });
                    await SessionService.saveSession(player);
                }
                console.log("✅ Sessões salvas com sucesso.");
            })();
        }
    };

    // Subsystem logic
    const applyXP = (player: Player, activeTileType: TileType | string, isCorrect: boolean, streak: number) => {
        if (!isCorrect) return;
        const oldLevel = player.level;
        const baseXP = xpEngine.calculateXP(activeTileType as TileType, true, streak);
        const mascotBonus = mascotEngine.calculateXPBonus(player, baseXP);
        let xpGained = baseXP + mascotBonus;
        
        // Halve XP if this was a reinforcement question
        if (get().gameState.activeQuestion?.isReinforcement) {
            xpGained = Math.floor(xpGained / 2);
        }
        
        player.score += xpGained;
        player.xp += xpGained;
        const newLevel = xpEngine.calculateLevel(player.xp);
        player.level = newLevel;

        set({ xpNotification: { amount: xpGained } });
        if (newLevel > oldLevel) {
            playSfx('levelup');
            set({ levelUpData: { playerName: player.name, oldLevel, newLevel } });
            
            // Check for Mascot Evolutions on Level Up
            player.mascots.forEach(m => {
                const nextStage = mascotEngine.checkEvolution(player, m.id);
                if (nextStage) {
                    m.id = nextStage.id;
                    m.name = nextStage.name;
                    m.icon = nextStage.icon;
                    const gs = get().gameState;
                    updateGame(GameEngine.setWaitingVictory(gs, player, m));
                }
            });
        }
    };

    const advanceTurn = (isCorrect: boolean) => {
        const gs = get().gameState;
        const player = gs.players[gs.currentPlayerIndex];
        const activeTileType = gs.activeCardType || 'Normal';
        const supportLevel = gs.activeQuestion?.isReinforcement ? 'worked_example' as const : 'none' as const;
        
        player.streak = streakEngine.calculateNewStreak(isCorrect, player.streak);
        applyXP(player, activeTileType, isCorrect, player.streak);
        
        // Update Session Stats
        player.sessionStats.totalQuestions += 1;
        if (isCorrect) player.sessionStats.correctAnswers += 1;

        // ── Recompensa concreta no meio da partida ──
        // A cada 5 acertos, desbloqueia um item de customização (companheiro/
        // aura) — recomendação da squad de game design (ROADMAP §11.3) contra
        // a partida só recompensar no fim. Reaproveita o sistema de
        // customização já existente em vez de criar moeda/inventário novo.
        const COSMETIC_UNLOCK_EVERY = 5;
        if (isCorrect && player.sessionStats.correctAnswers % COSMETIC_UNLOCK_EVERY === 0) {
            const unlock = pickRandomLockedOption(player.unlockedCosmetics || []);
            if (unlock) {
                const key = cosmeticKey(unlock.slot.id, unlock.option.id);
                player.unlockedCosmetics = [...(player.unlockedCosmetics || []), key];
                updateProfile(player.id, { unlockedCosmetics: player.unlockedCosmetics });
                playSfx('levelup');
                set({
                    cosmeticUnlockData: {
                        playerName: player.name,
                        slotLabel: unlock.slot.label,
                        optionLabel: unlock.option.label,
                        emoji: unlock.option.emoji
                    }
                });
            }
        }

        if (gs.activeQuestion?.skillId) {
            const skillId = gs.activeQuestion.skillId;
            if (!player.sessionStats.skillsPracticed[skillId]) {
                player.sessionStats.skillsPracticed[skillId] = { attempts: 0, successes: 0 };
            }
            player.sessionStats.skillsPracticed[skillId].attempts += 1;
            if (isCorrect) player.sessionStats.skillsPracticed[skillId].successes += 1;

            skillEngine.updateMastery(player, skillId, isCorrect);

            // SRS Queueing
            if (!player.srsReviews) player.srsReviews = [];
            const turnDelay = isCorrect ? 15 : 5;
            const currentTurn = player.sessionStats.totalQuestions;
            const existingReviewIndex = player.srsReviews.findIndex(r => r.skillId === skillId);
            if (existingReviewIndex >= 0) {
                player.srsReviews[existingReviewIndex].targetTurn = currentTurn + turnDelay;
            } else {
                player.srsReviews.push({
                    skillId,
                    targetTurn: currentTurn + turnDelay,
                    difficulty: isCorrect ? 'medium' : 'easy'
                });
            }
        }

        // ── Progressão no GRAFO CURRICULAR (a espinha evolutiva) ──
        // Antes esta chamada não existia: nodeMastery nunca era escrito, então o
        // aluno ficava eternamente preso na fronteira raiz. Agora cada resposta
        // atualiza o domínio do nó e pode desbloquear os próximos.
        const activeNodeId = gs.activeQuestion?.nodeId;
        if (activeNodeId) {
            const result = CurriculumEngine.updateNodeMastery(
                player,
                activeNodeId,
                isCorrect,
                lastSelectedOption ?? undefined,
                lastAnswerTooFast || supportLevel !== 'none',
                supportLevel
            );
            player.nodeMastery = result.nodeMastery;

            if (result.promoted) {
                playSfx('levelup');
                set({
                    nodeUnlockData: {
                        playerName: player.name,
                        nodeName: result.masteredNode?.name || 'Habilidade',
                        nodeIcon: result.masteredNode?.icon || '⭐',
                        nextNodeName: result.newNode?.name
                    }
                });
            }
        }
        lastSelectedOption = null;
        lastAnswerTooFast = false;

        if (gs.status === 'battle') {
            const { currentEnemy } = get();
            if (currentEnemy) {
                if (isCorrect) {
                    const dmgMult = mascotEngine.getDamageMultiplier(player);
                    const damage = Math.floor(BattleEngine.calculateDamage(true, player.streak) * dmgMult);
                    const updatedEnemy = BattleEngine.applyDamageToEnemy(currentEnemy, damage);
                    set({ currentEnemy: updatedEnemy });
                    
                    if (BattleEngine.isEnemyDefeated(updatedEnemy)) {
                        const available = mascotEngine.getAvailableBaseMascots();
                        const rewardArchetype = available[Math.floor(Math.random() * available.length)];
                        const newMascot: Mascot = {
                            id: rewardArchetype.id,
                            name: rewardArchetype.name,
                            icon: rewardArchetype.icon,
                            equipped: false,
                            xp: 0,
                            level: 1
                        };
                        mascotEngine.addMascotToPlayer(player, newMascot);
                        const resetPlayer = BattleEngine.resetPlayerHp(player);
                        // Apply HP reset to the game state player
                        player.hp = resetPlayer.hp;
                        set({ currentEnemy: null });
                        updateGame(GameEngine.setWaitingVictory(gs, player, newMascot));
                        return; // Wait for victory modal
                    } else {
                        let cleared = GameEngine.clearQuestion(gs);
                        const forcedSkillId = get().classConfig?.activeFocusSkill || undefined;
                        const nextQ = subjectService.getQuestion(
                            get().currentSubjectId,
                            get().selectedGrade,
                            activeTileType as TileType,
                            player,
                            forcedSkillId,
                            { balanceAcrossSkills: !forcedSkillId }
                        );
                        cleared = GameEngine.setQuestion(cleared, nextQ);
                        updateGame(cleared);
                        questionShownAt = Date.now();
                    }
                } else {
                    const damagedPlayer = BattleEngine.applyDamageToPlayer(player);
                    player.hp = damagedPlayer.hp;
                    
                    if (BattleEngine.isPlayerDefeated(player)) {
                        const resetPlayer = BattleEngine.resetPlayerHp(player);
                        player.hp = resetPlayer.hp;
                        set({ currentEnemy: null });
                        updateGame(GameEngine.endTurn(gs));
                    } else {
                        let cleared = GameEngine.clearQuestion(gs);
                        const forcedSkillId = get().classConfig?.activeFocusSkill || undefined;
                        const nextQ = subjectService.getQuestion(
                            get().currentSubjectId,
                            get().selectedGrade,
                            activeTileType as TileType,
                            player,
                            forcedSkillId,
                            { balanceAcrossSkills: !forcedSkillId }
                        );
                        cleared = GameEngine.setQuestion(cleared, nextQ);
                        updateGame(cleared);
                        questionShownAt = Date.now();
                    }
                }
            }
        } else {
            if (activeTileType === 'Green' && isCorrect) {
                player.currentPosition = Math.min(35, player.currentPosition + 1);
            } else if (activeTileType === 'Red') {
                if (isCorrect) {
                    player.currentPosition = Math.min(35, player.currentPosition + 2);
                } else {
                    const mascotProtection = mascotEngine.shouldProtect(player);
                    const armorProtection = player.inventoryProtectionCount > 0;
                    
                    if (mascotProtection || armorProtection) {
                        if (armorProtection && !mascotProtection) {
                            player.inventoryProtectionCount -= 1;
                        }
                    } else {
                        // Sem punição de recuo (Fase 2)
                        player.currentPosition = Math.max(0, player.currentPosition);
                    }
                }
            } else if (activeTileType === 'Blue' && isCorrect) {
                player.inventoryProtectionCount += 1;
            }

            const newMedals = achievementEngine.checkNewAchievements(player);
            if (newMedals.length > 0) player.achievements.push(...newMedals);

            updateGame(GameEngine.endTurn(gs));
        }
    };

    const actionsAPI = {
        rollDice: () => {
            try {
                const gs = get().gameState;
                // Guard: only roll if game is in playing state
                if (gs.status !== 'playing') {
                    console.warn("rollDice chamado fora do estado 'playing':", gs.status);
                    return 1;
                }

                const { state: rolledState, value } = GameEngine.rollDice(gs);
                updateGame(rolledState);
                
                (async () => {
                    try {
                        let currentState = get().gameState;
                        for (let i = 0; i < value; i++) {
                            await new Promise(resolve => setTimeout(resolve, 300));
                            const { state: movedState, reachedEnd, tileType } = GameEngine.moveOneStep(currentState);
                            currentState = movedState;
                            updateGame(currentState);
                            playSfx('step');
                            if (reachedEnd) break;
                            if (i === value - 1) {
                                currentState = GameEngine.finalizeMovement(currentState, tileType || 'Normal');
                                updateGame(currentState);
                                if (tileType && !currentState.activeQuestion) {
                                    if (['Red', 'Yellow'].includes(tileType) && currentState.status === 'card_event') {
                                        actionsAPI.startBattle();
                                        actionsAPI.generateQuestion(tileType as TileType);
                                    } else {
                                        actionsAPI.generateQuestion(tileType as TileType);
                                    }
                                }
                            }
                        }
                    } catch (loopErr) {
                        console.error("Erro no loop de movimento:", loopErr);
                        updateGame(GameEngine.endTurn(get().gameState));
                    }
                })();
                return value;
            } catch (err) {
                console.error("Erro ao rolar dado:", err);
                return 1;
            }
        },
        setClassConfig: (activeFocusSkill: string | null, customQuestions: any[]) => {
            set({ classConfig: { activeFocusSkill, customQuestions } });
        },
        submitAnswer: (answer: string) => {
            const gs = get().gameState;
            if (!gs.activeQuestion) return;
            const isCorrect = answer === gs.activeQuestion.answer;
            const player = gs.players[gs.currentPlayerIndex];
            const question = gs.activeQuestion;
            const supportLevel = question.isReinforcement ? 'worked_example' as const : 'none' as const;
            const previousAttempts = question.nodeId
                ? (player.nodeMastery?.[question.nodeId]?.attempts || 0)
                : 0;

            // Melhor esforço: falha de rede não interrompe a aprendizagem. A
            // próxima entrega adicionará a fila offline durável sobre este contrato.
            void LearningAttemptService.record({
                attemptId: crypto.randomUUID(),
                sessionId: learningSessionId,
                studentId: player.id,
                classId: player.class_id,
                gameMode: gs.status === 'battle' ? 'battle' : 'trilha',
                nodeId: question.nodeId,
                skillId: question.skillId,
                questionRef: question.questionRef || question.id || question.nodeId || question.skillId,
                generatorVersion: question.nodeId ? 'curriculum-v1' : 'legacy-v1',
                itemFormat: 'multiple_choice',
                selectedResponse: answer,
                isCorrect,
                responseLatencyMs: Date.now() - questionShownAt,
                attemptNumber: previousAttempts + 1,
                hintCount: supportLevel === 'none' ? 0 : 1,
                supportLevel,
                occurredAt: new Date().toISOString()
            }).then(({ error }) => {
                if (error) console.warn('Tentativa de aprendizagem será reenviada quando a fila offline existir.', error);
            });

            // Guarda o que foi escolhido para o registro de distrator no advanceTurn.
            lastSelectedOption = isCorrect ? null : answer;
            // Acerto rápido demais para ter lido → baixa confiança (anti-chute).
            lastAnswerTooFast = isCorrect && (Date.now() - questionShownAt) < MIN_READ_MS;
            let newState = GameEngine.resolveAnswer(gs, isCorrect);
            updateGame(newState);
            
            if (isCorrect) {
                playSfx('correct');
                triggerConfetti();
                setTimeout(() => advanceTurn(true), 1500);
            } else {
                playSfx('wrong');
                newState = GameEngine.setWaitingFeedback(newState, true);
                updateGame(newState);
            }
        },
        acknowledgeFeedback: () => {
            const gs = get().gameState;
            updateGame(GameEngine.setWaitingFeedback(gs, false));
            advanceTurn(false);
        },
        acknowledgeVictory: () => {
            updateGame(GameEngine.endTurn(get().gameState));
        },
        startBattle: () => {
            const gs = get().gameState;
            const player = gs.players[gs.currentPlayerIndex];
            const enemy = BattleEngine.generateEnemy(player.level, get().currentSubjectId);
            set({ currentEnemy: enemy });
            updateGame(GameEngine.updateStatus(gs, 'battle'));
        },
        startMascotBattle: () => {
            // Modo próprio, motor único: abre um Guardião imediatamente, mas
            // usa exatamente as mesmas regras de currículo, domínio, revisão
            // e telemetria das batalhas encontradas na Trilha.
            actionsAPI.startBattle();
            actionsAPI.generateQuestion('Red');
        },
        startReinforcement: () => {
            const gs = get().gameState;
            if (!gs.activeQuestion) return;
            const player = gs.players[gs.currentPlayerIndex];
            const activeTileType = gs.activeCardType || 'Normal';
            
            const reinforcementQ = ReinforcementEngine.generateReinforcement(
                gs.activeQuestion, 
                player, 
                get().currentSubjectId, 
                get().selectedGrade, 
                activeTileType as TileType
            );
            
            let newState = GameEngine.setWaitingFeedback(gs, false);
            newState = { ...newState, answerFeedback: null, activeQuestion: reinforcementQ };
            updateGame(newState);
            questionShownAt = Date.now();
        },
        generateQuestion: (type: TileType) => {
            const gs = get().gameState;
            const player = gs.players[gs.currentPlayerIndex];
            const config = get().classConfig;
            questionShownAt = Date.now(); // início da contagem para o anti-chute por tempo
            
            // 1. Tentar injetar questão customizada do professor (30% de chance)
            if (config?.customQuestions && config.customQuestions.length > 0 && Math.random() < 0.3) {
                const pool = config.customQuestions;
                const picked = pool[Math.floor(Math.random() * pool.length)];
                let parsedOptions: string[];
                try {
                    parsedOptions = typeof picked.options === 'string' ? JSON.parse(picked.options) : picked.options;
                } catch { parsedOptions = [picked.answer, '?', '??', '???']; }
                
                const customQ: Question = {
                    id: picked.id,
                    questionRef: picked.id,
                    question: picked.question,
                    answer: picked.answer,
                    options: parsedOptions.filter((o: string) => o), // remove vazias
                    skillId: picked.skill_id,
                    difficulty: 'medium'
                };

                // Questões de matemática só entram na Trilha se puderem ser
                // atribuídas a um nó do currículo. Isso impede registros sem
                // habilidade e garante que a batalha interna use a mesma regra
                // de anti-repetição da pergunta normal.
                if (get().currentSubjectId === 'math') {
                    const explicitNode = picked.node_id ? CurriculumGraph.getNode(picked.node_id) : undefined;
                    const mappedNode = explicitNode || (customQ.skillId
                        ? CurriculumEngine.pickNode(player, 'math', customQ.skillId, get().selectedGrade)
                        : undefined);

                    if (!mappedNode || mappedNode.subjectId !== 'math' || mappedNode.skillId !== customQ.skillId) {
                        console.warn('Questão personalizada ignorada: informe uma habilidade curricular válida.', picked.id);
                    } else if ((player.recentQuestions || []).includes(customQ.question)) {
                        console.warn('Questão personalizada recente ignorada para evitar repetição.', picked.id);
                    } else {
                        customQ.nodeId = mappedNode.id;
                        player.recentQuestions = [...(player.recentQuestions || []), customQ.question].slice(-6);
                        if (customQ.skillId) {
                            const bncc = BnccMap.getCode(customQ.skillId, get().selectedGrade);
                            if (bncc) customQ.bnccCode = bncc;
                        }
                        updateGame(GameEngine.setQuestion(gs, customQ));
                        return;
                    }
                } else {
                    if ((player.recentQuestions || []).includes(customQ.question)) {
                        console.warn('Questão personalizada recente ignorada para evitar repetição.', picked.id);
                    } else {
                        player.recentQuestions = [...(player.recentQuestions || []), customQ.question].slice(-6);
                        if (customQ.skillId) {
                            const bncc = BnccMap.getCode(customQ.skillId, get().selectedGrade);
                            if (bncc) customQ.bnccCode = bncc;
                        }
                        updateGame(GameEngine.setQuestion(gs, customQ));
                        return;
                    }
                }
                // Sem nó compatível ou se foi recente, segue para a questão
                // curricular padrão abaixo, que respeita o histórico do aluno.
            }
            
            // 2. Verificar foco ativo da turma
            let forcedSkillId: string | undefined = config?.activeFocusSkill || undefined;
            let isReview = false;
            
            // 3. Apenas puxa revisão SRS se NÃO houver um Foco Ativo travando a matéria
            if (!forcedSkillId && player.srsReviews && player.srsReviews.length > 0) {
                const currentTurn = player.sessionStats.totalQuestions;
                const dueReviewIndex = player.srsReviews.findIndex(r => currentTurn >= r.targetTurn);
                
                if (dueReviewIndex >= 0) {
                    const review = player.srsReviews[dueReviewIndex];
                    const subjectPrefix = get().currentSubjectId.substring(0,4);
                    if (review.skillId.startsWith(subjectPrefix)) {
                        forcedSkillId = review.skillId;
                        isReview = true;
                        player.srsReviews.splice(dueReviewIndex, 1);
                    }
                }
            }
            
            // 4. Gerar questão padrão (automática)
            const nextQ = subjectService.getQuestion(
                get().currentSubjectId,
                get().selectedGrade,
                type,
                player,
                forcedSkillId,
                { balanceAcrossSkills: gs.status === 'battle' && !forcedSkillId }
            );
            
            if (isReview) {
                nextQ.isReview = true;
            }
            
            if (nextQ.skillId) {
                const bncc = BnccMap.getCode(nextQ.skillId, get().selectedGrade);
                if (bncc) nextQ.bnccCode = bncc;
            }
            
            updateGame(GameEngine.setQuestion(gs, nextQ));
        },
        start: (pls?: Player[]) => {
            learningSessionId = crypto.randomUUID();
            const newState = GameEngine.createInitialState(pls || get().players);
            updateGame(newState);
        }
    };

    return {
        // Init State
        players: [],
        currentUser: null,
        selectedGrade: '1',
        currentSubjectId: 'math',
        availableSubjects: AVAILABLE_SUBJECTS,
        selectedHeroId: readSelectedHero(),
        selectedHeroConfig: readHeroConfig(),
        gameState: { ...EMPTY_GAME_STATE },
        currentPlayerIndex: 0,
        tiles: [],
        gameStatus: 'setup',
        activeCardType: null,
        activeQuestion: null,
        rolledValue: null,
        answerFeedback: null,
        waitingVictory: null,
        currentEnemy: null,
        levelUpData: null,
        xpNotification: null,
        nodeUnlockData: null,
        cosmeticUnlockData: null,
        isSavingSessions: false,

        // Setters
        setGrade: (grade) => set({ selectedGrade: normalizeGrade(grade) }),
        setSubject: (id) => set({ currentSubjectId: id }),
        setCurrentUser: (user) => set({ currentUser: user }),
        applyDiagnosticPlacement: async (studentId, nodeMastery) => {
            const updatedPlayers = get().players.map(player =>
                player.id === studentId ? { ...player, nodeMastery } : player
            );
            const updatedGameState = {
                ...get().gameState,
                players: get().gameState.players.map(player =>
                    player.id === studentId ? { ...player, nodeMastery } : player
                )
            };
            updateProfile(studentId, { nodeMastery });
            set({ ...flattenGameState(updatedGameState), players: updatedPlayers });

            const { error } = await supabase.from('profiles')
                .update({ node_mastery: nodeMastery })
                .eq('id', studentId);
            if (error) {
                console.warn('Posicionamento enfileirado; a gravação imediata falhou.', error);
            }
        },

        // Escolha do herói (camada de identidade). Persiste localmente e, se já há
        // jogadores na fila, grava no perfil de cada um (equippedHero) + no Player.
        selectHero: (heroId) => {
            try {
                localStorage.setItem(SELECTED_HERO_KEY, heroId);
            } catch (e) {
                console.warn('Não foi possível persistir o herói escolhido:', e);
            }
            const { players } = get();
            players.forEach(p => updateProfile(p.id, { equippedHero: heroId }));
            set({
                selectedHeroId: heroId,
                players: players.map(p => ({ ...p, hero: heroId }))
            });
        },

        // Customização livre (companheiro, aura). Mesmo padrão: localStorage +
        // perfil de cada jogador na fila + estado.
        setHeroConfig: (config) => {
            try {
                localStorage.setItem(HERO_CONFIG_KEY, JSON.stringify(config));
            } catch (e) {
                console.warn('Não foi possível persistir a customização:', e);
            }
            const { players } = get();
            players.forEach(p => updateProfile(p.id, { heroConfig: config }));
            set({
                selectedHeroConfig: config,
                players: players.map(p => ({ ...p, heroConfig: config }))
            });
        },
        clearLevelUp: () => set({ levelUpData: null }),
        clearXpNotification: () => set({ xpNotification: null }),
        clearNodeUnlock: () => set({ nodeUnlockData: null }),
        clearCosmeticUnlock: () => set({ cosmeticUnlockData: null }),

        refreshPlayers: async () => {
            const { currentUser } = get();
            if (currentUser) {
                const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('user_id', currentUser.id);
                if (data) {
                    const profiles = getSavedProfiles();
                    data.forEach((cloudP: Record<string, unknown>) => {
                        const idx = profiles.findIndex(p => p.id === cloudP.id);
                        const mapped: SaveProfile = {
                            id: cloudP.id as string,
                            name: cloudP.name as string,
                            secretCode: profiles[idx]?.secretCode,
                            stars: cloudP.stars as number,
                            equippedAvatar: cloudP.equipped_avatar as string,
                            unlockedAvatars: cloudP.unlocked_avatars as string[],
                            gamesPlayed: cloudP.games_played as number,
                            totalScore: cloudP.total_score as number,
                            equippedMascot: cloudP.equipped_mascot as string,
                            unlockedMascots: cloudP.unlocked_mascots as string[],
                            equippedHero: (cloudP.equipped_hero as string) || undefined,
                            heroConfig: (cloudP.hero_config as Record<string, string>) || {},
                            streak: cloudP.streak as number,
                            class_id: cloudP.class_id as string,
                            user_id: cloudP.user_id as string,
                            skillsMastery: cloudP.skills_mastery as any[],
                            srsReviews: cloudP.srs_reviews as any[],
                            nodeMastery: (cloudP.node_mastery as Record<string, any>) || {},
                            tabuadaMastery: (cloudP.tabuada_mastery as Record<string, any>) || {}
                        };
                        if (idx !== -1) {
                            profiles[idx] = mapped;
                        } else {
                            profiles.push(mapped);
                        }
                    });
                    localStorage.setItem('@TrilhaCampeoes:Profiles', JSON.stringify(profiles));
                }
            }
            
            set((state) => ({
                players: state.players.map((p: Player) => {
                    const savedProfile = getSavedProfiles().find(profile => profile.id === p.id);
                    const profile = savedProfile || getOrCreateProfile(p.name, p.id ? undefined : '0000');
                    return {
                        ...p,
                        avatar: profile.equippedAvatar,
                        hero: profile.equippedHero || get().selectedHeroId || undefined,
                        heroConfig: profile.heroConfig || get().selectedHeroConfig || {},
                        mascot: profile.equippedMascot,
                        streak: profile.streak || 0,
                        ...loadProgress(profile.totalScore, p.xp),
                        skillsMastery: profile.skillsMastery || [],
                        srsReviews: profile.srsReviews || [],
                        nodeMastery: profile.nodeMastery || {},
                        tabuadaMastery: profile.tabuadaMastery || {},
                        unlockedCosmetics: profile.unlockedCosmetics || []
                    };
                })
            }));
        },

        addPlayer: (name, color, code = '0000', classId = '', remoteProfile) => {
            const profile = remoteProfile?.id
                ? saveRemoteProfile({ ...remoteProfile, id: remoteProfile.id, name })
                : getOrCreateProfile(name, code);
            const { players, currentUser } = get();
            
            if (currentUser && !profile.user_id && !remoteProfile?.id) {
                import('../utils/saveSystem').then(m => m.updateProfile(profile.id, { user_id: currentUser.id }));
                profile.user_id = currentUser.id;
            }
            if (players.some(p => p.id === profile.id)) {
                alert(`${name} já está na fila!`);
                return profile;
            }
            if (classId && profile.class_id !== classId) {
                import('../utils/saveSystem').then(m => m.updateProfile(profile.id, { class_id: classId }));
                profile.class_id = classId;
            }
            
            const newPlayer: Player = {
                id: profile.id, name: profile.name, color, avatar: profile.equippedAvatar,
                hero: profile.equippedHero || get().selectedHeroId || undefined,
                heroConfig: profile.heroConfig || get().selectedHeroConfig || {},
                unlockedCosmetics: profile.unlockedCosmetics || [],
                mascot: profile.equippedMascot, streak: profile.streak || 1, class_id: profile.class_id || classId,
                user_id: profile.user_id || currentUser?.id, currentPosition: 0, inventoryProtectionCount: 0,
                score: 0, ...loadProgress(profile.totalScore), achievements: [], hp: 100, maxHp: 100, mascots: [],
                skillsMastery: profile.skillsMastery || [],
                srsReviews: profile.srsReviews || [],
                nodeMastery: profile.nodeMastery || {},
                tabuadaMastery: profile.tabuadaMastery || {},
                sessionStats: { totalQuestions: 0, correctAnswers: 0, skillsPracticed: {} }
            };
            set({ players: [...players, newPlayer] });
            return profile;
        },

        startGame: async () => {
            learningSessionId = crypto.randomUUID();
            const ranking = await getGlobalRanking();
            const { players } = get();
            const sortedPlayers = players.map(player => {
                // Partida nova: os pontos da anterior não podem ser salvos de novo.
                const p = { ...player, score: 0, sessionStats: { totalQuestions: 0, correctAnswers: 0, skillsPracticed: {} } };
                const rankIndex = ranking.findIndex((r: { name: string }) => r.name === p.name);
                if (rankIndex !== -1 && rankIndex < 3) return { ...p, globalRank: rankIndex + 1 };
                return p;
            });
            const newState = GameEngine.createInitialState(sortedPlayers);
            updateGame(newState);
        },

        logout: async () => {
            await supabase.auth.signOut();
            set({ players: [] });
        },

        // Export Actions Flat & in .actions
        rollDice: actionsAPI.rollDice,
        submitAnswer: actionsAPI.submitAnswer,
        acknowledgeFeedback: actionsAPI.acknowledgeFeedback,
        acknowledgeVictory: actionsAPI.acknowledgeVictory,
        startBattle: actionsAPI.startBattle,
        startMascotBattle: actionsAPI.startMascotBattle,
        startReinforcement: actionsAPI.startReinforcement,
        setClassConfig: actionsAPI.setClassConfig,
        actions: actionsAPI
    };
});
