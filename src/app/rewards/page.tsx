'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { LoginStreakCard } from '@/components/home/LoginStreakCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { Toast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { emitPointsUpdated } from '@/hooks/usePointsBalance';
import { formatPoints, pointsApi } from '@/lib/points';
import { rewardsApi } from '@/lib/rewards';
import { describeChallengeTiming, xpApi } from '@/lib/xp';
import {
    DailyProgressItem,
    LoginStreakStatus,
    PointsBalance,
    PointsInfo,
    PointsLedgerEntry,
} from '@/types';
import styles from './page.module.css';

type ActivityFilter = 'all' | 'earned' | 'spent' | 'redemptions';

const GAME_LABELS: Record<string, string> = {
    plinko: 'Plinko',
    slots: 'Rollin 3x3',
    rocket: 'Rollin Rocket',
    hilo: 'Rollin Hi-Lo',
};

const EARN_ACTION_EMOJI: Record<string, string> = {
    daily_login: '🔥',
    login_streak: '🔥',
    daily_challenge: '🎯',
    challenge: '🎯',
    post_created: '✍️',
    create_post: '✍️',
    post: '✍️',
    comment_created: '💬',
    comment: '💬',
    like_received: '❤️',
    reaction: '❤️',
    game_round: '🎮',
    play_game: '🎮',
    plinko: '🎯',
    slots: '🎰',
    rocket: '🚀',
    hilo: '🃏',
    referral: '🤝',
    invite: '🤝',
    level_up: '⬆️',
    rank_up: '🏆',
    achievement: '🏅',
};

const ACTIVITY_FILTERS: { key: ActivityFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'earned', label: 'Earned' },
    { key: 'spent', label: 'Spent' },
    { key: 'redemptions', label: 'Redemptions' },
];

function getEarnActionEmoji(slug: string): string {
    const normalized = slug.toLowerCase();
    if (EARN_ACTION_EMOJI[normalized]) return EARN_ACTION_EMOJI[normalized];
    for (const [key, emoji] of Object.entries(EARN_ACTION_EMOJI)) {
        if (normalized.includes(key)) return emoji;
    }
    return '⭐';
}

function formatRpRate(rate: string | undefined): string {
    const num = Number(rate);
    if (!Number.isFinite(num) || num <= 0) return '';
    return `${Math.round(1 / num).toLocaleString()} RP = $1 credit`;
}

function formatCreditEstimate(points: number, rate: string | undefined): string | null {
    const rateNum = Number(rate);
    if (!Number.isFinite(points) || !Number.isFinite(rateNum) || rateNum <= 0) return null;
    return `$${(points * rateNum).toFixed(2)}`;
}

function formatSignedPoints(value: number): string {
    const sign = value > 0 ? '+' : value < 0 ? '-' : '';
    return `${sign}${formatPoints(Math.abs(value))}`;
}

function formatEntryLabel(entry: PointsLedgerEntry): string {
    if (entry.entry_type === 'game_round') {
        const rawGame = entry.metadata?.game;
        const game = typeof rawGame === 'string' ? rawGame : '';
        if (game && GAME_LABELS[game]) {
            return GAME_LABELS[game];
        }
        return 'Game Round';
    }
    if (entry.entry_type === 'earn_action') {
        const rawAction = entry.metadata?.action_slug;
        const action = typeof rawAction === 'string' ? rawAction : '';
        if (action) {
            return action
                .split('_')
                .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
                .join(' ');
        }
        return 'Activity Reward';
    }
    if (entry.entry_type === 'redemption_hold') return 'Redemption Requested';
    if (entry.entry_type === 'redemption_refund') return 'Redemption Refunded';
    if (entry.entry_type === 'redemption_finalize') return 'Redemption Completed';
    if (entry.entry_type === 'admin_adjustment') return 'Admin Adjustment';
    return entry.entry_type.replace(/_/g, ' ');
}

function getEntryIcon(entry: PointsLedgerEntry): string {
    if (entry.entry_type === 'game_round') {
        const rawGame = entry.metadata?.game;
        if (rawGame === 'slots') return '🎰';
        if (rawGame === 'rocket') return '🚀';
        if (rawGame === 'hilo') return '🃏';
        return '🎮';
    }
    if (entry.entry_type.startsWith('redemption')) return '🎁';
    if (entry.entry_type === 'admin_adjustment') return '⚙️';
    return '⭐';
}

function getLocalDayKey(isoDate: string): string {
    const d = new Date(isoDate);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDayHeading(isoDate: string, now: Date): string {
    const d = new Date(isoDate);
    const todayKey = getLocalDayKey(now.toISOString());
    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(now.getDate() - 1);
    const yesterdayKey = getLocalDayKey(yesterdayDate.toISOString());
    const key = getLocalDayKey(isoDate);

    if (key === todayKey) return 'Today';
    if (key === yesterdayKey) return 'Yesterday';
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d);
}

