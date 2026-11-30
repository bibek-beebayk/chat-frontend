'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { gamesApi } from '@/lib/games';
import {
    GAME_ICONS,
    GAME_ROUTES,
    GAME_STATS,
    GAME_TAGS,
    formatRelativeTime,
} from '@/lib/gameMeta';
import {
    getFavoriteGameSlugs,
    onFavoriteGamesChanged,
    toggleFavoriteGame,
} from '@/lib/favoriteGames';
import { hiloApi } from '@/lib/hilo';
import { plinkoApi } from '@/lib/plinko';
import { rocketApi } from '@/lib/rocket';
import { slotsApi } from '@/lib/slots';
import { Game, RecentWin } from '@/types';
import styles from './page.module.css';

interface HighlightChip {
    emoji: string;
    label: string;
}

interface HowItWorksStep {
    title: string;
    description: string;
}

interface ActivitySummary {
    lastPlayedAt: string | null;
    roundCount: number;
    bestMultiplier: number | null;
}

const GAME_HIGHLIGHTS: Record<string, HighlightChip[]> = {
    rocket: [
        { emoji: '⚡', label: 'Fast action' },
        { emoji: '🎯', label: 'Auto cash out' },
        { emoji: '🚀', label: 'Epic wins' },
    ],
    hilo: [
        { emoji: '🃏', label: 'Quick picks' },
        { emoji: '📈', label: 'Risk and climb' },
        { emoji: '💰', label: 'Cash out anytime' },
    ],
    slots: [
        { emoji: '🎰', label: '3x3 reels' },
        { emoji: '✨', label: '5 paylines' },
        { emoji: '🏆', label: 'Big wins' },
    ],
    plinko: [
        { emoji: '🎚️', label: 'Adjustable risk' },
        { emoji: '🔴', label: 'Classic & Free Drop' },
        { emoji: '💎', label: `Up to ${GAME_STATS.plinko.maxWin}` },
    ],
};

const GAME_STEPS: Record<string, HowItWorksStep[]> = {
    rocket: [
        {
            title: 'Place your bet',
            description: 'Choose a wager and optionally set an auto cash-out target.',
        },
        {
            title: 'Watch it climb',
            description: 'The multiplier rises continuously as the rocket launches.',
        },
        {
            title: 'Cash out in time',
            description: 'Cash out before the crash to lock in your win.',
        },
    ],
    hilo: [
        {
            title: 'Place your bet',
            description: 'Pick your wager to deal the starting face-up card.',
        },
        {
            title: 'Guess higher or lower',
            description: 'Each right call climbs your multiplier; equal cards push.',
        },
        {
            title: 'Cash out anytime',
            description: 'Lock in your payout whenever you want before a wrong guess.',
        },
    ],
    slots: [
        {
            title: 'Pick your bet',
            description: 'Choose a wager preset or enter your own stake.',
        },
        {
            title: 'Spin the reels',
            description: 'All three 3x3 reels spin and settle into place.',
        },
        {
            title: 'Match to win',
            description: 'Matching symbols across the 5 paylines pay out instantly.',
        },
    ],
    plinko: [
        {
            title: 'Choose wager and risk',
            description: 'Pick Classic or Free Drop mode, your wager, and risk level.',
        },
        {
            title: 'Drop the ball',
            description: 'Release the ball, or aim your drop position in Free Drop.',
        },
        {
            title: 'Land on a multiplier',
            description: 'The ball bounces through the pegs into a payout slot.',
        },
    ],
};

