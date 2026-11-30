'use client';

import { useRef } from 'react';
import { ChallengePeriod } from '@/types';
import styles from './ChallengeTabs.module.css';

interface ChallengeTabsProps {
    activeTab: ChallengePeriod;
    onChange: (period: ChallengePeriod) => void;
    counts: Record<ChallengePeriod, number>;
    countdownLabel: string | null;
}

const TAB_SPECS: { id: ChallengePeriod; label: string }[] = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'event', label: 'Special' },
];

export function ChallengeTabs({
    activeTab,
    onChange,
    counts,
    countdownLabel,
}: ChallengeTabsProps) {
    const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
        let nextIndex: number | null = null;
        if (e.key === 'ArrowRight') nextIndex = (index + 1) % TAB_SPECS.length;
        else if (e.key === 'ArrowLeft')
            nextIndex = (index - 1 + TAB_SPECS.length) % TAB_SPECS.length;
        else if (e.key === 'Home') nextIndex = 0;
        else if (e.key === 'End') nextIndex = TAB_SPECS.length - 1;

        if (nextIndex !== null) {
            e.preventDefault();
            onChange(TAB_SPECS[nextIndex].id);
            tabRefs.current[nextIndex]?.focus();
        }
    };

    return (
        <div className={styles.bar}>
            <div className={styles.tabList} role="tablist" aria-label="Challenge periods">
                {TAB_SPECS.map((tab, index) => {
                    const selected = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            ref={(el) => {
                                tabRefs.current[index] = el;
                            }}
                            id={`challenges-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls={`challenges-panel-${tab.id}`}
                            tabIndex={selected ? 0 : -1}
                            className={`${styles.tab} ${selected ? styles.tabActive : ''}`}
                            onClick={() => onChange(tab.id)}
                            onKeyDown={(e) => handleKeyDown(index, e)}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={`${styles.countBadge} ${
                                    selected ? styles.countBadgeActive : ''
                                }`}
                            >
                                {counts[tab.id]}
                            </span>
                        </button>
                    );
                })}
            </div>

            {countdownLabel && (
                <div className={styles.countdown}>
                    <ClockIcon />
                    <span>{countdownLabel}</span>
                </div>
            )}
        </div>
    );
}

function ClockIcon() {
    return (
        <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    );
}
