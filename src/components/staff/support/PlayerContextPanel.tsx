'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Room, StaffRequestItem, StaffUserDetail } from '@/types';
import { staffUsersApi } from '@/lib/staffUsers';
import { staffRequestsApi } from '@/lib/staffRequests';
import {
    Avatar,
    Skeleton,
    StatusChip,
    formatRequestAmount,
} from '@/components/staff/StaffUi';
import { formatCurrency, formatWaitDuration } from '@/components/staff/formatters';
import styles from './PlayerContextPanel.module.css';

export interface PlayerContextPanelProps {
    room: Room | null;
    internalNoteValue: string;
    onOpenInternalNote: () => void;
    asSheet?: boolean;
    onCloseSheet?: () => void;
}

function formatDateShort(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function PlayerContextPanel({
    room,
    internalNoteValue,
    onOpenInternalNote,
    asSheet = false,
    onCloseSheet,
}: PlayerContextPanelProps) {
    const client = room?.client || null;
    const [detail, setDetail] = useState<StaffUserDetail | null>(null);
    const [pendingReq, setPendingReq] = useState<StaffRequestItem | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!client?.id) {
            setDetail(null);
            setPendingReq(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setDetail(null);
        setPendingReq(null);

        Promise.allSettled([
            staffUsersApi.getDetail(client.id),
            staffRequestsApi.list({
                search: client.username,
                status: 'needs_action',
                limit: 3,
            }),
        ]).then(([detailRes, reqRes]) => {
            if (cancelled) return;
            if (detailRes.status === 'fulfilled') {
                setDetail(detailRes.value);
            }
            if (reqRes.status === 'fulfilled') {
                const match =
                    reqRes.value.results.find((r) => r.user.id === client.id) ||
                    reqRes.value.results[0] ||
                    null;
                setPendingReq(match);
            }
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [client?.id, client?.username]);

    if (!client) {
        if (asSheet) return null;
        return (
            <aside className={styles.panel} aria-label="Player context">
                <p className={styles.emptyText}>Select a conversation to view player context.</p>
            </aside>
        );
    }

    const avatarUrl =
        detail?.avatar ||
        client.profile_thumbnail ||
        client.avatar ||
        client.profile_picture ||
        null;

    const content = (
        <div className={styles.inner}>
            <div className={styles.profileHeader}>
                <Avatar user={{ username: client.username, avatar: avatarUrl }} size={48} />
                <div className={styles.profileMeta}>
                    <h3>{client.username}</h3>
                    <div className={styles.chips}>
                        <StatusChip tone="purple" label={client.user_type || 'player'} />
                        {(detail?.is_verified ?? client.is_verified) && (
                            <StatusChip tone="blue" label="Verified" />
                        )}
                    </div>
                </div>
            </div>

            {loading ? (
                <div className={styles.skeletons}>
                    <Skeleton width="100%" height={72} radius={14} />
                    <Skeleton width="100%" height={84} radius={14} />
                </div>
            ) : (
                <>
                    {pendingReq && (
                        <div className={styles.pendingCard}>
                            <span className={styles.pendingLabel}>Pending request</span>
                            <strong>
                                {formatRequestAmount(pendingReq.amount, pendingReq.unit)} ·{' '}
                                {pendingReq.source_label}
                            </strong>
                            <small>Waiting {formatWaitDuration(pendingReq.created_at)}</small>
                            <Link
                                href={`/requests?key=${encodeURIComponent(pendingReq.key)}`}
                                className={styles.openReqBtn}
                            >
                                Open in Requests →
                            </Link>
                        </div>
                    )}

                    {detail && (
                        <dl className={styles.statsList}>
                            <div>
                                <dt>Login streak</dt>
                                <dd>
                                    {detail.streak.current_streak} / {detail.streak.target_days} days
                                </dd>
                            </div>
                            <div>
                                <dt>Lifetime paid</dt>
                                <dd>{formatCurrency(detail.rewards.lifetime_paid)}</dd>
                            </div>
                            <div>
                                <dt>Joined</dt>
                                <dd>{formatDateShort(detail.date_joined)}</dd>
                            </div>
                        </dl>
                    )}
                </>
            )}

            <div className={styles.noteBox}>
                <div className={styles.noteTop}>
                    <span>Room internal note</span>
                    <button
                        type="button"
                        className={styles.editNoteBtn}
                        onClick={() => {
                            onCloseSheet?.();
                            onOpenInternalNote();
                        }}
                    >
                        {internalNoteValue ? 'Edit' : 'Add'}
                    </button>
                </div>
                <p>{internalNoteValue || 'No internal note for this chat.'}</p>
            </div>

            <Link href={`/users/${client.id}`} className={styles.workspaceBtn}>
                Open member workspace →
            </Link>
        </div>
    );

    if (asSheet) {
        return (
            <div
                className={styles.sheetBackdrop}
                onMouseDown={(e) => {
                    if (e.target === e.currentTarget) onCloseSheet?.();
                }}
            >
                <div className={styles.sheetCard} role="dialog" aria-modal="true" aria-label="Player context">
                    <div className={styles.sheetTop}>
                        <span className={styles.sheetHandle} aria-hidden="true" />
                        <button
                            type="button"
                            className={styles.sheetClose}
                            onClick={onCloseSheet}
                        >
                            Close
                        </button>
                    </div>
                    <div className={styles.sheetBody}>{content}</div>
                </div>
            </div>
        );
    }

    return (
        <aside className={styles.panel} aria-label="Player context">
            {content}
        </aside>
    );
}