async function fetchActivityForSlug(slug: string): Promise<ActivitySummary | null> {
    if (slug === 'plinko') {
        const rounds = await plinkoApi.getHistory();
        if (rounds.length === 0) return { lastPlayedAt: null, roundCount: 0, bestMultiplier: null };
        const sorted = [...rounds].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        const best = rounds.reduce((max, r) => Math.max(max, Number(r.multiplier) || 0), 0);
        return {
            lastPlayedAt: sorted[0].created_at,
            roundCount: rounds.length,
            bestMultiplier: best > 0 ? best : null,
        };
    }

    if (slug === 'slots') {
        const rounds = await slotsApi.getHistory();
        if (rounds.length === 0) return { lastPlayedAt: null, roundCount: 0, bestMultiplier: null };
        const sorted = [...rounds].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        const best = rounds.reduce((max, r) => Math.max(max, Number(r.total_multiplier) || 0), 0);
        return {
            lastPlayedAt: sorted[0].created_at,
            roundCount: rounds.length,
            bestMultiplier: best > 0 ? best : null,
        };
    }

    if (slug === 'rocket') {
        const rounds = await rocketApi.getHistory();
        if (rounds.length === 0) return { lastPlayedAt: null, roundCount: 0, bestMultiplier: null };
        const sorted = [...rounds].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        const best = rounds.reduce((max, r) => {
            if (r.status !== 'cashed_out' || !r.result_multiplier) return max;
            return Math.max(max, Number(r.result_multiplier) || 0);
        }, 0);
        return {
            lastPlayedAt: sorted[0].created_at,
            roundCount: rounds.length,
            bestMultiplier: best > 0 ? best : null,
        };
    }

    if (slug === 'hilo') {
        const rounds = await hiloApi.getHistory();
        if (rounds.length === 0) return { lastPlayedAt: null, roundCount: 0, bestMultiplier: null };
        const sorted = [...rounds].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        const best = rounds.reduce((max, r) => {
            if (r.status !== 'cashed_out') return max;
            return Math.max(max, Number(r.multiplier) || 0);
        }, 0);
        return {
            lastPlayedAt: sorted[0].created_at,
            roundCount: rounds.length,
            bestMultiplier: best > 0 ? best : null,
        };
    }

    return null;
}

function getMultiplierTierClass(multiplier: number): string {
    if (multiplier >= 20) return styles.multPink;
    if (multiplier >= 5) return styles.multGold;
    return styles.multGreen;
}

