'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { ChallengesSummaryRow } from '@/components/challenges/ChallengesSummaryRow';
import { NextUpCard } from '@/components/challenges/NextUpCard';
import { ChallengeTabs } from '@/components/challenges/ChallengeTabs';
import { ChallengeCard } from '@/components/challenges/ChallengeCard';
import { CompletedChallengesList } from '@/components/challenges/CompletedChallengesList';
import { describeChallengeTiming, xpApi } from '@/lib/xp';
import { ChallengePeriod, DailyProgressItem, RankTierEntry, XpStatus } from '@/types';
import styles from './page.module.css';

const EMPTY_MESSAGES: Record<ChallengePeriod, string> = {
    daily: 'No daily challenges configured right now.',
    weekly: 'No weekly challenges running right now - check back soon.',
    event: 'No limited-time events running right now - check back soon.',
};

function getRatio(item: DailyProgressItem): number {
    if (item.target_count <= 0) return 0;
    return item.current_count / item.target_count;
}

function getEarliestReset(items: DailyProgressItem[]): string | null {
    if (items.length === 0) return null;
    return items.reduce((earliest, item) =>
        new Date(item.resets_at).getTime() < new Date(earliest.resets_at).getTime()
            ? item
            : earliest,
    ).resets_at;
}

function formatTabCountdown(
    period: ChallengePeriod,
    items: DailyProgressItem[],
    now: Date,
): string | null {
    const earliest = getEarliestReset(items);
    if (!earliest) return null;
    const timing = describeChallengeTiming(period, earliest, now);
    if (period === 'daily') {
        return `Daily challenges ${timing.charAt(0).toLowerCase()}${timing.slice(1)}`;
    }
    if (period === 'weekly') {
        return `Weekly challenges ${timing.charAt(0).toLowerCase()}${timing.slice(1)}`;
    }
    return `Special challenge ${timing.charAt(0).toLowerCase()}${timing.slice(1)}`;
}

