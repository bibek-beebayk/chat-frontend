'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { postApi } from '@/lib/posts';
import { StaffPostAction, StaffPostItem, StaffPostTab } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import {
    Avatar,
    EmptyState,
    ErrorBanner,
    Skeleton,
    StatusChip,
} from './StaffUi';
import { formatRelativeAge } from './formatters';
import styles from './StaffPostsModeration.module.css';

const PAGE_LIMIT = 25;

export function StaffPostsModeration() {
    const [tab, setTab] = useState<StaffPostTab>('recent');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const [posts, setPosts] = useState<StaffPostItem[]>([]);
    const [counts, setCounts] = useState<{ pinned: number; hidden: number }>({
        pinned: 0,
        hidden: 0,
    });
    const [nextOffset, setNextOffset] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [openMenuId, setOpenMenuId] = useState<number | null>(null);

    const [dialog, setDialog] = useState<{
        post: StaffPostItem;
        action: 'hide' | 'delete';
        reason: string;
        busy: boolean;
        error: string | null;
    } | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        if (openMenuId === null) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenMenuId(null);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [openMenuId]);

    const loadPosts = useCallback(
        async (offset = 0, append = false) => {
            if (append) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }
            setError(null);
            try {
                const res = await postApi.listStaff({
                    tab,
                    search: debouncedSearch,
                    limit: PAGE_LIMIT,
                    offset,
                });
                setCounts(res.counts);
                setNextOffset(res.next_offset);
                setPosts((prev) => (append ? [...prev, ...res.results] : res.results));
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load posts.');
            } finally {
                setLoading(false);
                setLoadingMore(false);
            }
        },
        [debouncedSearch, tab],
    );

    useEffect(() => {
        void loadPosts(0, false);
    }, [loadPosts]);

    const runImmediateAction = async (post: StaffPostItem, action: 'pin' | 'unpin' | 'restore') => {
        setOpenMenuId(null);
        const prevPosts = posts;
        const prevCounts = counts;
        setError(null);

        // Optimistic update
        setPosts((current) =>
            current
                .map((item) => {
                    if (item.id !== post.id) return item;
                    if (action === 'pin') return { ...item, is_pinned: true };
                    if (action === 'unpin') return { ...item, is_pinned: false };
                    return { ...item, is_active: true };
                })
                .filter((item) => {
                    if (tab === 'pinned' && action === 'unpin' && item.id === post.id) return false;
                    if (tab === 'hidden' && action === 'restore' && item.id === post.id) return false;
                    return true;
                }),
        );
        setCounts((c) => ({
            pinned:
                action === 'pin'
                    ? c.pinned + 1
                    : action === 'unpin'
                      ? Math.max(0, c.pinned - 1)
                      : c.pinned,
            hidden: action === 'restore' ? Math.max(0, c.hidden - 1) : c.hidden,
        }));

        try {
            await postApi.staffAction(post.id, action);
        } catch (err) {
            setPosts(prevPosts);
            setCounts(prevCounts);
            setError(err instanceof Error ? err.message : 'Moderation action failed.');
        }
    };

    const handleConfirmReasonAction = async () => {
        if (!dialog || dialog.busy) return;
        const reason = dialog.reason.trim();
        if (!reason) {
            setDialog((prev) => (prev ? { ...prev, error: 'Reason is required.' } : prev));
            return;
        }

        const { post, action } = dialog;
        const prevPosts = posts;
        const prevCounts = counts;
        setDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));

        // Optimistic update
        setPosts((current) =>
            action === 'delete'
                ? current.filter((item) => item.id !== post.id)
                : current
                      .map((item) =>
                          item.id === post.id ? { ...item, is_active: false } : item,
                      )
                      .filter((item) => !(tab === 'pinned' && item.id === post.id)),
        );
        setCounts((c) => ({
            pinned: post.is_pinned ? Math.max(0, c.pinned - 1) : c.pinned,
            hidden: action === 'hide' && post.is_active ? c.hidden + 1 : c.hidden,
        }));

        try {
            await postApi.staffAction(post.id, action as StaffPostAction, reason);
            setDialog(null);
        } catch (err) {
            setPosts(prevPosts);
            setCounts(prevCounts);
            setDialog((prev) =>
                prev
                    ? {
                          ...prev,
                          busy: false,
                          error: err instanceof Error ? err.message : 'Action failed.',
                      }
                    : prev,
            );
        }
    };

    const tabs: Array<{ id: StaffPostTab; label: string }> = [
        { id: 'recent', label: 'Recent' },
        { id: 'pinned', label: `Pinned (${counts.pinned})` },
        { id: 'hidden', label: `Hidden (${counts.hidden})` },
        { id: 'staff', label: 'By staff' },
    ];

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <div>
                    <span className={styles.eyebrow}>MODERATION</span>
                    <h1>Posts</h1>
                    <p className={styles.subtitle}>
                        Pin featured updates, hide spam, or remove policy violations.
                    </p>
                </div>
                <Link href="/posts/create" className={styles.goldBtn}>
                    New staff post
                </Link>
            </header>

            {error && <ErrorBanner message={error} onRetry={() => void loadPosts(0, false)} />}

            <section className={styles.panel} aria-label="Posts moderation queue">
                <div className={styles.controls}>
                    <div className={styles.tabs} role="tablist" aria-label="Post filter tabs">
                        {tabs.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                role="tab"
                                aria-selected={tab === item.id}
                                className={`${styles.tabBtn} ${tab === item.id ? styles.tabBtnActive : ''}`}
                                onClick={() => setTab(item.id)}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <input
                        type="search"
                        className={styles.searchInput}
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search author or text..."
                        aria-label="Search posts by author or text"
                    />
                </div>

                {loading ? (
                    <div className={styles.skeletonStack}>
                        {Array.from({ length: 5 }).map((_, i) => (
                            <Skeleton key={i} width="100%" height={74} radius={14} />
                        ))}
                    </div>
                ) : posts.length === 0 ? (
                    <EmptyState
                        title="No posts in this view"
                        description="Switch tabs or clear your search filter."
                    />
                ) : (
                    <>
                        <ul className={styles.list}>
                            {posts.map((post) => {
                                const isMenuOpen = openMenuId === post.id;
                                return (
                                    <li
                                        key={post.id}
                                        className={`${styles.row} ${!post.is_active ? styles.rowHidden : ''}`}
                                    >
                                        <div className={styles.rowMain}>
                                            <Avatar
                                                user={{
                                                    username: post.author.username,
                                                    avatar: post.author.avatar,
                                                }}
                                                size={40}
                                            />
                                            <div className={styles.rowBody}>
                                                <div className={styles.rowMeta}>
                                                    <Link
                                                        href={`/users/${post.author.id}`}
                                                        className={styles.authorLink}
                                                    >
                                                        {post.author.username}
                                                    </Link>
                                                    {post.author.user_type === 'staff' && (
                                                        <StatusChip tone="purple" label="Staff" />
                                                    )}
                                                    {post.is_pinned && (
                                                        <StatusChip tone="gold" label="Pinned" />
                                                    )}
                                                    {!post.is_active && (
                                                        <StatusChip tone="pink" label="Hidden" />
                                                    )}
                                                    <span className={styles.timeText}>
                                                        {formatRelativeAge(post.created_at)}
                                                    </span>
                                                </div>
                                                <p className={styles.excerpt}>
                                                    {post.excerpt || `Post #${post.id}`}
                                                </p>
                                                <div className={styles.countsRow}>
                                                    <span>{post.likes_count} likes</span>
                                                    <span>·</span>
                                                    <span>{post.comments_count} comments</span>
                                                    <span>·</span>
                                                    <Link
                                                        href={`/posts/${post.id}`}
                                                        className={styles.openLink}
                                                    >
                                                        View
                                                    </Link>
                                                </div>
                                            </div>
                                        </div>

                                        <div className={styles.desktopActions}>
                                            <button
                                                type="button"
                                                className={styles.actionBtn}
                                                onClick={() =>
                                                    void runImmediateAction(
                                                        post,
                                                        post.is_pinned ? 'unpin' : 'pin',
                                                    )
                                                }
                                            >
                                                {post.is_pinned ? 'Unpin' : 'Pin'}
                                            </button>
                                            {post.is_active ? (
                                                <button
                                                    type="button"
                                                    className={styles.actionBtn}
                                                    onClick={() =>
                                                        setDialog({
                                                            post,
                                                            action: 'hide',
                                                            reason: '',
                                                            busy: false,
                                                            error: null,
                                                        })
                                                    }
                                                >
                                                    Hide
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className={styles.restoreBtn}
                                                    onClick={() =>
                                                        void runImmediateAction(post, 'restore')
                                                    }
                                                >
                                                    Restore
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className={styles.deleteBtn}
                                                onClick={() =>
                                                    setDialog({
                                                        post,
                                                        action: 'delete',
                                                        reason: '',
                                                        busy: false,
                                                        error: null,
                                                    })
                                                }
                                            >
                                                Delete
                                            </button>
                                        </div>

                                        <div className={styles.mobileMenuWrap}>
                                            <button
                                                type="button"
                                                className={styles.menuTrigger}
                                                aria-haspopup="menu"
                                                aria-expanded={isMenuOpen}
                                                aria-label={`Moderation actions for post ${post.id}`}
                                                onClick={() =>
                                                    setOpenMenuId(isMenuOpen ? null : post.id)
                                                }
                                            >
                                                ⋯
                                            </button>
                                            {isMenuOpen && (
                                                <div className={styles.mobileMenu} role="menu">
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={() =>
                                                            void runImmediateAction(
                                                                post,
                                                                post.is_pinned ? 'unpin' : 'pin',
                                                            )
                                                        }
                                                    >
                                                        {post.is_pinned ? 'Unpin' : 'Pin'}
                                                    </button>
                                                    {post.is_active ? (
                                                        <button
                                                            type="button"
                                                            role="menuitem"
                                                            onClick={() => {
                                                                setOpenMenuId(null);
                                                                setDialog({
                                                                    post,
                                                                    action: 'hide',
                                                                    reason: '',
                                                                    busy: false,
                                                                    error: null,
                                                                });
                                                            }}
                                                        >
                                                            Hide
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            role="menuitem"
                                                            onClick={() =>
                                                                void runImmediateAction(
                                                                    post,
                                                                    'restore',
                                                                )
                                                            }
                                                        >
                                                            Restore
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className={styles.menuDanger}
                                                        onClick={() => {
                                                            setOpenMenuId(null);
                                                            setDialog({
                                                                post,
                                                                action: 'delete',
                                                                reason: '',
                                                                busy: false,
                                                                error: null,
                                                            });
                                                        }}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        {nextOffset !== null && (
                            <button
                                type="button"
                                className={styles.loadMoreBtn}
                                disabled={loadingMore}
                                onClick={() => void loadPosts(nextOffset, true)}
                            >
                                {loadingMore ? 'Loading...' : 'Load more'}
                            </button>
                        )}
                    </>
                )}
            </section>

            {dialog && (
                <ConfirmDialog
                    open
                    title={dialog.action === 'delete' ? 'Delete post permanently?' : 'Hide post from feed?'}
                    description={
                        dialog.action === 'delete'
                            ? 'This permanently removes the post and its comments. A reason is required for the audit log.'
                            : 'This hides the post from all members immediately. You can restore it later from the Hidden tab.'
                    }
                    confirmLabel={dialog.action === 'delete' ? 'Delete Post' : 'Hide Post'}
                    confirmTone="danger"
                    busy={dialog.busy}
                    error={dialog.error}
                    confirmDisabled={!dialog.reason.trim()}
                    onConfirm={() => void handleConfirmReasonAction()}
                    onCancel={() => !dialog.busy && setDialog(null)}
                >
                    <label className={styles.reasonField}>
                        <span>Reason (required)</span>
                        <textarea
                            rows={3}
                            maxLength={255}
                            value={dialog.reason}
                            onChange={(e) =>
                                setDialog((prev) =>
                                    prev ? { ...prev, reason: e.target.value, error: null } : prev,
                                )
                            }
                            placeholder="Explain why this post is being moderated..."
                        />
                    </label>
                </ConfirmDialog>
            )}
        </div>
    );
}
