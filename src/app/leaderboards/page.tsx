'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { UserAvatar } from '@/components/social/UserAvatar';
import { Skeleton } from '@/components/ui/Skeleton';
import { LeaderboardPodium } from '@/components/leaderboards/LeaderboardPodium';
import { LeaderboardSidebar } from '@/components/leaderboards/LeaderboardSidebar';
import { MobilePositionBar } from '@/components/leaderboards/MobilePositionBar';
import {
    GAME_DISPLAY_NAMES,
    formatBoardScore,
    formatRelativeTime,
    formatResetCountdown,
    getTierColor,
    getWinMultiplierColor,
    toAvatarUser,
} from '@/components/leaderboards/leaderboardUtils';
import { useAuth } from '@/contexts/AuthContext';
import { leaderboardsApi } from '@/lib/leaderboards';
import {
    LeaderboardBoard,
    LeaderboardEntry,
    LeaderboardGameSlug,
    LeaderboardPeriod,
    LeaderboardResponse,
} from '@/types';
import styles from './page.module.css';

const BOARD_TABS: { key: LeaderboardBoard; label: string }[] = [
    { key: 'xp', label: 'Top XP' },
    { key: 'wins', label: 'Biggest wins' },
    { key: 'activity', label: 'Most active' },
];

const PERIOD_OPTIONS: { key: LeaderboardPeriod; label: string }[] = [
    { key: 'all', label: 'All time' },
    { key: 'month', label: 'This month' },
    { key: 'week', label: 'This week' },
];

const GAME_CHIPS: { key: LeaderboardGameSlug | null; label: string }[] = [
    { key: null, label: 'All games' },
    { key: 'plinko', label: 'Plinko' },
    { key: 'slots', label: '3x3' },
    { key: 'hilo', label: 'Hi-Lo' },
    { key: 'rocket', label: 'Rocket' },
];

function parseBoard(value: string | null): LeaderboardBoard {
    if (value === 'wins' || value === 'activity') return value;
    return 'xp';
}

function parsePeriod(value: string | null): LeaderboardPeriod {
    if (value === 'month' || value === 'week') return value;
    return 'all';
}

