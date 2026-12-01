'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/Skeleton';
import { PlayerGameStats } from '@/types';
import {
    GAME_ROWS,
    StatsRange,
    computeWinRate,
    formatMultiplier,
    formatWinRate,
} from './profileUtils';
import { SectionErrorCard } from './SectionErrorCard';
import styles from './StatsCard.module.css';

interface StatsCardProps {
    range: StatsRange;
    onRangeChange: (next: StatsRange) => void;
    stats: PlayerGameStats | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

const RANGE_TABS: { value: StatsRange; label: string }[] = [
    { value: 'all', label: 'All time' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
];

function getEmptyRangeTitle(range: StatsRange): string {
    if (range === 'week') return 'No rounds this week';
    if (range === 'month') return 'No rounds this month';
    return 'No rounds yet';
}

export function StatsCard({
    range,
    onRangeChange,
    stats,
    loading,
    error,
    onRetry,
}: StatsCardProps) {
    const tabRefs = useRef<Record<StatsRange, HTMLButtonElement | null>>({
        all: null,
        week: null,
        month: null,
    });

    const handleTabKeyDown = (
        event: React.KeyboardEvent<HTMLButtonElement>,
        current: StatsRange
    ) => {
        const order = RANGE_TABS.map((t) => t.value);
        const idx = order.indexOf(current);
        let nextIdx = -1;
        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % order.length;
        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + order.length) % order.length;
        else if (event.key === 'Home') nextIdx = 0;
        else if (event.key === 'End') nextIdx = order.length - 1;

        if (nextIdx !== -1) {
            event.preventDefault();
            const nextVal = order[nextIdx];
            onRangeChange(nextVal);
            tabRefs.current[nextVal]?.focus();
        }
    };

    const isRefetching = loading && stats !== null;

    return (
        <section className={styles.card} aria-labelledby="stats-heading">
            <div className={styles.header}>
                <h2 id="stats-heading" className={styles.title}>
                    Stats
                </h2>

                <div
                    className={styles.segmented}
                    role="tablist"
                    aria-label="Stats time range"
                >
                    {RANGE_TABS.map((tab) => {
                        const selected = range === tab.value;
                        return (
                            <button
                                key={tab.value}
                                ref={(el) => {
                                    tabRefs.current[tab.value] = el;
                                }}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                tabIndex={selected ? 0 : -1}
                                className={`${styles.segBtn} ${
                                    selected ? styles.segBtnActive : ''
                                }`}
                                onClick={() => onRangeChange(tab.value)}
                                onKeyDown={(e) => handleTabKeyDown(e, tab.value)}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {loading && !stats ? (
                <div className={styles.skeletonWrap} aria-label="Loading stats">
                    <div className={styles.tilesGrid}>
                        <Skeleton height="84px" borderRadius="14px" />
                        <Skeleton height="84px" borderRadius="14px" />
                        <Skeleton height="84px" borderRadius="14px" />
                        <Skeleton height="84px" borderRadius="14px" />
                    </div>
                    <div className={styles.skeletonList}>
                        <Skeleton height="58px" borderRadius="12px" />
                        <Skeleton height="58px" borderRadius="12px" />
                        <Skeleton height="58px" borderRadius="12px" />
                        <Skeleton height="58px" borderRadius="12px" />
                    </div>
                </div>
            ) : error && !stats ? (
                <SectionErrorCard thing="stats" onRetry={onRetry} compact />
            ) : stats ? (
                <div
                    className={`${styles.body} ${isRefetching ? styles.bodyDimmed : ''}`}
                    aria-busy={isRefetching}
                >
                    {stats.rounds_played === 0 ? (
                        <div className={styles.emptyState}>
                            <p className={styles.emptyTitle}>{getEmptyRangeTitle(range)}</p>
                            <p className={styles.emptySubtitle}>
                                Play a game to start building your stats.
                            </p>
                            <Link href="/games" className={styles.playNowBtn}>
                                Play now
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className={styles.tilesGrid}>
                                <div className={styles.statTile}>
                                    <span className={styles.tileLabel}>Rounds Played</span>
                                    <strong className={styles.tileValue}>
                                        {stats.rounds_played.toLocaleString()}
                                    </strong>
                                </div>
                                <div className={styles.statTile}>
                                    <span className={styles.tileLabel}>Total Wins</span>
                                    <strong className={styles.tileValue}>
                                        {stats.total_wins.toLocaleString()}
                                    </strong>
                                </div>
                                <div className={styles.statTile}>
                                    <span className={styles.tileLabel}>Win Rate</span>
                                    <strong className={styles.tileValue}>
                                        {formatWinRate(stats.total_wins, stats.rounds_played)}
                                    </strong>
                                </div>
                                <div className={styles.statTile}>
                                    <span className={styles.tileLabel}>Highest Multiplier</span>
                                    <strong className={`${styles.tileValue} ${styles.tileValueGold}`}>
                                        {formatMultiplier(stats.highest_multiplier)}
                                    </strong>
                                </div>
                            </div>

                            {stats.games && (
                                <div className={styles.byGameSection}>
                                    <h3 className={styles.byGameHeading}>By game</h3>
                                    <ol className={styles.gameList}>
                                        {GAME_ROWS.map((row) => {
                                            const g = stats.games?.[row.slug];
                                            const rounds = g?.rounds_played ?? 0;
                                            const wins = g?.total_wins ?? 0;
                                            const pct = computeWinRate(wins, rounds);
                                            const hasRounds = rounds > 0;

                                            return (
                                                <li
                                                    key={row.slug}
                                                    className={`${styles.gameRow} ${
                                                        !hasRounds ? styles.gameRowEmpty : ''
                                                    }`}
                                                >
                                                    <span
                                                        className={styles.gameIcon}
                                                        aria-hidden="true"
                                                    >
                                                        {row.icon}
                                                    </span>

                                                    <div className={styles.gameMain}>
                                                        <div className={styles.gameTopLine}>
                                                            <span className={styles.gameName}>
                                                                {row.name}
                                                            </span>
                                                            <span className={styles.gameSub}>
                                                                {hasRounds
                                                                    ? `${wins.toLocaleString()} / ${rounds.toLocaleString()} wins · ${pct}%`
                                                                    : 'No rounds yet'}
                                                            </span>
                                                        </div>

                                                        {hasRounds && (
                                                            <div
                                                                className={styles.winBarTrack}
                                                                role="progressbar"
                                                                aria-label={`${row.name} win rate`}
                                                                aria-valuenow={pct ?? 0}
                                                                aria-valuemin={0}
                                                                aria-valuemax={100}
                                                            >
                                                                <div
                                                                    className={styles.winBarFill}
                                                                    style={{
                                                                        width: `${pct ?? 0}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className={styles.gameBest}>
                                                        <strong className={styles.bestVal}>
                                                            {hasRounds
                                                                ? formatMultiplier(
                                                                      g?.highest_multiplier
                                                                  )
                                                                : '—'}
                                                        </strong>
                                                        <span className={styles.bestLabel}>
                                                            BEST
                                                        </span>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>
                            )}
                        </>
                    )}
                </div>
            ) : null}
        </section>
    );
}