export default function GameDetailsPage() {
    const router = useRouter();
    const params = useParams();
    const slug = typeof params.slug === 'string' ? params.slug : '';
    const { user } = useAuth();

    const [allGames, setAllGames] = useState<Game[]>([]);
    const [loading, setLoading] = useState(true);
    const [wins, setWins] = useState<RecentWin[]>([]);
    const [winsLoading, setWinsLoading] = useState(true);
    const [showAllWins, setShowAllWins] = useState(false);
    const [isFavorited, setIsFavorited] = useState(false);
    const [activity, setActivity] = useState<ActivitySummary | null>(null);
    const [activityFailed, setActivityFailed] = useState(false);
    const [activityLoading, setActivityLoading] = useState(true);

    useEffect(() => {
        setIsFavorited(getFavoriteGameSlugs().includes(slug));
        return onFavoriteGamesChanged(() => {
            setIsFavorited(getFavoriteGameSlugs().includes(slug));
        });
    }, [slug]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        gamesApi
            .list()
            .then((games) => {
                if (!cancelled) setAllGames(games);
            })
            .catch(() => {
                if (!cancelled) setAllGames([]);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [slug]);

    useEffect(() => {
        if (!slug) return;
        let cancelled = false;
        setWinsLoading(true);
        setShowAllWins(false);
        gamesApi
            .getRecentWins(slug)
            .then((data) => {
                if (!cancelled) setWins(data);
            })
            .catch(() => {
                if (!cancelled) setWins([]);
            })
            .finally(() => {
                if (!cancelled) setWinsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [slug]);

    useEffect(() => {
        if (!slug) return;
        let cancelled = false;
        setActivityLoading(true);
        setActivityFailed(false);
        fetchActivityForSlug(slug)
            .then((summary) => {
                if (!cancelled) setActivity(summary);
            })
            .catch(() => {
                if (!cancelled) {
                    setActivity(null);
                    setActivityFailed(true);
                }
            })
            .finally(() => {
                if (!cancelled) setActivityLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [slug]);

    const game = useMemo(
        () => allGames.find((g) => g.slug === slug) || null,
        [allGames, slug],
    );

    const moreGames = useMemo(
        () => allGames.filter((g) => g.slug !== slug).slice(0, 3),
        [allGames, slug],
    );

    const biggestWin = useMemo(() => {
        if (wins.length === 0) return null;
        return wins.reduce(
            (max, w) => Math.max(max, Number(w.multiplier) || 0),
            0,
        );
    }, [wins]);

    const handleBack = () => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            router.back();
        } else {
            router.push('/games');
        }
    };

    const handleToggleFavorite = () => {
        setIsFavorited(toggleFavoriteGame(slug));
    };

    const playRoute = GAME_ROUTES[slug];
    const tag = GAME_TAGS[slug];
    const stats = GAME_STATS[slug];
    const highlights = GAME_HIGHLIGHTS[slug];
    const steps = GAME_STEPS[slug];
    const visibleWins = showAllWins ? wins : wins.slice(0, 6);
    const showActivitySection =
        !activityFailed && (activityLoading || activity !== null);

    return (
        <DashboardLayout>
            <main className={styles.main}>
                {/* Top bar: back button (left) + favorite heart (right), no title */}
                <header className={styles.topBar}>
                    <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={handleBack}
                        aria-label="Go back"
                    >
                        <BackIcon />
                    </button>
                    <button
                        type="button"
                        className={`${styles.iconBtn} ${
                            isFavorited ? styles.iconBtnActive : ''
                        }`}
                        onClick={handleToggleFavorite}
                        aria-label={
                            isFavorited ? 'Remove from favorites' : 'Add to favorites'
                        }
                        aria-pressed={isFavorited}
                    >
                        <HeartIcon filled={isFavorited} />
                    </button>
                </header>

                {loading ? (
                    <div className={styles.skeletonLayout} aria-label="Loading game details">
                        <div className={styles.skeletonHero} aria-hidden="true">
                            <div className={styles.skeletonHeroArt} />
                            <div className={styles.skeletonHeroBody}>
                                <div className={styles.skeletonTitle} />
                                <div className={styles.skeletonLine} />
                                <div className={styles.skeletonLineShort} />
                                <div className={styles.skeletonBigStat} />
                                <div className={styles.skeletonButton} />
                            </div>
                        </div>
                        <div className={styles.skeletonRows} aria-hidden="true">
                            {Array.from({ length: 4 }).map((_, idx) => (
                                <div key={idx} className={styles.skeletonRow} />
                            ))}
                        </div>
                    </div>
                ) : !game ? (
                    <div className={styles.emptyState}>Game not found.</div>
                ) : (
                    <div className={styles.layout}>
                        {/* Hero */}
                        <section className={styles.hero} aria-label={game.name}>
                            <div className={styles.heroArt}>
                                {game.thumbnail ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={game.thumbnail}
                                        alt={`${game.name} thumbnail`}
                                        className={styles.heroImg}
                                    />
                                ) : (
                                    <span className={styles.heroFallback} aria-hidden="true">
                                        {GAME_ICONS[slug] || '🎮'}
                                    </span>
                                )}
                            </div>

                            <div className={styles.heroInfo}>
                                <div className={styles.titleRow}>
                                    <h1 className={styles.gameName}>{game.name}</h1>
                                    {tag && (
                                        <span
                                            className={`${styles.tag} ${
                                                tag === 'New' ? styles.tagNew : styles.tagPopular
                                            }`}
                                        >
                                            {tag}
                                        </span>
                                    )}
                                </div>

                                {game.description && (
                                    <p className={styles.description}>{game.description}</p>
                                )}

                                {highlights && highlights.length > 0 && (
                                    <div className={styles.highlightRow}>
                                        {highlights.map((chip) => (
                                            <span key={chip.label} className={styles.highlightChip}>
                                                <span aria-hidden="true">{chip.emoji}</span>
                                                <span>{chip.label}</span>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {stats && (
                                    <div className={styles.statsBlock}>
                                        <div className={styles.maxWinBlock}>
                                            <span className={styles.maxWinLabel}>MAX WIN</span>
                                            <strong className={styles.maxWinValue}>
                                                {stats.maxWin}
                                            </strong>
                                        </div>
                                        <div className={styles.metaChips}>
                                            <span
                                                className={styles.metaChip}
                                                title="Return to player: the long-run share of wagers paid back."
                                            >
                                                RTP {stats.rtp}
                                            </span>
                                            <span className={styles.metaChip}>
                                                {stats.volatility} volatility
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <div className={styles.playRow}>
                                    {playRoute ? (
                                        <Link href={playRoute} className={styles.playBtn}>
                                            <PlayIcon />
                                            <span>Play Now</span>
                                        </Link>
                                    ) : (
                                        <button
                                            type="button"
                                            className={styles.comingSoonBtn}
                                            disabled
                                        >
                                            Coming soon
                                        </button>
                                    )}
                                    {activity?.lastPlayedAt && (
                                        <span className={styles.lastPlayedNote}>
                                            Last played {formatRelativeTime(activity.lastPlayedAt)}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* Two columns on desktop (8/4): How it works + Your activity */}
                        {(steps || showActivitySection) && (
                            <div
                                className={`${styles.infoGrid} ${
                                    !showActivitySection ? styles.infoGridSingle : ''
                                } ${!steps ? styles.infoGridSingle : ''}`}
                            >
                                {steps && (
                                    <section className={styles.howSection} aria-label="How it works">
                                        <h2 className={styles.sectionTitle}>How it works</h2>
                                        <ol className={styles.stepsGrid}>
                                            {steps.map((step, index) => (
                                                <li key={step.title} className={styles.stepCard}>
                                                    <span className={styles.stepNum} aria-hidden="true">
                                                        {index + 1}
                                                    </span>
                                                    <h3 className={styles.stepTitle}>{step.title}</h3>
                                                    <p className={styles.stepDesc}>
                                                        {step.description}
                                                    </p>
                                                </li>
                                            ))}
                                        </ol>
                                    </section>
                                )}

                                {showActivitySection && (
                                    <section
                                        className={styles.activitySection}
                                        aria-label="Your activity"
                                    >
                                        <h2 className={styles.sectionTitle}>Your activity</h2>
                                        {activityLoading ? (
                                            <div className={styles.activityTiles} aria-hidden="true">
                                                <div className={styles.skeletonMiniTile} />
                                                <div className={styles.skeletonMiniTile} />
                                                <div className={styles.skeletonMiniTile} />
                                            </div>
                                        ) : !activity || activity.roundCount === 0 ? (
                                            <div className={styles.activityEmpty}>
                                                Play your first round to see your activity here.
                                            </div>
                                        ) : (
                                            <div className={styles.activityTiles}>
                                                <div className={styles.activityTile}>
                                                    <span className={styles.activityLabel}>
                                                        Last played
                                                    </span>
                                                    <strong className={styles.activityValue}>
                                                        {activity.lastPlayedAt
                                                            ? formatRelativeTime(
                                                                  activity.lastPlayedAt,
                                                              )
                                                            : '-'}
                                                    </strong>
                                                </div>
                                                <div className={styles.activityTile}>
                                                    <span className={styles.activityLabel}>
                                                        Recent rounds
                                                    </span>
                                                    <strong className={styles.activityValue}>
                                                        {activity.roundCount}
                                                    </strong>
                                                </div>
                                                <div className={styles.activityTile}>
                                                    <span className={styles.activityLabel}>Best</span>
                                                    <strong className={styles.activityValueGold}>
                                                        {activity.bestMultiplier != null
                                                            ? `${activity.bestMultiplier.toFixed(2)}x`
                                                            : '-'}
                                                    </strong>
                                                </div>
                                            </div>
                                        )}
                                    </section>
                                )}
                            </div>
                        )}

                        {/* Recent wins */}
                        <section className={styles.winsSection} aria-label="Recent wins">
                            <div className={styles.winsHeader}>
                                <h2 className={styles.sectionTitle}>Recent wins</h2>
                                <div className={styles.legend} aria-label="Multiplier legend">
                                    <span className={styles.legendItem}>
                                        <span className={`${styles.legendDot} ${styles.dotGreen}`} />
                                        under 5x
                                    </span>
                                    <span className={styles.legendItem}>
                                        <span className={`${styles.legendDot} ${styles.dotGold}`} />
                                        5-20x
                                    </span>
                                    <span className={styles.legendItem}>
                                        <span className={`${styles.legendDot} ${styles.dotPink}`} />
                                        20x+
                                    </span>
                                </div>
                            </div>

                            {winsLoading ? (
                                <div className={styles.winsSkeletonGrid} aria-label="Loading recent wins">
                                    {Array.from({ length: 4 }).map((_, idx) => (
                                        <div key={idx} className={styles.skeletonRow} aria-hidden="true" />
                                    ))}
                                </div>
                            ) : wins.length === 0 ? (
                                <p className={styles.emptyWins}>
                                    No recent wins yet - be the first!
                                </p>
                            ) : (
                                <>
                                    {biggestWin != null && biggestWin > 0 && (
                                        <div className={styles.summaryStrip}>
                                            <div className={styles.summaryTile}>
                                                <span className={styles.summaryLabel}>
                                                    Biggest win
                                                </span>
                                                <strong className={styles.summaryValue}>
                                                    {biggestWin.toFixed(2)}x
                                                </strong>
                                            </div>
                                        </div>
                                    )}

                                    <ul className={styles.winsList}>
                                        {visibleWins.map((win, index) => {
                                            const mult = Number(win.multiplier) || 0;
                                            const isOwn =
                                                Boolean(user?.username) &&
                                                win.username === user?.username;
                                            return (
                                                <li
                                                    key={`${win.username}-${win.created_at}-${index}`}
                                                    className={`${styles.winRow} ${
                                                        isOwn ? styles.winRowOwn : ''
                                                    }`}
                                                >
                                                    <span
                                                        className={styles.winAvatar}
                                                        aria-hidden="true"
                                                    >
                                                        {win.username.charAt(0).toUpperCase()}
                                                    </span>
                                                    <span className={styles.winNameWrap}>
                                                        <span className={styles.winName}>
                                                            {win.username}
                                                        </span>
                                                        {isOwn && (
                                                            <span className={styles.youPill}>
                                                                You
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span
                                                        className={`${styles.winMultiplier} ${getMultiplierTierClass(
                                                            mult,
                                                        )}`}
                                                    >
                                                        {mult.toFixed(2)}x
                                                    </span>
                                                    <span className={styles.winTime}>
                                                        {formatRelativeTime(win.created_at)}
                                                    </span>
                                                </li>
                                            );
                                        })}
                                    </ul>

                                    {wins.length > 6 && (
                                        <button
                                            type="button"
                                            className={styles.showAllBtn}
                                            aria-expanded={showAllWins}
                                            onClick={() => setShowAllWins((prev) => !prev)}
                                        >
                                            {showAllWins
                                                ? 'Show fewer wins'
                                                : `Show all wins (${wins.length})`}
                                        </button>
                                    )}
                                </>
                            )}
                        </section>

                        {/* More games */}
                        {moreGames.length > 0 && (
                            <section className={styles.moreSection} aria-label="More games">
                                <h2 className={styles.sectionTitle}>More games</h2>
                                <div className={styles.moreGrid}>
                                    {moreGames.map((other) => {
                                        const otherStats = GAME_STATS[other.slug];
                                        return (
                                            <Link
                                                key={other.id}
                                                href={`/games/${other.slug}/details`}
                                                className={styles.moreTile}
                                            >
                                                <div
                                                    className={styles.moreThumb}
                                                    aria-hidden="true"
                                                >
                                                    {other.thumbnail ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img
                                                            src={other.thumbnail}
                                                            alt=""
                                                            loading="lazy"
                                                            className={styles.moreThumbImg}
                                                        />
                                                    ) : (
                                                        <span className={styles.moreThumbIcon}>
                                                            {GAME_ICONS[other.slug] || '🎮'}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className={styles.moreInfo}>
                                                    <span className={styles.moreName}>
                                                        {other.name}
                                                    </span>
                                                    {otherStats && (
                                                        <span className={styles.moreMeta}>
                                                            Max{' '}
                                                            <span className={styles.goldInline}>
                                                                {otherStats.maxWin}
                                                            </span>{' '}
                                                            &middot; RTP {otherStats.rtp}
                                                        </span>
                                                    )}
                                                </div>
                                                <span
                                                    className={styles.morePlayIcon}
                                                    aria-hidden="true"
                                                >
                                                    <PlayIcon />
                                                </span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </section>
                        )}
                    </div>
                )}

                {/* Mobile sticky Play bar fixed above MobileBottomNav */}
                {!loading && game && (
                    <div className={styles.mobileStickyBar}>
                        {playRoute ? (
                            <Link href={playRoute} className={styles.mobileStickyPlayBtn}>
                                <PlayIcon />
                                <span>Play {game.name}</span>
                            </Link>
                        ) : (
                            <button
                                type="button"
                                className={styles.mobileStickyDisabledBtn}
                                disabled
                            >
                                Coming soon
                            </button>
                        )}
                    </div>
                )}
            </main>
        </DashboardLayout>
    );
}

function BackIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
        </svg>
    );
}

function HeartIcon({ filled }: { filled: boolean }) {
    return (
        <svg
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

function PlayIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="7 4 20 12 7 20 7 4" />
        </svg>
    );
}
