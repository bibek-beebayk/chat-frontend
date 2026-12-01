'use client';

import React from 'react';
import { StaffRequestItem, StaffRequestsResponse } from '@/types';
import {
    AgeLabel,
    Avatar,
    EmptyState,
    Skeleton,
    SourceChip,
    formatRequestAmount,
} from './StaffUi';
import { formatCurrency } from './formatters';
import styles from './StaffDashboard.module.css';

export interface RedemptionQueueProps {
    requestsData: StaffRequestsResponse | null;
    loading: boolean;
    nowTick: number;
    onNavigate: (path: string) => void;
    onSelectAction: (item: StaffRequestItem, action: 'approved' | 'completed') => void;
}

export function RedemptionQueue({
    requestsData,
    loading,
    nowTick,
    onNavigate,
    onSelectAction,
}: RedemptionQueueProps) {
    const topThree = (requestsData?.results || []).slice(0, 3);
    const amountAwaiting = requestsData?.counts.amount_awaiting ?? '0.00';

    return (
        <article className={styles.panel} aria-label="Redemption queue">
            <header className={styles.panelHeader}>
                <div>
                    <h2>Redemption queue</h2>
                    <p>{formatCurrency(amountAwaiting)} awaiting payout across streak &amp; points</p>
                </div>
                <button
                    type="button"
                    className={styles.panelLinkBtn}
                    onClick={() => onNavigate('/requests')}
                >
                    View all
                </button>
            </header>

            {loading ? (
                <div className={styles.queueList}>
                    {Array.from({ length: 3 }).map((_, idx) => (
                        <div key={idx} className={styles.queueRow}>
                            <div className={styles.queueRowMain}>
                                <Skeleton width={36} height={36} radius="999px" />
                                <div className={styles.skeletonCol}>
                                    <Skeleton width="60%" height={14} />
                                    <Skeleton width="40%" height={12} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : topThree.length === 0 ? (
                <EmptyState
                    tone="success"
                    title="Queue is clear"
                    description="No pending or approved requests right now."
                />
            ) : (
                <ul className={styles.queueList}>
                    {topThree.map((item) => (
                        <li key={item.key} className={styles.queueRow}>
                            <div className={styles.queueRowMain}>
                                <Avatar user={item.user} size={36} />
                                <div className={styles.queueMeta}>
                                    <div className={styles.queueTopLine}>
                                        <strong className={styles.queueUsername}>
                                            {item.user.username}
                                        </strong>
                                        <SourceChip
                                            source={item.source}
                                            label={item.source_label}
                                        />
                                    </div>
                                    <div className={styles.queueSubLine}>
                                        <span className={styles.queueAmount}>
                                            {formatRequestAmount(item.amount, item.unit)}
                                        </span>
                                        <span className={styles.dotSep} aria-hidden="true">
                                            ·
                                        </span>
                                        <AgeLabel
                                            createdAt={item.created_at}
                                            nowMs={nowTick}
                                            prefix="Waiting"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className={styles.queueActions}>
                                <button
                                    type="button"
                                    className={styles.reviewBtn}
                                    onClick={() =>
                                        onNavigate(`/requests?key=${encodeURIComponent(item.key)}`)
                                    }
                                >
                                    Review
                                </button>
                                {item.status === 'pending' && (
                                    <button
                                        type="button"
                                        className={styles.approveBtn}
                                        onClick={() => onSelectAction(item, 'approved')}
                                    >
                                        Approve
                                    </button>
                                )}
                                {item.status === 'approved' && (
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
                    ))}
                </ul>
            )}
        </article>
    );
}
