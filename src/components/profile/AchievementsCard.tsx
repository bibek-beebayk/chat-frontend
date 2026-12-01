'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { Achievement } from '@/types';
import { formatEarnedDate } from './profileUtils';
import { SectionErrorCard } from './SectionErrorCard';
import styles from './AchievementsCard.module.css';

interface AchievementsCardProps {
    achievements: Achievement[] | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

function LockChipIcon() {
    return (
        <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
    );
}

export function AchievementsCard({
    achievements,
    loading,
    error,
    onRetry,
}: AchievementsCardProps) {
    const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

    useEffect(() => {
        if (!achievements || achievements.length === 0) return;
        setSelectedSlug((prev) => {
            if (prev && achievements.some((a) => a.slug === prev)) return prev;
            const firstUnlocked = achievements.find((a) => a.unlocked);
            return firstUnlocked ? firstUnlocked.slug : achievements[0].slug;
        });
    }, [achievements]);

    if (loading && !achievements) {
        return (
            <section className={styles.card} aria-label="Loading achievements">
                <div className={styles.header}>
                    <Skeleton width="130px" height="1.25rem" />
                    <Skeleton width="100px" height="0.95rem" />
                </div>
                <div className={styles.skeletonBadges}>
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} width="64px" height="64px" borderRadius="9999px" />
                    ))}
                </div>
                <Skeleton height="64px" borderRadius="14px" />
            </section>
        );
    }

    if (error && !achievements) {
        return (
            <section className={styles.card} aria-labelledby="achievements-heading">
                <h2 id="achievements-heading" className={styles.title}>
                    Achievements
                </h2>
                <SectionErrorCard thing="achievements" onRetry={onRetry} compact />
            </section>
        );
    }

    if (!achievements || achievements.length === 0) {
        return null;
    }

    const unlockedCount = achievements.filter((a) => a.unlocked).length;
    const selected =
        achievements.find((a) => a.slug === selectedSlug) ??
        achievements.find((a) => a.unlocked) ??
        achievements[0];
    const earnedFormatted = selected.unlocked ? formatEarnedDate(selected.earned_at) : '';

    return (
        <section className={styles.card} aria-labelledby="achievements-heading">
            <div className={styles.header}>
                <h2 id="achievements-heading" className={styles.title}>
                    Achievements
                </h2>
                <span className={styles.countText}>
                    <strong className={styles.countGold}>{unlockedCount}</strong> of{' '}
                    {achievements.length} unlocked
                </span>
            </div>

            <div className={styles.badgeRow} role="group" aria-label="Achievement badges">
                {achievements.map((achievement) => {
                    const isSelected = achievement.slug === selected.slug;
                    return (
                        <button
                            key={achievement.slug}
                            type="button"
                            className={`${styles.badgeItem} ${
                                isSelected ? styles.badgeItemSelected : ''
                            }`}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedSlug(achievement.slug)}
                        >
                            <span
                                className={`${styles.badgeCircle} ${
                                    achievement.unlocked
                                        ? styles.badgeUnlocked
                                        : styles.badgeLocked
                                }`}
                            >
                                <span
                                    className={`${styles.badgeIcon} ${
                                        !achievement.unlocked ? styles.badgeIconLocked : ''
                                    }`}
                                    aria-hidden="true"
                                >
                                    {achievement.icon || '⭐'}
                                </span>
                                {!achievement.unlocked && (
                                    <span className={styles.lockChip} aria-hidden="true">
                                        <LockChipIcon />
                                    </span>
                                )}
                            </span>
                            <span className={styles.badgeLabel}>{achievement.label}</span>
                        </button>
                    );
                })}
            </div>

            <div className={styles.detailPanel} role="status">
                <span
                    className={`${styles.detailIcon} ${
                        selected.unlocked ? styles.detailIconUnlocked : styles.detailIconLocked
                    }`}
                    aria-hidden="true"
                >
                    {selected.icon || '⭐'}
                </span>
                <div className={styles.detailBody}>
                    <div className={styles.detailTopRow}>
                        <strong className={styles.detailLabel}>{selected.label}</strong>
                        {selected.unlocked ? (
                            <span className={styles.earnedTag}>
                                {earnedFormatted ? `Earned ${earnedFormatted}` : 'Unlocked'}
                            </span>
                        ) : (
                            <span className={styles.lockedTag}>Locked</span>
                        )}
                    </div>
                    {selected.description && (
                        <p className={styles.detailDesc}>{selected.description}</p>
                    )}
                </div>
            </div>
        </section>
    );
}
