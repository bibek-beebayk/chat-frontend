'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { PaidGameModal } from '@/components/games/PaidGameModal';
import { analyticsApi } from '@/lib/analytics';
import { gamesApi } from '@/lib/games';
import {
    GAME_ICONS,
    GAME_ROUTES,
    GAME_STATS,
    GAME_TAGS,
    PLINKO_MODE_LABEL,
    formatRelativeTime,
} from '@/lib/gameMeta';
import { hiloApi } from '@/lib/hilo';
import {
    getFavoriteGameSlugs,
    onFavoriteGamesChanged,
    toggleFavoriteGame,
} from '@/lib/favoriteGames';
import { plinkoApi } from '@/lib/plinko';
import { rocketApi } from '@/lib/rocket';
import { slotsApi } from '@/lib/slots';
import { xpApi } from '@/lib/xp';
import {
    DailyProgressItem,
    Game,
    HiLoHistoryItem,
    PaidGame,
    PlayerGameStats,
    PlinkoRound,
    RecentWin,
    RocketHistoryItem,
    SlotRound,
} from '@/types';
import styles from './page.module.css';

type FilterKey = 'all' | 'popular' | 'new' | 'favorites';

const FILTERS: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'popular', label: 'Popular' },
    { key: 'new', label: 'New' },
    { key: 'favorites', label: 'Favorites' },
];

interface ContinueEntry {
    key: string;
    label: string;
    slug: string;
    href: string;
    createdAt: string;
}

