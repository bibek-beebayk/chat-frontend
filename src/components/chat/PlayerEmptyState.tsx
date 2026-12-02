'use client';

import React from 'react';
import Link from 'next/link';
import styles from './PlayerEmptyState.module.css';

export const SUPPORT_TOPICS = [
    'Deposit issue',
    'Redeem a reward',
    'Account help',
    'Game problem',
] as const;

interface PlayerEmptyStateProps {
    isStaffOnline: boolean;
    hasMessageRequests: boolean;
    messageRequestCount: number;
    onOpenSupport: () => void;
    onSelectTopic: (topic: string) => void;
    onBrowseGroups: () => void;
    onFocusMessageRequests: () => void;
}

export const PlayerEmptyState: React.FC<PlayerEmptyStateProps> = ({
    isStaffOnline,
    hasMessageRequests,
    messageRequestCount,
    onOpenSupport,
    onSelectTopic,
    onBrowseGroups,
    onFocusMessageRequests,
}) => {
    return (
        <div className={styles.wrap}>
            <div className={styles.card}>
                <div className={styles.iconCircle} aria-hidden="true">
                    <img src="/icon-192.png" alt="" className={styles.iconImg} />
                </div>

                <h2 className={styles.heading}>How can we help today?</h2>
                <p className={styles.copy}>
                    Pick a topic to jump straight into Rollin Support, or choose a chat from the left.
                </p>

                <div className={styles.topics} role="group" aria-label="Quick support topics">
                    {SUPPORT_TOPICS.map((topic) => (
                        <button
                            key={topic}
                            type="button"
                            className={styles.topicChip}
                            onClick={() => onSelectTopic(topic)}
                        >
                            {topic}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={onOpenSupport}
                >
                    Chat with Support
                </button>

                <div className={styles.statusRow} role="status">
                    <span
                        className={`${styles.statusDot} ${isStaffOnline ? styles.dotOnline : styles.dotAway}`}
                        aria-hidden="true"
                    />
                    <span>
                        {isStaffOnline
                            ? 'Support is online · usually replies in ~5 min'
                            : 'Support is away · replies may be delayed'}
                    </span>
                </div>

                <div className={styles.linksRow}>
                    <button
                        type="button"
                        className={styles.linkBtn}
                        onClick={onBrowseGroups}
                    >
                        Browse groups
                    </button>
                    <Link href="/faq" className={styles.linkBtn}>
                        Help &amp; FAQ
                    </Link>
                    {hasMessageRequests && (
                        <button
                            type="button"
                            className={styles.linkBtn}
                            onClick={onFocusMessageRequests}
                        >
                            Message requests ({messageRequestCount})
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