function parseGame(value: string | null): LeaderboardGameSlug | null {
    if (value === 'plinko' || value === 'slots' || value === 'rocket' || value === 'hilo') {
        return value;
    }
    return null;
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

function getEmptyPeriodSubtitle(board: LeaderboardBoard): string {
    if (board === 'wins') {
        return 'No winning multipliers yet this period. Play a round to take the lead.';
    }
    if (board === 'activity') {
        return 'No completed rounds yet this period. Play a round to take the lead.';
    }
    return 'No one has earned XP yet this period. Play a round or finish a challenge to take the lead.';
}

function LeaderboardRow({
    entry,
    board,
    isMe,
}: {
    entry: LeaderboardEntry;
    board: LeaderboardBoard;
    isMe: boolean;
}) {
    const tierColor = getTierColor(entry.tier_slug);
    const scoreColor = board === 'wins' ? getWinMultiplierColor(entry.score) : undefined;
    const winSubtitle =
        board === 'wins' && entry.game
            ? `${GAME_DISPLAY_NAMES[entry.game] ?? entry.game}${
                  entry.achieved_at ? ` · ${formatRelativeTime(entry.achieved_at)}` : ''
              }`
            : null;

    return (
        <li className={`${styles.rankRow} ${isMe ? styles.rankRowMe : ''}`}>
            <Link href={`/users/${entry.user_id}`} className={styles.rankRowLink}>
                <span className={styles.rankNum}>#{entry.rank.toLocaleString()}</span>
                <UserAvatar user={toAvatarUser(entry)} size={38} />
                <div className={styles.rowMain}>
                    <div className={styles.rowNameLine}>
                        <span className={styles.rowUsername}>{entry.username}</span>
                        {isMe && <span className={styles.youPill}>You</span>}
                    </div>
                    {winSubtitle && <span className={styles.rowSubtitle}>{winSubtitle}</span>}
                </div>
                <span
                    className={styles.rowTierChip}
                    style={{
                        borderColor: `${tierColor}55`,
                        backgroundColor: `${tierColor}1a`,
                        color: tierColor,
                    }}
                >
                    {entry.tier_label}
                </span>
                <strong
                    className={styles.rowScore}
                    style={scoreColor ? { color: scoreColor } : undefined}
                >
                    {formatBoardScore(board, entry.score)}
                </strong>
            </Link>
        </li>
    );
}

function LeaderboardsContent() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();

    const board = parseBoard(searchParams.get('board'));
    const period = parsePeriod(searchParams.get('period'));
    const game = board === 'wins' ? parseGame(searchParams.get('game')) : null;

    const [data, setData] = useState<LeaderboardResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState<Date>(() => new Date());

    const requestIdRef = useRef(0);
    const tabRefs = useRef<Record<LeaderboardBoard, HTMLButtonElement | null>>({
        xp: null,
        wins: null,
        activity: null,
    });

    const updateQuery = useCallback(
        (next: {
            board?: LeaderboardBoard;
            period?: LeaderboardPeriod;
            game?: LeaderboardGameSlug | null;
        }) => {
            const nextBoard = next.board ?? board;
            const nextPeriod = next.period ?? period;
            const nextGame =
                nextBoard === 'wins' ? (next.game !== undefined ? next.game : game) : null;

            const params = new URLSearchParams();
            if (nextBoard !== 'xp') params.set('board', nextBoard);
            if (nextPeriod !== 'all') params.set('period', nextPeriod);
            if (nextBoard === 'wins' && nextGame) params.set('game', nextGame);

            const qs = params.toString();
            router.replace(qs ? `/leaderboards?${qs}` : '/leaderboards', { scroll: false });
        },
        [board, period, game, router]
    );

    const fetchLeaderboard = useCallback(async () => {
        if (!user) return;
        const reqId = ++requestIdRef.current;
        setLoading(true);
        setError(null);
        try {
            const result = await leaderboardsApi.get({ board, period, game });
            if (reqId !== requestIdRef.current) return;
            setData(result);
        } catch (err) {
            if (reqId !== requestIdRef.current) return;
            setError(err instanceof Error ? err.message : 'Unable to load leaderboards.');
        } finally {
            if (reqId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [board, period, game, user]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [authLoading, router, user]);

    useEffect(() => {
        if (!user) return;
        void fetchLeaderboard();
    }, [fetchLeaderboard, user]);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    const handleTabKeyDown = (
        event: React.KeyboardEvent<HTMLButtonElement>,
        current: LeaderboardBoard
    ) => {
        const keys = BOARD_TABS.map((t) => t.key);
        const idx = keys.indexOf(current);
        let nextIdx = -1;
        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % keys.length;
        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + keys.length) % keys.length;
        else if (event.key === 'Home') nextIdx = 0;
        else if (event.key === 'End') nextIdx = keys.length - 1;

        if (nextIdx !== -1) {
            event.preventDefault();
            const nextKey = keys[nextIdx];
            updateQuery({ board: nextKey });
            tabRefs.current[nextKey]?.focus();
        }
    };

    const entries = data?.entries ?? [];
    const topThree = entries.slice(0, 3);
    const restEntries = entries.slice(3);
    const me = data?.me ?? null;
    const callerOutsideShown =
        me !== null &&
        me.rank !== null &&
        me.entry !== null &&
        me.rank > entries.length;
    const hasMobileStickyBar = me !== null && me.rank !== null && me.entry !== null;
    const resetText = formatResetCountdown(period, data?.resets_at ?? null, now);

    return (
        <DashboardLayout>
            <PageShell
                title="Leaderboards"
                eyebrow=""
                description="See who's leading the Rollin community."
                width="wide"
            >
                <div
                    className={`${styles.pageStack} ${
                        hasMobileStickyBar ? styles.withStickyBar : ''
                    }`}
                >
                    {/* (a) Controls row */}
                    <div className={styles.controlsWrap}>
                        <div className={styles.controlsTopRow}>
                            <div
                                className={styles.boardTabs}
                                role="tablist"
                                aria-label="Leaderboard categories"
                            >
                                {BOARD_TABS.map((tab) => {
                                    const selected = board === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            ref={(el) => {
                                                tabRefs.current[tab.key] = el;
                                            }}
                                            id={`leaderboard-tab-${tab.key}`}
                                            type="button"
                                            role="tab"
                                            aria-selected={selected}
                                            aria-controls="leaderboard-panel"
                                            tabIndex={selected ? 0 : -1}
                                            className={`${styles.boardTab} ${
                                                selected ? styles.boardTabActive : ''
                                            }`}
                                            onClick={() => updateQuery({ board: tab.key })}
                                            onKeyDown={(e) => handleTabKeyDown(e, tab.key)}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className={styles.periodGroupWrap}>
                                <div
                                    className={styles.periodSegmented}
                                    role="group"
                                    aria-label="Time period"
                                >
                                    {PERIOD_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            aria-pressed={period === opt.key}
                                            className={`${styles.periodBtn} ${
                                                period === opt.key ? styles.periodBtnActive : ''
                                            }`}
                                            onClick={() => updateQuery({ period: opt.key })}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>

                                {resetText && (
                                    <span className={styles.resetLine}>
                                        <ClockIcon />
                                        <span>{resetText}</span>
                                    </span>
                                )}
                            </div>
                        </div>

                        {board === 'wins' && (
                            <div className={styles.winsSubRow}>
                                <div
                                    className={styles.gameChips}
                                    role="group"
                                    aria-label="Filter by game"
                                >
                                    {GAME_CHIPS.map((chip) => {
                                        const active = game === chip.key;
                                        return (
                                            <button
                                                key={chip.label}
                                                type="button"
                                                aria-pressed={active}
                                                className={`${styles.gameChip} ${
                                                    active ? styles.gameChipActive : ''
                                                }`}
                                                onClick={() => updateQuery({ game: chip.key })}
                                            >
                                                {chip.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className={styles.winsLegend} aria-label="Multiplier color key">
                                    <span className={styles.legendItem}>
                                        <span
                                            className={styles.legendDot}
                                            style={{ backgroundColor: '#6ee7a0' }}
                                        />
                                        &lt; 5x
                                    </span>
                                    <span className={styles.legendItem}>
                                        <span
                                            className={styles.legendDot}
                                            style={{ backgroundColor: '#f5c542' }}
                                        />
                                        5x–19.99x
                                    </span>
                                    <span className={styles.legendItem}>
                                        <span
                                            className={styles.legendDot}
                                            style={{ backgroundColor: '#ff6b8a' }}
                                        />
                                        20x+
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Panel body */}
                    <div
                        id="leaderboard-panel"
                        role="tabpanel"
                        aria-labelledby={`leaderboard-tab-${board}`}
                        className={styles.panelBody}
                    >
                        {loading || authLoading ? (
                            <div className={styles.skeletonStack} aria-label="Loading leaderboards">
                                <div className={styles.skeletonPodium}>
                                    <Skeleton height="190px" borderRadius="20px" />
                                    <Skeleton height="225px" borderRadius="20px" />
                                    <Skeleton height="190px" borderRadius="20px" />
                                </div>
                                <div className={styles.skeletonRows}>
                                    {Array.from({ length: 8 }).map((_, i) => (
                                        <Skeleton key={i} height="58px" borderRadius="14px" />
                                    ))}
                                </div>
                            </div>
                        ) : error ? (
                            <section className={styles.errorCard} role="alert">
                                <p className={styles.errorTitle}>Could not load leaderboards</p>
                                <p className={styles.errorText}>{error}</p>
                                <button
                                    type="button"
                                    className={styles.retryBtn}
                                    onClick={() => void fetchLeaderboard()}
                                >
                                    Retry
                                </button>
                            </section>
                        ) : entries.length === 0 ? (
                            <div className={styles.rankingsGrid}>
                                <section className={styles.emptyCard}>
                                    {period === 'all' ? (
                                        <p className={styles.emptyTitle}>No rankings yet.</p>
                                    ) : (
                                        <>
                                            <p className={styles.emptyTitle}>
                                                A fresh {period === 'week' ? 'week' : 'month'} just
                                                started
                                            </p>
                                            <p className={styles.emptySubtitle}>
                                                {getEmptyPeriodSubtitle(board)}
                                            </p>
                                            <Link href="/games" className={styles.playNowBtn}>
                                                Play now
                                            </Link>
                                        </>
                                    )}
                                </section>
                                <LeaderboardSidebar
                                    board={board}
                                    total={data?.total ?? 0}
                                    me={me}
                                />
                            </div>
                        ) : (
                            <>
                                {/* (b) Podium */}
                                <LeaderboardPodium
                                    entries={topThree}
                                    board={board}
                                    currentUserId={user?.id}
                                />

                                {/* (c) Two-column Rankings + Sidebar */}
                                <div className={styles.rankingsGrid}>
                                    <section
                                        className={styles.rankingsCard}
                                        aria-labelledby="rankings-heading"
                                    >
                                        <div className={styles.rankingsHeader}>
                                            <h2 id="rankings-heading" className={styles.sectionTitle}>
                                                Rankings
                                            </h2>
                                            <span className={styles.totalCount}>
                                                {(data?.total ?? 0).toLocaleString()}{' '}
                                                {(data?.total ?? 0) === 1 ? 'player' : 'players'}
                                            </span>
                                        </div>

                                        {me !== null && me.rank === null && (
                                            <p className={styles.mobileUnrankedNote}>
                                                You&apos;re not ranked yet. Play a round or finish a
                                                challenge to join the board.
                                            </p>
                                        )}

                                        {restEntries.length > 0 || callerOutsideShown ? (
                                            <ol className={styles.rankList}>
                                                {restEntries.map((entry) => (
                                                    <LeaderboardRow
                                                        key={entry.user_id}
                                                        entry={entry}
                                                        board={board}
                                                        isMe={
                                                            user !== null &&
                                                            entry.user_id === user.id
                                                        }
                                                    />
                                                ))}

                                                {callerOutsideShown && me?.entry && (
                                                    <>
                                                        <li
                                                            className={styles.ellipsisDivider}
                                                            aria-hidden="true"
                                                        >
                                                            • • •
                                                        </li>
                                                        <LeaderboardRow
                                                            entry={me.entry}
                                                            board={board}
                                                            isMe
                                                        />
                                                    </>
                                                )}
                                            </ol>
                                        ) : (
                                            <p className={styles.allShownNote}>
                                                All ranked players are shown on the podium above.
                                            </p>
                                        )}
                                    </section>

                                    <LeaderboardSidebar
                                        board={board}
                                        total={data?.total ?? 0}
                                        me={me}
                                    />
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* (d) Mobile sticky Your Position bar */}
                {!loading && !error && <MobilePositionBar board={board} me={me} />}
            </PageShell>
        </DashboardLayout>
    );
}

export default function LeaderboardsPage() {
    return (
        <Suspense
            fallback={
                <DashboardLayout>
                    <PageShell
                        title="Leaderboards"
                        eyebrow=""
                        description="See who's leading the Rollin community."
                        width="wide"
                    >
                        <div className={styles.skeletonStack} aria-label="Loading leaderboards">
                            <div className={styles.skeletonPodium}>
                                <Skeleton height="190px" borderRadius="20px" />
                                <Skeleton height="225px" borderRadius="20px" />
                                <Skeleton height="190px" borderRadius="20px" />
                            </div>
                        </div>
                    </PageShell>
                </DashboardLayout>
            }
        >
            <LeaderboardsContent />
        </Suspense>
    );
}
