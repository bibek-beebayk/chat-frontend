import Link from 'next/link';
import { Post } from '@/types';
import { formatPostDate, getPostCoverImage, getPostExcerpt } from './HighlightFeatured';
import styles from './CommunityHighlights.module.css';

interface HighlightRowProps {
    post: Post;
    hideOnMobile?: boolean;
}

export function HighlightRow({ post, hideOnMobile = false }: HighlightRowProps) {
    const cover = getPostCoverImage(post);
    const excerpt = getPostExcerpt(post);
    const authorName = post.author?.username || 'Community';

    return (
        <Link
            href={`/posts/${post.id}`}
            className={`${styles.compactRow} ${hideOnMobile ? styles.hideOnMobile : ''}`}
        >
            <div className={styles.compactThumbWrap} aria-hidden="true">
                {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className={styles.compactThumb} />
                ) : (
                    <span className={styles.compactThumbFallback} />
                )}
            </div>

            <div className={styles.compactBody}>
                <h3 className={styles.compactTitle}>{post.title || 'Community post'}</h3>
                {excerpt && <p className={styles.compactExcerpt}>{excerpt}</p>}
                <span className={styles.compactMeta}>
                    {authorName} &middot; {formatPostDate(post.created_at)}
                </span>
            </div>
        </Link>
    );
}
