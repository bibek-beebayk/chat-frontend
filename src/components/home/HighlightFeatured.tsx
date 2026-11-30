import Link from 'next/link';
import { Post } from '@/types';
import { PinIcon } from './HomeIcons';
import styles from './CommunityHighlights.module.css';

export function getPostCoverImage(post: Post): string | null {
    if (post.images && post.images.length > 0 && post.images[0]?.image) {
        return post.images[0].image;
    }
    return post.image || null;
}

export function getPostExcerpt(post: Post): string {
    const raw = post.content || post.raw_content || '';
    return raw
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function formatPostDate(value: string): string {
    return new Date(value).toLocaleDateString('en', {
        month: 'short',
        day: 'numeric',
    });
}

interface HighlightFeaturedProps {
    post: Post;
}

export function HighlightFeatured({ post }: HighlightFeaturedProps) {
    const cover = getPostCoverImage(post);
    const excerpt = getPostExcerpt(post);
    const authorName = post.author?.username || 'Community';

    return (
        <Link href={`/posts/${post.id}`} className={styles.featuredCard}>
            {cover ? (
                <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cover} alt="" className={styles.featuredCover} />
                    <span className={styles.featuredScrim} aria-hidden="true" />
                </>
            ) : (
                <span className={styles.featuredFallback} aria-hidden="true" />
            )}

            {post.is_pinned && (
                <span className={styles.pinnedPill}>
                    <PinIcon size={12} />
                    <span>Pinned</span>
                </span>
            )}

            <div className={styles.featuredBody}>
                <h3 className={styles.featuredTitle}>{post.title || 'Community post'}</h3>
                {excerpt && <p className={styles.featuredExcerpt}>{excerpt}</p>}
                <span className={styles.meta}>
                    {authorName} &middot; {formatPostDate(post.created_at)}
                </span>
            </div>
        </Link>
    );
}