function buildContinueEntries(
    plinkoRounds: PlinkoRound[],
    slotsRounds: SlotRound[],
    rocketRounds: RocketHistoryItem[],
    hiloRounds: HiLoHistoryItem[],
): ContinueEntry[] {
    const entries: ContinueEntry[] = [];

    const byMode = new Map<string, PlinkoRound>();
    for (const round of plinkoRounds) {
        const existing = byMode.get(round.mode);
        if (!existing || new Date(round.created_at) > new Date(existing.created_at)) {
            byMode.set(round.mode, round);
        }
    }
    for (const round of byMode.values()) {
        entries.push({
            key: `plinko-${round.mode}`,
            label: PLINKO_MODE_LABEL[round.mode] || round.mode,
            slug: 'plinko',
            href: GAME_ROUTES.plinko,
            createdAt: round.created_at,
        });
    }

    if (slotsRounds.length > 0) {
        const latest = slotsRounds.reduce((a, b) =>
            new Date(b.created_at) > new Date(a.created_at) ? b : a,
        );
        entries.push({
            key: 'slots',
            label: 'Rollin 3x3',
            slug: 'slots',
            href: GAME_ROUTES.slots,
            createdAt: latest.created_at,
        });
    }

    if (rocketRounds.length > 0) {
        const latest = rocketRounds.reduce((a, b) =>
            new Date(b.created_at) > new Date(a.created_at) ? b : a,
        );
        entries.push({
            key: 'rocket',
            label: 'Rollin Rocket',
            slug: 'rocket',
            href: GAME_ROUTES.rocket,
            createdAt: latest.created_at,
        });
    }

    if (hiloRounds.length > 0) {
        const latest = hiloRounds.reduce((a, b) =>
            new Date(b.created_at) > new Date(a.created_at) ? b : a,
        );
        entries.push({
            key: 'hilo',
            label: 'Rollin Hi-Lo',
            slug: 'hilo',
            href: GAME_ROUTES.hilo,
            createdAt: latest.created_at,
        });
    }

    return entries.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

function formatMultiplier(raw: string | null | undefined): string {
    if (!raw) return '-';
    const trimmed = raw.trim();
    if (trimmed.toLowerCase().endsWith('x')) return trimmed;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return trimmed;
    return `${num.toFixed(1)}x`;
}

export default function GamesPage() {
    const [games, setGames] = useState<Game[]>([]);
    const [loading, setLoading] = useState(true);
    const [continueEntries, setContinueEntries] = useState<ContinueEntry[]>([]);
    const [continueLoading, setContinueLoading] = useState(true);
    const [filter, setFilter] = useState<FilterKey>('all');
    const [favoriteSlugs, setFavoriteSlugs] = useState<string[]>([]);
    const [weekStats, setWeekStats] = useState<PlayerGameStats | null>(null);
    const [dailyChallenge, setDailyChallenge] = useState<DailyProgressItem | null>(null);
    const [latestWinsBySlug, setLatestWinsBySlug] = useState<Record<string, RecentWin>>({});

    // Paid games state (fetched independently)
    const [paidGames, setPaidGames] = useState<PaidGame[]>([]);
    const [paidLoading, setPaidLoading] = useState(true);
    const [paidError, setPaidError] = useState<string | null>(null);
    const [selectedPaidGame, setSelectedPaidGame] = useState<PaidGame | null>(null);
    const paidTriggerRef = useRef<HTMLElement | null>(null);

    const fetchPaidGames = useCallback(async () => {
        setPaidLoading(true);
        setPaidError(null);
        try {
            const list = await gamesApi.listPaid();
            setPaidGames(list);
        } catch (err) {
            setPaidError(err instanceof Error ? err.message : 'Unable to load paid games.');
        } finally {
            setPaidLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchPaidGames();
    }, [fetchPaidGames]);

    const openPaidGameModal = (game: PaidGame, triggerEl: HTMLElement) => {
        paidTriggerRef.current = triggerEl;
        setSelectedPaidGame(game);
        try {
            analyticsApi
                .track({
                    event_type: 'custom',
                    event_name: 'paid_game_open',
                    path: '/games',
                    metadata: { game: game.slug },
                })
                .catch(() => {});
        } catch {
            // Swallow tracking errors
        }
    };

    useEffect(() => {
        setFavoriteSlugs(getFavoriteGameSlugs());
        return onFavoriteGamesChanged(() => setFavoriteSlugs(getFavoriteGameSlugs()));
    }, []);

    useEffect(() => {
        let cancelled = false;
        gamesApi
            .list()
            .then((list) => {
                if (!cancelled) setGames(list);
            })
            .catch(() => {
                if (!cancelled) setGames([]);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        Promise.allSettled([
            plinkoApi.getHistory(),
            slotsApi.getHistory(),
            rocketApi.getHistory(),
            hiloApi.getHistory(),
        ])
            .then(([plinkoRes, slotsRes, rocketRes, hiloRes]) => {
                if (cancelled) return;
                const plinkoRounds = plinkoRes.status === 'fulfilled' ? plinkoRes.value : [];
                const slotsRounds = slotsRes.status === 'fulfilled' ? slotsRes.value : [];
                const rocketRounds = rocketRes.status === 'fulfilled' ? rocketRes.value : [];
                const hiloRounds = hiloRes.status === 'fulfilled' ? hiloRes.value : [];
                setContinueEntries(
                    buildContinueEntries(plinkoRounds, slotsRounds, rocketRounds, hiloRounds),
                );
            })
            .finally(() => {
                if (!cancelled) setContinueLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        gamesApi
            .getStats('week')
            .then((stats) => {
                if (!cancelled) setWeekStats(stats);
            })
            .catch(() => {
                if (!cancelled) setWeekStats(null);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        xpApi
            .getDailyProgress()
            .then((items) => {
                if (cancelled) return;
                const next = items.find((item) => !item.completed) || null;
                setDailyChallenge(next);
            })
            .catch(() => {
                if (!cancelled) setDailyChallenge(null);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (games.length === 0) return;
        let cancelled = false;
        Promise.allSettled(games.map((game) => gamesApi.getRecentWins(game.slug))).then(
            (results) => {
                if (cancelled) return;
                const map: Record<string, RecentWin> = {};
                results.forEach((res, idx) => {
                    if (res.status === 'fulfilled' && res.value.length > 0) {
                        const newest = res.value.reduce((a, b) =>
                            new Date(b.created_at) > new Date(a.created_at) ? b : a,
                        );
                        map[games[idx].slug] = newest;
                    }
                });
                setLatestWinsBySlug(map);
            },
        );
        return () => {
            cancelled = true;
        };
    }, [games]);

    const gamesBySlug = useMemo(() => {
        const map: Record<string, Game> = {};
        for (const game of games) map[game.slug] = game;
        return map;
    }, [games]);

    const featuredGame = useMemo(() => {
        if (games.length === 0) return null;
        return games.find((g) => g.slug === 'rocket') || games[0];
    }, [games]);

    const filteredGames = useMemo(
        () =>
            games.filter((game) => {
                if (filter === 'all') return true;
                if (filter === 'favorites') return favoriteSlugs.includes(game.slug);
                return GAME_TAGS[game.slug] === (filter === 'popular' ? 'Popular' : 'New');
            }),
        [games, filter, favoriteSlugs],
    );

    const recentWinsStrip = useMemo(() => {
        return Object.entries(latestWinsBySlug)
            .map(([slug, win]) => ({
                slug,
                gameName: gamesBySlug[slug]?.name || slug,
                win,
            }))
            .sort(
                (a, b) =>
                    new Date(b.win.created_at).getTime() - new Date(a.win.created_at).getTime(),
            );
    }, [latestWinsBySlug, gamesBySlug]);

    const filterActions = (
        <div className={styles.filterRow} role="group" aria-label="Filter games">
            {FILTERS.map((f) => (
                <button
                    key={f.key}
                    type="button"
                    aria-pressed={filter === f.key}
                    className={`${styles.filterPill} ${
                        filter === f.key ? styles.filterPillActive : ''
                    }`}
                    onClick={() => setFilter(f.key)}
                >
                    {f.label}
                </button>
            ))}
        </div>
    );

    const featuredStats = featuredGame ? GAME_STATS[featuredGame.slug] : undefined;
    const featuredTag = featuredGame ? GAME_TAGS[featuredGame.slug] : undefined;
    const featuredRoute = featuredGame ? GAME_ROUTES[featuredGame.slug] : undefined;

    const challengePercent =
        dailyChallenge && dailyChallenge.target_count > 0
            ? Math.min(
                  100,
                  Math.round((dailyChallenge.current_count / dailyChallenge.target_count) * 100),
              )
            : 0;

    return (
        <DashboardLayout>
            <PageShell
                title="Games"
                description="Play, win and earn Reward Points."
                actions={filterActions}
                width="wide"
            >
                {loading ? (
                    <section className={styles.skeletonGrid} aria-label="Loading games">
                        {Array.from({ length: 4 }).map((_, idx) => (
                            <div key={idx} className={styles.skeletonCard} aria-hidden="true">
                                <div className={styles.skeletonThumb} />
                                <div className={styles.skeletonLineWide} />
                                <div className={styles.skeletonLineShort} />
                                <div className={styles.skeletonBtn} />
                            </div>
                        ))}
                    </section>
                ) : games.length === 0 ? (
                    <div className={styles.emptyState}>
                        No games are available right now. Check back soon.
                    </div>
                ) : (
                    <div className={styles.stack}>
                        {/* Featured Hero */}
                        {featuredGame && (
                            <section className={styles.hero} aria-label="Featured game">
                                <div className={styles.heroArtwork} aria-hidden="true">
                                    {featuredGame.thumbnail ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={featuredGame.thumbnail}
                                            alt=""
                                            className={styles.heroImg}
                                        />
                                    ) : (
                                        <span className={styles.heroFallbackIcon}>
                                            {GAME_ICONS[featuredGame.slug] || '🎮'}
                                        </span>
                                    )}
                                </div>

                                <div className={styles.heroContent}>
                                    {featuredTag === 'New' && (
                                        <span className={styles.heroPill}>Featured &middot; New</span>
                                    )}
                                    <h2 className={styles.heroTitle}>{featuredGame.name}</h2>
                                    {featuredGame.description && (
                                        <p className={styles.heroDesc}>{featuredGame.description}</p>
                                    )}
                                    {featuredStats && (
                                        <>
                                            <p className={styles.heroMaxWin}>
                                                Up to {featuredStats.maxWin}
                                            </p>
                                            <div className={styles.heroChips}>
                                                <span className={styles.heroChip}>
                                                    RTP {featuredStats.rtp}
                                                </span>
                                                <span className={styles.heroChipGold}>
                                                    Max {featuredStats.maxWin}
                                                </span>
                                                <span className={styles.heroChip}>
                                                    {featuredStats.volatility}
                                                </span>
                                            </div>
                                        </>
                                    )}
                                    <div className={styles.heroActions}>
                                        {featuredRoute ? (
                                            <Link href={featuredRoute} className={styles.heroPlayBtn}>
                                                Play now
                                            </Link>
                                        ) : (
                                            <span className={styles.comingSoon}>Coming Soon</span>
                                        )}
                                        <Link
                                            href={`/games/${featuredGame.slug}/details`}
                                            className={styles.heroDetailsBtn}
                                        >
                                            Details
                                        </Link>
                                    </div>
                                </div>
                            </section>
                        )}

                        {/* Your week strip + daily challenge */}
                        {(weekStats || dailyChallenge) && (
                            <section className={styles.weekSection} aria-label="Your week">
                                <div
                                    className={`${styles.weekGrid} ${
                                        !weekStats ? styles.weekGridChallengeOnly : ''
                                    } ${!dailyChallenge ? styles.weekGridStatsOnly : ''}`}
                                >
                                    {weekStats && (
                                        <div className={styles.weekStatsRow}>
                                            <div className={styles.statTile}>
                                                <span className={styles.statLabel}>
                                                    Rounds this week
                                                </span>
                                                <strong className={styles.statValue}>
                                                    {weekStats.rounds_played.toLocaleString()}
                                                </strong>
                                            </div>
                                            <div className={styles.statTile}>
                                                <span className={styles.statLabel}>Wins</span>
                                                <strong className={styles.statValue}>
                                                    {weekStats.total_wins.toLocaleString()}
                                                </strong>
                                            </div>
                                            <div className={styles.statTile}>
                                                <span className={styles.statLabel}>
                                                    Best multiplier
                                                </span>
                                                <strong className={styles.statValueGold}>
                                                    {formatMultiplier(weekStats.highest_multiplier)}
                                                </strong>
                                            </div>
                                        </div>
                                    )}

                                    {dailyChallenge && (
                                        dailyChallenge.action_url ? (
                                            <Link
                                                href={dailyChallenge.action_url}
                                                className={styles.challengeTile}
                                            >
                                                <ChallengeTileInner
                                                    item={dailyChallenge}
                                                    percent={challengePercent}
                                                />
                                            </Link>
                                        ) : (
                                            <div className={styles.challengeTile}>
                                                <ChallengeTileInner
                                                    item={dailyChallenge}
                                                    percent={challengePercent}
                                                />
                                            </div>
                                        )
                                    )}
                                </div>
                            </section>
                        )}

                        {/* Continue playing (hidden while loading) */}
                        {!continueLoading && (
                            <section className={styles.section} aria-label="Continue playing">
                                <h2 className={styles.sectionTitle}>Continue playing</h2>
                                {continueEntries.length === 0 ? (
                                    <p className={styles.continueEmpty}>
                                        Start playing to see your recent games here.
                                    </p>
                                ) : (
                                    <div className={styles.continueGrid}>
                                        {continueEntries.slice(0, 3).map((entry) => {
                                            const thumb = gamesBySlug[entry.slug]?.thumbnail;
                                            return (
                                                <Link
                                                    key={entry.key}
                                                    href={entry.href}
                                                    className={styles.continueTile}
                                                >
                                                    <div
                                                        className={styles.continueThumb}
                                                        aria-hidden="true"
                                                    >
                                                        {thumb ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={thumb}
                                                                alt=""
                                                                loading="lazy"
                                                                className={styles.continueThumbImg}
                                                            />
                                                        ) : (
                                                            <span className={styles.continueIcon}>
                                                                {GAME_ICONS[entry.slug] || '🎮'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className={styles.continueInfo}>
                                                        <span className={styles.continueName}>
                                                            {entry.label}
                                                        </span>
                                                        <span className={styles.continueTime}>
                                                            Last played{' '}
                                                            {formatRelativeTime(entry.createdAt)}
                                                        </span>
                                                    </div>
                                                    <span
                                                        className={styles.continuePlayCircle}
                                                        aria-hidden="true"
                                                    >
                                                        <PlayTriangleIcon />
                                                    </span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>
                        )}

                        {/* All games */}
                        <section className={styles.section} aria-label="All games">
                            <h2 className={styles.sectionTitle}>All games</h2>
                            {filteredGames.length === 0 ? (
                                <div className={styles.filterEmpty}>
                                    {filter === 'favorites'
                                        ? 'No favorites yet.'
                                        : 'No games match this filter.'}
                                </div>
                            ) : (
                                <div className={styles.gamesGrid}>
                                    {filteredGames.map((game) => {
                                        const route = GAME_ROUTES[game.slug];
                                        const tag = GAME_TAGS[game.slug];
                                        const stats = GAME_STATS[game.slug];
                                        const isFav = favoriteSlugs.includes(game.slug);
                                        const lastWin = latestWinsBySlug[game.slug];

                                        const thumbContent = game.thumbnail ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={game.thumbnail}
                                                alt={`${game.name} thumbnail`}
                                                loading="lazy"
                                                className={styles.cardThumbImg}
                                            />
                                        ) : (
                                            <div className={styles.cardThumbFallback} aria-hidden="true">
                                                <span>{GAME_ICONS[game.slug] || '🎮'}</span>
                                            </div>
                                        );

                                        return (
                                            <article key={game.id} className={styles.gameCard}>
                                                <div className={styles.cardMediaWrap}>
                                                    {route ? (
                                                        <Link href={route} className={styles.cardMediaLink}>
                                                            {thumbContent}
                                                        </Link>
                                                    ) : (
                                                        <div className={styles.cardMediaLink}>
                                                            {thumbContent}
                                                        </div>
                                                    )}

                                                    {tag && (
                                                        <span
                                                            className={`${styles.tagBadge} ${
                                                                tag === 'Popular'
                                                                    ? styles.tagPopular
                                                                    : styles.tagNew
                                                            }`}
                                                        >
                                                            {tag}
                                                        </span>
                                                    )}

                                                    <button
                                                        type="button"
                                                        className={`${styles.heartBtn} ${
                                                            isFav ? styles.heartBtnActive : ''
                                                        }`}
                                                        onClick={() => toggleFavoriteGame(game.slug)}
                                                        aria-pressed={isFav}
                                                        aria-label={
                                                            isFav
                                                                ? 'Remove from favorites'
                                                                : 'Add to favorites'
                                                        }
                                                    >
                                                        <HeartIcon filled={isFav} />
                                                    </button>
                                                </div>

                                                <div className={styles.cardBody}>
                                                    {route ? (
                                                        <Link href={route} className={styles.cardTitleLink}>
                                                            <h3 className={styles.cardTitle}>
                                                                {game.name}
                                                            </h3>
                                                        </Link>
                                                    ) : (
                                                        <h3 className={styles.cardTitle}>
                                                            {game.name}
                                                        </h3>
                                                    )}

                                                    <p className={styles.cardDesc}>
                                                        {game.description || '\u00A0'}
                                                    </p>

                                                    {stats && (
                                                        <>
                                                            <div className={styles.cardChipsDesktop}>
                                                                <span className={styles.statChip}>
                                                                    RTP {stats.rtp}
                                                                </span>
                                                                <span className={styles.statChipGold}>
                                                                    Max {stats.maxWin}
                                                                </span>
                                                                <span className={styles.statChip}>
                                                                    {stats.volatility}
                                                                </span>
                                                            </div>
                                                            <p className={styles.cardStatsMobile}>
                                                                RTP {stats.rtp} &middot;{' '}
                                                                <span className={styles.goldInline}>
                                                                    Max {stats.maxWin}
                                                                </span>
                                                            </p>
                                                        </>
                                                    )}

                                                    {lastWin && (
                                                        <p className={styles.lastWinLine}>
                                                            <span
                                                                className={styles.winDot}
                                                                aria-hidden="true"
                                                            />
                                                            <span className={styles.lastWinText}>
                                                                Last win &middot; {lastWin.username}{' '}
                                                                &middot;{' '}
                                                                {formatMultiplier(lastWin.multiplier)}{' '}
                                                                &middot;{' '}
                                                                {formatRelativeTime(lastWin.created_at)}
                                                            </span>
                                                        </p>
                                                    )}

                                                    <div className={styles.cardActions}>
                                                        {route ? (
                                                            <Link
                                                                href={route}
                                                                className={styles.cardPlayBtn}
                                                            >
                                                                Play
                                                            </Link>
                                                        ) : (
                                                            <span className={styles.comingSoon}>
                                                                Coming Soon
                                                            </span>
                                                        )}
                                                        <Link
                                                            href={`/games/${game.slug}/details`}
                                                            className={styles.cardDetailsBtn}
                                                        >
                                                            Details
                                                        </Link>
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {/* Paid games section (hidden when empty) */}
                        {(paidLoading || paidError || paidGames.length > 0) && (
                            <section
                                className={styles.section}
                                aria-labelledby="paid-games-heading"
                            >
                                <div className={styles.paidHeaderRow}>
                                    <h2 id="paid-games-heading" className={styles.sectionTitle}>
                                        Paid games
                                    </h2>
                                    <span className={styles.partnerChip}>Partner downloads</span>
                                </div>
                                <p className={styles.paidHelper}>
                                    Tap a game to get its download link or ask our support team for
                                    help.
                                </p>

                                {paidLoading ? (
                                    <div
                                        className={styles.paidGrid}
                                        aria-label="Loading paid games"
                                    >
                                        {Array.from({ length: 6 }).map((_, idx) => (
                                            <div key={idx} className={styles.paidSkeletonTile}>
                                                <div className={styles.paidSkeletonBox} />
                                                <div className={styles.paidSkeletonName} />
                                                <div className={styles.paidSkeletonCap} />
                                            </div>
                                        ))}
                                    </div>
                                ) : paidError ? (
                                    <div className={styles.paidErrorRow} role="alert">
                                        <div>
                                            <p className={styles.paidErrorTitle}>
                                                Couldn&apos;t load paid games
                                            </p>
                                            <p className={styles.paidErrorText}>
                                                Check your connection and try again.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            className={styles.paidRetryBtn}
                                            onClick={() => void fetchPaidGames()}
                                        >
                                            Retry
                                        </button>
                                    </div>
                                ) : (
                                    <div className={styles.paidGrid}>
                                        {paidGames.map((game) => (
                                            <button
                                                key={game.id}
                                                type="button"
                                                className={styles.paidTile}
                                                aria-haspopup="dialog"
                                                aria-label={`${game.name}, open download options`}
                                                onClick={(e) =>
                                                    openPaidGameModal(game, e.currentTarget)
                                                }
                                            >
                                                <span className={styles.paidLogoBox}>
                                                    {game.thumbnail ? (
                                                        /* eslint-disable-next-line @next/next/no-img-element */
                                                        <img
                                                            src={game.thumbnail}
                                                            alt=""
                                                            loading="lazy"
                                                            className={styles.paidLogoImg}
                                                        />
                                                    ) : (
                                                        <span
                                                            className={styles.paidLogoInitials}
                                                            aria-hidden="true"
                                                        >
                                                            {getGameInitials(game.name)}
                                                        </span>
                                                    )}
                                                    <span
                                                        className={styles.paidDownloadBadge}
                                                        aria-hidden="true"
                                                    >
                                                        <DownloadBadgeIcon />
                                                    </span>
                                                </span>
                                                <span className={styles.paidName}>{game.name}</span>
                                                <span className={styles.paidCaption}>Download</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </section>
                        )}

                        {/* Recent wins strip */}
                        {recentWinsStrip.length > 0 && (
                            <section className={styles.section} aria-label="Recent wins">
                                <h2 className={styles.sectionTitle}>Recent wins</h2>
                                <div className={styles.winsStrip}>
                                    {recentWinsStrip.map(({ slug, gameName, win }) => (
                                        <span
                                            key={`${slug}-${win.username}-${win.created_at}`}
                                            className={styles.winPill}
                                        >
                                            <span className={styles.winDot} aria-hidden="true" />
                                            <strong className={styles.winUser}>{win.username}</strong>
                                            <span className={styles.winGame}>{gameName}</span>
                                            <span className={styles.winMult}>
                                                {formatMultiplier(win.multiplier)}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                )}
            </PageShell>

            <PaidGameModal
                game={selectedPaidGame}
                onClose={() => setSelectedPaidGame(null)}
                returnFocusTo={paidTriggerRef.current}
            />
        </DashboardLayout>
    );
}

function getGameInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function DownloadBadgeIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
    );
}

function ChallengeTileInner({
    item,
    percent,
}: {
    item: DailyProgressItem;
    percent: number;
}) {
    return (
        <>
            <span className={styles.challengeIcon} aria-hidden="true">
                {item.icon || '🎯'}
            </span>
            <div className={styles.challengeBody}>
                <span className={styles.challengeLabel}>{item.label}</span>
                <div
                    className={styles.challengeTrack}
                    role="progressbar"
                    aria-valuenow={item.current_count}
                    aria-valuemin={0}
                    aria-valuemax={item.target_count}
                    aria-label={`${item.label}: ${item.current_count} of ${item.target_count}`}
                >
                    <div
                        className={styles.challengeFill}
                        style={{ width: `${percent}%` }}
                    />
                </div>
                <span className={styles.challengeMeta}>
                    {item.current_count}/{item.target_count} &middot;{' '}
                    <span className={styles.goldInline}>+{item.xp_value} XP</span>
                </span>
            </div>
        </>
    );
}

function HeartIcon({ filled }: { filled: boolean }) {
    return (
        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill={filled ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
    );
}

function PlayTriangleIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="7 4 20 12 7 20 7 4" />
        </svg>
    );
}
