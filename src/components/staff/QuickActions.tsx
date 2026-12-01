'use client';

import React from 'react';
import styles from './StaffDashboard.module.css';

export interface QuickActionsProps {
    onNavigate: (path: string) => void;
}

const ACTIONS = [
    {
        title: 'Announcements',
        description: 'Publish updates & alerts',
        href: '/announcements',
    },
    {
        title: 'Events',
        description: 'Schedule community events',
        href: '/events',
    },
    {
        title: 'Posts',
        description: 'Moderate feed & pins',
        href: '/posts',
    },
    {
        title: 'Points Queue',
        description: 'Review RP redemptions',
        href: '/rewards/points-redemptions',
    },
    {
        title: 'Users',
        description: 'Manage member accounts',
        href: '/users',
    },
    {
        title: 'Analytics',
        description: 'Traffic & engagement reports',
        href: '/analytics',
    },
];

export function QuickActions({ onNavigate }: QuickActionsProps) {
    return (
        <section className={styles.sectionBlock} aria-label="Quick staff actions">
            <div className={styles.sectionHeadingRow}>
                <h2>Quick Actions</h2>
                <span className={styles.sectionHint}>Jump straight to staff tools</span>
            </div>

            <div className={styles.quickActionsGrid}>
                {ACTIONS.map((action) => (
                    <button
                        key={action.href}
                        type="button"
                        className={styles.quickActionCard}
                        onClick={() => onNavigate(action.href)}
                    >
                        <div className={styles.quickActionTop}>
                            <strong>{action.title}</strong>
                            <span aria-hidden="true">→</span>
                        </div>
                        <span>{action.description}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}
