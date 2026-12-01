'use client';

import React, { useMemo } from 'react';
import { ActivityEvent } from '@/types';
import { ActivityFilterKind } from '@/hooks/useStaffDashboard';
import { formatRelativeAge } from './formatters';
import styles from './StaffDashboard.module.css';

export interface ActivityFeedProps {
    activity: ActivityEvent[];
    loading: boolean;
    activityLoading: boolean;
    activeKind: ActivityFilterKind;
    activityLimit: number;
    nowTick: number;
    onKindChange: (kind: ActivityFilterKind) => void;
    onLoadMore: () => void;
    onNavigate: (path: string) => void;
}

type CollapsedRow =
    | {
          type: 'single';
          id: string;
          kind: string;
          text: string;
          createdAt: string;
          targetUrl: string;
      }
    | {
          type: 'account_group';
          id: string;
          kind: 'account';
          text: string;
          createdAt: string;
          targetUrl: string;
      };

const FILTER_TABS: Array<{ id: ActivityFilterKind; label: string }> = [
    { id: '', label: 'All' },
    { id: 'reward', label: 'Rewards' },
    { id: 'post', label: 'Posts' },
    { id: 'support', label: 'Support' },
    { id: 'account', label: 'Accounts' },
];

function formatActivityText(item: ActivityEvent): string {
    const actor = item.actor?.username || 'System';
    return `${actor} ${item.action} ${item.target_title || ''}`.trim();
}

function collapseConsecutiveAccountEvents(events: ActivityEvent[]): CollapsedRow[] {
    const rows: CollapsedRow[] = [];
    let idx = 0;

    while (idx < events.length) {
        const current = events[idx];
        if (current.kind === 'account') {
            const group: ActivityEvent[] = [current];
            while (idx + 1 < events.length && events[idx + 1].kind === 'account') {
                idx += 1;
                group.push(events[idx]);
            }

            if (group.length >= 2) {
                const firstActor = group[0].actor?.username || 'A member';
                const othersCount = group.length - 1;
                rows.push({
                    type: 'account_group',
                    id: `account-group-${group[0].id}-${group.length}`,
                    kind: 'account',
                    text: `${firstActor} and ${othersCount} ${othersCount === 1 ? 'other' : 'others'} ${group[0].action || 'joined the community'}`,
                    createdAt: group[0].created_at,
                    targetUrl: '/users',
                });
            } else {
                rows.push({
                    type: 'single',
                    id: String(current.id),
                    kind: current.kind,
                    text: formatActivityText(current),
                    createdAt: current.created_at,
                    targetUrl: current.target_url || '/users',
                });
            }
        } else {
            rows.push({
                type: 'single',
                id: String(current.id),
                kind: current.kind,
                text: formatActivityText(current),
                createdAt: current.created_at,
                targetUrl: current.target_url || '',
            });
        }
        idx += 1;
    }

    return rows;
}

export function ActivityFeed({
    activity,
    loading,
    activityLoading,
    activeKind,
    activityLimit,
    nowTick,
    onKindChange,
    onLoadMore,
    onNavigate,
}: ActivityFeedProps) {
    const collapsedRows = useMemo(() => collapseConsecutiveAccountEvents(activity), [activity]);
    const isExpanded = activityLimit >= 20;
    const displayedRows = isExpanded ? collapsedRows : collapsedRows.slice(0, 5);
    const canSeeMore = !isExpanded && (collapsedRows.length >= 5 || activity.length >= 5);

    return (
        <article className={styles.panel} aria-label="Recent activity">
            <header className={styles.panelHeader}>
                <div>
                    <h2>Recent Activity</h2>
                    <p>Latest community and operational events</p>
                </div>
            </header>

            <div className={styles.filterPills} role="tablist" aria-label="Activity category filter">
                {FILTER_TABS.map((tab) => {
                    const isSelected = activeKind === tab.id;
                    return (
                        <button
                            key={tab.id || 'all'}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            className={`${styles.filterPill} ${isSelected ? styles.filterPillActive : ''}`}
                            onClick={() => onKindChange(tab.id)}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {loading || activityLoading ? (
                <div className={styles.activityList}>
                    {Array.from({ length: 5 }).map((_, idx) => (
                        <div key={idx} className={`${styles.activityRow} ${styles.skeletonRow}`} aria-hidden="true">
                            <span className={styles.skeletonDot} />
                            <div className={styles.skeletonCol}>
                                <span className={styles.skeletonLineMd} />
                                <span className={styles.skeletonLineSm} />
                            </div>
                        </div>
                    ))}
                </div>
            ) : displayedRows.length === 0 ? (
                <div className={styles.emptyState}>No recent activity in this category.</div>
            ) : (
                <>
                    <ul className={styles.activityList}>
                        {displayedRows.map((row) => {
                            const dotClass = styles[`dot_${row.kind}`] || styles.dot_default;
                            return (
                                <li key={row.id}>
                                    <button
                                        type="button"
                                        className={styles.activityRow}
                                        disabled={!row.targetUrl}
                                        onClick={() => row.targetUrl && onNavigate(row.targetUrl)}
                                    >
                                        <span className={`${styles.kindDot} ${dotClass}`} aria-hidden="true" />
                                        <span className={styles.activityBody}>
                                            <strong className={styles.activityText}>{row.text}</strong>
                                            <small className={styles.activityTime}>
                                                {formatRelativeAge(row.createdAt, nowTick)}
                                            </small>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {canSeeMore && (
                        <button
                            type="button"
                            className={styles.seeMoreBtn}
                            onClick={onLoadMore}
                        >
                            See more activity
                        </button>
                    )}
                </>
            )}
        </article>
    );
}
