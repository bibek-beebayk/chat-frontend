'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { gamesApi } from '@/lib/games';
import { PlinkoRound, SlotRound } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { buildRecentGameEntries, formatRelativeTime } from './recentGames';
import { GamepadIcon } from './HomeIcons';
import styles from './ContinuePlayingCard.module.css';

interface ContinuePlayingCardProps {
    plinkoRounds: PlinkoRound[] | null;
    slotsRounds: SlotRound[] | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

export function ContinuePlayingCard({
    plinkoRounds,
    slotsRounds,
    loading,
    error,
    onRetry,
}: ContinuePlayingCardProps) {
    const hasAnyData = plinkoRounds !== null || slotsRounds !== null;
    const entries = buildRecentGameEntries(plinkoRounds, slotsRounds).slice(0, 2);

    const [thumbnails, setThumbnails] = useState<Record<string, string | null>>({});

    useEffect(() => {
        gamesApi
            .list()
            .then((games) => {
                const map: Record<string, string | null> = {};
                for (const game of games) map[game.slug] = game.thumbnail;
                setThumbnails(map);
            })
            .catch(() => {});
    }, []);

    return (
        <section className={styles.card} aria-label="Continue playing">
            <div className={styles.header}>
                <h2 className={styles.heading}>Continue playing</h2>
                <Link href="/games" className={styles.headerLink}>
                    All games
                </Link>
            </div>

            {loading && !hasAnyData ? (
                <div className={styles.tilesGrid}>
                    <Skeleton height="220px" borderRadius="22px" />
                    <Skeleton height="220px" borderRadius="22px" />
                </div>
            ) : error && !hasAnyData ? (
                <div className={styles.emptyState}>
                    <p className={styles.errorText}>Unable to load recent games.</p>
                    <button type="button" className={styles.retryBtn} onClick={onRetry}>
                        Retry
                    </button>
                </div>
            ) : entries.length === 0 ? (
                <div className={styles.emptyState}>
                    <span className={styles.emptyIcon} aria-hidden="true">
                        <GamepadIcon size={24} />
                    </span>
                    <p className={styles.emptyText}>Start playing to see your recent games here.</p>
                    <Link href="/games" className={styles.exploreLink}>
                        Explore games
                    </Link>
                </div>
            ) : (
                <div className={styles.tilesGrid}>
                    {entries.map((entry) => {
                        const thumbnail = thumbnails[entry.slug];
                        const fallbackClass =
                            entry.slug === 'slots'
                                ? styles.fallbackSlots
                                : entry.slug === 'plinko'
                                  ? styles.fallbackPlinko
                                  : styles.fallbackNeutral;

                        return (
                            <Link key={entry.key} href={entry.href} className={`${styles.tile} ${!thumbnail ? fallbackClass : ''}`}>
                                {thumbnail ? (
                                    <>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={thumbnail} alt="" className={styles.coverImg} />
                                        <span className={styles.coverScrim} aria-hidden="true" />
                                    </>
                                ) : entry.slug === 'slots' ? (
                                    <span className={styles.slotsPattern} aria-hidden="true">
                                        {Array.from({ length: 9 }).map((_, idx) => (
                                            <span key={idx} className={styles.slotsSquare} />
                                        ))}
                                    </span>
                                ) : null}

                                <div className={styles.tileFooter}>
                                    <div className={styles.tileInfo}>
                                        <span className={styles.gameName}>{entry.label}</span>
                                        <span className={styles.lastPlayed}>
                                            Last played {formatRelativeTime(entry.createdAt)}
                                        </span>
                                    </div>
                                    <span className={styles.playPill}>Play</span>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
