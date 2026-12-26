import { describe, expect, it } from 'vitest';
import { useSyncStore } from './useSyncStore';
import type { SaveProfile } from '../utils/saveSystem';

describe('fila de sincronização', () => {
    it('manda para o fim o item que falhou, sem travar os outros', () => {
        useSyncStore.setState({ syncQueue: [{ id: 'a' }, { id: 'b' }] as SaveProfile[] });
        useSyncStore.getState().requeue('a');
        expect(useSyncStore.getState().syncQueue.map(p => p.id)).toEqual(['b', 'a']);
    });
});
