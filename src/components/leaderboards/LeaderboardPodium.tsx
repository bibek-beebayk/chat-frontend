'use client';

import Link from 'next/link';
import { UserAvatar } from '@/components/social/UserAvatar';
import { LeaderboardBoard, LeaderboardEntry } from '@/types';
import {
    GAME_DISPLAY_NAMES,
    formatBoardScore,
    getTierColor,
    getWinMultiplierColor,
    toAvatarUser,
} from './leaderboardUtils';
import styles from './LeaderboardPodium.module.css';

interface LeaderboardPodiumProps {
    entries: LeaderboardEntry[];
    board: LeaderboardBoard;
    currentUserId?: number;
}

export function LeaderboardPodium({ entries, board, currentUserId }: LeaderboardPodiumProps) {
    if (entries.length === 0) return null;

    // Visual order: 2nd, 1st, 3rd (only render slots that exist)
    const ordered: LeaderboardEntry[] = [];
    if (entries[1]) ordered.push(entries[1]);
    if (entries[0]) ordered.push(entries[0]);
    if (entries[2]) ordered.push(entries[2]);

    const gridClass =
        ordered.length === 1
            ? `${styles.podiumList} ${styles.podiumOne}`
            : ordered.length === 2
              ? `${styles.podiumList} ${styles.podiumTwo}`
              : styles.podiumList;

    return (
        <section className={styles.podiumSection} aria-label="Top ranked players">
            <ol className={gridClass}>
                {ordered.map((entry) => {
                    const isFirst = entry.rank === 1;
                    const isSecond = entry.rank === 2;
                    const isMe = currentUserId !== undefined && entry.user_id === currentUserId;
                    const tierColor = getTierColor(entry.tier_slug);
                    const scoreColor =
                        board === 'wins' ? getWinMultiplierColor(entry.score) : undefined;
                    const medal = isFirst ? '🥇' : isSecond ? '🥈' : '🥉';

                    return (
                        <li
                            key={entry.user_id}
                            className={`${styles.podiumCard} ${
                                isFirst
                                    ? styles.firstCard
                                    : isSecond
                                      ? styles.secondCard
                                      : styles.thirdCard
                            } ${isMe ? styles.meCard : ''}`}
                        >
                            {isFirst && (
                                <span className={styles.crown} aria-hidden="true">
                                    👑
                                </span>
                            )}

                            <Link
                                href={`/users/${entry.user_id}`}
                                className={styles.cardLink}
                                aria-label={`Rank #${entry.rank} ${entry.username}, ${formatBoardScore(board, entry.score)}`}
                            >
                                <div className={styles.avatarWrap}>
                                    <div
                                        className={
                                            isFirst ? styles.avatarFirst : styles.avatarOther
                                        }
                                    >
                                        <UserAvatar
                                            user={toAvatarUser(entry)}
                                            size={isFirst ? 96 : 72}
                                        />
                                    </div>
                                    <span className={styles.medalBadge} aria-hidden="true">
                                        {medal} #{entry.rank}
                                    </span>
                                </div>

                                <div className={styles.nameRow}>
                                    <span className={styles.username}>{entry.username}</span>
                                    {isMe && <span className={styles.youPill}>You</span>}
                                </div>

                                <span
                                    className={styles.tierChip}
                                    style={{
                                        borderColor: `${tierColor}55`,
                                        backgroundColor: `${tierColor}1a`,
                                        color: tierColor,
                                    }}
                                >
                                    {entry.tier_label}
                                </span>

                                <strong
                                    className={styles.score}
                                    style={scoreColor ? { color: scoreColor } : undefined}
                                >
                                    {formatBoardScore(board, entry.score)}
                                </strong>

                                {board === 'wins' && entry.game && (
                                    <span className={styles.gameTag}>
                                        {GAME_DISPLAY_NAMES[entry.game] ?? entry.game}
                                    </span>
                                )}
                            </Link>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
