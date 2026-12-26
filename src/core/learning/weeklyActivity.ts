export interface Day { start: Date; end: Date; label: string }

/** Os sete dias (no fuso do aparelho) que terminam hoje. */
export function lastSevenDays(now: Date): Day[] {
    const midnight = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return Array.from({ length: 7 }, (_, i) => {
        const start = midnight(i - 6);
        const two = (n: number) => String(n).padStart(2, '0');
        return { start, end: midnight(i - 5), label: `${two(start.getDate())}/${two(start.getMonth() + 1)}` };
    });
}

export function activitySummary(counts: number[]): string {
    const total = counts.reduce((sum, n) => sum + n, 0);
    if (total === 0) return 'Nenhuma resposta nos últimos 7 dias.';
    const days = counts.filter(n => n > 0).length;
    return `${total} ${total === 1 ? 'resposta' : 'respostas'} em ${days} ${days === 1 ? 'dia' : 'dias'}, nos últimos 7.`;
}
