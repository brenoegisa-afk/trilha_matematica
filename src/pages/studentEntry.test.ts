import { describe, expect, it } from 'vitest';
import { studentEntryPath } from './studentEntry';

describe('studentEntryPath', () => {
    it('leva ao código da turma quem ainda não entrou', () => {
        expect(studentEntryPath(0)).toBe('/setup');
    });

    it('leva à escolha de jogos quem já está na fila', () => {
        expect(studentEntryPath(1)).toBe('/hub');
    });
});
