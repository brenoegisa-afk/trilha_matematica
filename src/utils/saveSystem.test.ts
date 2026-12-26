import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSavedProfiles, saveRemoteProfile } from './saveSystem';
import { useSyncStore } from '../store/useSyncStore';

vi.mock('./supabaseClient', () => ({ supabase: {} }));

const ID = '11111111-1111-4111-8111-111111111111';

describe('saveRemoteProfile', () => {
    beforeEach(() => {
        const data = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => data.get(k) ?? null,
            setItem: (k: string, v: string) => void data.set(k, v)
        });
        useSyncStore.setState({ syncQueue: [] });
    });

    it('guarda só o perfil da nuvem, sem criar perfil temporário nem reenviar', () => {
        saveRemoteProfile({ id: ID, name: 'Ana', stars: 3 });
        expect(getSavedProfiles().map(p => p.id)).toEqual([ID]);
        expect(useSyncStore.getState().syncQueue).toEqual([]);
    });

    it('preserva o que já existia quando a nuvem não envia o campo', () => {
        saveRemoteProfile({ id: ID, name: 'Ana', tabuadaMastery: { '7x8': { score: 1 } } as never });
        const merged = saveRemoteProfile({ id: ID, name: 'Ana', tabuadaMastery: undefined });
        expect(merged.tabuadaMastery).toHaveProperty('7x8');
    });
});