function formatEntryTime(isoDate: string): string {
    return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
    }).format(new Date(isoDate));
}

type ActivityRowItem =
    | {
        kind: 'single';
        id: string;
        entry: PointsLedgerEntry;
        label: string;
    }
    | {
        kind: 'run';
        id: string;
        label: string;
        icon: string;
        entries: PointsLedgerEntry[];
        netDelta: number;
        newestTime: string;
    };

interface ActivityDayGroup {
    dayKey: string;
    heading: string;
    items: ActivityRowItem[];
}

function buildActivityDayGroups(entries: PointsLedgerEntry[], now: Date): ActivityDayGroup[] {
    const byDay: { dayKey: string; heading: string; entries: PointsLedgerEntry[] }[] = [];

    for (const entry of entries) {
        const dayKey = getLocalDayKey(entry.created_at);
        const lastGroup = byDay[byDay.length - 1];
        if (lastGroup && lastGroup.dayKey === dayKey) {
            lastGroup.entries.push(entry);
        } else {
            byDay.push({
                dayKey,
                heading: getDayHeading(entry.created_at, now),
                entries: [entry],
            });
        }
    }

    return byDay.map((group) => {
        const items: ActivityRowItem[] = [];
        let i = 0;

        while (i < group.entries.length) {
            const current = group.entries[i];
            const label = formatEntryLabel(current);

            if (current.entry_type === 'game_round') {
                let j = i + 1;
                while (
                    j < group.entries.length &&
                    group.entries[j].entry_type === 'game_round' &&
                    formatEntryLabel(group.entries[j]) === label
                ) {
                    j += 1;
                }
                const runLength = j - i;
                if (runLength >= 3) {
                    const runEntries = group.entries.slice(i, j);
                    const netDelta = runEntries.reduce((sum, item) => sum + Number(item.delta), 0);
                    items.push({
                        kind: 'run',
                        id: `run-${group.dayKey}-${runEntries[0].id}-${runEntries[runEntries.length - 1].id}`,
                        label,
                        icon: getEntryIcon(current),
                        entries: runEntries,
                        netDelta,
                        newestTime: formatEntryTime(runEntries[0].created_at),
                    });
                    i = j;
                    continue;
                }
            }

            items.push({
                kind: 'single',
                id: `entry-${current.id}`,
                entry: current,
                label,
            });
            i += 1;
        }

        return {
            dayKey: group.dayKey,
            heading: group.heading,
            items,
        };
    });
}

function StarIcon() {
    return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2.5l2.87 5.82 6.42.93-4.64 4.53 1.1 6.4L12 17.15 6.25 20.18l1.1-6.4-4.64-4.53 6.42-.93L12 2.5z" />
        </svg>
    );
}

function ClockIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
        </svg>
    );
}

