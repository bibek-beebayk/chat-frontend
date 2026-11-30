'use client';

import { ChallengePeriod, DailyProgressItem } from '@/types';
import styles from './CompletedChallengesList.module.css';

interface CompletedChallengesListProps {
    period: ChallengePeriod;
    items: DailyProgressItem[];
}

const HEADING_BY_PERIOD: Record<ChallengePeriod, string> = {
    daily: 'Completed today',
    weekly: 'Completed this week',
    event: 'Completed',
};

export function CompletedChallengesList({ period, items }: CompletedChallengesListProps) {
    if (items.length === 0) return null;

    return (
        <section className={styles.section} aria-label={HEADING_BY_PERIOD[period]}>
            <h2 className={styles.heading}>{HEADING_BY_PERIOD[period]}</h2>
            <ul className={styles.list}>
                {items.map((item) => (
                    <li key={item.slug} className={styles.row}>
                        <span className={styles.checkCircle} aria-hidden="true">
                            <CheckIcon />
                        </span>
                        <span className={styles.itemIcon} aria-hidden="true">
                            {item.icon || '🎯'}
                        </span>
                        <span className={styles.label}>{item.label}</span>
                        <span className={styles.earned}>+{item.xp_value} XP earned</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function CheckIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}
