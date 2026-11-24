'use client';

import Link from 'next/link';
import { usePointsBalance } from '@/hooks/usePointsBalance';
import { formatPoints } from '@/lib/points';
import { LoginStreakStatus } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { StarIcon } from './HomeIcons';
import styles from './RewardPointsCard.module.css';

interface RewardPointsCardProps {
    streak: LoginStreakStatus | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

export function RewardPointsCard({ streak, loading, error, onRetry }: RewardPointsCardProps) {
    const balance = usePointsBalance();

    let statusText = '';
    if (streak) {
        if (streak.active_redemption_request) {
            const label =
                streak.active_redemption_request.status_label ||
                streak.active_redemption_request.status;
            statusText = `Streak reward: ${label}`;
        } else if (streak.reward_available) {
            statusText = `Streak reward: $${Number(streak.receivable_bonus).toFixed(2)} ready`;
        } else {
            statusText = `Streak reward: day ${streak.current_streak} of ${streak.target_days}`;
        }
    }

    return (
        <section className={styles.card} aria-label="Reward Points">
            <div className={styles.header}>
                <span className={styles.starTile} aria-hidden="true">
                    <StarIcon size={18} />
                </span>
                <h2 className={styles.title}>Reward Points</h2>
            </div>

            <p className={styles.balance}>
                {formatPoints(balance)} <span className={styles.unit}>RP</span>
            </p>

            <div className={styles.footer}>
                <div className={styles.statusWrap}>
                    {loading && !streak ? (
                        <Skeleton width="75%" height="0.9rem" />
                    ) : error && !streak ? (
                        <div className={styles.errorRow}>
                            <span className={styles.errorText}>Streak status unavailable</span>
                            <button type="button" className={styles.retryInline} onClick={onRetry}>
                                Retry
                            </button>
                        </div>
                    ) : statusText ? (
                        <p className={styles.status}>{statusText}</p>
                    ) : null}
                </div>

                <Link href="/rewards" className={styles.redeemBtn}>
                    Redeem
                </Link>
            </div>
        </section>
    );
}
