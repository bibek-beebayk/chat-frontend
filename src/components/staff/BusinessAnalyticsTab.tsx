'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { analyticsApi } from '@/lib/analytics';
import { BusinessAnalyticsResponse } from '@/types';
import { EmptyState, ErrorBanner, Skeleton } from './StaffUi';
import { formatCount, formatCurrency } from './formatters';
import styles from './BusinessAnalyticsTab.module.css';

const RANGE_OPTIONS = [
    { label: '7D', value: 7 },
    { label: '30D', value: 30 },
    { label: '90D', value: 90 },
    { label: '365D', value: 365 },
];

function DailyPayoutBarChart({
    rows,
    totalPaid,
}: {
    rows: Array<{ date: string; amount: string }>;
    totalPaid: string;
}) {
    if (rows.length === 0) {
        return <EmptyState title="No payout data in this range" />;
    }

    const values = rows.map((r) => Number(r.amount || 0));
    const maxVal = Math.max(...values, 1);
    const width = 640;
    const height = 160;
    const padBottom = 10;
    const chartHeight = height - padBottom;
    const gap = rows.length > 60 ? 1 : 3;
    const barWidth = Math.max(2, (width - gap * (rows.length - 1)) / rows.length);

    const firstDate = rows[0]?.date || '';
    const lastDate = rows[rows.length - 1]?.date || '';

    return (
        <div className={styles.chartWrap}>
            <svg
                className={styles.barSvg}
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label={`Paid out per day chart totaling ${formatCurrency(totalPaid)} from ${firstDate} to ${lastDate}`}
            >
                <title>
                    Paid out per day: {formatCurrency(totalPaid)} total ({firstDate} to {lastDate})
                </title>
                {rows.map((row, idx) => {
                    const val = values[idx];
                    const h = val > 0 ? Math.max(4, (val / maxVal) * (chartHeight - 8)) : 2;
                    const x = idx * (barWidth + gap);
                    const y = chartHeight - h;
                    const isLast = idx === rows.length - 1;
                    return (
                        <rect
                            key={row.date}
                            x={x}
                            y={y}
                            width={barWidth}
                            height={h}
                            rx={Math.min(3, barWidth / 2)}
                            className={isLast ? styles.barLast : styles.barDefault}
                        >
                            <title>
                                {row.date}: {formatCurrency(val)}
                            </title>
                        </rect>
                    );
                })}
            </svg>
            <div className={styles.chartAxisLabels}>
                <span>{firstDate}</span>
                <span>{lastDate}</span>
            </div>
        </div>
    );
}

