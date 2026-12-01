'use client';

import React, { useMemo, useState } from 'react';
import { StreakRedemptionRequest } from '@/types';
import { resolveProfileImageUrl } from '@/lib/social';
import {
    formatCurrency,
    formatRelativeAge,
    formatWaitDuration,
    getInitials,
    getSourceLabel,
    isOlderThanHours,
} from './formatters';
import styles from './StaffDashboard.module.css';

type QueueTab = 'pending' | 'approved' | 'completed_today';

export interface RedemptionQueueProps {
    redemptions: StreakRedemptionRequest[];
    loading: boolean;
    nowTick: number;
    onNavigate: (path: string) => void;
    onSelectAction: (request: StreakRedemptionRequest, action: 'approved' | 'completed') => void;
}

export function RedemptionQueue({
    redemptions,
    loading,
    nowTick,
    onNavigate,
    onSelectAction,
}: RedemptionQueueProps) {
    const [activeTab, setActiveTab] = useState<QueueTab>('pending');

    const { pending, approved, completedToday, activeTotalValue } = useMemo(() => {
        const todayStr = new Date(nowTick).toDateString();
        const pendingList: StreakRedemptionRequest[] = [];
        const approvedList: StreakRedemptionRequest[] = [];
        const completedList: StreakRedemptionRequest[] = [];
        let activeSum = 0;

        for (const item of redemptions) {
            if (item.status === 'pending') {
                pendingList.push(item);
                activeSum += Number(item.amount || 0);
            } else if (item.status === 'approved') {
                approvedList.push(item);
                activeSum += Number(item.amount || 0);
            } else if (
                item.status === 'completed' &&
                item.completed_at &&
                new Date(item.completed_at).toDateString() === todayStr
            ) {
                completedList.push(item);
            }
        }

        // Oldest first for actionable queues so long-waiting players surface at the top.
        pendingList.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        approvedList.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        completedList.sort(
            (a, b) => Date.parse(b.completed_at || b.updated_at) - Date.parse(a.completed_at || a.updated_at),
        );

        return {
            pending: pendingList,
            approved: approvedList,
            completedToday: completedList,
            activeTotalValue: activeSum,
        };
    }, [redemptions, nowTick]);

    const visibleItems = useMemo(() => {
        if (activeTab === 'pending') return pending.slice(0, 5);
        if (activeTab === 'approved') return approved.slice(0, 5);
        return completedToday.slice(0, 5);
    }, [activeTab, pending, approved, completedToday]);

    const tabs: Array<{ id: QueueTab; label: string; count: number }> = [
        { id: 'pending', label: 'Pending', count: pending.length },
        { id: 'approved', label: 'Approved', count: approved.length },
        { id: 'completed_today', label: 'Completed today', count: completedToday.length },
    ];

    return (
        <article className={styles.panel} aria-label="Redemption queue">
            <header className={styles.panelHeader}>
                <div>
                    <h2>Redemption Queue</h2>
                    <p>{formatCurrency(activeTotalValue)} currently awaiting payout</p>
                </div>
                <button
                    type="button"
                    className={styles.panelLinkBtn}
                    onClick={() => onNavigate('/rewards/redemptions')}
                >
                    View all
                </button>
            </header>

            <div className={styles.segmentedTabs} role="tablist" aria-label="Redemption status filter">
                {tabs.map((tab) => {
                    const isSelected = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            className={`${styles.segmentedTab} ${isSelected ? styles.segmentedTabActive : ''}`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            <span>{tab.label}</span>
                            <span className={styles.tabCount}>{tab.count}</span>
                        </button>
                    );
                })}
            </div>

            {loading ? (
                <div className={styles.queueList}>
                    {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className={`${styles.queueRow} ${styles.skeletonRow}`} aria-hidden="true">
                            <span className={styles.skeletonAvatar} />
                            <div className={styles.skeletonCol}>
                                <span className={styles.skeletonLineMd} />
                                <span className={styles.skeletonLineSm} />
                            </div>
                        </div>
                    ))}
                </div>
            ) : visibleItems.length === 0 ? (
                <div className={styles.emptyState}>
                    {activeTab === 'pending'
                        ? 'No pending redemption requests right now.'
                        : activeTab === 'approved'
                          ? 'No approved requests waiting completion.'
                          : 'No redemptions completed today yet.'}
                </div>
            ) : (
                <ul className={styles.queueList}>
                    {visibleItems.map((item) => {
                        const avatarUrl = resolveProfileImageUrl(item.user);
                        const username = item.user?.username || 'Player';
                        const isOverdue =
                            (activeTab === 'pending' || activeTab === 'approved') &&
                            isOlderThanHours(item.created_at, 24, nowTick);
                        const waitLabel =
                            activeTab === 'completed_today'
                                ? `Paid ${formatRelativeAge(item.completed_at || item.updated_at, nowTick)}`
                                : `Waiting ${formatWaitDuration(item.created_at, nowTick)}`;

                        return (
                            <li key={item.id} className={styles.queueRow}>
                                <div className={styles.queueRowMain}>
                                    <span className={styles.rowAvatar}>
                                        {avatarUrl ? (
                                            <img src={avatarUrl} alt={`${username} avatar`} />
                                        ) : (
                                            getInitials(username)
                                        )}
                                    </span>
                                    <div className={styles.queueMeta}>
                                        <div className={styles.queueTopLine}>
                                            <strong className={styles.queueUsername}>{username}</strong>
                                            <span className={styles.sourceBadge}>
                                                {getSourceLabel(item.source, item.source_label)}
                                            </span>
                                        </div>
                                        <div className={styles.queueSubLine}>
                                            <span className={styles.queueAmount}>
                                                {formatCurrency(item.amount)}
                                            </span>
                                            <span className={styles.dotSep} aria-hidden="true">
                                                ·
                                            </span>
                                            <span className={isOverdue ? styles.overdueWait : styles.normalWait}>
                                                {waitLabel}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className={styles.queueActions}>
                                    <button
                                        type="button"
                                        className={styles.reviewBtn}
                                        onClick={() => onNavigate('/rewards/redemptions')}
                                    >
                                        Review
                                    </button>
                                    {activeTab === 'pending' && (
                                        <button
                                            type="button"
                                            className={styles.approveBtn}
                                            onClick={() => onSelectAction(item, 'approved')}
                                        >
                                            Approve
                                        </button>
                                    )}
                                    {activeTab === 'approved' && (
                                        <button
                                            type="button"
                                            className={styles.completeBtn}
                                            onClick={() => onSelectAction(item, 'completed')}
                                        >
                                            Complete
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </article>
    );
}
