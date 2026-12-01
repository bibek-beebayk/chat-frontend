'use client';

import Link from 'next/link';
import { UserAvatar } from '@/components/social/UserAvatar';
import { LeaderboardBoard, LeaderboardMe } from '@/types';
import {
    formatBoardScore,
    formatGapText,
    getTierColor,
    toAvatarUser,
} from './leaderboardUtils';
import styles from './LeaderboardSidebar.module.css';

interface LeaderboardSidebarProps {
    board: LeaderboardBoard;
    total: number;
    me: LeaderboardMe | null;
}

export function LeaderboardSidebar({ board, total, me }: LeaderboardSidebarProps) {
    const myEntry = me?.entry ?? null;
    const myRank = me?.rank ?? null;
    const myScoreNum = Number(me?.score ?? 0);
    const gapNum = me?.gap_to_next !== null && me?.gap_to_next !== undefined ? Number(me.gap_to_next) : 0;
    const denom = myScoreNum + gapNum;
    const progressPct = denom > 0 ? Math.min(100, Math.max(0, Math.round((myScoreNum / denom) * 100))) : 0;

    return (
        <aside className={styles.sidebarStack} aria-label="Your standing and climbing tips">
            {me !== null && (
                <section className={styles.positionCard} aria-label="Your position">
                    <span className={styles.cardEyebrow}>Your position</span>

                    {myRank !== null && myEntry ? (
                        <>
                            <div className={styles.rankHeadline}>
                                <strong className={styles.bigRank}>#{myRank.toLocaleString()}</strong>
                                <span className={styles.ofTotal}>
                                    of {total.toLocaleString()}{' '}
                                    {total === 1 ? 'player' : 'players'}
                                </span>
                            </div>

                            <div className={styles.profileRow}>
                                <UserAvatar user={toAvatarUser(myEntry)} size={44} />
                                <div className={styles.profileText}>
                                    <span className={styles.username}>{myEntry.username}</span>
                                    <span
                                        className={styles.tierChip}
                                        style={{
                                            borderColor: `${getTierColor(myEntry.tier_slug)}55`,
                                            backgroundColor: `${getTierColor(myEntry.tier_slug)}1a`,
                                            color: getTierColor(myEntry.tier_slug),
                                        }}
                                    >
                                        {myEntry.tier_label}
                                    </span>
                                </div>
                                <strong className={styles.myScore}>
                                    {formatBoardScore(board, myEntry.score)}
                                </strong>
                            </div>

                            {myRank === 1 ? (
                                <p className={styles.leaderBadge}>👑 You&apos;re #1</p>
                            ) : (
                                me.gap_to_next !== null && (
                                    <div className={styles.progressBlock}>
                                        <div
                                            className={styles.progressTrack}
                                            role="progressbar"
                                            aria-label={`Progress to pass rank #${myRank - 1}`}
                                            aria-valuenow={progressPct}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                        >
                                            <div
                                                className={styles.progressFill}
                                                style={{ width: `${progressPct}%` }}
                                            />
                                        </div>
                                        <p className={styles.gapLine}>
                                            {formatGapText(board, me.gap_to_next)} to pass #
                                            {(myRank - 1).toLocaleString()}
                                        </p>
                                    </div>
                                )
                            )}
                        </>
                    ) : (
                        <p className={styles.unrankedText}>
                            You&apos;re not ranked yet. Play a round or finish a challenge to join
                            the board.
                        </p>
                    )}
                </section>
            )}

            <section className={styles.climbCard} aria-labelledby="how-to-climb-heading">
                <h2 id="how-to-climb-heading" className={styles.climbTitle}>
                    How to climb
                </h2>
                <ul className={styles.climbList}>
                    <li>
                        <Link href="/games" className={styles.climbLink}>
                            <span className={styles.climbIcon} aria-hidden="true">
                                🎮
                            </span>
                            <span className={styles.climbLabel}>Play game rounds</span>
                            <span className={styles.climbArrow} aria-hidden="true">
                                →
                            </span>
                        </Link>
                    </li>
                    <li>
                        <Link href="/challenges" className={styles.climbLink}>
                            <span className={styles.climbIcon} aria-hidden="true">
                                🎯
                            </span>
                            <span className={styles.climbLabel}>Complete challenges</span>
                            <span className={styles.climbArrow} aria-hidden="true">
                                →
                            </span>
                        </Link>
                    </li>
                    <li>
                        <Link href="/rewards" className={styles.climbLink}>
                            <span className={styles.climbIcon} aria-hidden="true">
                                🔥
                            </span>
                            <span className={styles.climbLabel}>Keep your login streak</span>
                            <span className={styles.climbArrow} aria-hidden="true">
                                →
                            </span>
                        </Link>
                    </li>
                </ul>
            </section>
        </aside>
    );
}
