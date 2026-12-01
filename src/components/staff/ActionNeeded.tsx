'use client';

import React from 'react';
import { formatCount, formatWaitDuration, isOlderThanHours } from './formatters';
import { Skeleton } from './StaffUi';
import styles from './StaffDashboard.module.css';

export interface ActionNeededProps {
    loading: boolean;
    pendingRedemptions: number;
    approvedRedemptions: number;
    pendingPointsRedemptions: number;
    unansweredSupportRooms: number;
    oldestPendingRedemptionAt: string | null;
    oldestUnansweredSupportAt: string | null;
    nowTick: number;
    onNavigate: (path: string) => void;
}

interface ActionCardItem {
    key: string;
    label: string;
    count: number;
    tone: 'gold' | 'blue' | 'purple' | 'pink';
    detail: string;
    cta: string;
    urgent: boolean;
    href: string;
}

export function ActionNeeded({
    loading,
    pendingRedemptions,
    approvedRedemptions,
    pendingPointsRedemptions,
    unansweredSupportRooms,
    oldestPendingRedemptionAt,
    oldestUnansweredSupportAt,
    nowTick,
    onNavigate,
}: ActionNeededProps) {
    const totalOpen =
        pendingRedemptions +
        approvedRedemptions +
        pendingPointsRedemptions +
        unansweredSupportRooms;

    const cards: ActionCardItem[] = [
        {
            key: 'pending-redemptions',
            label: 'Pending redemptions',
            count: pendingRedemptions,
            tone: 'gold',
            detail:
                pendingRedemptions > 0 && oldestPendingRedemptionAt
                    ? `Oldest ${formatWaitDuration(oldestPendingRedemptionAt, nowTick)}`
                    : pendingRedemptions > 0
                      ? 'Awaiting review'
                      : 'No pending requests',
            cta: 'Review queue',
            urgent: pendingRedemptions > 0 && isOlderThanHours(oldestPendingRedemptionAt, 24, nowTick),
            href: '/requests',
        },
        {
            key: 'approved-payouts',
            label: 'Approved ready to complete',
            count: approvedRedemptions,
            tone: 'blue',
            detail: approvedRedemptions > 0 ? 'Ready for credit payout' : 'Nothing awaiting payout',
            cta: 'Complete payouts',
            urgent: false,
            href: '/requests?status=approved',
        },
        {
            key: 'points-redemptions',
            label: 'Points redemptions',
            count: pendingPointsRedemptions,
            tone: 'purple',
            detail: pendingPointsRedemptions > 0 ? 'Pending RP conversions' : 'Points queue clear',
            cta: 'Open',
            urgent: false,
            href: '/requests?source=points',
        },
        {
            key: 'unanswered-support',
            label: 'Unanswered support chats',
            count: unansweredSupportRooms,
            tone: 'pink',
            detail:
                unansweredSupportRooms > 0 && oldestUnansweredSupportAt
                    ? `Oldest ${formatWaitDuration(oldestUnansweredSupportAt, nowTick)}`
                    : unansweredSupportRooms > 0
                      ? 'Open rooms need reply'
                      : 'All chats answered',
            cta: 'Reply now',
            urgent:
                unansweredSupportRooms > 0 &&
                isOlderThanHours(oldestUnansweredSupportAt, 12, nowTick),
            href: '/chat',
        },
    ];

    return (
        <section className={styles.sectionBlock} aria-label="Action needed">
            <div className={styles.sectionHeadingRow}>
                <div className={styles.sectionHeadingLeft}>
                    <h2>Action needed</h2>
                    {!loading && totalOpen > 0 && (
                        <span className={styles.openPill}>{formatCount(totalOpen)} open</span>
                    )}
                </div>
                <span className={styles.sectionHint}>Queues requiring staff attention</span>
            </div>

            {loading ? (
                <div className={styles.actionGrid}>
                    {Array.from({ length: 4 }).map((_, index) => (
                        <div key={index} className={`${styles.actionCard} ${styles.skeletonCard}`}>
                            <Skeleton width="55%" height={12} />
                            <Skeleton width="35%" height={26} />
                            <Skeleton width="75%" height={12} />
                        </div>
                    ))}
                </div>
            ) : totalOpen === 0 ? (
                <div className={styles.caughtUpBanner} role="status">
                    <span className={styles.caughtUpIcon} aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <path d="M20 6 9 17l-5-5" />
                        </svg>
                    </span>
                    <div>
                        <strong>All caught up</strong>
                        <p>No pending redemptions, approved payouts, or unanswered support chats.</p>
                    </div>
                </div>
            ) : (
                <div className={styles.actionGrid}>
                    {cards.map((card) => (
                        <button
                            key={card.key}
                            type="button"
                            className={`${styles.actionCard} ${styles[`tone_${card.tone}`]} ${
                                card.count === 0 ? styles.actionCardMuted : ''
                            }`}
                            onClick={() => onNavigate(card.href)}
                        >
                            <span className={styles.actionCardLabel}>{card.label}</span>
                            <strong className={styles.actionCardValue}>{formatCount(card.count)}</strong>
                            <div className={styles.actionCardFooter}>
                                <small className={card.urgent ? styles.urgentWaitText : styles.actionCardDetail}>
                                    {card.detail}
                                </small>
                                <span className={styles.actionCardCta}>{card.cta} →</span>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </section>
    );
}
