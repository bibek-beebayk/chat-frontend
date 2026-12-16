'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { announcementApi } from '@/lib/announcements';
import { Announcement } from '@/types';
import styles from './HomeAnnouncements.module.css';

/**
 * The latest live announcements (the API returns pinned ones first).
 * Renders nothing while loading, on failure, or when there are none.
 */
export function HomeAnnouncements() {
    const [items, setItems] = useState<Announcement[]>([]);

    useEffect(() => {
        let cancelled = false;
        announcementApi
            .list()
            .then((all) => {
                if (!cancelled) setItems(all.filter((item) => item.status === 'live').slice(0, 3));
            })
            .catch((err) => console.error('Failed to load announcements:', err));
        return () => {
            cancelled = true;
        };
    }, []);

    if (items.length === 0) return null;

    return (
        <section className={styles.section} aria-labelledby="home-announcements-heading">
            <header className={styles.header}>
                <h2 id="home-announcements-heading" className={styles.heading}>Announcements</h2>
                <Link href="/announcements" className={styles.viewAll}>View all</Link>
            </header>

            <div className={styles.list}>
                {items.map((item) => (
                    <Link key={item.id} href={`/announcements/${item.id}`} className={styles.item}>
                        {item.cover_image ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={item.cover_image} alt="" className={styles.cover} />
                        ) : (
                            <span className={styles.fallback} aria-hidden="true">📣</span>
                        )}
                        <span className={styles.copy}>
                            {item.is_pinned && <span className={styles.pinned}>Pinned</span>}
                            <strong className={styles.title}>{item.title}</strong>
                            {item.summary && <span className={styles.summary}>{item.summary}</span>}
                        </span>
                        {!item.is_read && <span className={styles.unread} role="img" aria-label="Unread" />}
                    </Link>
                ))}
            </div>
        </section>
    );
}
