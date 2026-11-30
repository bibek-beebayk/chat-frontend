'use client';

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { rewardsApi } from '@/lib/rewards';
import { LoginStreakStatus } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { Toast } from '@/components/ui/Toast';
import { CheckIcon, FlameIcon } from './HomeIcons';
import styles from './LoginStreakCard.module.css';

interface LoginStreakCardProps {
    streak: LoginStreakStatus | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
    onRedeemed: () => void;
    wide?: boolean;
}

export function LoginStreakCard({
    streak,
    loading,
    error,
    onRetry,
    onRedeemed,
    wide = false,
}: LoginStreakCardProps) {
    const { user } = useAuth();
    const [modalOpen, setModalOpen] = useState(false);
    const [username, setUsername] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const cardClass = `${styles.card}${wide ? ` ${styles.wide}` : ''}`;

    if (loading && !streak) {
        return (
            <section className={cardClass} aria-label="Login streak">
                <div className={styles.topRow}>
                    <Skeleton width="52%" height={wide ? '2rem' : '1.4rem'} />
                    <Skeleton width="32%" height={wide ? '1.6rem' : '1rem'} borderRadius="9999px" />
                </div>
                <Skeleton height={wide ? '56px' : '38px'} borderRadius="12px" />
            </section>
        );
    }

    if (error && !streak) {
        return (
            <section className={cardClass} aria-label="Login streak">
                <h2 className={styles.title}>Login streak</h2>
                <p className={styles.errorText}>Unable to load your streak.</p>
                <button type="button" className={styles.retryBtn} onClick={onRetry}>
                    Retry
                </button>
            </section>
        );
    }

    if (!streak) return null;

    const rewardAmountFormatted = `$${Number(streak.reward_amount).toFixed(2)}`;
    const rewardLabel = `${rewardAmountFormatted} credit`;
    const currentDay = Math.min(streak.current_streak, streak.target_days);
    const nextDay = Math.min(streak.current_streak + 1, streak.target_days);
    const daysRemaining = Math.max(0, streak.days_remaining);

    const openModal = () => {
        setFormError('');
        setUsername((user?.external_user_id || '').trim());
        setModalOpen(true);
    };

    const submitRedemption = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmed = username.trim();
        if (!trimmed) {
            setFormError('Hi-Rollin account username is required.');
            return;
        }
        setSubmitting(true);
        setFormError('');
        try {
            await rewardsApi.requestRedemption({ hi_rollin_username: trimmed });
            setModalOpen(false);
            onRedeemed();
            setToast({ message: 'Redeem request submitted successfully.', type: 'success' });
        } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Unable to create redeem request.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <section className={cardClass} aria-label="Login streak">
            <div className={styles.topRow}>
                <div className={styles.headerLeft}>
                    <span className={styles.flameTile} aria-hidden="true">
                        <FlameIcon size={wide ? 24 : 18} />
                    </span>
                    <div className={styles.headerText}>
                        <h2 className={styles.title}>Login streak</h2>
                        <p className={styles.dayCount}>
                            {streak.current_streak} {streak.current_streak === 1 ? 'day' : 'days'}
                        </p>
                    </div>
                </div>
                <span className={styles.targetBadge}>
                    Day {streak.target_days}: {rewardLabel}
                </span>
            </div>

            <div className={styles.dayGrid} aria-label={`${currentDay} of ${streak.target_days} days completed`}>
                {Array.from({ length: streak.target_days }).map((_, i) => {
                    const day = i + 1;
                    const done = day <= currentDay;
                    const isLast = day === streak.target_days;
                    return (
                        <span
                            key={day}
                            className={`${styles.dayTile} ${
                                done ? styles.dayDone : isLast ? styles.dayLast : styles.dayUpcoming
                            }`}
                            aria-label={`Day ${day}${done ? ' completed' : isLast ? ' reward day' : ''}`}
                        >
                            {done ? (
                                <CheckIcon size={wide ? 20 : 15} />
                            ) : wide && isLast ? (
                                <span className={styles.giftPip} aria-hidden="true">🎁</span>
                            ) : (
                                day
                            )}
                        </span>
                    );
                })}
            </div>

            {streak.active_redemption_request ? (
                <p className={styles.pendingText}>
                    Redeem request:{' '}
                    <strong>
                        {streak.active_redemption_request.status_label ||
                            streak.active_redemption_request.status}
                    </strong>
                </p>
            ) : streak.reward_available ? (
                <button type="button" className={styles.redeemBtn} onClick={openModal}>
                    Request redeem ({rewardLabel})
                </button>
            ) : wide ? (
                <p className={styles.wideSubtitle}>
                    Come back tomorrow for day {nextDay}. {daysRemaining}{' '}
                    {daysRemaining === 1 ? 'day' : 'days'} to your {rewardLabel}.
                </p>
            ) : null}

            {modalOpen && (
                <div
                    className={styles.modalBackdrop}
                    role="presentation"
                    onMouseDown={() => !submitting && setModalOpen(false)}
                >
                    <form
                        className={styles.modal}
                        onSubmit={submitRedemption}
                        onMouseDown={(e) => e.stopPropagation()}
                    >
                        <div className={styles.modalHeader}>
                            <h3>Hi-Rollin account</h3>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                disabled={submitting}
                                aria-label="Close"
                            >
                                ×
                            </button>
                        </div>
                        <p>
                            Enter the Hi-Rollin account username where the {rewardLabel} should be
                            applied.
                        </p>
                        <label className={styles.field}>
                            <span>Hi-Rollin username</span>
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder="Enter account username"
                                autoFocus
                                disabled={submitting}
                            />
                        </label>
                        {formError && <p className={styles.errorText}>{formError}</p>}
                        <div className={styles.modalActions}>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                            <button type="submit" disabled={submitting || !username.trim()}>
                                {submitting ? 'Submitting...' : 'Submit Request'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {toast && (
                <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
            )}
        </section>
    );
}
