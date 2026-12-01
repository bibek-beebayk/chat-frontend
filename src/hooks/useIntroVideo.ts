'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
    StoredIntroVideoState,
    StoredIntroVideoStateValue,
    introVideoApi,
    readIntroVideoState,
    writeIntroVideoState,
} from '@/lib/introVideo';
import { IntroVideoConfig } from '@/types';

export type IntroVideoStatus = 'new' | 'compact' | 'hidden' | 'none';

export interface UseIntroVideoResult {
    config: IntroVideoConfig | null;
    status: IntroVideoStatus;
    storedState: StoredIntroVideoStateValue | null;
    loading: boolean;
    markSkipped: () => void;
    markWatched: () => void;
    markDismissed: () => void;
    refetch: () => Promise<IntroVideoConfig | null>;
}

export function useIsPhoneViewport(): boolean {
    const [isPhone, setIsPhone] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mql = window.matchMedia('(max-width: 767px)');
        setIsPhone(mql.matches);
        const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    return isPhone;
}

export function useIntroVideo(): UseIntroVideoResult {
    const { user } = useAuth();
    const isPlayer = user?.user_type === 'player';
    const userId = user?.id ?? null;

    const [config, setConfig] = useState<IntroVideoConfig | null>(null);
    const [stored, setStored] = useState<StoredIntroVideoState | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isPlayer || !userId) {
            setConfig(null);
            setStored(null);
            setLoading(false);
            return;
        }

        let cancelled = false;
        setStored(readIntroVideoState(userId));
        setLoading(true);

        introVideoApi
            .get()
            .then((data) => {
                if (!cancelled) setConfig(data);
            })
            .catch(() => {
                if (!cancelled) setConfig(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isPlayer, userId]);

    const refetch = useCallback(async (): Promise<IntroVideoConfig | null> => {
        if (!isPlayer) return null;
        try {
            const data = await introVideoApi.get({ force: true });
            setConfig(data);
            return data;
        } catch {
            return null;
        }
    }, [isPlayer]);

    const persistState = useCallback(
        (state: StoredIntroVideoStateValue) => {
            if (!userId || !config) return;
            const next = writeIntroVideoState(userId, config.revision, state);
            setStored(next);
        },
        [userId, config]
    );

    const markSkipped = useCallback(() => persistState('skipped'), [persistState]);
    const markWatched = useCallback(() => persistState('watched'), [persistState]);
    const markDismissed = useCallback(() => persistState('dismissed'), [persistState]);

    let status: IntroVideoStatus = 'none';
    if (isPlayer && config) {
        if (!stored || stored.revision < config.revision) {
            status = 'new';
        } else if (stored.state === 'dismissed') {
            status = 'hidden';
        } else {
            status = 'compact';
        }
    }

    const activeStoredState: StoredIntroVideoStateValue | null =
        config && stored && stored.revision === config.revision ? stored.state : null;

    return {
        config: isPlayer ? config : null,
        status,
        storedState: activeStoredState,
        loading,
        markSkipped,
        markWatched,
        markDismissed,
        refetch,
    };
}
