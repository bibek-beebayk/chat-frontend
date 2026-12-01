import { apiClient } from '@/lib/api';
import { IntroVideoConfig } from '@/types';

export type StoredIntroVideoStateValue = 'skipped' | 'watched' | 'dismissed';

export interface StoredIntroVideoState {
    revision: number;
    state: StoredIntroVideoStateValue;
    at: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedConfig: IntroVideoConfig | null | undefined;
let cachedAt = 0;
let inFlightPromise: Promise<IntroVideoConfig | null> | null = null;

function normalizeResponse(raw: IntroVideoConfig | Record<string, never> | null | undefined): IntroVideoConfig | null {
    if (!raw || typeof raw !== 'object') return null;
    if (!('revision' in raw) || typeof raw.revision !== 'number') return null;
    if (!raw.landscape && !raw.portrait) return null;
    return raw as IntroVideoConfig;
}

export const introVideoApi = {
    async get(options?: { force?: boolean }): Promise<IntroVideoConfig | null> {
        const now = Date.now();
        if (
            !options?.force &&
            cachedConfig !== undefined &&
            now - cachedAt < CACHE_TTL_MS
        ) {
            return cachedConfig;
        }

        if (!options?.force && inFlightPromise) {
            return inFlightPromise;
        }

        const request = apiClient
            .get<IntroVideoConfig | Record<string, never>>('/api/auth/intro-video/')
            .then((raw) => {
                const normalized = normalizeResponse(raw);
                cachedConfig = normalized;
                cachedAt = Date.now();
                return normalized;
            })
            .finally(() => {
                if (inFlightPromise === request) {
                    inFlightPromise = null;
                }
            });

        inFlightPromise = request;
        return request;
    },

    invalidateCache(): void {
        cachedConfig = undefined;
        cachedAt = 0;
    },
};

function storageKey(userId: number): string {
    return `rollin.introVideo.${userId}`;
}

export function readIntroVideoState(userId: number): StoredIntroVideoState | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(storageKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<StoredIntroVideoState>;
        if (
            typeof parsed.revision === 'number' &&
            (parsed.state === 'skipped' || parsed.state === 'watched' || parsed.state === 'dismissed') &&
            typeof parsed.at === 'string'
        ) {
            return {
                revision: parsed.revision,
                state: parsed.state,
                at: parsed.at,
            };
        }
        return null;
    } catch {
        return null;
    }
}

export function writeIntroVideoState(
    userId: number,
    revision: number,
    state: StoredIntroVideoStateValue
): StoredIntroVideoState {
    const record: StoredIntroVideoState = {
        revision,
        state,
        at: new Date().toISOString(),
    };
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(storageKey(userId), JSON.stringify(record));
        } catch {
            // Storage may be unavailable or full
        }
    }
    return record;
}

export function formatDuration(seconds: number): string {
    const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
}
