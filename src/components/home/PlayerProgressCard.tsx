'use client';

import { useId } from 'react';
import { useXpStatus } from '@/hooks/useXpStatus';
import { RankBadge } from './RankBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import styles from './PlayerProgressCard.module.css';

const RING_CIRCUMFERENCE = 326.7;

export function PlayerProgressCard() {
    const { data, loading, error, refetch } = useXpStatus();
    const gradId = useId().replace(/:/g, '');

    if (loading && !data) {
        return (
            <section className={styles.card} aria-label="Player rank">
                <h2 className={styles.srOnly}>Your rank</h2>
                <Skeleton width={132} height={132} borderRadius="50%" />
                <Skeleton width="65%" height="0.9rem" />
            </section>
        );
    }

    if (error && !data) {
        return (
            <section className={styles.card} aria-label="Player rank">
                <h2 className={styles.srOnly}>Your rank</h2>
                <p className={styles.errorText}>Unable to load your rank.</p>
                <button type="button" className={styles.retryBtn} onClick={refetch}>
                    Retry
                </button>
            </section>
        );
    }

    if (!data) return null;

    const percent = Math.max(0, Math.min(100, data.rank_progress_percent));
    const dashLength = (percent * 3.267).toFixed(2);

    return (
        <section className={styles.card} aria-label="Player rank">
            <h2 className={styles.srOnly}>Your rank</h2>

            <div
                className={styles.ringWrap}
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progress toward ${data.next_rank ? capitalize(data.next_rank) : 'max rank'}`}
            >
                <svg className={styles.ringSvg} viewBox="0 0 120 120" aria-hidden="true">
                    <defs>
                        <linearGradient id={`rankGrad-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#8b3dff" />
                            <stop offset="100%" stopColor="#f5c542" />
                        </linearGradient>
                    </defs>
                    <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke="var(--surface-track)"
                        strokeWidth="10"
                    />
                    <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke={`url(#rankGrad-${gradId})`}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={`${dashLength} ${RING_CIRCUMFERENCE}`}
                    />
                </svg>

                <div className={styles.ringCenter}>
                    <RankBadge rank={data.rank} size="sm" badgeUrl={data.rank_badge_url} />
                    <p className={styles.rankLabel}>{data.rank_label}</p>
                    <p className={styles.xpLine}>
                        {data.total_xp.toLocaleString()}
                        {data.next_rank_xp != null
                            ? ` / ${data.next_rank_xp.toLocaleString()} XP`
                            : ' XP'}
                    </p>
                </div>
            </div>

            <p className={styles.footerText}>
                {data.next_rank ? (
                    <>
                        <span className={styles.goldNumber}>
                            {data.xp_to_next_rank.toLocaleString()} XP
                        </span>{' '}
                        to reach {capitalize(data.next_rank)}
                    </>
                ) : (
                    <span className={styles.goldNumber}>Top rank reached</span>
                )}
            </p>
        </section>
    );
}

function capitalize(slug: string): string {
    return slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
