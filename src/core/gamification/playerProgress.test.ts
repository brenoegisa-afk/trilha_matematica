import { describe, expect, it } from 'vitest';
import { loadProgress } from './playerProgress';
import { XPEngine } from './XPEngine';

describe('loadProgress', () => {
    it('tira o nível do total salvo', () => {
        expect(loadProgress(4778)).toEqual({ xp: 4778, level: 10 });
    });

    it('não derruba o nível no primeiro acerto', () => {
        const loaded = loadProgress(4778);
        expect(new XPEngine().calculateLevel(loaded.xp + 50)).toBe(loaded.level);
    });

    it('não perde o que foi ganho e ainda não chegou ao perfil local', () => {
        expect(loadProgress(100, 650)).toEqual({ xp: 650, level: 2 });
    });
});
