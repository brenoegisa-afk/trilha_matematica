import { CurriculumEngine } from '../../core/learning/CurriculumEngine';
import { CurriculumGraph } from '../../core/learning/CurriculumGraph';
import type { LearningAttempt } from '../../core/learning/LearningAttempt';
import type { Player } from '../../core/types';

export interface WallStageResult { stage: 1 | 3; misses: number; hinted: boolean; response: string; latencyMs: number }

const NODE = { 1: 'add_simple', 3: 'add_two_digits' } as const;

// Só quem entrou com PIN numa turma tem onde salvar.
export const wallStudent = (players: Player[]) => players.find(p => !!p.class_id);

export function wallOutcome(player: Player, result: WallStageResult, ids: { attemptId: string; sessionId: string }) {
    const nodeId = NODE[result.stage];
    const isCorrect = result.misses === 0;
    const supportLevel = result.hinted ? 'hint' as const : 'none' as const;
    const { nodeMastery } = CurriculumEngine.updateNodeMastery(player, nodeId, isCorrect, undefined, supportLevel !== 'none', supportLevel);
    const attempt: LearningAttempt = {
        ...ids,
        studentId: player.id,
        classId: player.class_id,
        gameMode: 'trilha',
        nodeId,
        skillId: CurriculumGraph.getNode(nodeId)?.skillId,
        questionRef: `muro-neemias:etapa-${result.stage}`,
        generatorVersion: 'wall-v1',
        itemFormat: 'multiple_choice',
        selectedResponse: result.response,
        isCorrect,
        responseLatencyMs: result.latencyMs,
        attemptNumber: nodeMastery[nodeId].attempts,
        hintCount: supportLevel === 'none' ? 0 : 1,
        supportLevel,
        occurredAt: new Date().toISOString()
    };
    return { attempt, nodeMastery };
}
