'use client';

import { useId } from 'react';
import Link from 'next/link';
import { DailyProgressItem } from '@/types';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { CheckIcon, TargetIcon, TrophyIcon } from './HomeIcons';
import styles from './MissionCard.module.css';

const RING_CIRCUMFERENCE = 314.16;

interface MissionCardProps {
    items: DailyProgressItem[] | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

export function MissionCard({ items, loading, error, onRetry }: MissionCardProps) {
    const gradId = useId().replace(/:/g, '');

    if (loading && !items) {
        return (
            <section className={styles.card} aria-label="Today's mission">
                <div className={styles.loadingRow}>
                    <Skeleton width={92} height={92} borderRadius="50%" />
                    <div className={styles.loadingBody}>
                        <Skeleton width="60%" height="0.85rem" />
                        <SkeletonText lines={2} />
                    </div>
                </div>
            </section>
        );
    }

    if (error && !items) {
        return (
            <section className={styles.card} aria-label="Today's mission">
                <h2 className={styles.eyebrow}>Today&apos;s mission</h2>
                <p className={styles.errorText}>Unable to load challenges.</p>
                <button type="button" className={styles.retryBtn} onClick={onRetry}>
                    Retry
                </button>
            </section>
        );
    }

    if (!items || items.length === 0) {
        return (
            <section className={styles.card} aria-label="Today's mission">
                <div className={styles.emptyWrap}>
                    <span className={styles.emptyIcon} aria-hidden="true">
                        <TargetIcon size={20} />
                    </span>
                    <div>
                        <h2 className={styles.eyebrow}>Today&apos;s mission</h2>
                        <p className={styles.emptyText}>No missions configured right now.</p>
                    </div>
                </div>
            </section>
        );
    }

    const doneCount = items.filter((item) => item.completed).length;
    const totalCount = items.length;
    const allComplete = doneCount === totalCount;
    const featured = items.find((item) => !item.completed) || items[0];
    const remaining = items.filter((item) => item.slug !== featured.slug);
    const visibleRemaining = remaining.slice(0, 3);
    const hasMore = remaining.length > 3;

    const percent =
        featured.target_count > 0
            ? Math.min(100, Math.round((featured.current_count / featured.target_count) * 100))
            : featured.completed
              ? 100
              : 0;
    const dashLength = ((percent / 100) * RING_CIRCUMFERENCE).toFixed(2);

    return (
        <section className={styles.card} aria-label="Today's mission">
            {allComplete ? (
                <div className={styles.congratsBlock}>
                    <span className={styles.congratsIcon} aria-hidden="true">
                        <TrophyIcon size={24} />
                    </span>
                    <div className={styles.congratsBody}>
                        <h2 className={styles.eyebrow}>
                            Today&apos;s mission &middot; {doneCount} of {totalCount} done
                        </h2>
                        <p className={styles.featuredTitle}>All missions complete!</p>
                        <p className={styles.congratsSub}>
                            You cleared every challenge for today. Check back tomorrow for fresh XP.
                        </p>
                    </div>
                </div>
            ) : (
                <div className={styles.featuredRow}>
                    <div
                        className={styles.ringWrap}
                        role="progressbar"
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${featured.label}: ${featured.current_count} of ${featured.target_count}`}
                    >
                        <svg className={styles.ringSvg} viewBox="0 0 120 120" aria-hidden="true">
                            <defs>
                                <linearGradient id={`missionGrad-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#8b3dff" />
                                    <stop offset="100%" stopColor="#f5c542" />
                                </linearGradient>
                            </defs>
                            <circle
                                cx="60"
                                cy="60"
                                r="50"
                                fill="none"
                                stroke="var(--surface-track)"
                                strokeWidth="12"
                            />
                            <circle
                                cx="60"
                                cy="60"
                                r="50"
                                fill="none"
                                stroke={`url(#missionGrad-${gradId})`}
                                strokeWidth="12"
                                strokeLinecap="round"
                                strokeDasharray={`${dashLength} ${RING_CIRCUMFERENCE}`}
                            />
                        </svg>
                        <span className={styles.ringCount}>
                            {featured.current_count}/{featured.target_count}
                        </span>
                    </div>

                    <div className={styles.featuredBody}>
                        <h2 className={styles.eyebrow}>
                            Today&apos;s mission &middot; {doneCount} of {totalCount} done
                        </h2>
                        <p className={styles.featuredTitle}>{featured.label}</p>
                        <div className={styles.featuredMeta}>
                            <span className={styles.xpGold}>+{featured.xp_value} XP</span>
                            {featured.action_url && (
                                <Link href={featured.action_url} className={styles.startBtn}>
                                    Start
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {visibleRemaining.length > 0 && (
                <div className={styles.remainingSection}>
                    <ul className={styles.remainingList}>
                        {visibleRemaining.map((item) => (
                            <li key={item.slug} className={styles.remainingRow}>
                                <span className={styles.rowIcon} aria-hidden="true">
                                    {item.icon ? (
                                        <span className={styles.apiEmoji}>{item.icon}</span>
                                    ) : (
                                        <TargetIcon size={14} />
                                    )}
                                </span>
                                <span className={styles.rowLabel}>{item.label}</span>
                                {item.completed ? (
                                    <span className={styles.completedPill}>
                                        <CheckIcon size={12} />
                                        <span>Completed</span>
                                    </span>
                                ) : (
                                    <span className={styles.rowProgress}>
                                        {item.current_count}/{item.target_count}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>

                    {hasMore && (
                        <Link href="/challenges" className={styles.viewAllLink}>
                            View all
                        </Link>
                    )}
                </div>
            )}
        </section>
    );
}
