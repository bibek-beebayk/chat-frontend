'use client';

import Link from 'next/link';
import { DailyProgressItem } from '@/types';
import { challengePeriodLabel, describeChallengeTiming } from '@/lib/xp';
import styles from './ChallengeCard.module.css';

interface ChallengeCardProps {
    item: DailyProgressItem;
    now: Date;
}

export function ChallengeCard({ item, now }: ChallengeCardProps) {
    const percent =
        item.target_count > 0
            ? Math.min(100, Math.round((item.current_count / item.target_count) * 100))
            : 0;
    const timing = describeChallengeTiming(item.challenge_period, item.resets_at, now);

    return (
        <article className={styles.card}>
            <div className={styles.topRow}>
                <span className={styles.iconBox} aria-hidden="true">
                    {item.icon || '🎯'}
                </span>
                <div className={styles.badges}>
                    {item.challenge_period === 'event' && (
                        <span className={styles.eventBadge}>
                            {challengePeriodLabel('event')}
                        </span>
                    )}
                    <span className={styles.xpPill}>+{item.xp_value} XP</span>
                </div>
            </div>

            <div className={styles.textBlock}>
                <h3 className={styles.label}>{item.label}</h3>
                {item.description && <p className={styles.description}>{item.description}</p>}
            </div>

            <div className={styles.progressBlock}>
                <div
                    className={styles.track}
                    role="progressbar"
                    aria-valuenow={item.current_count}
                    aria-valuemin={0}
                    aria-valuemax={item.target_count}
                    aria-label={`${item.label}: ${item.current_count} of ${item.target_count}`}
                >
                    <div className={styles.fill} style={{ width: `${percent}%` }} />
                </div>
                <div className={styles.metaRow}>
                    <span className={styles.count}>
                        {item.current_count} / {item.target_count}
                    </span>
                    <span className={styles.timing}>{timing}</span>
                </div>
            </div>

            {item.action_url && (
                <Link href={item.action_url} className={styles.playBtn}>
                    <PlayIcon />
                    <span>Play</span>
                </Link>
            )}
        </article>
    );
}

function PlayIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="7 4 20 12 7 20 7 4" />
        </svg>
    );
}
