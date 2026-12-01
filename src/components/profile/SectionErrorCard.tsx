'use client';

import styles from './SectionErrorCard.module.css';

interface SectionErrorCardProps {
    thing: string;
    onRetry: () => void;
    compact?: boolean;
}

export function SectionErrorCard({ thing, onRetry, compact = false }: SectionErrorCardProps) {
    return (
        <div
            className={`${styles.errorCard} ${compact ? styles.compact : ''}`}
            role="alert"
        >
            <div className={styles.left}>
                <span className={styles.icon} aria-hidden="true">
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                </span>
                <div className={styles.copy}>
                    <p className={styles.title}>Couldn&apos;t load your {thing}</p>
                    <p className={styles.subtitle}>Check your connection and try again.</p>
                </div>
            </div>
            <button type="button" className={styles.retryBtn} onClick={onRetry}>
                Retry
            </button>
        </div>
    );
}
