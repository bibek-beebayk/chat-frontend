'use client';

import React from 'react';
import { Room } from '@/types';
import { Avatar } from '@/components/staff/StaffUi';
import { formatWaitDuration } from '@/components/staff/formatters';
import styles from './StaffChatRow.module.css';

export interface StaffChatRowProps {
    room: Room;
    selected: boolean;
    currentUserId: number;
    onClick: () => void;
}

export function StaffChatRow({
    room,
    selected,
    currentUserId,
    onClick,
}: StaffChatRowProps) {
    const clientName = room.client?.username || room.name || `Chat #${room.id}`;
    const avatarUrl =
        room.client?.profile_thumbnail ||
        room.client?.avatar ||
        room.client?.profile_picture ||
        null;

    const awaiting = Boolean(room.awaiting_reply);
    const waitRef = awaiting ? room.waiting_since || room.last_activity : room.last_activity;
    const waitText = waitRef ? formatWaitDuration(waitRef) : '';
    const waitMs = waitRef ? Date.now() - Date.parse(waitRef) : 0;
    const isUrgentWait = awaiting && waitMs >= 5 * 60_000;

    const isLastFromMe = room.last_message_sender_id === currentUserId;
    const rawPreview = room.last_message_preview || 'No messages yet';
    const preview =
        rawPreview === 'No messages yet'
            ? rawPreview
            : isLastFromMe
              ? `You: ${rawPreview}`
              : rawPreview;

    const unread = room.unread_count || 0;

    return (
        <button
            type="button"
            className={`${styles.row} ${selected ? styles.rowSelected : ''}`}
            onClick={onClick}
        >
            <Avatar user={{ username: clientName, avatar: avatarUrl }} size={38} />
            <div className={styles.body}>
                <div className={styles.topLine}>
                    <strong className={styles.name}>{clientName}</strong>
                    {waitText && (
                        <span
                            className={isUrgentWait ? styles.waitUrgent : styles.waitNormal}
                            title={awaiting ? 'Waiting for reply' : 'Last activity'}
                        >
                            {awaiting && (
                                <svg
                                    width="11"
                                    height="11"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.4"
                                    aria-hidden="true"
                                >
                                    <circle cx="12" cy="12" r="10" />
                                    <polyline points="12 6 12 12 16 14" />
                                </svg>
                            )}
                            {waitText}
                        </span>
                    )}
                </div>

                <div className={styles.midLine}>
                    <span className={styles.preview}>{preview}</span>
                    {unread > 0 && (
                        <span className={styles.unreadBadge} aria-label={`${unread} unread`}>
                            {unread > 99 ? '99+' : unread}
                        </span>
                    )}
                </div>

                {room.queue_name && (
                    <span className={styles.stationTag}>{room.queue_name}</span>
                )}
            </div>
        </button>
    );
}
