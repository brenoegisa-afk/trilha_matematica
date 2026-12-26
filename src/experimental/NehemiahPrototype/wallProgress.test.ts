import { describe, expect, it } from 'vitest';
import { wallOutcome, wallStudent } from './wallProgress';
import type { Player } from '../../core/types';

const player: Player = { id: 'p1', name: 'Ana', class_id: 'c1', color: 'red', avatar: '', currentPosition: 0, inventoryProtectionCount: 0, score: 0, streak: 1, level: 1, xp: 0, achievements: [], hp: 100, maxHp: 100, mascots: [], skillsMastery: [], srsReviews: [], sessionStats: { totalQuestions: 0, correctAnswers: 0, skillsPracticed: {} } };
const ids = { attemptId: 'a1', sessionId: 's1' };
const result = { stage: 1 as const, misses: 0, hinted: false, response: '4+3', latencyMs: 9000 };

describe('wallOutcome', () => {
    it('conta a etapa 1 como soma até 10, com acerto', () => {
        const { attempt, nodeMastery } = wallOutcome(player, result, ids);
        expect(attempt).toMatchObject({ studentId: 'p1', classId: 'c1', nodeId: 'add_simple', gameMode: 'trilha', isCorrect: true, supportLevel: 'none', selectedResponse: '4+3' });
        expect(nodeMastery.add_simple).toMatchObject({ attempts: 1, successes: 1, independentSuccesses: 1 });
    });

    it('conta a etapa 3 como soma de dois dígitos e marca erro quando houve tropeço', () => {
        const { attempt, nodeMastery } = wallOutcome(player, { ...result, stage: 3, misses: 1 }, ids);
        expect(attempt).toMatchObject({ nodeId: 'add_two_digits', isCorrect: false });
        expect(nodeMastery.add_two_digits).toMatchObject({ attempts: 1, successes: 0 });
    });

    it('com dica, a resposta não vira evidência independente', () => {
        const { attempt, nodeMastery } = wallOutcome(player, { ...result, misses: 2, hinted: true }, ids);
        expect(attempt).toMatchObject({ supportLevel: 'hint', hintCount: 1 });
        expect(nodeMastery.add_simple.independentAttempts).toBe(0);
    });
});

describe('wallStudent', () => {
    it('só considera quem entrou pela turma', () => {
        expect(wallStudent([{ ...player, class_id: '' }, player])).toBe(player);
        expect(wallStudent([{ ...player, class_id: undefined }])).toBeUndefined();
        expect(wallStudent([])).toBeUndefined();
    });
});