export function BusinessAnalyticsTab() {
    const [days, setDays] = useState(30);
    const [data, setData] = useState<BusinessAnalyticsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadBusiness = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await analyticsApi.getBusiness(days);
            setData(res);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load business analytics.');
        } finally {
            setLoading(false);
        }
    }, [days]);

    useEffect(() => {
        void loadBusiness();
    }, [loadBusiness]);

    const firstFunnelCount = data?.funnel[0]?.count || 0;
    const maxSourceCount = Math.max(
        ...(data?.requests_by_source.map((s) => s.count) || [0]),
        1,
    );

    return (
        <div className={styles.wrap}>
            <div className={styles.rangeBar} role="group" aria-label="Business analytics range">
                {RANGE_OPTIONS.map((opt) => (
                    <button
                        key={opt.value}
                        type="button"
                        className={`${styles.rangeChip} ${days === opt.value ? styles.rangeChipActive : ''}`}
                        onClick={() => setDays(opt.value)}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            {error && <ErrorBanner message={error} onRetry={() => void loadBusiness()} />}

            {loading ? (
                <div className={styles.kpiGrid}>
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className={styles.kpiCard}>
                            <Skeleton width="50%" height={12} />
                            <Skeleton width="45%" height={26} />
                            <Skeleton width="70%" height={12} />
                        </div>
                    ))}
                </div>
            ) : !data ? (
                <EmptyState title="No business analytics available" />
            ) : (
                <>
                    <section className={styles.kpiGrid} aria-label="Business KPIs">
                        <article className={styles.kpiCard}>
                            <span className={styles.kpiLabel}>Paid out</span>
                            <strong className={styles.kpiValue}>
                                {formatCurrency(data.kpis.paid_out)}
                            </strong>
                            <small
                                className={
                                    data.kpis.paid_out_change_percent >= 0
                                        ? styles.deltaPositive
                                        : styles.deltaNegative
                                }
                            >
                                {data.kpis.paid_out_change_percent >= 0 ? '+' : ''}
                                {data.kpis.paid_out_change_percent}% vs previous period
                            </small>
                        </article>

                        <article className={styles.kpiCard}>
                            <span className={styles.kpiLabel}>Requests</span>
                            <strong className={styles.kpiValue}>
                                {formatCount(data.kpis.requests_total)}
                            </strong>
                            <small className={styles.kpiSub}>
                                {formatCount(data.kpis.paid_count)} paid ·{' '}
                                {formatCount(data.kpis.rejected_count)} rejected
                            </small>
                        </article>

                        <article className={styles.kpiCard}>
                            <span className={styles.kpiLabel}>Median time to approve</span>
                            <strong className={styles.kpiValue}>
                                {data.kpis.median_hours_to_approve !== null
                                    ? `${data.kpis.median_hours_to_approve}h`
                                    : '—'}
                            </strong>
                            <small className={styles.kpiSub}>
                                {data.kpis.oldest_waiting_hours !== null
                                    ? `Oldest waiting ${data.kpis.oldest_waiting_hours}h`
                                    : 'No queue backlog'}
                            </small>
                        </article>

                        <article className={styles.kpiCard}>
                            <span className={styles.kpiLabel}>Approval rate</span>
                            <strong className={styles.kpiValue}>{data.kpis.approval_rate}%</strong>
                            <small className={styles.kpiSub}>Reviewed requests not rejected</small>
                        </article>
                    </section>

                    <section className={styles.card} aria-label="Paid out per day">
                        <h2>Paid out per day</h2>
                        <DailyPayoutBarChart
                            rows={data.paid_out_by_day}
                            totalPaid={data.kpis.paid_out}
                        />
                    </section>

                    <div className={styles.twoCol}>
                        <section className={styles.card} aria-label="Signup to first redemption funnel">
                            <h2>Signup to first redemption</h2>
                            <ul className={styles.barList}>
                                {data.funnel.map((step) => {
                                    const pct =
                                        firstFunnelCount > 0
                                            ? Math.min(
                                                  100,
                                                  Math.round((step.count / firstFunnelCount) * 100),
                                              )
                                            : 0;
                                    return (
                                        <li key={step.key} className={styles.barRow}>
                                            <div className={styles.barRowTop}>
                                                <span>{step.label}</span>
                                                <strong>
                                                    {formatCount(step.count)} ({pct}%)
                                                </strong>
                                            </div>
                                            <div className={styles.barTrack}>
                                                <span
                                                    className={styles.barFillPurple}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>

                        <section className={styles.card} aria-label="Requests by source">
                            <h2>Requests by source</h2>
                            {data.kpis.requests_total === 0 ? (
                                <EmptyState title="No requests in this range" />
                            ) : (
                                <ul className={styles.barList}>
                                    {data.requests_by_source.map((src) => {
                                        const pct = Math.round((src.count / maxSourceCount) * 100);
                                        return (
                                            <li key={src.source} className={styles.barRow}>
                                                <div className={styles.barRowTop}>
                                                    <span>{src.label}</span>
                                                    <strong>{formatCount(src.count)}</strong>
                                                </div>
                                                <div className={styles.barTrack}>
                                                    <span
                                                        className={styles.barFillGold}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    </div>

                    <section className={styles.card} aria-label="Top rejection reasons">
                        <h2>Top rejection reasons</h2>
                        {data.rejection_reasons.length === 0 ? (
                            <EmptyState title="No rejections in this range" />
                        ) : (
                            <ul className={styles.reasonList}>
                                {data.rejection_reasons.map((item) => (
                                    <li key={item.reason} className={styles.reasonRow}>
                                        <span>{item.reason}</span>
                                        <strong>{formatCount(item.count)}</strong>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </>
            )}
        </div>
    );
}
