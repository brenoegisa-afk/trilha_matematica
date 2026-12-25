import { describe, expect, it } from 'vitest';
import { activitySummary, lastSevenDays } from './weeklyActivity';

describe('lastSevenDays', () => {
    const days = lastSevenDays(new Date(2026, 11, 25, 20, 30));

    it('cobre sete dias seguidos terminando hoje', () => {
        expect(days).toHaveLength(7);
        expect(days[0].start).toEqual(new Date(2026, 11, 19));
        expect(days[6].start).toEqual(new Date(2026, 11, 25));
        expect(days[6].end).toEqual(new Date(2026, 11, 26));
        days.slice(1).forEach((day, i) => expect(day.start).toEqual(days[i].end));
    });

    it('rotula cada dia com dia e mês', () => {
        expect(days[0].label).toBe('19/12');
        expect(days[6].label).toBe('25/12');
    });
});

describe('activitySummary', () => {
    it('não inventa atividade quando ninguém respondeu', () => {
        expect(activitySummary([0, 0, 0, 0, 0, 0, 0])).toBe('Nenhuma resposta nos últimos 7 dias.');
    });
    it('soma as respostas e conta os dias com atividade', () => {
        expect(activitySummary([0, 3, 0, 0, 2, 0, 0])).toBe('5 respostas em 2 dias, nos últimos 7.');
    });
    it('usa o singular', () => {
        expect(activitySummary([0, 0, 0, 0, 0, 0, 1])).toBe('1 resposta em 1 dia, nos últimos 7.');
    });
});