export default function RewardsPage() {
    const { user } = useAuth();
    const isPlayer = user?.user_type === 'player';

    // Balance + info state (independent loader)
    const [pointsBalance, setPointsBalance] = useState<PointsBalance | null>(null);
    const [pointsInfo, setPointsInfo] = useState<PointsInfo | null>(null);
    const [balanceLoading, setBalanceLoading] = useState(true);
    const [balanceError, setBalanceError] = useState<string | null>(null);

    // Ledger state (independent loader)
    const [ledgerEntries, setLedgerEntries] = useState<PointsLedgerEntry[]>([]);
    const [ledgerHasMore, setLedgerHasMore] = useState(false);
    const [ledgerLoading, setLedgerLoading] = useState(true);
    const [ledgerLoadingMore, setLedgerLoadingMore] = useState(false);
    const [ledgerError, setLedgerError] = useState<string | null>(null);

    // Streak state (independent loader)
    const [streak, setStreak] = useState<LoginStreakStatus | null>(null);
    const [streakLoading, setStreakLoading] = useState(true);
    const [streakError, setStreakError] = useState<string | null>(null);

    // Daily challenges preview state (independent loader)
    const [dailyProgress, setDailyProgress] = useState<DailyProgressItem[]>([]);
    const [dailyLoading, setDailyLoading] = useState(true);

    // Activity UI state
    const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
    const [expandedRuns, setExpandedRuns] = useState<Record<string, boolean>>({});

    // Live 60s clock for challenge countdowns & day labels
    const [now, setNow] = useState<Date>(() => new Date());

    // Redeem modal state
    const [redeemOpen, setRedeemOpen] = useState(false);
    const [redeemAmount, setRedeemAmount] = useState('');
    const [redeemNote, setRedeemNote] = useState('');
    const [redeemSubmitting, setRedeemSubmitting] = useState(false);
    const [redeemError, setRedeemError] = useState('');
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const redeemTriggerRef = useRef<HTMLButtonElement | null>(null);

    const loadBalanceAndInfo = useCallback(async () => {
        if (!isPlayer) return;
        setBalanceLoading(true);
        setBalanceError(null);
        try {
            const [balanceData, infoData] = await Promise.all([
                pointsApi.getBalance(),
                pointsApi.getInfo(),
            ]);
            setPointsBalance(balanceData);
            setPointsInfo(infoData);
        } catch (err) {
            setBalanceError(err instanceof Error ? err.message : 'Unable to load your reward points.');
        } finally {
            setBalanceLoading(false);
        }
    }, [isPlayer]);

    const loadLedger = useCallback(async () => {
        if (!isPlayer) return;
        setLedgerLoading(true);
        setLedgerError(null);
        try {
            const ledgerData = await pointsApi.getLedger({ limit: 10 });
            setLedgerEntries(ledgerData.results);
            setLedgerHasMore(ledgerData.meta.has_more);
        } catch (err) {
            setLedgerError(err instanceof Error ? err.message : 'Unable to load recent activity.');
        } finally {
            setLedgerLoading(false);
        }
    }, [isPlayer]);

    const loadStreak = useCallback(async () => {
        if (!isPlayer) return;
        setStreakLoading(true);
        setStreakError(null);
        try {
            const data = await rewardsApi.getStreak();
            setStreak(data);
        } catch (err) {
            setStreakError(err instanceof Error ? err.message : 'Unable to load login streak.');
        } finally {
            setStreakLoading(false);
        }
    }, [isPlayer]);

    const loadDailyProgress = useCallback(async () => {
        if (!isPlayer) return;
        setDailyLoading(true);
        try {
            const data = await xpApi.getDailyProgress();
            setDailyProgress(data);
        } catch {
            // Silently hide preview card if daily progress fails
            setDailyProgress([]);
        } finally {
            setDailyLoading(false);
        }
    }, [isPlayer]);

    useEffect(() => {
        if (!isPlayer) return;
        void loadBalanceAndInfo();
        void loadLedger();
        void loadStreak();
        void loadDailyProgress();
    }, [isPlayer, loadBalanceAndInfo, loadLedger, loadStreak, loadDailyProgress]);

    useEffect(() => {
        const interval = window.setInterval(() => {
            setNow(new Date());
        }, 60_000);
        return () => window.clearInterval(interval);
    }, []);

    const closeRedeemModal = useCallback(() => {
        if (redeemSubmitting) return;
        setRedeemOpen(false);
        window.requestAnimationFrame(() => {
            redeemTriggerRef.current?.focus();
        });
    }, [redeemSubmitting]);

    useEffect(() => {
        if (!redeemOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeRedeemModal();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [redeemOpen, closeRedeemModal]);

    const loadMoreLedger = async () => {
        setLedgerLoadingMore(true);
        try {
            const data = await pointsApi.getLedger({ limit: 10, offset: ledgerEntries.length });
            setLedgerEntries((prev) => [...prev, ...data.results]);
            setLedgerHasMore(data.meta.has_more);
        } catch (err) {
            setToast({
                message: err instanceof Error ? err.message : 'Unable to load more activity.',
                type: 'error',
            });
        } finally {
            setLedgerLoadingMore(false);
        }
    };

    const balanceNum = Number(pointsBalance?.balance ?? 0);
    const minRedemption = pointsInfo?.min_redemption_points ?? 100;
    const activeRequest = pointsBalance?.active_redemption_request ?? null;
    const canRedeem = balanceNum >= minRedemption && !activeRequest;
    const progressPercent = minRedemption > 0 ? Math.min(100, (balanceNum / minRedemption) * 100) : 0;
    const remainingToRedeem = Math.max(0, minRedemption - balanceNum);
    const balanceCreditEstimate = formatCreditEstimate(balanceNum, pointsInfo?.rp_to_credit_rate);
    const rateText = formatRpRate(pointsInfo?.rp_to_credit_rate);
    const maxRedeemable = Math.floor(balanceNum);

    const openRedeemModal = () => {
        setRedeemError('');
        setRedeemNote('');
        if (!activeRequest) {
            setRedeemAmount(String(maxRedeemable >= minRedemption ? maxRedeemable : minRedemption));
        }
        setRedeemOpen(true);
    };

    const handleRedeemSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const amount = Number.parseInt(redeemAmount, 10);
        if (!Number.isFinite(amount) || amount <= 0) {
            setRedeemError('Enter a valid whole number of points.');
            return;
        }
        if (amount < minRedemption) {
            setRedeemError(`Minimum redemption is ${minRedemption.toLocaleString()} RP.`);
            return;
        }
        if (amount > balanceNum) {
            setRedeemError('You do not have enough Reward Points.');
            return;
        }

        setRedeemSubmitting(true);
        setRedeemError('');
        try {
            await pointsApi.requestRedemption({
                points_amount: amount,
                note: redeemNote.trim() || undefined,
            });
            setRedeemOpen(false);
            setToast({ message: 'Points redemption request submitted.', type: 'success' });
            emitPointsUpdated();
            await Promise.all([loadBalanceAndInfo(), loadLedger()]);
            window.requestAnimationFrame(() => {
                redeemTriggerRef.current?.focus();
            });
        } catch (err) {
            setRedeemError(err instanceof Error ? err.message : 'Unable to submit redemption request.');
        } finally {
            setRedeemSubmitting(false);
        }
    };

    const dailyPreview = useMemo(() => {
        const dailyOnly = dailyProgress.filter((item) => item.challenge_period === 'daily');
        if (dailyOnly.length === 0) return null;

        const incomplete = dailyOnly
            .filter((item) => !item.completed)
            .sort((a, b) => {
                const ratioA = a.target_count > 0 ? a.current_count / a.target_count : 0;
                const ratioB = b.target_count > 0 ? b.current_count / b.target_count : 0;
                return ratioB - ratioA;
            })
            .slice(0, 2);

        const completedOne = dailyOnly.find((item) => item.completed) ?? null;
        const resetsAt = dailyOnly.find((item) => Boolean(item.resets_at))?.resets_at ?? null;

        return {
            incomplete,
            completedOne,
            resetsAt,
        };
    }, [dailyProgress]);

    const earnActions = useMemo(() => {
        return (pointsInfo?.earn_actions ?? []).slice(0, 8);
    }, [pointsInfo]);

    const filteredLedger = useMemo(() => {
        return ledgerEntries.filter((entry) => {
            const delta = Number(entry.delta);
            const isRedemption = entry.entry_type.startsWith('redemption');
            if (activityFilter === 'earned') return delta > 0;
            if (activityFilter === 'spent') return delta < 0 && !isRedemption;
            if (activityFilter === 'redemptions') return isRedemption;
            return true;
        });
    }, [ledgerEntries, activityFilter]);

    const activityGroups = useMemo(() => {
        return buildActivityDayGroups(filteredLedger, now);
    }, [filteredLedger, now]);

    const toggleRunExpanded = (runId: string) => {
        setExpandedRuns((prev) => ({ ...prev, [runId]: !prev[runId] }));
    };

    const parsedModalAmount = Number.parseInt(redeemAmount, 10);
    const modalCreditPreview =
        Number.isFinite(parsedModalAmount) && parsedModalAmount > 0
            ? formatCreditEstimate(parsedModalAmount, pointsInfo?.rp_to_credit_rate)
            : null;
    const quickHalfAmount = Math.max(minRedemption, Math.floor(balanceNum / 2));

    if (user && !isPlayer) {
        return (
            <DashboardLayout>
                <PageShell
                    title="Rewards"
                    eyebrow="Features"
                    description="Bonus progress and reward points."
                    centered
                >
                    <div className={styles.emptyState}>
                        Reward points are available for player accounts.
                    </div>
                </PageShell>
            </DashboardLayout>
        );
    }

    const showChallengesColumn = dailyLoading || dailyPreview !== null;

    return (
        <DashboardLayout>
            <PageShell
                title="Rewards"
                eyebrow=""
                description="Earn Reward Points and redeem them for credit."
                width="wide"
            >
                <div className={styles.pageStack}>
                    {/* (a) Pending redemption banner */}
                    {activeRequest && (
                        <div className={styles.pendingBanner} role="status">
                            <span className={styles.pendingBannerText}>
                                Redemption request for{' '}
                                <strong>{activeRequest.points_amount.toLocaleString()} points</strong> ·{' '}
                                {activeRequest.status_label || activeRequest.status}
                            </span>
                            <button
                                type="button"
                                className={styles.pendingBannerBtn}
                                onClick={openRedeemModal}
                            >
                                View request
                            </button>
                        </div>
                    )}

                    {/* (b) Balance hero */}
                    {balanceLoading && !pointsBalance ? (
                        <section className={styles.heroSkeleton} aria-label="Loading reward points">
                            <div className={styles.heroSkeletonLeft}>
                                <Skeleton width="170px" height="0.85rem" />
                                <Skeleton width="220px" height="3rem" />
                                <Skeleton width="260px" height="0.95rem" />
                            </div>
                            <div className={styles.heroSkeletonMid}>
                                <Skeleton width="100%" height="10px" borderRadius="999px" />
                                <Skeleton width="140px" height="0.9rem" />
                            </div>
                            <Skeleton width="150px" height="52px" borderRadius="999px" />
                        </section>
                    ) : balanceError && !pointsBalance ? (
                        <section className={styles.heroErrorCard} aria-label="Reward points error">
                            <div>
                                <h2 className={styles.heroErrorTitle}>Could not load Reward Points</h2>
                                <p className={styles.heroErrorText}>{balanceError}</p>
                            </div>
                            <button
                                type="button"
                                className={styles.retryBtn}
                                onClick={() => void loadBalanceAndInfo()}
                            >
                                Retry
                            </button>
                        </section>
                    ) : pointsBalance ? (
                        <section className={styles.heroCard} aria-label="Reward Points balance">
                            <div className={styles.heroBalanceCol}>
                                <span className={styles.heroEyebrow}>Current Reward Points</span>
                                <div className={styles.heroAmountRow}>
                                    <span className={styles.heroStar} aria-hidden="true">
                                        <StarIcon />
                                    </span>
                                    <span className={styles.heroBalance}>
                                        {formatPoints(pointsBalance.balance)}
                                    </span>
                                </div>
                                <div className={styles.heroMetaRow}>
                                    {balanceCreditEstimate && (
                                        <span className={styles.heroCredit}>
                                            ≈ {balanceCreditEstimate} credit
                                        </span>
                                    )}
                                    <span className={styles.heroLifetime}>
                                        Lifetime earned {pointsBalance.lifetime_earned.toLocaleString()}
                                    </span>
                                </div>
                            </div>

                            <div className={styles.heroProgressCol}>
                                <div className={styles.heroProgressHeader}>
                                    <span
                                        className={
                                            balanceNum >= minRedemption
                                                ? styles.progressReady
                                                : styles.progressRemaining
                                        }
                                    >
                                        {balanceNum >= minRedemption
                                            ? '✓ Ready to redeem'
                                            : `${formatPoints(remainingToRedeem)} RP to go`}
                                    </span>
                                    <span className={styles.progressTarget}>
                                        Min {minRedemption.toLocaleString()} RP
                                    </span>
                                </div>
                                <div
                                    className={styles.progressTrack}
                                    role="progressbar"
                                    aria-label="Progress toward minimum redemption"
                                    aria-valuenow={Math.round(progressPercent)}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                >
                                    <div
                                        className={`${styles.progressFill} ${balanceNum >= minRedemption
                                            ? styles.progressFillReady
                                            : styles.progressFillGold
                                            }`}
                                        style={{ width: `${progressPercent}%` }}
                                    />
                                </div>
                            </div>

                            <div className={styles.heroActionCol}>
                                <button
                                    ref={redeemTriggerRef}
                                    type="button"
                                    className={styles.redeemHeroBtn}
                                    onClick={openRedeemModal}
                                    disabled={!canRedeem && !activeRequest}
                                    aria-describedby={
                                        !canRedeem && !activeRequest ? 'redeem-disabled-reason' : undefined
                                    }
                                >
                                    Redeem
                                </button>
                                {!canRedeem && !activeRequest && (
                                    <span id="redeem-disabled-reason" className={styles.redeemHint}>
                                        Reach {minRedemption.toLocaleString()} RP to redeem
                                    </span>
                                )}
                            </div>
                        </section>
                    ) : null}

                    {/* (c) Two-column row: Login streak (7fr) + Today's challenges preview (5fr) */}
                    <div
                        className={
                            showChallengesColumn ? styles.midGrid : styles.midGridSingle
                        }
                    >
                        <div className={styles.midLeft}>
                            <LoginStreakCard
                                streak={streak}
                                loading={streakLoading}
                                error={streakError}
                                onRetry={loadStreak}
                                onRedeemed={loadStreak}
                                wide
                            />
                        </div>

                        {showChallengesColumn && (
                            <section
                                className={styles.challengesCard}
                                aria-label="Today's challenges"
                            >
                                <div className={styles.cardHeader}>
                                    <h2 className={styles.sectionTitle}>Today&apos;s challenges</h2>
                                    <Link href="/challenges" className={styles.viewAllLink}>
                                        View all →
                                    </Link>
                                </div>

                                {dailyLoading ? (
                                    <div className={styles.challengeSkeletonList}>
                                        <Skeleton height="56px" borderRadius="12px" />
                                        <Skeleton height="56px" borderRadius="12px" />
                                    </div>
                                ) : dailyPreview ? (
                                    <>
                                        <div className={styles.challengeList}>
                                            {dailyPreview.incomplete.map((item) => {
                                                const pct =
                                                    item.target_count > 0
                                                        ? Math.min(
                                                            100,
                                                            Math.round(
                                                                (item.current_count /
                                                                    item.target_count) *
                                                                100
                                                            )
                                                        )
                                                        : 0;
                                                return (
                                                    <div
                                                        key={item.slug}
                                                        className={styles.challengeItem}
                                                    >
                                                        <div className={styles.challengeTopRow}>
                                                            <span
                                                                className={styles.challengeIcon}
                                                                aria-hidden="true"
                                                            >
                                                                {item.icon || '🎯'}
                                                            </span>
                                                            <span className={styles.challengeLabel}>
                                                                {item.label}
                                                            </span>
                                                            <span className={styles.xpPill}>
                                                                +{item.xp_value} XP
                                                            </span>
                                                        </div>
                                                        <div className={styles.challengeBarRow}>
                                                            <div
                                                                className={styles.challengeTrack}
                                                                role="progressbar"
                                                                aria-label={item.label}
                                                                aria-valuenow={item.current_count}
                                                                aria-valuemin={0}
                                                                aria-valuemax={item.target_count}
                                                            >
                                                                <div
                                                                    className={styles.challengeFill}
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                            <span className={styles.challengeCount}>
                                                                {item.current_count} / {item.target_count}
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {dailyPreview.completedOne && (
                                                <div className={styles.challengeDoneRow}>
                                                    <span className={styles.challengeDoneLeft}>
                                                        <span aria-hidden="true">✓</span>
                                                        <span className={styles.challengeDoneLabel}>
                                                            {dailyPreview.completedOne.label}
                                                        </span>
                                                    </span>
                                                    <span className={styles.doneBadge}>Done</span>
                                                </div>
                                            )}
                                        </div>

                                        {dailyPreview.resetsAt && (
                                            <div className={styles.challengeFooter}>
                                                <ClockIcon />
                                                <span>
                                                    {describeChallengeTiming(
                                                        'daily',
                                                        dailyPreview.resetsAt,
                                                        now
                                                    )}
                                                </span>
                                            </div>
                                        )}
                                    </>
                                ) : null}
                            </section>
                        )}
                    </div>

                    {/* (d) Ways to earn */}
                    {earnActions.length > 0 && (
                        <section className={styles.sectionBlock} aria-label="Ways to earn">
                            <h2 className={styles.sectionTitle}>Ways to earn</h2>
                            <div className={styles.earnGrid}>
                                {earnActions.map((action) => (
                                    <div key={action.slug} className={styles.earnCard}>
                                        <div className={styles.earnTopRow}>
                                            <span
                                                className={styles.earnIconBox}
                                                aria-hidden="true"
                                            >
                                                {getEarnActionEmoji(action.slug)}
                                            </span>
                                            <span className={styles.earnValue}>
                                                +{action.points_value} RP
                                            </span>
                                        </div>
                                        <div className={styles.earnLabel}>{action.label}</div>
                                        {action.description && (
                                            <p className={styles.earnDesc}>{action.description}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* (e) Recent activity */}
                    <section className={styles.activityCard} aria-label="Recent activity">
                        <div className={styles.activityHeader}>
                            <h2 className={styles.sectionTitle}>Recent activity</h2>
                            <div
                                className={styles.filterChips}
                                role="group"
                                aria-label="Filter activity"
                            >
                                {ACTIVITY_FILTERS.map((chip) => (
                                    <button
                                        key={chip.key}
                                        type="button"
                                        className={`${styles.filterChip} ${activityFilter === chip.key
                                            ? styles.filterChipActive
                                            : ''
                                            }`}
                                        aria-pressed={activityFilter === chip.key}
                                        onClick={() => setActivityFilter(chip.key)}
                                    >
                                        {chip.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {ledgerLoading ? (
                            <div className={styles.ledgerSkeletonList}>
                                <Skeleton height="56px" borderRadius="12px" />
                                <Skeleton height="56px" borderRadius="12px" />
                                <Skeleton height="56px" borderRadius="12px" />
                            </div>
                        ) : ledgerError ? (
                            <div className={styles.inlineError}>
                                <p className={styles.inlineErrorText}>{ledgerError}</p>
                                <button
                                    type="button"
                                    className={styles.retryBtn}
                                    onClick={() => void loadLedger()}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : ledgerEntries.length === 0 ? (
                            <p className={styles.emptyActivity}>No points activity yet.</p>
                        ) : activityGroups.length === 0 ? (
                            <p className={styles.emptyActivity}>
                                No matching activity in loaded entries.
                            </p>
                        ) : (
                            <div className={styles.dayGroupList}>
                                {activityGroups.map((group) => (
                                    <div key={group.dayKey} className={styles.dayGroup}>
                                        <h3 className={styles.dayHeading}>{group.heading}</h3>
                                        <div className={styles.activityList}>
                                            {group.items.map((item) => {
                                                if (item.kind === 'run') {
                                                    const expanded = Boolean(expandedRuns[item.id]);
                                                    const isPositive = item.netDelta >= 0;
                                                    return (
                                                        <div key={item.id} className={styles.runGroup}>
                                                            <div className={styles.activityRow}>
                                                                <span
                                                                    className={styles.activityIcon}
                                                                    aria-hidden="true"
                                                                >
                                                                    {item.icon}
                                                                </span>
                                                                <div className={styles.activityInfo}>
                                                                    <span className={styles.activityLabel}>
                                                                        {item.label} · {item.entries.length}{' '}
                                                                        rounds
                                                                    </span>
                                                                    <span className={styles.activitySub}>
                                                                        {item.newestTime} · net{' '}
                                                                        {formatSignedPoints(item.netDelta)}
                                                                    </span>
                                                                </div>
                                                                <div className={styles.activityRight}>
                                                                    <span
                                                                        className={`${styles.activityDelta} ${isPositive
                                                                            ? styles.deltaPositive
                                                                            : styles.deltaNegative
                                                                            }`}
                                                                    >
                                                                        {formatSignedPoints(item.netDelta)}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        className={styles.runToggleBtn}
                                                                        aria-expanded={expanded}
                                                                        onClick={() =>
                                                                            toggleRunExpanded(item.id)
                                                                        }
                                                                    >
                                                                        {expanded
                                                                            ? 'Hide details'
                                                                            : 'Show details'}
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {expanded && (
                                                                <div className={styles.runDetails}>
                                                                    {item.entries.map((entry) => {
                                                                        const deltaNum = Number(entry.delta);
                                                                        const pos = deltaNum >= 0;
                                                                        return (
                                                                            <div
                                                                                key={entry.id}
                                                                                className={
                                                                                    styles.activitySubRow
                                                                                }
                                                                            >
                                                                                <div
                                                                                    className={
                                                                                        styles.activityInfo
                                                                                    }
                                                                                >
                                                                                    <span
                                                                                        className={
                                                                                            styles.activitySubLabel
                                                                                        }
                                                                                    >
                                                                                        {item.label}
                                                                                    </span>
                                                                                    <span
                                                                                        className={
                                                                                            styles.activitySub
                                                                                        }
                                                                                    >
                                                                                        {formatEntryTime(
                                                                                            entry.created_at
                                                                                        )}
                                                                                    </span>
                                                                                </div>
                                                                                <div
                                                                                    className={
                                                                                        styles.activityRight
                                                                                    }
                                                                                >
                                                                                    <span
                                                                                        className={`${styles.activityDelta} ${pos
                                                                                            ? styles.deltaPositive
                                                                                            : styles.deltaNegative
                                                                                            }`}
                                                                                    >
                                                                                        {formatSignedPoints(
                                                                                            deltaNum
                                                                                        )}
                                                                                    </span>
                                                                                    <span
                                                                                        className={
                                                                                            styles.activityBalance
                                                                                        }
                                                                                    >
                                                                                        Balance{' '}
                                                                                        {formatPoints(
                                                                                            entry.balance_after
                                                                                        )}
                                                                                    </span>
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                }

                                                const { entry, label } = item;
                                                const deltaNum = Number(entry.delta);
                                                const isPositive = deltaNum >= 0;
                                                return (
                                                    <div key={item.id} className={styles.activityRow}>
                                                        <span
                                                            className={styles.activityIcon}
                                                            aria-hidden="true"
                                                        >
                                                            {getEntryIcon(entry)}
                                                        </span>
                                                        <div className={styles.activityInfo}>
                                                            <span className={styles.activityLabel}>
                                                                {label}
                                                            </span>
                                                            <span className={styles.activitySub}>
                                                                {formatEntryTime(entry.created_at)}
                                                            </span>
                                                        </div>
                                                        <div className={styles.activityRight}>
                                                            <span
                                                                className={`${styles.activityDelta} ${isPositive
                                                                    ? styles.deltaPositive
                                                                    : styles.deltaNegative
                                                                    }`}
                                                            >
                                                                {formatSignedPoints(deltaNum)}
                                                            </span>
                                                            <span className={styles.activityBalance}>
                                                                Balance {formatPoints(entry.balance_after)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {ledgerHasMore && !ledgerLoading && (
                            <div className={styles.loadMoreWrap}>
                                <button
                                    type="button"
                                    className={styles.loadMoreBtn}
                                    onClick={() => void loadMoreLedger()}
                                    disabled={ledgerLoadingMore}
                                >
                                    {ledgerLoadingMore ? 'Loading...' : 'Load More'}
                                </button>
                            </div>
                        )}
                    </section>
                </div>

                {/* (f) Redeem modal */}
                {redeemOpen && (
                    <div
                        className={styles.modalBackdrop}
                        role="presentation"
                        onMouseDown={closeRedeemModal}
                    >
                        <div
                            className={styles.modal}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="redeem-modal-title"
                            onMouseDown={(event) => event.stopPropagation()}
                        >
                            <div className={styles.modalHeader}>
                                <h3 id="redeem-modal-title">Redeem Reward Points</h3>
                                <button
                                    type="button"
                                    className={styles.modalCloseBtn}
                                    onClick={closeRedeemModal}
                                    disabled={redeemSubmitting}
                                    aria-label="Close"
                                >
                                    ×
                                </button>
                            </div>

                            {activeRequest ? (
                                <div className={styles.activeRequestBox}>
                                    <p className={styles.modalSubtext}>
                                        You already have an active redemption request.
                                    </p>
                                    <div className={styles.activeRequestDetails}>
                                        <span>
                                            <strong>
                                                {activeRequest.points_amount.toLocaleString()} RP
                                            </strong>
                                        </span>
                                        <span>
                                            Status:{' '}
                                            <strong>
                                                {activeRequest.status_label || activeRequest.status}
                                            </strong>
                                        </span>
                                    </div>
                                    <div className={styles.modalActions}>
                                        <button
                                            type="button"
                                            className={styles.modalPrimaryBtn}
                                            onClick={closeRedeemModal}
                                        >
                                            Close
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <form className={styles.modalForm} onSubmit={handleRedeemSubmit}>
                                    <p className={styles.modalRateLine}>
                                        Minimum {minRedemption.toLocaleString()} RP
                                        {rateText ? ` · ${rateText}` : ''}
                                    </p>

                                    <div className={styles.quickBtnRow}>
                                        <button
                                            type="button"
                                            className={styles.quickBtn}
                                            disabled={maxRedeemable < minRedemption || redeemSubmitting}
                                            onClick={() => {
                                                setRedeemAmount(String(minRedemption));
                                                setRedeemError('');
                                            }}
                                        >
                                            Min
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.quickBtn}
                                            disabled={maxRedeemable < minRedemption || redeemSubmitting}
                                            onClick={() => {
                                                setRedeemAmount(
                                                    String(Math.min(maxRedeemable, quickHalfAmount))
                                                );
                                                setRedeemError('');
                                            }}
                                        >
                                            Half
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.quickBtn}
                                            disabled={maxRedeemable < minRedemption || redeemSubmitting}
                                            onClick={() => {
                                                setRedeemAmount(String(maxRedeemable));
                                                setRedeemError('');
                                            }}
                                        >
                                            Max
                                        </button>
                                    </div>

                                    <label className={styles.field}>
                                        <span>Points to redeem</span>
                                        <input
                                            type="number"
                                            min={minRedemption}
                                            max={maxRedeemable}
                                            step={1}
                                            value={redeemAmount}
                                            onChange={(event) => {
                                                setRedeemAmount(event.target.value);
                                                setRedeemError('');
                                            }}
                                            disabled={redeemSubmitting}
                                            autoFocus
                                        />
                                    </label>

                                    {modalCreditPreview && (
                                        <p className={styles.creditPreview}>
                                            You&apos;ll get <strong>≈ {modalCreditPreview}</strong>{' '}
                                            credit
                                        </p>
                                    )}

                                    <label className={styles.field}>
                                        <span>Note (optional)</span>
                                        <textarea
                                            rows={2}
                                            value={redeemNote}
                                            onChange={(event) => setRedeemNote(event.target.value)}
                                            placeholder="Any note for staff..."
                                            disabled={redeemSubmitting}
                                        />
                                    </label>

                                    {redeemError && (
                                        <p className={styles.modalError} role="alert">
                                            {redeemError}
                                        </p>
                                    )}

                                    <div className={styles.modalActions}>
                                        <button
                                            type="button"
                                            className={styles.modalCancelBtn}
                                            onClick={closeRedeemModal}
                                            disabled={redeemSubmitting}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            className={styles.modalPrimaryBtn}
                                            disabled={redeemSubmitting}
                                        >
                                            {redeemSubmitting ? 'Submitting...' : 'Submit Request'}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                )}

                {toast && (
                    <Toast
                        message={toast.message}
                        type={toast.type}
                        onClose={() => setToast(null)}
                    />
                )}
            </PageShell>
        </DashboardLayout>
    );
}
