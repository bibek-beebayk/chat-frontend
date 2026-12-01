'use client';

import React from 'react';
import { StaffRequestItem } from '@/types';
import { StatusChip } from './StaffUi';
import styles from './RequestDetails.module.css';

function formatDateOnly(value: string): string {
    return new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
}

function formatSourceText(value: string): string {
    return value
        .split('_')
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
}

export function VerificationRecords({ item }: { item: StaffRequestItem }) {
    const summary = item.verification_summary;
    const entries = item.detail?.verification_entries || [];
    const targetDays = summary?.target_days || 7;
    const recordCount = summary?.record_count ?? entries.length;
    const isComplete = Boolean(summary?.is_consecutive && recordCount >= targetDays);

    return (
        <section className={styles.panel} aria-label="Login streak verification">
            <div className={styles.header}>
                <div>
                    <span className={styles.eyebrow}>Login Records</span>
                    <strong className={styles.headline}>
                        {recordCount} / {targetDays} verified days
                    </strong>
                </div>
                <StatusChip
                    tone={isComplete ? 'green' : 'gold'}
                    label={isComplete ? 'Consecutive' : 'Needs review'}
                />
            </div>

            {summary?.start_date && summary?.end_date && (
                <p className={styles.metaText}>
                    Basis window: {formatDateOnly(summary.start_date)} – {formatDateOnly(summary.end_date)}
                </p>
            )}

            {entries.length > 0 ? (
                <div className={styles.recordGrid}>
                    {entries.map((entry, index) => (
                        <div key={entry.id} className={styles.recordPill}>
                            <span>Day {index + 1}</span>
                            <strong>{formatDateOnly(entry.login_date)}</strong>
                        </div>
                    ))}
                </div>
            ) : (
                <p className={styles.metaText}>No login records were found for this request.</p>
            )}
        </section>
    );
}

export function SourceDetails({ item }: { item: StaffRequestItem }) {
    if (item.kind === 'points') {
        const pointsAmount = item.detail?.points_amount;
        const rate = item.detail?.conversion_rate_snapshot;
        const creditAmount = item.detail?.hi_rollin_credit_amount;
        const rewardDesc = item.detail?.reward_description;

        return (
            <section className={styles.panel} aria-label="Points redemption details">
                <span className={styles.eyebrow}>Points Conversion</span>
                <dl className={styles.kvList}>
                    {typeof pointsAmount === 'number' && (
                        <div>
                            <dt>Points redeemed</dt>
                            <dd>{new Intl.NumberFormat('en').format(pointsAmount)} pts</dd>
                        </div>
                    )}
                    {creditAmount && (
                        <div>
                            <dt>Hi-Rollin credit</dt>
                            <dd>${Number(creditAmount).toFixed(2)}</dd>
                        </div>
                    )}
                    {rate && (
                        <div>
                            <dt>Rate snapshot</dt>
                            <dd>{rate}</dd>
                        </div>
                    )}
                    {rewardDesc && (
                        <div>
                            <dt>Reward description</dt>
                            <dd>{rewardDesc}</dd>
                        </div>
                    )}
                </dl>
            </section>
        );
    }

    const payload = item.detail?.source_payload || {};
    const originalSource = typeof payload.source === 'string' ? payload.source : null;
    const rewardId = typeof payload.reward_id === 'string' ? payload.reward_id : null;

    return (
        <section className={styles.panel} aria-label="Bonus source details">
            <span className={styles.eyebrow}>Redemption Source</span>
            <strong className={styles.headline}>{item.source_label || formatSourceText(item.source)}</strong>
            {originalSource && (
                <p className={styles.metaText}>
                    Original redirect source: {formatSourceText(originalSource)}
                </p>
            )}
            {rewardId && (
                <p className={styles.metaText}>Reward ID: {rewardId}</p>
            )}
        </section>
    );
}
