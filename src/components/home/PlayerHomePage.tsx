'use client';

import { Suspense, useMemo } from 'react';
import { usePlayerDashboardData } from '@/hooks/usePlayerDashboardData';
import { buildRecentGameEntries } from './recentGames';
import { IntroVideoCard } from '@/components/intro/IntroVideoCard';
import { PasswordSetupNotice } from './PasswordSetupNotice';
import { HomeAnnouncements } from './HomeAnnouncements';
import { HeroSection } from './HeroSection';
import { PlayerProgressCard } from './PlayerProgressCard';
import { LoginStreakCard } from './LoginStreakCard';
import { RewardPointsCard } from './RewardPointsCard';
import { MissionCard } from './MissionCard';
import { ContinuePlayingCard } from './ContinuePlayingCard';
import { CommunityPulseCard } from './CommunityPulseCard';
import { CommunityHighlights } from './CommunityHighlights';
import styles from './PlayerHomePage.module.css';

/**
 * Top-level 12-column bento grid for the player homepage ("Home v2").
 * Every section owns its own loading/error/empty state via
 * usePlayerDashboardData so one failing request never blanks another.
 */
export function PlayerHomePage() {
    const {
        streak,
        dailyProgress,
        events,
        onlineFriends,
        recentActivity,
        recentGames,
        recentSlotsGames,
        posts,
        refetchSection,
    } = usePlayerDashboardData();

    const latestGame = useMemo(() => {
        const entries = buildRecentGameEntries(recentGames.data, recentSlotsGames.data);
        return entries[0] || null;
    }, [recentGames.data, recentSlotsGames.data]);

    return (
        <div className={styles.bento}>
            <div className={styles.introSlot}>
                <Suspense fallback={null}>
                    <IntroVideoCard />
                </Suspense>
            </div>

            <div className={styles.noticeSlot}>
                <PasswordSetupNotice />
            </div>

            <div className={styles.announcementsSlot}>
                <HomeAnnouncements />
            </div>

            <div className={styles.heroSlot}>
                <HeroSection latestGame={latestGame} />
            </div>

            <div className={styles.rankSlot}>
                <PlayerProgressCard />
            </div>

            <div className={styles.streakSlot}>
                <LoginStreakCard
                    streak={streak.data}
                    loading={streak.loading}
                    error={streak.error}
                    onRetry={() => refetchSection('streak')}
                    onRedeemed={() => refetchSection('streak')}
                />
            </div>

            <div className={styles.pointsSlot}>
                <RewardPointsCard
                    streak={streak.data}
                    loading={streak.loading}
                    error={streak.error}
                    onRetry={() => refetchSection('streak')}
                />
            </div>

            <div className={styles.missionSlot}>
                <MissionCard
                    items={dailyProgress.data}
                    loading={dailyProgress.loading}
                    error={dailyProgress.error}
                    onRetry={() => refetchSection('dailyProgress')}
                />
            </div>

            <div className={styles.continueSlot}>
                <ContinuePlayingCard
                    plinkoRounds={recentGames.data}
                    slotsRounds={recentSlotsGames.data}
                    loading={recentGames.loading || recentSlotsGames.loading}
                    error={recentGames.error && recentSlotsGames.error ? recentGames.error : null}
                    onRetry={() => {
                        refetchSection('recentGames');
                        refetchSection('recentSlotsGames');
                    }}
                />
            </div>

            <div className={styles.pulseSlot}>
                <CommunityPulseCard
                    events={events.data}
                    eventsLoading={events.loading}
                    eventsError={events.error}
                    onRetryEvents={() => refetchSection('events')}
                    connections={onlineFriends.data}
                    friendsLoading={onlineFriends.loading}
                    friendsError={onlineFriends.error}
                    onRetryFriends={() => refetchSection('onlineFriends')}
                    activity={recentActivity.data}
                    activityLoading={recentActivity.loading}
                    activityError={recentActivity.error}
                    onRetryActivity={() => refetchSection('recentActivity')}
                />
            </div>

            <div className={styles.highlightsSlot}>
                <CommunityHighlights
                    posts={posts.data}
                    loading={posts.loading}
                    error={posts.error}
                    onRetry={() => refetchSection('posts')}
                />
            </div>
        </div>
    );
}
