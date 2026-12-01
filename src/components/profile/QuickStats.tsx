'use client';

import Link from 'next/link';
import { LoginStreakStatus, PlayerGameStats, XpStatus } from '@/types';
import { formatWinRate } from './profileUtils';
import styles from './QuickStats.module.css';

interface QuickStatsProps {
    pointsBalance: number;
    xpStatus: XpStatus | null;
    gameStats: PlayerGameStats | null;
    streak: LoginStreakStatus | null;
}

export function QuickStats({
    pointsBalance,
    xpStatus,
    gameStats,
    streak,
}: QuickStatsProps) {
    const winRateText = gameStats
        ? formatWinRate(gameStats.total_wins, gameStats.rounds_played)
        : '—';
    const winRateSub = gameStats
        ? `${gameStats.total_wins.toLocaleString()} of ${gameStats.rounds_played.toLocaleString()} rounds`
        : 'View games ›';

    const streakValue = streak
        ? `${streak.current_streak} ${streak.current_streak === 1 ? 'day' : 'days'}`
        : '—';
    const streakReady = Boolean(streak?.reward_available);
    const streakSub = streak
        ? streakReady
            ? 'Reward ready ›'
            : `Day ${Math.min(streak.current_streak, streak.target_days)} of ${streak.target_days} ›`
        : 'Daily streak ›';

    return (
        <section className={styles.grid} aria-label="Quick stats">
            <Link href="/rewards" className={styles.tile}>
                <span className={styles.label}>RP</span>
                <strong className={styles.value}>{pointsBalance.toLocaleString()}</strong>
                <span className={styles.sub}>Reward points ›</span>
            </Link>

            <Link href="/leaderboards" className={styles.tile}>
                <span className={styles.label}>Global Rank</span>
                <strong className={`${styles.value} ${styles.valueGold}`}>
                    {xpStatus ? `#${xpStatus.global_rank.toLocaleString()}` : '—'}
                </strong>
                <span className={styles.sub}>View leaderboard ›</span>
            </Link>

            <Link href="/games" className={styles.tile}>
                <span className={styles.label}>Win Rate</span>
                <strong className={styles.value}>{winRateText}</strong>
                <span className={styles.sub}>{winRateSub}</span>
            </Link>

            <Link href="/rewards" className={styles.tile}>
                <span className={styles.label}>Login Streak</span>
                <strong className={styles.value}>{streakValue}</strong>
                <span className={`${styles.sub} ${streakReady ? styles.subGold : ''}`}>
                    {streakSub}
                </span>
            </Link>
        </section>
    );
}
