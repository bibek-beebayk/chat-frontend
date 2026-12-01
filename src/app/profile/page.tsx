'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Toast } from '@/components/ui/Toast';
import { ProfileHero } from '@/components/profile/ProfileHero';
import { QuickStats } from '@/components/profile/QuickStats';
import { NextRewards } from '@/components/profile/NextRewards';
import { AchievementsCard } from '@/components/profile/AchievementsCard';
import { StatsCard } from '@/components/profile/StatsCard';
import { MAX_AVATAR_BYTES, StatsRange } from '@/components/profile/profileUtils';
import { useAuth } from '@/contexts/AuthContext';
import { useXpStatus } from '@/hooks/useXpStatus';
import { usePointsBalance } from '@/hooks/usePointsBalance';
import { apiClient } from '@/lib/api';
import { gamesApi } from '@/lib/games';
import { rewardsApi } from '@/lib/rewards';
import { xpApi } from '@/lib/xp';
import { Achievement, LoginStreakStatus, PlayerGameStats } from '@/types';
import styles from './page.module.css';

type ToastState = { message: string; type: 'success' | 'error' } | null;

interface AsyncState<T> {
    data: T | null;
    loading: boolean;
    error: string | null;
}

function BackIcon() {
    return (
        <svg
            width="18"
            height="18"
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

function GearIcon() {
    return (
        <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
    );
}

export default function ProfilePage() {
    const router = useRouter();
    const { user, loading: authLoading, checkAuth, updateUsername } = useAuth();
    const {
        data: xpStatus,
        loading: xpLoading,
        error: xpError,
        refetch: refetchXp,
    } = useXpStatus();
    const pointsBalance = usePointsBalance();

    const fileInputRef = useRef<HTMLInputElement>(null);
    const statsReqIdRef = useRef(0);

    const [toast, setToast] = useState<ToastState>(null);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [statsRange, setStatsRange] = useState<StatsRange>('all');

    const [streakState, setStreakState] = useState<AsyncState<LoginStreakStatus>>({
        data: null,
        loading: true,
        error: null,
    });
    const [achievementsState, setAchievementsState] = useState<AsyncState<Achievement[]>>({
        data: null,
        loading: true,
        error: null,
    });
    const [statsState, setStatsState] = useState<AsyncState<PlayerGameStats>>({
        data: null,
        loading: true,
        error: null,
    });

    const isPlayer = user?.user_type === 'player';

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [authLoading, router, user]);

    const fetchStreak = useCallback(async () => {
        if (!isPlayer) return;
        setStreakState((prev) => ({ ...prev, loading: true, error: null }));
        try {
            const data = await rewardsApi.getStreak();
            setStreakState({ data, loading: false, error: null });
        } catch (err) {
            setStreakState((prev) => ({
                ...prev,
                loading: false,
                error: err instanceof Error ? err.message : 'Unable to load login streak.',
            }));
        }
    }, [isPlayer]);

    const fetchAchievements = useCallback(async () => {
        if (!isPlayer) return;
        setAchievementsState((prev) => ({ ...prev, loading: true, error: null }));
        try {
            const data = await xpApi.getAchievements();
            setAchievementsState({ data, loading: false, error: null });
        } catch (err) {
            setAchievementsState((prev) => ({
                ...prev,
                loading: false,
                error: err instanceof Error ? err.message : 'Unable to load achievements.',
            }));
        }
    }, [isPlayer]);

    const fetchStats = useCallback(
        async (range: StatsRange) => {
            if (!isPlayer) return;
            const reqId = ++statsReqIdRef.current;
            setStatsState((prev) => ({ ...prev, loading: true, error: null }));
            try {
                const data = await gamesApi.getStats(range);
                if (reqId !== statsReqIdRef.current) return;
                setStatsState({ data, loading: false, error: null });
            } catch (err) {
                if (reqId !== statsReqIdRef.current) return;
                setStatsState((prev) => ({
                    ...prev,
                    loading: false,
                    error: err instanceof Error ? err.message : 'Unable to load game stats.',
                }));
            }
        },
        [isPlayer]
    );

    useEffect(() => {
        if (!isPlayer) return;
        void fetchStreak();
        void fetchAchievements();
    }, [isPlayer, fetchStreak, fetchAchievements]);

    useEffect(() => {
        if (!isPlayer) return;
        void fetchStats(statsRange);
    }, [isPlayer, statsRange, fetchStats]);

    const onPickAvatar = () => {
        fileInputRef.current?.click();
    };

    const onAvatarSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setToast({ message: 'Please select an image file.', type: 'error' });
            return;
        }
        if (file.size > MAX_AVATAR_BYTES) {
            setToast({ message: 'Image must be 5 MB or smaller.', type: 'error' });
            return;
        }

        const formData = new FormData();
        formData.append('profile_picture', file);

        try {
            setIsUploadingAvatar(true);
            await apiClient.postFormData('/api/auth/profile/picture/', formData);
            await checkAuth();
            setToast({ message: 'Profile picture updated.', type: 'success' });
        } catch (err) {
            setToast({
                message: err instanceof Error ? err.message : 'Failed to update profile picture.',
                type: 'error',
            });
        } finally {
            setIsUploadingAvatar(false);
        }
    };

    const handleSaveUsername = async (nextUsername: string) => {
        await updateUsername(nextUsername);
        setToast({ message: 'Username updated.', type: 'success' });
    };

    if (authLoading || !user) {
        return null;
    }

    return (
        <DashboardLayout>
            <div className={styles.container}>
                <header className={styles.topBar}>
                    <button
                        type="button"
                        className={styles.backBtn}
                        onClick={() => router.back()}
                        aria-label="Go back"
                    >
                        <BackIcon />
                    </button>
                    <h1 className={styles.pageTitle}>My Profile</h1>
                    <Link href="/settings" className={styles.settingsLink} aria-label="Settings">
                        <GearIcon />
                        <span className={styles.settingsLabel}>Settings</span>
                    </Link>
                </header>

                <div className={styles.pageStack}>
                    <ProfileHero
                        user={user}
                        isPlayer={isPlayer}
                        xpStatus={xpStatus}
                        xpLoading={xpLoading}
                        xpError={xpError}
                        onRetryXp={refetchXp}
                        isUploadingAvatar={isUploadingAvatar}
                        onPickAvatar={onPickAvatar}
                        onSaveUsername={handleSaveUsername}
                    />

                    {isPlayer && (
                        <>
                            <QuickStats
                                pointsBalance={pointsBalance}
                                xpStatus={xpStatus}
                                gameStats={statsState.data}
                                streak={streakState.data}
                            />

                            <div className={styles.contentGrid}>
                                <div className={styles.achievementsArea}>
                                    <AchievementsCard
                                        achievements={achievementsState.data}
                                        loading={achievementsState.loading}
                                        error={achievementsState.error}
                                        onRetry={() => void fetchAchievements()}
                                    />
                                </div>

                                <div className={styles.rewardsArea}>
                                    <NextRewards
                                        xpStatus={xpStatus}
                                        xpLoading={xpLoading}
                                        streak={streakState.data}
                                        streakLoading={streakState.loading}
                                        streakError={streakState.error}
                                        onRetryStreak={() => void fetchStreak()}
                                    />
                                </div>

                                <div className={styles.statsArea}>
                                    <StatsCard
                                        range={statsRange}
                                        onRangeChange={setStatsRange}
                                        stats={statsState.data}
                                        loading={statsState.loading}
                                        error={statsState.error}
                                        onRetry={() => void fetchStats(statsRange)}
                                    />
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={onAvatarSelected}
                    className={styles.hiddenFileInput}
                />
            </div>

            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </DashboardLayout>
    );
}
