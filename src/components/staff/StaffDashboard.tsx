'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { StreakRedemptionRequest } from '@/types';
import { useStaffDashboard } from '@/hooks/useStaffDashboard';
import { ActionNeeded } from './ActionNeeded';
import { StaffMetrics } from './StaffMetrics';
import { RedemptionQueue } from './RedemptionQueue';
import { ActivityFeed } from './ActivityFeed';
import { QuickActions } from './QuickActions';
import { ApproveConfirmDialog } from './ApproveConfirmDialog';
import { formatUpdatedAgo } from './formatters';
import styles from './StaffDashboard.module.css';

export function StaffDashboard() {
    const router = useRouter();
    const {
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
    } = useStaffDashboard(true);

    const [dialogTarget, setDialogTarget] = useState<{
        request: StreakRedemptionRequest;
        action: 'approved' | 'completed';
    } | null>(null);

    const { pendingCount, approvedCount, oldestPendingLocal } = useMemo(() => {
        let pending = 0;
        let approved = 0;
        let oldestPending: string | null = null;
        let oldestMs = Number.POSITIVE_INFINITY;

        for (const item of redemptions) {
            if (item.status === 'pending') {
                pending += 1;
                const ms = Date.parse(item.created_at);
                if (!Number.isNaN(ms) && ms < oldestMs) {
                    oldestMs = ms;
                    oldestPending = item.created_at;
                }
            } else if (item.status === 'approved') {
                approved += 1;
            }
        }
        return {
            pendingCount: pending,
            approvedCount: approved,
            oldestPendingLocal: oldestPending,
        };
    }, [redemptions]);

    const handleNavigate = (path: string) => {
        router.push(path);
    };

    const oldestPendingAt =
        homeStats?.oldest_pending_redemption_at ?? oldestPendingLocal;

    return (
        <div className={styles.dashboard}>
            <header className={styles.header}>
                <div className={styles.headerTitleBlock}>
                    <span className={styles.eyebrow}>Staff Operations</span>
                    <h1>Staff Dashboard</h1>
                    <p className={styles.subtitle}>
                        Actionable queues first, community health second.
                    </p>
                </div>

                <div className={styles.headerControls}>
                    <span className={styles.updatedMeta} aria-live="polite">
                        {formatUpdatedAgo(lastUpdated, nowTick)}
                    </span>
                    <button
                        type="button"
                        className={styles.refreshBtn}
                        onClick={() => void refresh()}
                        disabled={refreshing || initialLoading}
                    >
                        <svg
                            className={refreshing ? styles.spinIcon : undefined}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                            <path d="M3 21v-5h5" />
                            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                            <path d="M16 8h5V3" />
                        </svg>
                        <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                </div>
            </header>

            {error && (
                <div className={styles.errorBanner} role="alert">
                    <span>{error}</span>
                    <button
                        type="button"
                        className={styles.errorRetryBtn}
                        onClick={() => void refresh()}
                        disabled={refreshing}
                    >
                        Retry
                    </button>
                </div>
            )}

            <ActionNeeded
                loading={initialLoading}
                pendingRedemptions={pendingCount}
                approvedRedemptions={approvedCount}
                pendingPointsRedemptions={homeStats?.pending_points_redemptions ?? 0}
                unansweredSupportRooms={homeStats?.unanswered_support_rooms ?? 0}
                oldestPendingRedemptionAt={oldestPendingAt}
                oldestUnansweredSupportAt={homeStats?.oldest_unanswered_support_at ?? null}
                nowTick={nowTick}
                onNavigate={handleNavigate}
            />

            <StaffMetrics homeStats={homeStats} loading={initialLoading} />

            <section className={styles.workspaceGrid} aria-label="Queues and recent activity">
                <RedemptionQueue
                    redemptions={redemptions}
                    loading={initialLoading}
                    nowTick={nowTick}
                    onNavigate={handleNavigate}
                    onSelectAction={(request, action) => setDialogTarget({ request, action })}
                />
                <ActivityFeed
                    activity={activity}
                    loading={initialLoading}
                    activityLoading={activityLoading}
                    activeKind={activityKind}
                    activityLimit={activityLimit}
                    nowTick={nowTick}
                    onKindChange={setActivityKind}
                    onLoadMore={loadMoreActivity}
                    onNavigate={handleNavigate}
                />
            </section>

            <QuickActions onNavigate={handleNavigate} />

            <ApproveConfirmDialog
                request={dialogTarget?.request ?? null}
                actionStatus={dialogTarget?.action ?? 'approved'}
                onClose={() => setDialogTarget(null)}
                onConfirm={applyRedemptionStatus}
            />
        </div>
    );
}
