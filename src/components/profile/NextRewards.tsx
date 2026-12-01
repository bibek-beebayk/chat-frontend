'use client';

import Link from 'next/link';
import { Skeleton } from '@/components/ui/Skeleton';
import { LoginStreakStatus, XpStatus } from '@/types';
import { capitalizeRankSlug } from './profileUtils';
import { SectionErrorCard } from './SectionErrorCard';
import styles from './NextRewards.module.css';

interface NextRewardsProps {
    xpStatus: XpStatus | null;
    xpLoading: boolean;
    streak: LoginStreakStatus | null;
    streakLoading: boolean;
    streakError: string | null;
    onRetryStreak: () => void;
}

function CheckIcon() {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}

export function NextRewards({
    xpStatus,
    xpLoading,
    streak,
    streakLoading,
    streakError,
    onRetryStreak,
}: NextRewardsProps) {
    const hasRankRow = Boolean(xpStatus?.next_rank);
    const nextRankName = xpStatus?.next_rank ? capitalizeRankSlug(xpStatus.next_rank) : null;
    const rankPct = xpStatus
        ? Math.min(100, Math.max(0, Math.round(xpStatus.rank_progress_percent)))
        : 0;

    if (streakLoading && !streak && xpLoading && !xpStatus) {
        return (
            <section className={styles.card} aria-label="Loading next rewards">
                <Skeleton width="130px" height="1.25rem" />
                <Skeleton height="68px" borderRadius="14px" />
                <Skeleton height="68px" borderRadius="14px" />
            </section>
        );
    }

    if (!hasRankRow && streakError && !streak) {
        return (
            <section className={styles.card} aria-labelledby="next-rewards-heading">
                <h2 id="next-rewards-heading" className={styles.title}>
                    Next rewards
                </h2>
                <SectionErrorCard thing="login streak" onRetry={onRetryStreak} compact />
            </section>
        );
    }

    if (!hasRankRow && !streak && !streakLoading) {
        return null;
    }

    const streakRewardLabel = streak ? `$${Number(streak.reward_amount).toFixed(2)} credit` : '';
    const streakDoneDays = streak ? Math.min(streak.current_streak, streak.target_days) : 0;

    return (
        <section className={styles.card} aria-labelledby="next-rewards-heading">
            <h2 id="next-rewards-heading" className={styles.title}>
                Next rewards
            </h2>

            <div className={styles.list}>
                {hasRankRow && xpStatus && nextRankName && (
                    <Link href="/levels" className={styles.row}>
                        <span className={styles.iconSquare} aria-hidden="true">
                            🏆
                        </span>

                        <div className={styles.rowBody}>
                            <div className={styles.rowHeader}>
                                <span className={styles.rowTitle}>{nextRankName} Rank</span>
                                <span className={styles.subDesktop}>
                                    {xpStatus.total_xp.toLocaleString()} /{' '}
                                    {xpStatus.next_rank_xp?.toLocaleString()} XP
                                </span>
                            </div>

                            <div
                                className={styles.rankTrack}
                                role="progressbar"
                                aria-label={`Progress to ${nextRankName} Rank`}
                                aria-valuenow={rankPct}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div
                                    className={styles.rankFill}
                                    style={{ width: `${rankPct}%` }}
                                />
                            </div>

                            <span className={styles.subMobile}>
                                {xpStatus.total_xp.toLocaleString()} /{' '}
                                {xpStatus.next_rank_xp?.toLocaleString()} XP
                            </span>
                        </div>

                        <span className={styles.rowCtaDesktop}>Levels ›</span>
                        <span className={styles.rowCtaMobile} aria-hidden="true">
                            ›
                        </span>
                    </Link>
                )}

                {streakLoading && !streak ? (
                    <Skeleton height="68px" borderRadius="14px" />
                ) : streakError && !streak ? (
                    <SectionErrorCard thing="login streak" onRetry={onRetryStreak} compact />
                ) : streak ? (
                    <Link href="/rewards" className={styles.row}>
                        <span
                            className={`${styles.iconSquare} ${
                                streak.reward_available ? styles.iconSquareReady : ''
                            }`}
                            aria-hidden="true"
                        >
                            {streak.reward_available ? <CheckIcon /> : '🔥'}
                        </span>

                        <div className={styles.rowBody}>
                            <div className={styles.rowHeader}>
                                <span className={styles.rowTitle}>
                                    Daily Streak · {streakRewardLabel}
                                </span>
                                <span className={styles.subDesktop}>
                                    Day {streakDoneDays} of {streak.target_days}
                                </span>
                            </div>

                            <div
                                className={styles.segmentBar}
                                role="progressbar"
                                aria-label="Daily login streak progress"
                                aria-valuenow={streakDoneDays}
                                aria-valuemin={0}
                                aria-valuemax={streak.target_days}
                            >
                                {Array.from({ length: streak.target_days }).map((_, idx) => (
                                    <span
                                        key={idx}
                                        className={`${styles.segment} ${
                                            idx < streakDoneDays ? styles.segmentDone : ''
                                        }`}
                                    />
                                ))}
                            </div>

                            <span className={styles.subMobile}>
                                Day {streakDoneDays} of {streak.target_days}
                            </span>
                        </div>

                        {streak.reward_available ? (
                            <span className={styles.claimPill}>Claim</span>
                        ) : (
                            <>
                                <span className={styles.rowCtaDesktop}>Rewards ›</span>
                                <span className={styles.rowCtaMobile} aria-hidden="true">
                                    ›
                                </span>
                            </>
                        )}
                    </Link>
                ) : null}
            </div>
        </section>
    );
}
