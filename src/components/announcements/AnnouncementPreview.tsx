'use client';

import React, { useState } from 'react';
import {
    formatShortDate,
    getAudienceLabel,
    getCategoryLabel,
    getPriorityLabel,
    stripHtml,
} from './templates';
import styles from './AnnouncementPreview.module.css';

export interface AnnouncementPreviewProps {
    title: string;
    summary: string;
    content: string;
    category: string;
    audience: string;
    priority: string;
    isPinned: boolean;
    coverPreviewUrl: string | null;
    publishedAt?: string | null;
    authorName?: string;
}

export function AnnouncementPreview({
    title,
    summary,
    content,
    category,
    audience,
    priority,
    isPinned,
    coverPreviewUrl,
    publishedAt,
    authorName,
}: AnnouncementPreviewProps) {
    const [mode, setMode] = useState<'list' | 'article'>('list');

    const displayTitle = title.trim() || 'Untitled announcement';
    const plainExcerpt = summary.trim() || stripHtml(content).slice(0, 140) || 'Your announcement summary will appear here.';
    const categoryLabel = getCategoryLabel(category);
    const audienceLabel = getAudienceLabel(audience);
    const priorityLabel = getPriorityLabel(priority);
    const dateLabel = publishedAt ? formatShortDate(publishedAt) : formatShortDate(new Date().toISOString());
    const initial = (categoryLabel || 'A').charAt(0).toUpperCase();

    return (
        <div className={styles.previewPane}>
            <div className={styles.previewHeader}>
                <span className={styles.previewEyebrow}>MEMBER PREVIEW</span>
                <div className={styles.modeToggle} role="tablist" aria-label="Preview mode">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'list'}
                        className={`${styles.modeBtn} ${mode === 'list' ? styles.modeBtnActive : ''}`}
                        onClick={() => setMode('list')}
                    >
                        List
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'article'}
                        className={`${styles.modeBtn} ${mode === 'article' ? styles.modeBtnActive : ''}`}
                        onClick={() => setMode('article')}
                    >
                        Article
                    </button>
                </div>
            </div>

            {mode === 'list' ? (
                <article className={styles.listCard}>
                    <div className={styles.listMedia}>
                        {coverPreviewUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={coverPreviewUrl} alt="" className={styles.coverImg} />
                        ) : (
                            <span className={styles.initialCircle}>{initial}</span>
                        )}
                    </div>
                    <div className={styles.listBody}>
                        <div className={styles.badgeRow}>
                            {isPinned && <span className={styles.pinnedBadge}>Pinned</span>}
                            <span className={styles.newBadge}>New</span>
                            {priority !== 'normal' && (
                                <span
                                    className={`${styles.priorityBadge} ${
                                        priority === 'urgent' ? styles.urgent : styles.important
                                    }`}
                                >
                                    {priorityLabel}
                                </span>
                            )}
                        </div>
                        <h3 className={styles.listTitle}>{displayTitle}</h3>
                        <p className={styles.listSummary}>{plainExcerpt}</p>
                        <div className={styles.listMeta}>
                            <span>{categoryLabel}</span>
                            <span>{dateLabel}</span>
                        </div>
                    </div>
                </article>
            ) : (
                <article className={styles.articleCard}>
                    {coverPreviewUrl && (
                        <div className={styles.articleCover}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={coverPreviewUrl} alt="" className={styles.coverImg} />
                        </div>
                    )}
                    <div className={styles.articleHead}>
                        <div className={styles.badgeRow}>
                            {isPinned && <span className={styles.pinnedBadge}>Pinned</span>}
                            {priority !== 'normal' && (
                                <span
                                    className={`${styles.priorityBadge} ${
                                        priority === 'urgent' ? styles.urgent : styles.important
                                    }`}
                                >
                                    {priorityLabel}
                                </span>
                            )}
                            <span className={styles.categoryBadge}>{categoryLabel}</span>
                        </div>
                        <h3 className={styles.articleTitle}>{displayTitle}</h3>
                        {summary.trim() && <p className={styles.articleSummary}>{summary.trim()}</p>}
                        <div className={styles.articleMeta}>
                            <span>{dateLabel}</span>
                            <span>{audienceLabel}</span>
                            {authorName && <span>By {authorName}</span>}
                        </div>
                    </div>
                    <div
                        className={styles.articleContent}
                        dangerouslySetInnerHTML={{
                            __html: content.trim() || '<p>Start writing the announcement body to preview it here.</p>',
                        }}
                    />
                </article>
            )}

            <p className={styles.previewHint}>
                Visible to <strong>{audienceLabel}</strong>
            </p>
        </div>
    );
}
