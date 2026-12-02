'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { statusChipMeta } from '@/components/announcements/AnnouncementTable';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatusChip } from '@/components/staff/StaffUi';
import { useAuth } from '@/contexts/AuthContext';
import { announcementApi, computeAnnouncementStatus } from '@/lib/announcements';
import { Announcement } from '@/types';
import styles from './page.module.css';

export default function AnnouncementDetailPage() {
    const router = useRouter();
    const params = useParams();
    const { user, loading: authLoading } = useAuth();
    const announcementId = Number(params?.id);
    const isStaff = user?.user_type === 'staff';
    const markedReadIdRef = useRef<number | null>(null);

    const [announcement, setAnnouncement] = useState<Announcement | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadAnnouncement = useCallback(async () => {
        if (!announcementId) return;
        setLoading(true);
        setError(null);
        try {
            const data = await announcementApi.getById(announcementId);
            setAnnouncement(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load announcement');
        } finally {
            setLoading(false);
        }
    }, [announcementId]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
            return;
        }
        if (!user) return;
        void loadAnnouncement();
    }, [authLoading, loadAnnouncement, router, user]);

    useEffect(() => {
        if (!user || !announcementId || markedReadIdRef.current === announcementId) return;
        markedReadIdRef.current = announcementId;
        announcementApi.markRead(announcementId).catch(() => {
            // ignore read receipt errors
        });
    }, [announcementId, user]);

    if (authLoading || !user) {
        return (
            <DashboardLayout>
                <main className={styles.loadingArea}>
                    <div className="spinner"></div>
                </main>
            </DashboardLayout>
        );
    }

    const staffStatus = announcement ? statusChipMeta(computeAnnouncementStatus(announcement)) : null;

    return (
        <DashboardLayout>
            <main className={styles.main}>
                <div className={styles.topRow}>
                    <button type="button" className={styles.backBtn} onClick={() => router.push('/announcements')}>
                        <span aria-hidden="true">‹</span>
                        Announcements
                    </button>

                    {isStaff && announcement && staffStatus && (
                        <div className={styles.staffBar}>
                            <StatusChip tone={staffStatus.tone} label={staffStatus.label} />
                            {typeof announcement.read_count === 'number' &&
                                typeof announcement.audience_size === 'number' && (
                                    <span className={styles.staffReadCount}>
                                        Read by {announcement.read_count} of {announcement.audience_size}
                                    </span>
                                )}
                            <button
                                type="button"
                                className={styles.staffEditBtn}
                                onClick={() => router.push(`/announcements?edit=${announcement.id}`)}
                            >
                                Edit
                            </button>
                        </div>
                    )}
                </div>

                {error && <p className={styles.errorBox}>{error}</p>}

                {loading ? (
                    <section className={styles.loadingArea}>
                        <div className="spinner"></div>
                    </section>
                ) : announcement ? (
                    <article className={styles.articleShell}>
                        {announcement.cover_image && (
                            <div className={styles.coverWrap}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={announcement.cover_image} alt="" className={styles.coverImage} />
                            </div>
                        )}

                        <header className={styles.articleHeader}>
                            <div className={styles.badgeRow}>
                                {announcement.is_pinned && <span className={styles.pinnedBadge}>Pinned</span>}
                                <span className={`${styles.priorityBadge} ${styles[announcement.priority] || ''}`}>
                                    {announcement.priority_label || announcement.priority}
                                </span>
                                <span className={styles.categoryBadge}>{announcement.category_label || announcement.category}</span>
                            </div>
                            <h1>{announcement.title}</h1>
                            {announcement.summary && <p>{announcement.summary}</p>}
                            <div className={styles.metaRow}>
                                <span>{formatDate(announcement.published_at || announcement.created_at)}</span>
                                <span>{announcement.audience_label || announcement.audience}</span>
                                {announcement.created_by?.username && <span>By {announcement.created_by.username}</span>}
                            </div>
                        </header>

                        <div
                            className={styles.content}
                            dangerouslySetInnerHTML={{ __html: announcement.content || '<p>No additional details were added.</p>' }}
                        />
                    </article>
                ) : (
                    <section className={styles.emptyBox}>
                        <span>Announcement not found</span>
                        <p>It may have been unpublished or moved.</p>
                    </section>
                )}
            </main>
        </DashboardLayout>
    );
}

function formatDate(value?: string | null) {
    if (!value) return 'Recently';
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}
