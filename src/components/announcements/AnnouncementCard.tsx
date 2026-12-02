'use client';

import React from 'react';
import { StatusChip } from '@/components/staff/StaffUi';
import { computeAnnouncementStatus } from '@/lib/announcements';
import { Announcement } from '@/types';
import { AnnouncementActionHandlers, ReachDisplay, statusChipMeta } from './AnnouncementTable';
import {
    formatShortDate,
    formatShortDateTime,
    getAudienceLabel,
    getCategoryLabel,
    getPriorityLabel,
    stripHtml,
} from './templates';
import styles from './StaffAnnouncementsView.module.css';

export function AnnouncementCard({
    item,
    openMenuId,
    onToggleMenu,
    busy,
    handlers,
}: {
    item: Announcement;
    openMenuId: number | null;
    onToggleMenu: (id: number | null) => void;
    busy: boolean;
    handlers: AnnouncementActionHandlers;
}) {
    const status = computeAnnouncementStatus(item);
    const chip = statusChipMeta(status);
    const initial = getCategoryLabel(item.category, item.category_label).charAt(0).toUpperCase();
    const summaryText = item.summary?.trim() || stripHtml(item.content).slice(0, 120);

    return (
        <article className={styles.card}>
            <div className={styles.cardTop}>
                <span className={styles.rowThumb}>
                    {item.cover_image ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={item.cover_image} alt="" />
                    ) : (
                        initial
                    )}
                </span>
                <div className={styles.cardHeadCopy}>
                    <div className={styles.cardBadges}>
                        <StatusChip tone={chip.tone} label={chip.label} />
                        <span className={styles.categoryChip}>
                            {getCategoryLabel(item.category, item.category_label)}
                        </span>
                        {item.priority === 'urgent' && (
                            <StatusChip tone="pink" label={getPriorityLabel(item.priority, item.priority_label)} />
                        )}
                        {item.priority === 'important' && (
                            <StatusChip tone="gold" label={getPriorityLabel(item.priority, item.priority_label)} />
                        )}
                    </div>
                    <h3 className={styles.cardTitle}>{item.title}</h3>
                </div>
            </div>

            {summaryText && <p className={styles.cardSummary}>{summaryText}</p>}

            <div className={styles.cardMetaRow}>
                <span>{getAudienceLabel(item.audience, item.audience_label)}</span>
                <span>
                    {status === 'scheduled' && item.published_at
                        ? `Scheduled ${formatShortDateTime(item.published_at)}`
                        : status === 'expired' && item.expires_at
                          ? `Expired ${formatShortDate(item.expires_at)}`
                          : formatShortDate(item.published_at || item.created_at)}
                </span>
            </div>

            <ReachDisplay item={item} status={status} />

            <div className={styles.cardActions}>
                <button
                    type="button"
                    className={`${styles.cardActionBtn} ${item.is_pinned ? styles.iconBtnPinned : ''}`}
                    onClick={() => handlers.onTogglePin(item)}
                    disabled={busy}
                    aria-label={item.is_pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                >
                    {item.is_pinned ? 'Unpin' : 'Pin'}
                </button>
                <button
                    type="button"
                    className={styles.cardActionBtn}
                    onClick={() => handlers.onEdit(item)}
                    disabled={busy}
                    aria-label={`Edit ${item.title}`}
                >
                    Edit
                </button>
                <div className={styles.moreWrap}>
                    <button
                        type="button"
                        className={styles.cardMoreBtn}
                        onClick={() => onToggleMenu(openMenuId === item.id ? null : item.id)}
                        disabled={busy}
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
        </article>
    );
}
