'use client';

import Link from 'next/link';
import { DailyProgressItem } from '@/types';
import { describeChallengeTiming } from '@/lib/xp';
import styles from './NextUpCard.module.css';

interface NextUpCardProps {
    allItems: DailyProgressItem[];
    now: Date;
}

function getRatio(item: DailyProgressItem): number {
    if (item.target_count <= 0) return 0;
    return item.current_count / item.target_count;
}

export function NextUpCard({ allItems, now }: NextUpCardProps) {
    if (allItems.length === 0) return null;

    const incomplete = allItems.filter((item) => !item.completed);

    if (incomplete.length === 0) {
        const earliest = allItems.reduce((a, b) =>
            new Date(b.resets_at).getTime() < new Date(a.resets_at).getTime() ? b : a,
        );
        const timing = describeChallengeTiming(earliest.challenge_period, earliest.resets_at, now);
        const countdown = timing.replace(/^(Resets|Ends)\s+in\s+/i, '');
        return (
            <section className={styles.celebration} aria-label="All challenges complete">
                <span className={styles.celebrationIcon} aria-hidden="true">
                    ✓
                </span>
                <p className={styles.celebrationText}>
                    All done for today. Next reset in <strong>{countdown}</strong>.
                </p>
            </section>
        );
    }

    const best = [...incomplete].sort((a, b) => {
        const ratioDiff = getRatio(b) - getRatio(a);
        if (Math.abs(ratioDiff) > 1e-9) return ratioDiff;
        return b.xp_value - a.xp_value;
    })[0];

    const ratio = getRatio(best);
    const percent = Math.min(100, Math.round(ratio * 100));
    const eyebrow = ratio > 0 ? 'NEXT UP · CLOSEST TO DONE' : 'NEXT UP';

    return (
        <section className={styles.card} aria-label="Next up challenge">
            <div className={styles.left}>
                <span className={styles.iconBox} aria-hidden="true">
                    {best.icon || '🎯'}
                </span>
                <div className={styles.body}>
                    <span className={styles.eyebrow}>{eyebrow}</span>
                    <p className={styles.label}>{best.label}</p>
                    <div className={styles.progressRow}>
                        <div
                            className={styles.track}
                            role="progressbar"
                            aria-valuenow={best.current_count}
                            aria-valuemin={0}
                            aria-valuemax={best.target_count}
                            aria-label={`${best.label}: ${best.current_count} of ${best.target_count}`}
                        >
                            <div className={styles.fill} style={{ width: `${percent}%` }} />
                        </div>
                        <span className={styles.count}>
                            {best.current_count} / {best.target_count}
                        </span>
                        <span className={styles.xpPill}>+{best.xp_value} XP</span>
                    </div>
                </div>
            </div>

            {best.action_url && (
                <Link href={best.action_url} className={styles.playBtn}>
                    <PlayIcon />
                    <span>Play</span>
                </Link>
            )}
        </section>
    );
}

function PlayIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="7 4 20 12 7 20 7 4" />
        </svg>
    );
}
