import { supabase } from './supabaseClient';

export interface SaveProfile {
    id: string;
    name: string;
    secretCode: string; // 4-digit code for remote sync
    stars: number;
    equippedAvatar: string;
    equippedHero?: string; // id do herói bíblico escolhido (ver HeroesMap). Local por ora;
                           // vira cross-device quando a coluna equipped_hero existir no Supabase.
    heroConfig?: Record<string, string>; // customização livre (companheiro, aura). Local por ora.
    unlockedCosmetics?: string[]; // "slotId:optionId" desbloqueados jogando (ver customization.ts). Local por ora.
    unlockedAvatars: string[];
    gamesPlayed: number;
    totalScore: number;
    lastSync?: number;
    equippedMascot?: string;
    unlockedMascots?: string[];
    streak?: number;
    class_id?: string;
    user_id?: string; // Link to Supabase Auth User ID
    skillsMastery?: any[]; // SkillMastery[] persisted
    srsReviews?: any[];    // SrsReview[] persisted
    nodeMastery?: Record<string, any>; // NodeMastery por nó do grafo curricular
    tabuadaMastery?: Record<string, any>; // Fluência por fato da tabuada
}

const STORAGE_KEY = '@TrilhaCampeoes:Profiles';

// Helper: Fast SHA-256 hash natively
export async function hashPin(pin: string): Promise<string> {
    const msgUint8 = new TextEncoder().encode(pin);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getSavedProfiles(): SaveProfile[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {
        console.error("Error reading from localStorage", e);
    }
    return [];
}

export function saveProfiles(profiles: SaveProfile[]) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
    } catch (e) {
        console.error("Error saving to localStorage", e);
    }
}

export function getOrCreateProfile(name: string, code: string = '0000'): SaveProfile {
    const profiles = getSavedProfiles();
    // Match by name AND code for basic security
    const existing = profiles.find(p =>
        p.name.toLowerCase() === name.toLowerCase() &&
        (p.secretCode === code || !p.secretCode)
    );

    if (existing) {
        if (!existing.secretCode) existing.secretCode = code; // Migration
        return existing;
    }

    const newProfile: SaveProfile = {
        id: crypto.randomUUID(),
        name: name,
        secretCode: code,
        stars: 0,
        equippedAvatar: '',
        equippedHero: '',
        heroConfig: {},
        unlockedCosmetics: [],
        unlockedAvatars: [],
        gamesPlayed: 0,
        totalScore: 0,
        equippedMascot: '',
        unlockedMascots: [],
        streak: 1,
        class_id: '',
        user_id: '',
        skillsMastery: [],
        srsReviews: [],
        nodeMastery: {},
        tabuadaMastery: {}
    };

    profiles.push(newProfile);
    saveProfiles(profiles);

    // Trigger async sync in background
    syncProfileToCloud(newProfile);

    return newProfile;
}

import { useSyncStore } from '../store/useSyncStore';

// A coluna profiles.id é UUID. Perfis legados com id antigo (timestamp) não podem
// ir pro banco — geram erro 22P02 e ficam em loop de retry. Este guard os barra.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isValidUuid(id: string | undefined | null): boolean {
    return !!id && UUID_RE.test(id);
}

// The cloud sync is now handled by React Query (CloudSyncProvider.tsx)
// and queued reliably via Zustand to avoid race conditions and dataloss.
export async function syncProfileToCloud(profile: SaveProfile) {
    if (!isValidUuid(profile.id)) {
        console.warn('Sync ignorado: perfil com id inválido (não-UUID):', profile.id);
        return;
    }
    useSyncStore.getState().addToQueue(profile);
}

export async function getGlobalRanking() {
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('name, stars, total_score, equipped_avatar')
            .order('stars', { ascending: false })
            .limit(100);

        if (error) throw error;

        return data.map(p => ({
            name: p.name,
            stars: p.stars,
            totalScore: p.total_score,
            avatar: p.equipped_avatar
        }));
    } catch (e) {
        console.error("Erro ao carregar ranking global", e);
        return [];
    }
}

/** Guarda localmente o perfil vindo da nuvem, sem reenviar nem criar temporário. */
export function saveRemoteProfile(remote: Partial<SaveProfile> & { id: string; name: string }): SaveProfile {
    const profiles = getSavedProfiles();
    const index = profiles.findIndex(p => p.id === remote.id);
    const defined = Object.fromEntries(Object.entries(remote).filter(([, value]) => value !== undefined));
    const defaults: Partial<SaveProfile> = {
        equippedAvatar: '', unlockedAvatars: [], gamesPlayed: 0, totalScore: 0, stars: 0, streak: 1
    };
    const merged = {
        ...defaults,
        ...profiles[index],
        ...defined
    } as unknown as SaveProfile;
    if (index === -1) profiles.push(merged);
    else profiles[index] = merged;
    saveProfiles(profiles);
    return merged;
}

export function updateProfile(id: string, updates: Partial<SaveProfile>): SaveProfile | null {
    const profiles = getSavedProfiles();
    const index = profiles.findIndex(p => p.id === id);

    if (index === -1) return null;

    const updatedProfile = { ...profiles[index], ...updates };
    profiles[index] = updatedProfile;
    saveProfiles(profiles);

    // Trigger background sync
    syncProfileToCloud(updatedProfile);

    return updatedProfile;
}

export function calculateStreak(lastSyncDate: number): number {
    const last = new Date(lastSyncDate);
    const now = new Date();

    last.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);

    const diffTime = Math.abs(now.getTime() - last.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
        return 1;
    } else if (diffDays > 1) {
        return 0;
    }
    return -1;
}