export default function ChallengesPage() {
    const [items, setItems] = useState<DailyProgressItem[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [xpStatus, setXpStatus] = useState<XpStatus | null>(null);
    const [tiers, setTiers] = useState<RankTierEntry[]>([]);
    const [activeTab, setActiveTab] = useState<ChallengePeriod>('daily');
    const [now, setNow] = useState<Date>(() => new Date());
    const initializedTabRef = useRef(false);

    const load = useCallback(() => {
        setLoading(true);
        setError(null);
        xpApi
            .getDailyProgress()
            .then((data) => {
                setItems(data);
                if (!initializedTabRef.current) {
                    initializedTabRef.current = true;
                    const hasDaily = data.some((i) => i.challenge_period === 'daily');
                    if (!hasDaily) {
                        if (data.some((i) => i.challenge_period === 'weekly')) {
                            setActiveTab('weekly');
                        } else if (data.some((i) => i.challenge_period === 'event')) {
                            setActiveTab('event');
                        }
                    }
                }
            })
            .catch((err: unknown) => {
                const msg =
                    err instanceof Error && err.message
                        ? err.message
                        : 'Unable to load challenges.';
                setError(msg);
            })
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        let cancelled = false;
        xpApi
            .getStatus()
            .then((status) => {
                if (!cancelled) setXpStatus(status);
            })
            .catch(() => {
                if (!cancelled) setXpStatus(null);
            });
        xpApi
            .getRankTiers()
            .then((res) => {
                if (!cancelled) setTiers(res.tiers);
            })
            .catch(() => {
                if (!cancelled) setTiers([]);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const interval = window.setInterval(() => setNow(new Date()), 60_000);
        return () => window.clearInterval(interval);
    }, []);

    const grouped = useMemo(() => {
        const all = items ?? [];
        return {
            all,
            daily: all.filter((i) => i.challenge_period === 'daily'),
            weekly: all.filter((i) => i.challenge_period === 'weekly'),
            event: all.filter((i) => i.challenge_period === 'event'),
        };
    }, [items]);

    const nextRankLabel = useMemo(() => {
        if (!xpStatus?.next_rank) return null;
        return tiers.find((t) => t.slug === xpStatus.next_rank)?.label ?? null;
    }, [xpStatus, tiers]);

    const activeItems = grouped[activeTab];
    const incompleteItems = useMemo(
        () =>
            activeItems
                .filter((i) => !i.completed)
                .sort((a, b) => {
                    const ratioDiff = getRatio(b) - getRatio(a);
                    if (Math.abs(ratioDiff) > 1e-9) return ratioDiff;
                    return b.xp_value - a.xp_value;
                }),
        [activeItems],
    );
    const completedItems = useMemo(
        () => activeItems.filter((i) => i.completed),
        [activeItems],
    );

    const emptyOtherPeriodsCopy = useMemo(() => {
        if (activeTab !== 'daily') return null;
        const missing: string[] = [];
        if (grouped.weekly.length === 0) missing.push('Weekly');
        if (grouped.event.length === 0) missing.push('Special');
        if (missing.length === 0) return null;
        if (missing.length === 2) {
            return "Weekly and Special challenges aren't running right now. Check back soon.";
        }
        return `${missing[0]} challenges aren't running right now. Check back soon.`;
    }, [activeTab, grouped.weekly.length, grouped.event.length]);

    const tabCountdown = formatTabCountdown(activeTab, activeItems, now);

    return (
        <DashboardLayout>
            <PageShell
                eyebrow="Play"
                title="Challenges"
                description="Complete challenges to earn XP toward your next rank."
                width="wide"
            >
                {loading && !items ? (
                    <div className={styles.wrap} aria-label="Loading challenges">
                        <div className={styles.skeletonSummary} aria-hidden="true">
                            <div className={styles.skeletonSummaryCard} />
                            <div className={styles.skeletonSummaryCard} />
                            <div className={styles.skeletonSummaryCard} />
                        </div>
                        <div className={styles.skeletonNextUp} aria-hidden="true" />
                        <div className={styles.skeletonCards} aria-hidden="true">
                            <div className={styles.skeletonCard} />
                            <div className={styles.skeletonCard} />
                            <div className={styles.skeletonCard} />
                        </div>
                    </div>
                ) : error && !items ? (
                    <div className={styles.errorBox} role="alert">
                        <p className={styles.errorText}>{error}</p>
                        <button type="button" className={styles.retryBtn} onClick={load}>
                            Retry
                        </button>
                    </div>
                ) : (
                    <div className={styles.wrap}>
                        <ChallengesSummaryRow
                            dailyItems={grouped.daily}
                            weeklyItems={grouped.weekly}
                            xpStatus={xpStatus}
                            nextRankLabel={nextRankLabel}
                            now={now}
                        />

                        <NextUpCard allItems={grouped.all} now={now} />

                        <ChallengeTabs
                            activeTab={activeTab}
                            onChange={setActiveTab}
                            counts={{
                                daily: grouped.daily.length,
                                weekly: grouped.weekly.length,
                                event: grouped.event.length,
                            }}
                            countdownLabel={tabCountdown}
                        />

                        <div
                            id={`challenges-panel-${activeTab}`}
                            role="tabpanel"
                            aria-labelledby={`challenges-tab-${activeTab}`}
                            className={styles.panel}
                        >
                            {activeItems.length === 0 ? (
                                <div className={styles.emptyDashed}>
                                    {EMPTY_MESSAGES[activeTab]}
                                </div>
                            ) : (
                                <>
                                    {incompleteItems.length > 0 && (
                                        <div className={styles.cardsGrid}>
                                            {incompleteItems.map((item) => (
                                                <ChallengeCard
                                                    key={item.slug}
                                                    item={item}
                                                    now={now}
                                                />
                                            ))}
                                        </div>
                                    )}

                                    <CompletedChallengesList
                                        period={activeTab}
                                        items={completedItems}
                                    />
                                </>
                            )}

                            {emptyOtherPeriodsCopy && (
                                <div className={styles.emptyDashed}>
                                    {emptyOtherPeriodsCopy}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </PageShell>
        </DashboardLayout>
    );
}
