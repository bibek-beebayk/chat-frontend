'use client';

import React from 'react';
import { HomeStats } from '@/types';
import { formatCount } from './formatters';
import { Skeleton } from './StaffUi';
import styles from './StaffDashboard.module.css';

export interface StaffMetricsProps {
    homeStats: HomeStats | null;
    loading: boolean;
}

function SignupSparkline({ series }: { series: number[] }) {
    if (series.length === 0) return null;
    const width = 92;
    const height = 28;
    const padX = 3;
    const padY = 4;
    const maxVal = Math.max(...series, 1);
    const stepX = series.length > 1 ? (width - padX * 2) / (series.length - 1) : 0;

    const points = series
        .map((val, idx) => {
            const x = padX + idx * stepX;
            const y = height - padY - (val / maxVal) * (height - padY * 2);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    const lastVal = series[series.length - 1];
    const lastX = padX + (series.length - 1) * stepX;
    const lastY = height - padY - (lastVal / maxVal) * (height - padY * 2);

    return (
        <svg
            className={styles.sparkline}
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            role="img"
            aria-label={`7-day signup trend: ${series.join(', ')}`}
        >
            <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points}
            />
            <circle cx={lastX} cy={lastY} r="2.6" fill="currentColor" />
        </svg>
    );
}

export function StaffMetrics({ homeStats, loading }: StaffMetricsProps) {
    const signupSeries = homeStats?.new_members_7d ?? [];
    const newMembersTotal =
        homeStats?.new_members_7d_total ??
        (signupSeries.length > 0 ? signupSeries.reduce((sum, val) => sum + val, 0) : null);

    if (loading) {
        return (
            <section className={styles.sectionBlock} aria-label="Community metrics">
                <div className={styles.sectionHeadingRow}>
                    <h2>Community health</h2>
                </div>
                <div className={styles.metricsGrid}>
                    {Array.from({ length: 4 }).map((_, index) => (
                        <div key={index} className={`${styles.metricTile} ${styles.skeletonCard}`}>
                            <Skeleton width="50%" height={12} />
                            <Skeleton width="40%" height={26} />
                            <Skeleton width="70%" height={12} />
                        </div>
                    ))}
                </div>
            </section>
        );
    }

    return (
        <section className={styles.sectionBlock} aria-label="Community metrics">
            <div className={styles.sectionHeadingRow}>
                <h2>Community health</h2>
                <span className={styles.sectionHint}>Live snapshot</span>
            </div>

            <div className={styles.metricsGrid}>
                <article className={styles.metricTile}>
                    <span className={styles.metricLabel}>Members</span>
                    <div className={styles.metricValueRow}>
                        <strong className={styles.metricValue}>
                            {homeStats ? formatCount(homeStats.active_members) : '—'}
                        </strong>
                        {signupSeries.length > 0 && <SignupSparkline series={signupSeries} />}
                    </div>
                    <small className={styles.metricSub}>
                        {newMembersTotal !== null
                            ? `+${formatCount(newMembersTotal)} this week`
                            : 'Registered active accounts'}
                    </small>
                </article>

                <article className={styles.metricTile}>
                    <span className={styles.metricLabel}>
                        <span className={styles.liveDot} aria-hidden="true" />
                        Online now
                    </span>
                    <strong className={styles.metricValue}>
                        {homeStats ? formatCount(homeStats.online_now) : '—'}
                    </strong>
                    <small className={styles.metricSub}>Active in the last 15m</small>
                </article>

                <article className={styles.metricTile}>
                    <span className={styles.metricLabel}>Active events</span>
                    <strong className={styles.metricValue}>
                        {homeStats ? formatCount(homeStats.active_events) : '—'}
                    </strong>
                    <small className={styles.metricSub}>Currently running events</small>
                </article>

                <article className={styles.metricTile}>
                    <span className={styles.metricLabel}>Redeemable bonuses</span>
                    <strong className={styles.metricValue}>
                        {homeStats ? formatCount(homeStats.redeemable_bonuses) : '—'}
                    </strong>
                    <small className={styles.metricSub}>Players eligible to claim</small>
                </article>
            </div>
        </section>
    );
}
