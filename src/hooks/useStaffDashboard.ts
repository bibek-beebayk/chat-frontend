'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { analyticsApi } from '@/lib/analytics';
import { rewardsApi } from '@/lib/rewards';
import { ActivityEvent, HomeStats, StreakRedemptionRequest } from '@/types';

export type ActivityFilterKind = '' | 'reward' | 'post' | 'support' | 'account';

const AUTO_REFRESH_MS = 60_000;
const CLOCK_TICK_MS = 30_000;

export interface UseStaffDashboardResult {
    homeStats: HomeStats | null;
    redemptions: StreakRedemptionRequest[];
    activity: ActivityEvent[];
    initialLoading: boolean;
    refreshing: boolean;
    activityLoading: boolean;
    error: string | null;
    lastUpdated: number | null;
    nowTick: number;
    activityKind: ActivityFilterKind;
    activityLimit: number;
    setActivityKind: (kind: ActivityFilterKind) => void;
    loadMoreActivity: () => void;
    refresh: () => Promise<void>;
    applyRedemptionStatus: (requestId: number, status: 'approved' | 'completed') => Promise<void>;
}

export function useStaffDashboard(enabled: boolean): UseStaffDashboardResult {
    const [homeStats, setHomeStats] = useState<HomeStats | null>(null);
    const [redemptions, setRedemptions] = useState<StreakRedemptionRequest[]>([]);
    const [activity, setActivity] = useState<ActivityEvent[]>([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activityLoading, setActivityLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(null);
    const [nowTick, setNowTick] = useState(() => Date.now());
    const [activityKind, setActivityKindState] = useState<ActivityFilterKind>('');
    const [activityLimit, setActivityLimit] = useState<number>(8);

    const hasLoadedRef = useRef(false);
    const activityKindRef = useRef<ActivityFilterKind>('');
    const activityLimitRef = useRef<number>(8);
    const lastUpdatedRef = useRef<number | null>(null);

    const fetchAll = useCallback(async (isInitial: boolean) => {
        if (!enabled) return;
        if (isInitial) {
            setInitialLoading(true);
        } else {
            setRefreshing(true);
        }

        const [statsResult, redemptionsResult, activityResult] = await Promise.allSettled([
            analyticsApi.getHomeStats(),
            rewardsApi.listRedemptions(),
            analyticsApi.getRecentActivity(
                activityLimitRef.current,
                activityKindRef.current || undefined,
            ),
        ]);

        const failures: string[] = [];
        let anySucceeded = false;

        if (statsResult.status === 'fulfilled') {
            setHomeStats(statsResult.value);
            anySucceeded = true;
        } else {
            failures.push('community stats');
        }

        if (redemptionsResult.status === 'fulfilled') {
            setRedemptions(redemptionsResult.value);
            anySucceeded = true;
        } else {
            failures.push('redemption queue');
        }

        if (activityResult.status === 'fulfilled') {
            setActivity(activityResult.value);
            anySucceeded = true;
        } else {
            failures.push('recent activity');
        }

        if (anySucceeded) {
            const stamp = Date.now();
            lastUpdatedRef.current = stamp;
            setLastUpdated(stamp);
            setNowTick(stamp);
        }

        if (failures.length > 0) {
            setError(
                hasLoadedRef.current
                    ? `Could not refresh ${failures.join(', ')}. Showing last known data.`
                    : `Failed to load ${failures.join(', ')}. Try refreshing.`,
            );
        } else {
            setError(null);
        }

        hasLoadedRef.current = true;
        setInitialLoading(false);
        setRefreshing(false);
    }, [enabled]);

    const fetchActivityOnly = useCallback(async (kind: ActivityFilterKind, limit: number) => {
        if (!enabled) return;
        setActivityLoading(true);
        try {
            const rows = await analyticsApi.getRecentActivity(limit, kind || undefined);
            setActivity(rows);
            setError((prev) => (prev && prev.includes('recent activity') ? null : prev));
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to load recent activity.';
            setError(msg);
        } finally {
            setActivityLoading(false);
        }
    }, [enabled]);

    const setActivityKind = useCallback((kind: ActivityFilterKind) => {
        activityKindRef.current = kind;
        activityLimitRef.current = 8;
        setActivityKindState(kind);
        setActivityLimit(8);
        void fetchActivityOnly(kind, 8);
    }, [fetchActivityOnly]);

    const loadMoreActivity = useCallback(() => {
        activityLimitRef.current = 20;
        setActivityLimit(20);
        void fetchActivityOnly(activityKindRef.current, 20);
    }, [fetchActivityOnly]);

    const refresh = useCallback(async () => {
        await fetchAll(false);
    }, [fetchAll]);

    const applyRedemptionStatus = useCallback(
        async (requestId: number, status: 'approved' | 'completed') => {
            await rewardsApi.updateRedemption(requestId, { status });
            const nowIso = new Date().toISOString();
            setRedemptions((prev) =>
                prev.map((item) =>
                    item.id === requestId
                        ? {
                              ...item,
                              status,
                              completed_at: status === 'completed' ? nowIso : item.completed_at,
                              reviewed_at: nowIso,
                          }
                        : item,
                ),
            );
            // Silently resync counts & timestamps in the background.
            void fetchAll(false);
        },
        [fetchAll],
    );

    useEffect(() => {
        if (!enabled) return;
        void fetchAll(!hasLoadedRef.current);
    }, [enabled, fetchAll]);

    useEffect(() => {
        if (!enabled) return;

        const refreshTimer = window.setInterval(() => {
            if (!document.hidden) {
                void fetchAll(false);
            }
        }, AUTO_REFRESH_MS);

        const clockTimer = window.setInterval(() => {
            setNowTick(Date.now());
        }, CLOCK_TICK_MS);

        const handleVisibility = () => {
            if (!document.hidden) {
                setNowTick(Date.now());
                const last = lastUpdatedRef.current;
                if (last === null || Date.now() - last >= AUTO_REFRESH_MS) {
                    void fetchAll(false);
                }
            }
        };

        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            window.clearInterval(refreshTimer);
            window.clearInterval(clockTimer);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [enabled, fetchAll]);

    return {
        homeStats,
        redemptions,
        activity,
        initialLoading,
        refreshing,
        activityLoading,
        error,
        lastUpdated,
        nowTick,
        activityKind,
        activityLimit,
        setActivityKind,
        loadMoreActivity,
        refresh,
        applyRedemptionStatus,
    };
}
