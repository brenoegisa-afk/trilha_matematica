import { describe, expect, it } from 'vitest';
import { scheduleReview } from './ReviewSchedule';

describe('scheduleReview', () => {
    const now = new Date('2026-07-18T12:00:00.000Z');
    it('agenda 1, 3, 7 e 21 dias após acertos independentes', () => {
        let review = scheduleReview(now, undefined, true);
        expect(review.reviewDueAt).toBe('2026-07-19T12:00:00.000Z');
        review = scheduleReview(new Date(review.reviewDueAt), review, true);
        expect(review.reviewDueAt).toBe('2026-07-22T12:00:00.000Z');
        review = scheduleReview(new Date(review.reviewDueAt), review, true);
        expect(review.reviewDueAt).toBe('2026-07-29T12:00:00.000Z');
        review = scheduleReview(new Date(review.reviewDueAt), review, true);
        expect(review.reviewDueAt).toBe('2026-08-19T12:00:00.000Z');
    });
    it('encurta após erro ou ajuda', () => {
        const previous = { intervalIndex: 2, reviewDueAt: '2026-07-25T12:00:00.000Z' };
        expect(scheduleReview(now, previous, false).intervalIndex).toBe(1);
        expect(scheduleReview(now, previous, true, 'hint').intervalIndex).toBe(1);
    });
});

describe('scheduleReview antes do vencimento', () => {
    it('não avança o intervalo quando a criança acerta de novo antes da revisão vencer', () => {
        const now = new Date('2026-03-01T12:00:00.000Z');
        const first = scheduleReview(now, undefined, true);
        const again = scheduleReview(now, first, true);
        expect(again).toEqual(first);
    });
});
