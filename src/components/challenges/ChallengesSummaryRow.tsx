'use client';

import { DailyProgressItem, XpStatus } from '@/types';
import { describeChallengeTiming } from '@/lib/xp';
import styles from './ChallengesSummaryRow.module.css';

interface ChallengesSummaryRowProps {
    dailyItems: DailyProgressItem[];
    weeklyItems: DailyProgressItem[];
    xpStatus: XpStatus | null;
    nextRankLabel: string | null;
    now: Date;
}

function getEarliestReset(items: DailyProgressItem[]): string | null {
    if (items.length === 0) return null;
    return items.reduce((earliest, item) =>
        new Date(item.resets_at).getTime() < new Date(earliest.resets_at).getTime()
            ? item
            : earliest,
    ).resets_at;
}

function stripTimingPrefix(timing: string): string {
    return timing.replace(/^(Resets|Ends)\s+in\s+/i, '');
}

export function ChallengesSummaryRow({
    dailyItems,
    weeklyItems,
    xpStatus,
    nextRankLabel,
    now,
}: ChallengesSummaryRowProps) {
    const dailyTotal = dailyItems.length;
    const dailyDone = dailyItems.filter((i) => i.completed).length;
    const allDailyDone = dailyTotal > 0 && dailyDone === dailyTotal;
    const remainingDailyXp = dailyItems
        .filter((i) => !i.completed)
        .reduce((sum, i) => sum + i.xp_value, 0);
    const dailyPercent = dailyTotal > 0 ? Math.round((dailyDone / dailyTotal) * 100) : 0;

    const earliestDaily = getEarliestReset(dailyItems);
    const earliestWeekly = getEarliestReset(weeklyItems);

    const dailyCountdown = earliestDaily
        ? stripTimingPrefix(describeChallengeTiming('daily', earliestDaily, now))
        : null;
    const weeklyTiming = earliestWeekly
        ? describeChallengeTiming('weekly', earliestWeekly, now)
        : null;

    const showResetCard = dailyTotal > 0 && Boolean(dailyCountdown);
    const showRankCard = Boolean(xpStatus);

    return (
        <section className={styles.row} aria-label="Challenges summary">
            {/* TODAY card (merges reset info on mobile) */}
            <div className={styles.card}>
                <div className={styles.cardHeaderRow}>
                    <span className={styles.eyebrow}>TODAY</span>
                    {dailyCountdown && (
                        <span className={styles.mobileResetPill}>
                            Resets in {dailyCountdown}
                        </span>
                    )}
                </div>

                <p className={styles.bigValue}>
                    {dailyDone} of {dailyTotal} done
                </p>

                {dailyTotal > 0 && (
                    dailyTotal <= 8 ? (
                        <div
                            className={styles.segmentedBar}
                            role="progressbar"
                            aria-valuenow={dailyDone}
                            aria-valuemin={0}
                            aria-valuemax={dailyTotal}
                            aria-label={`Daily challenges completed: ${dailyDone} of ${dailyTotal}`}
                        >
                            {dailyItems.map((item) => (
                                <span
                                    key={item.slug}
                                    className={`${styles.segment} ${
                                        item.completed ? styles.segmentDone : ''
                                    }`}
                                />
                            ))}
                        </div>
                    ) : (
                        <div
                            className={styles.barTrack}
                            role="progressbar"
                            aria-valuenow={dailyDone}
                            aria-valuemin={0}
                            aria-valuemax={dailyTotal}
                            aria-label={`Daily challenges completed: ${dailyDone} of ${dailyTotal}`}
                        >
                            <div
                                className={styles.barFillGreen}
                                style={{ width: `${dailyPercent}%` }}
                            />
                        </div>
                    )
                )}

                {allDailyDone ? (
                    <p className={styles.subGreen}>All done for today</p>
                ) : dailyTotal === 0 ? (
                    <p className={styles.subMuted}>No daily challenges today</p>
                ) : (
                    <p className={styles.subMuted}>
                        <span className={styles.goldText}>
                            +{remainingDailyXp.toLocaleString()} XP
                        </span>{' '}
                        still available
                    </p>
                )}
            </div>

            {/* RANK PROGRESS card */}
            {showRankCard && xpStatus && (
                <div className={styles.card}>
                    <span className={styles.eyebrow}>RANK PROGRESS</span>
                    <p className={styles.bigValue}>
                        {xpStatus.next_rank
                            ? nextRankLabel
                                ? `${xpStatus.rank_label} → ${nextRankLabel}`
                                : xpStatus.rank_label
                            : xpStatus.rank_label}
                    </p>
                    <div
                        className={styles.barTrack}
                        role="progressbar"
                        aria-valuenow={xpStatus.rank_progress_percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Rank progress: ${xpStatus.rank_progress_percent}%`}
                    >
                        <div
                            className={styles.barFillRank}
                            style={{
                                width: `${Math.max(
                                    0,
                                    Math.min(100, xpStatus.rank_progress_percent),
                                )}%`,
                            }}
                        />
                    </div>
                    <p className={styles.subMuted}>
                        {xpStatus.next_rank
                            ? `${xpStatus.xp_to_next_rank.toLocaleString()} XP to ${
                                  nextRankLabel ? 'go' : 'next rank'
                              }`
                            : 'Top rank reached'}
                    </p>
                </div>
            )}

            {/* DAILY RESET card (desktop only; merged into TODAY on mobile) */}
            {showResetCard && dailyCountdown && (
                <div className={`${styles.card} ${styles.resetCardDesktop}`}>
                    <span className={styles.eyebrow}>DAILY RESET</span>
                    <p className={styles.bigValue}>{dailyCountdown}</p>
                    <p className={styles.subMuted}>
                        {weeklyTiming
                            ? `Weekly ${weeklyTiming.charAt(0).toLowerCase()}${weeklyTiming.slice(1)}`
                            : 'Fresh daily challenges arrive at reset'}
                    </p>
                </div>
            )}
        </section>
    );
}
