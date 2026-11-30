'use client';

import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { resolveProfileImageUrl } from '@/lib/social';
import {
    ActivityEvent,
    ConnectionWithPresence,
    Event as RollinEvent,
    UserWithPresence,
} from '@/types';
import { SkeletonText } from '@/components/ui/Skeleton';
import { CalendarIcon, UsersIcon } from './HomeIcons';
import { formatRelativeTime } from './recentGames';
import styles from './CommunityPulseCard.module.css';

interface CommunityPulseCardProps {
    events: RollinEvent[] | null;
    eventsLoading: boolean;
    eventsError: string | null;
    onRetryEvents: () => void;
    connections: ConnectionWithPresence[] | null;
    friendsLoading: boolean;
    friendsError: string | null;
    onRetryFriends: () => void;
    activity: ActivityEvent[] | null;
    activityLoading: boolean;
    activityError: string | null;
    onRetryActivity: () => void;
}

export function CommunityPulseCard({
    events,
    eventsLoading,
    eventsError,
    onRetryEvents,
    connections,
    friendsLoading,
    friendsError,
    onRetryFriends,
    activity,
    activityLoading,
    activityError,
    onRetryActivity,
}: CommunityPulseCardProps) {
    const { user } = useAuth();

    const nextEvent = events && events.length > 0 ? events[0] : null;
    const nextEventDate = nextEvent
        ? new Date(nextEvent.start_date).toLocaleDateString('en', {
              month: 'short',
              day: 'numeric',
          })
        : null;

    const friends = (connections || [])
        .filter((c) => c.status === 'accepted')
        .map((c) => otherUser(c, user?.id))
        .filter((u): u is UserWithPresence => Boolean(u));

    const onlineFriends = friends
        .filter((f) => f.presence_status === 'ONLINE' || f.presence_status === 'IDLE')
        .sort((a, b) =>
            a.presence_status === b.presence_status ? 0 : a.presence_status === 'ONLINE' ? -1 : 1
        );

    const visibleActivity = activity ? activity.slice(0, 2) : [];

    return (
        <section className={styles.card} aria-label="Community pulse">
            <h2 className={styles.heading}>Community pulse</h2>

            <div className={styles.rows}>
                {/* Events row */}
                <div className={styles.pulseRow}>
                    <span className={styles.iconTile} aria-hidden="true">
                        <CalendarIcon size={18} />
                    </span>
                    <div className={styles.rowBody}>
                        <span className={styles.rowTitle}>Events</span>
                        {eventsLoading && !events ? (
                            <SkeletonText lines={1} />
                        ) : eventsError && !events ? (
                            <div className={styles.inlineError}>
                                <span>Unable to load</span>
                                <button type="button" className={styles.retryInline} onClick={onRetryEvents}>
                                    Retry
                                </button>
                            </div>
                        ) : nextEvent ? (
                            <span className={styles.rowSubtitle}>
                                {nextEvent.title} &middot; {nextEventDate}
                            </span>
                        ) : (
                            <span className={styles.rowSubtitle}>None scheduled yet</span>
                        )}
                    </div>
                    <Link href="/events" className={styles.actionLink}>
                        Browse
                    </Link>
                </div>

                {/* Friends online row */}
                <div className={styles.pulseRow}>
                    <span className={styles.iconTile} aria-hidden="true">
                        <UsersIcon size={18} />
                    </span>
                    <div className={styles.rowBody}>
                        <span className={styles.rowTitle}>Friends online</span>
                        {friendsLoading && !connections ? (
                            <SkeletonText lines={1} />
                        ) : friendsError && !connections ? (
                            <div className={styles.inlineError}>
                                <span>Unable to load</span>
                                <button type="button" className={styles.retryInline} onClick={onRetryFriends}>
                                    Retry
                                </button>
                            </div>
                        ) : onlineFriends.length > 0 ? (
                            <div className={styles.friendsInline}>
                                <div className={styles.avatarStack}>
                                    {onlineFriends.slice(0, 3).map((friend) => {
                                        const avatarUrl = resolveProfileImageUrl(friend);
                                        return avatarUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                key={friend.id}
                                                src={avatarUrl}
                                                alt={friend.username}
                                                className={styles.miniAvatar}
                                            />
                                        ) : (
                                            <span key={friend.id} className={styles.miniAvatarFallback}>
                                                {friend.username[0]?.toUpperCase()}
                                            </span>
                                        );
                                    })}
                                </div>
                                <span className={styles.rowSubtitle}>
                                    {onlineFriends.length} online
                                </span>
                            </div>
                        ) : (
                            <span className={styles.rowSubtitle}>No one right now</span>
                        )}
                    </div>
                    <Link href="/connections" className={styles.actionLink}>
                        Find friends
                    </Link>
                </div>
            </div>

            <div className={styles.divider} role="separator" />

            <div className={styles.activitySection}>
                <h3 className={styles.subHeading}>Recent activity</h3>
                {activityLoading && !activity ? (
                    <SkeletonText lines={2} />
                ) : activityError && !activity ? (
                    <div className={styles.inlineError}>
                        <span>Unable to load activity.</span>
                        <button type="button" className={styles.retryInline} onClick={onRetryActivity}>
                            Retry
                        </button>
                    </div>
                ) : visibleActivity.length === 0 ? (
                    <p className={styles.emptyActivity}>No recent activity yet.</p>
                ) : (
                    <ul className={styles.activityList}>
                        {visibleActivity.map((item) => {
                            const avatarUrl = resolveProfileImageUrl(item.actor);
                            const actorName = item.actor?.username || 'Community';
                            return (
                                <li key={item.id} className={styles.activityRow}>
                                    {avatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={avatarUrl}
                                            alt=""
                                            className={styles.activityAvatar}
                                        />
                                    ) : (
                                        <span className={styles.activityAvatarFallback} aria-hidden="true">
                                            {getInitials(actorName)}
                                        </span>
                                    )}
                                    <div className={styles.activityText}>
                                        <p className={styles.activityDesc}>
                                            <strong>{actorName}</strong> {item.action}
                                        </p>
                                        <span className={styles.activityTime}>
                                            {formatRelativeTime(item.created_at)}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </section>
    );
}

function otherUser(
    connection: ConnectionWithPresence,
    currentUserId?: number
): UserWithPresence | null {
    if (!currentUserId) return null;
    return connection.requester.id === currentUserId ? connection.receiver : connection.requester;
}

function getInitials(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();
}
