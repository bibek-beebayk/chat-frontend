'use client';

import React from 'react';
import { Room } from '@/types';
import { formatRelativeTime } from '@/lib/chatTime';
import styles from './PlayerSupportCard.module.css';

interface PlayerSupportCardProps {
    room: Room;
    selected?: boolean;
    onClick: () => void;
}

export const PlayerSupportCard: React.FC<PlayerSupportCardProps> = ({
    room,
    selected = false,
    onClick,
}) => {
    const isOnline = Boolean(room.is_staff_online || room.current_handler);
    const queuePos = typeof room.queue_position === 'number' && room.queue_position > 0
        ? room.queue_position
        : null;
    const unread = room.unread_count || 0;

    let subtitle: string;
    let isQueueSubtitle = false;
    if (queuePos !== null) {
        subtitle = `You're #${queuePos} in line`;
        isQueueSubtitle = true;
    } else if (isOnline) {
        subtitle = 'Online · usually replies in ~5 min';
    } else {
        subtitle = 'Away · replies may be delayed';
    }

    return (
        <button
            type="button"
            className={`${styles.card} ${selected ? styles.selected : ''}`}
            onClick={onClick}
            aria-current={selected ? 'true' : undefined}
        >
            <div className={styles.avatarWrap}>
                <img
                    src="/icon-192.png"
                    alt="Rollin Support"
                    className={styles.avatarImg}
                />
                <span
                    className={`${styles.presenceDot} ${isOnline ? styles.online : styles.away}`}
                    aria-hidden="true"
                />
            </div>

            <div className={styles.body}>
                <div className={styles.topRow}>
                    <span className={styles.title}>Rollin Support</span>
                    {room.last_activity && (
                        <span className={`${styles.time} ${unread > 0 ? styles.timeUnread : ''}`}>
                            {formatRelativeTime(room.last_activity)}
                        </span>
                    )}
                </div>
                <div className={styles.bottomRow}>
                    <span
                        className={`${styles.subtitle} ${isQueueSubtitle ? styles.subtitleQueue : ''} ${unread > 0 ? styles.subtitleUnread : ''}`}
                    >
                        {subtitle}
                    </span>
                    {unread > 0 && (
                        <span className={styles.unreadBadge} aria-label={`${unread} unread messages`}>
                            {unread > 99 ? '99+' : unread}
                        </span>
                    )}
                </div>
            </div>
        </button>
    );
};
