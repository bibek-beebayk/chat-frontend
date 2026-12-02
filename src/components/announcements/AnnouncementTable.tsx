'use client';

import React from 'react';
import { ChipTone, StatusChip } from '@/components/staff/StaffUi';
import { computeAnnouncementStatus } from '@/lib/announcements';
import { Announcement, AnnouncementStatus } from '@/types';
import {
    formatShortDate,
    formatShortDateTime,
    getAudienceLabel,
    getCategoryLabel,
    getPriorityLabel,
    stripHtml,
} from './templates';
import styles from './StaffAnnouncementsView.module.css';

export interface AnnouncementActionHandlers {
    onEdit: (item: Announcement) => void;
    onTogglePin: (item: Announcement) => void;
    onViewAsMember: (item: Announcement) => void;
    onDuplicate: (item: Announcement) => void;
    onPublish: (item: Announcement) => void;
    onUnpublish: (item: Announcement) => void;
    onDelete: (item: Announcement) => void;
}

export function statusChipMeta(status: AnnouncementStatus): { tone: ChipTone; label: string } {
    switch (status) {
        case 'live':
            return { tone: 'green', label: 'Live' };
        case 'scheduled':
            return { tone: 'blue', label: 'Scheduled' };
        case 'expired':
            return { tone: 'pink', label: 'Expired' };
        default:
            return { tone: 'muted', label: 'Draft' };
    }
}

export function ReachDisplay({ item, status }: { item: Announcement; status: AnnouncementStatus }) {
    if (status === 'draft' || status === 'scheduled') {
        return <span className={styles.mutedDash}>Not sent yet</span>;
    }
    if (typeof item.read_count !== 'number' || typeof item.audience_size !== 'number') {
        return <span className={styles.mutedDash}>—</span>;
    }
    const pct =
        item.audience_size > 0
            ? Math.min(100, Math.round((item.read_count / item.audience_size) * 100))
            : 0;
    const toneClass =
        pct >= 60 ? styles.reachGreen : pct >= 30 ? styles.reachGold : styles.reachPink;

    return (
        <div className={styles.reachWrap}>
            <span className={styles.reachText}>
                {item.read_count} / {item.audience_size} ({pct}%)
            </span>
            <div className={styles.reachTrack} aria-hidden="true">
                <div className={`${styles.reachFill} ${toneClass}`} style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

export function AnnouncementTable({
    items,
    openMenuId,
    onToggleMenu,
    busyId,
    handlers,
}: {
    items: Announcement[];
    openMenuId: number | null;
    onToggleMenu: (id: number | null) => void;
    busyId: number | null;
    handlers: AnnouncementActionHandlers;
}) {
    return (
        <div className={styles.tableShell}>
            <table className={styles.table}>
                <thead>
                    <tr>
                        <th>Announcement</th>
                        <th>Category</th>
                        <th>Audience</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Reach</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item) => {
                        const status = computeAnnouncementStatus(item);
                        const chip = statusChipMeta(status);
                        const initial = getCategoryLabel(item.category, item.category_label).charAt(0).toUpperCase();
                        const summaryText = item.summary?.trim() || stripHtml(item.content).slice(0, 90);
                        const isBusy = busyId === item.id;

                        return (
                            <tr key={item.id}>
                                <td>
                                    <div className={styles.annCell}>
                                        <span className={styles.rowThumb}>
                                            {item.cover_image ? (
                                                /* eslint-disable-next-line @next/next/no-img-element */
                                                <img src={item.cover_image} alt="" />
                                            ) : (
                                                initial
                                            )}
                                        </span>
                                        <div className={styles.annCellText}>
                                            <button
                                                type="button"
                                                className={styles.rowTitleBtn}
                                                onClick={() => handlers.onEdit(item)}
                                            >
                                                {item.title}
                                            </button>
                                            {summaryText && <span className={styles.rowSummary}>{summaryText}</span>}
                                            <span className={styles.rowSubDate}>
                                                {status === 'scheduled' && item.published_at
                                                    ? `Scheduled ${formatShortDateTime(item.published_at)}`
                                                    : status === 'expired' && item.expires_at
                                                      ? `Expired ${formatShortDate(item.expires_at)}`
                                                      : formatShortDate(item.published_at || item.created_at)}
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td>
                                    <span className={styles.categoryChip}>
                                        {getCategoryLabel(item.category, item.category_label)}
                                    </span>
                                </td>
                                <td>{getAudienceLabel(item.audience, item.audience_label)}</td>
                                <td>
                                    {item.priority === 'urgent' ? (
                                        <StatusChip tone="pink" label={getPriorityLabel(item.priority, item.priority_label)} />
                                    ) : item.priority === 'important' ? (
                                        <StatusChip tone="gold" label={getPriorityLabel(item.priority, item.priority_label)} />
                                    ) : (
                                        <span className={styles.mutedDash}>—</span>
                                    )}
                                </td>
                                <td>
                                    <StatusChip tone={chip.tone} label={chip.label} />
                                </td>
                                <td>
                                    <ReachDisplay item={item} status={status} />
                                </td>
                                <td>
                                    <div className={styles.actionsCell}>
                                        <button
                                            type="button"
                                            className={`${styles.iconBtn} ${item.is_pinned ? styles.iconBtnPinned : ''}`}
                                            onClick={() => handlers.onTogglePin(item)}
                                            disabled={isBusy}
                                            aria-label={item.is_pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                                            title={item.is_pinned ? 'Unpin' : 'Pin to top'}
                                        >
                                            {item.is_pinned ? 'Pinned' : 'Pin'}
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.iconBtn}
                                            onClick={() => handlers.onEdit(item)}
                                            disabled={isBusy}
                                            aria-label={`Edit ${item.title}`}
                                        >
                                            Edit
                                        </button>
                                        <div className={styles.moreWrap}>
                                            <button
                                                type="button"
                                                className={styles.iconBtn}
                                                onClick={() => onToggleMenu(openMenuId === item.id ? null : item.id)}
                                                disabled={isBusy}
                                                aria-label={`More actions for ${item.title}`}
                                                aria-expanded={openMenuId === item.id}
                                            >
                                                ⋯
                                            </button>
                                            {openMenuId === item.id && (
                                                <div className={styles.moreMenu} role="menu">
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className={styles.moreItem}
                                                        onClick={() => {
                                                            onToggleMenu(null);
                                                            handlers.onViewAsMember(item);
                                                        }}
                                                    >
                                                        View as member
                                                    </button>
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className={styles.moreItem}
                                                        onClick={() => {
                                                            onToggleMenu(null);
                                                            handlers.onDuplicate(item);
                                                        }}
                                                    >
                                                        Duplicate
                                                    </button>
                                                    {item.is_published ? (
                                                        <button
                                                            type="button"
                                                            role="menuitem"
                                                            className={styles.moreItem}
                                                            onClick={() => {
                                                                onToggleMenu(null);
                                                                handlers.onUnpublish(item);
                                                            }}
                                                        >
                                                            Unpublish
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            role="menuitem"
                                                            className={styles.moreItem}
                                                            onClick={() => {
                                                                onToggleMenu(null);
                                                                handlers.onPublish(item);
                                                            }}
                                                        >
                                                            Publish now
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className={`${styles.moreItem} ${styles.moreItemDanger}`}
                                                        onClick={() => {
                                                            onToggleMenu(null);
                                                            handlers.onDelete(item);
                                                        }}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
