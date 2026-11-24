'use client';

import Link from 'next/link';
import { Post } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { HighlightFeatured } from './HighlightFeatured';
import { HighlightRow } from './HighlightRow';
import styles from './CommunityHighlights.module.css';

interface CommunityHighlightsProps {
    posts: Post[] | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
}

export function CommunityHighlights({ posts, loading, error, onRetry }: CommunityHighlightsProps) {
    const visiblePosts = posts ? posts.slice(0, 3) : [];
    const featured = visiblePosts[0] || null;
    const secondary = visiblePosts.slice(1, 3);

    return (
        <section className={styles.section} aria-label="Community highlights">
            <div className={styles.header}>
                <h2 className={styles.heading}>Community highlights</h2>
                <Link href="/posts" className={styles.headerLink}>
                    View full feed
                </Link>
            </div>

            {loading && !posts ? (
                <div className={styles.grid}>
                    <Skeleton height="252px" borderRadius="22px" />
                    <div className={styles.sideStack}>
                        <Skeleton height="118px" borderRadius="18px" />
                        <Skeleton height="118px" borderRadius="18px" />
                    </div>
                </div>
            ) : error && !posts ? (
                <div className={styles.emptyState}>
                    <p className={styles.errorText}>Unable to load community posts.</p>
                    <button type="button" className={styles.retryBtn} onClick={onRetry}>
                        Retry
                    </button>
                </div>
            ) : !featured ? (
                <div className={styles.emptyState}>
                    <p className={styles.emptyText}>No community posts yet.</p>
                    <Link href="/posts" className={styles.emptyLink}>
                        Visit feed
                    </Link>
                </div>
            ) : (
                <div className={`${styles.grid} ${secondary.length === 0 ? styles.gridSingle : ''}`}>
                    <HighlightFeatured post={featured} />
                    {secondary.length > 0 && (
                        <div className={styles.sideStack}>
                            {secondary.map((post, idx) => (
                                <HighlightRow key={post.id} post={post} hideOnMobile={idx > 0} />
                            ))}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
