import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurriculumEngine } from './CurriculumEngine';
import type { Player } from '../types';

function newPlayer(): Player {
    return {
        id: 'p1', name: 'Teste', color: 'red', avatar: '🙂', currentPosition: 0,
        inventoryProtectionCount: 0, score: 0, streak: 1, level: 1, xp: 0, achievements: [],
        hp: 100, maxHp: 100, mascots: [], skillsMastery: [], srsReviews: [],
        sessionStats: { totalQuestions: 0, correctAnswers: 0, skillsPracticed: {} },
        nodeMastery: {}
    };
}

function playCorrect(player: Player, times: number): string[] {
    const seen: string[] = [];
    for (let i = 0; i < times; i++) {
        const node = CurriculumEngine.pickNode(player, 'math', undefined, '1');
        seen.push(node.id);
        player.nodeMastery = CurriculumEngine.updateNodeMastery(player, node.id, true).nodeMastery;
    }
    return seen;
}

describe('jornada de vários dias', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-03-01T12:00:00.000Z')); });
    afterEach(() => { vi.useRealTimers(); });

    it('não prende no primeiro conteúdo uma criança que só acerta', () => {
        const seen = playCorrect(newPlayer(), 30);
        expect(new Set(seen).size).toBeGreaterThan(2);
    });

    it('confirma o domínio na revisão do dia seguinte', () => {
        const player = newPlayer();
        playCorrect(player, 30);
        vi.setSystemTime(new Date('2026-03-02T13:00:00.000Z'));
        playCorrect(player, 10);
        expect(player.nodeMastery?.add_simple?.mastered).toBe(true);
    });
});
