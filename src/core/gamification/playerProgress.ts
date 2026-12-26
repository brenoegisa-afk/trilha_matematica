import { XPEngine } from './XPEngine';

// XP é o total da vida toda (o total_score salvo) e o nível sai sempre dele.
// `score` fica só para os pontos da partida, que são somados ao total ao salvar.
export function loadProgress(savedTotal: number, currentXp = 0) {
    const xp = Math.max(savedTotal || 0, currentXp);
    return { xp, level: new XPEngine().calculateLevel(xp) };
}
