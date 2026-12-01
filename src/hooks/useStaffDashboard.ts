'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { analyticsApi } from '@/lib/analytics';
import { staffRequestsApi } from '@/lib/staffRequests';
import { supportDeskApi } from '@/lib/supportDesk';
import {
    ActivityEvent,
    HomeStats,
    StaffRequestItem,
    StaffRequestsResponse,
} from '@/types';
import { formatUpdatedAgo } from '@/components/staff/formatters';

export type ActivityFilterKind = '' | 'reward' | 'post' | 'support' | 'account';

const AUTO_REFRESH_MS = 60_000;
const CLOCK_TICK_MS = 30_000;

export interface UseStaffDashboardResult {
    homeStats: HomeStats | null;
    requestsData: StaffRequestsResponse | null;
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
    actOnRequest: (
        item: StaffRequestItem,
        status: 'approved' | 'completed',
    ) => Promise<void>;
}

export function useStaffDashboard(enabled: boolean): UseStaffDashboardResult {
    const [homeStats, setHomeStats] = useState<HomeStats | null>(null);
    const [requestsData, setRequestsData] = useState<StaffRequestsResponse | null>(null);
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

        const [statsResult, requestsResult, activityResult, supportSummaryResult] = await Promise.allSettled([
            analyticsApi.getHomeStats(),
            staffRequestsApi.list({ status: 'needs_action', ordering: 'oldest', limit: 5 }),
            analyticsApi.getRecentActivity(
                activityLimitRef.current,
                activityKindRef.current || undefined,
            ),
            supportDeskApi.summary(),
        ]);

        let anySucceeded = false;
        let anyFailed = false;

        if (statsResult.status === 'fulfilled') {
            const mergedStats =
                supportSummaryResult.status === 'fulfilled'
                    ? {
                          ...statsResult.value,
                          unanswered_support_rooms: supportSummaryResult.value.waiting_total,
                          oldest_unanswered_support_at:
                              supportSummaryResult.value.oldest_waiting_at ??
                              statsResult.value.oldest_unanswered_support_at,
                      }
                    : statsResult.value;
            setHomeStats(mergedStats);
            anySucceeded = true;
        } else {
            anyFailed = true;
        }

        if (requestsResult.status === 'fulfilled') {
            setRequestsData(requestsResult.value);
            anySucceeded = true;
        } else {
            anyFailed = true;
        }

        if (activityResult.status === 'fulfilled') {
            setActivity(activityResult.value);
            anySucceeded = true;
        } else {
            anyFailed = true;
        }

        const nowStamp = Date.now();
        if (anySucceeded) {
            lastUpdatedRef.current = nowStamp;
            setLastUpdated(nowStamp);
            setNowTick(nowStamp);
        }

        if (anyFailed) {
            if (hasLoadedRef.current && lastUpdatedRef.current !== null) {
                const ageText = formatUpdatedAgo(lastUpdatedRef.current, nowStamp).replace(
                    /^Updated\s+/i,
                    '',
                );
                setError(
                    `Couldn't refresh the dashboard. Showing the numbers from ${ageText}. Nothing has been set to 0.`,
                );
            } else {
                setError("Couldn't load the dashboard. Try refreshing.");
            }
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

    const actOnRequest = useCallback(
        async (item: StaffRequestItem, status: 'approved' | 'completed') => {
            await staffRequestsApi.act(item, status);
            setRequestsData((prev) => {
                if (!prev) return prev;
                const nextResults =
                    status === 'completed'
                        ? prev.results.filter((row) => row.key !== item.key)
                        : prev.results.map((row) =>
                              row.key === item.key
                                  ? { ...row, status: 'approved' as const, status_label: 'Approved' }
                                  : row,
                          );
                return { ...prev, results: nextResults };
            });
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
        requestsData,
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
        actOnRequest,
    };
}
