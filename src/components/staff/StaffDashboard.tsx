'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { StaffRequestItem } from '@/types';
import { useStaffDashboard } from '@/hooks/useStaffDashboard';
import { ActionNeeded } from './ActionNeeded';
import { StaffMetrics } from './StaffMetrics';
import { RedemptionQueue } from './RedemptionQueue';
import { ActivityFeed } from './ActivityFeed';
import { QuickActions } from './QuickActions';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorBanner, formatRequestAmount } from './StaffUi';
import { formatUpdatedAgo } from './formatters';
import styles from './StaffDashboard.module.css';

export function StaffDashboard() {
    const router = useRouter();
    const {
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
    } = useStaffDashboard(true);

    const [dialogState, setDialogState] = useState<{
        item: StaffRequestItem;
        action: 'approved' | 'completed';
        busy: boolean;
        error: string | null;
    } | null>(null);

    const handleNavigate = (path: string) => {
        router.push(path);
    };

    const handleConfirm = async () => {
        if (!dialogState || dialogState.busy) return;
        setDialogState((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
            await actOnRequest(dialogState.item, dialogState.action);
            setDialogState(null);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to update request.';
            setDialogState((prev) => (prev ? { ...prev, busy: false, error: msg } : prev));
        }
    };

    const pendingCount = requestsData?.counts.pending ?? 0;
    const approvedCount = requestsData?.counts.approved ?? 0;
    const pendingPointsCount =
        homeStats?.pending_points_redemptions ??
        requestsData?.counts.by_source.points ??
        0;
    const oldestPendingAt =
        homeStats?.oldest_pending_redemption_at ??
        requestsData?.oldest_needs_action_at ??
        null;

    return (
        <div className={styles.dashboard}>
            <header className={styles.header}>
                <div className={styles.headerTitleBlock}>
                    <span className={styles.eyebrow}>STAFF HOME</span>
                    <h1>Dashboard</h1>
                    <p className={styles.subtitle}>
                        What needs you today, then how the community is doing.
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
                    <button
                        type="button"
                        className={styles.goldCtaBtn}
                        onClick={() => handleNavigate('/announcements')}
                    >
                        New announcement
                    </button>
                </div>
            </header>

            {error && (
                <ErrorBanner
                    message={error}
                    onRetry={() => void refresh()}
                    busy={refreshing}
                />
            )}

            <ActionNeeded
                loading={initialLoading}
                pendingRedemptions={pendingCount}
                approvedRedemptions={approvedCount}
                pendingPointsRedemptions={pendingPointsCount}
                unansweredSupportRooms={homeStats?.unanswered_support_rooms ?? 0}
                oldestPendingRedemptionAt={oldestPendingAt}
                oldestUnansweredSupportAt={homeStats?.oldest_unanswered_support_at ?? null}
                nowTick={nowTick}
                onNavigate={handleNavigate}
            />

            <StaffMetrics homeStats={homeStats} loading={initialLoading} />

            <section className={styles.workspaceGrid} aria-label="Queues and recent activity">
                <RedemptionQueue
                    requestsData={requestsData}
                    loading={initialLoading}
                    nowTick={nowTick}
                    onNavigate={handleNavigate}
                    onSelectAction={(item, action) =>
                        setDialogState({ item, action, busy: false, error: null })
                    }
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

            {dialogState && (
                <ConfirmDialog
                    open
                    title={
                        dialogState.action === 'approved'
                            ? 'Approve redemption?'
                            : 'Complete redemption?'
                    }
                    description={
                        dialogState.action === 'approved'
                            ? 'This moves the request to the approved queue so it can be credited and marked complete.'
                            : 'This marks the payout as delivered.'
                    }
                    confirmLabel={
                        dialogState.action === 'approved' ? 'Approve Request' : 'Complete Request'
                    }
                    confirmTone="gold"
                    busy={dialogState.busy}
                    error={dialogState.error}
                    onConfirm={() => void handleConfirm()}
                    onCancel={() => !dialogState.busy && setDialogState(null)}
                >
                    <dl className={styles.dialogSummary}>
                        <div>
                            <dt>Player</dt>
                            <dd>{dialogState.item.user.username}</dd>
                        </div>
                        <div>
                            <dt>Source</dt>
                            <dd>{dialogState.item.source_label}</dd>
                        </div>
                        <div>
                            <dt>Amount</dt>
                            <dd>
                                {formatRequestAmount(
                                    dialogState.item.amount,
                                    dialogState.item.unit,
                                )}
                            </dd>
                        </div>
                    </dl>
                </ConfirmDialog>
            )}
        </div>
    );
}
