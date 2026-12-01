'use client';

import Link from 'next/link';
import { UserAvatar } from '@/components/social/UserAvatar';
import { LeaderboardBoard, LeaderboardMe } from '@/types';
import { formatBoardScore, formatGapText, toAvatarUser } from './leaderboardUtils';
import styles from './MobilePositionBar.module.css';

interface MobilePositionBarProps {
    board: LeaderboardBoard;
    me: LeaderboardMe | null;
}

export function MobilePositionBar({ board, me }: MobilePositionBarProps) {
    if (!me || me.rank === null || !me.entry) return null;

    return (
        <div className={styles.stickyBar} role="region" aria-label="Your leaderboard position">
            <span className={styles.rank}>#{me.rank.toLocaleString()}</span>
            <UserAvatar user={toAvatarUser(me.entry)} size={36} />
            <div className={styles.info}>
                <span className={styles.primary}>
                    You · {formatBoardScore(board, me.entry.score)}
                </span>
                <span className={styles.secondary}>
                    {me.rank === 1
                        ? "You're #1"
                        : me.gap_to_next !== null
                          ? `${formatGapText(board, me.gap_to_next)} to pass #${(me.rank - 1).toLocaleString()}`
                          : ''}
                </span>
            </div>
            <Link href="/games" className={styles.climbBtn}>
                Climb
            </Link>
        </div>
    );
}
