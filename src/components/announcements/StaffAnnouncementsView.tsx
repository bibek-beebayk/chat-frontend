'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ConfirmDialog } from '@/components/staff/ConfirmDialog';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/staff/StaffUi';
import { Toast } from '@/components/ui/Toast';
import { ApiError } from '@/lib/api';
import { AnnouncementInput, announcementApi, computeAnnouncementStatus } from '@/lib/announcements';
import { Announcement, AnnouncementStatus } from '@/types';
import { AnnouncementCard } from './AnnouncementCard';
import { AnnouncementComposer } from './AnnouncementComposer';
import { AnnouncementActionHandlers, AnnouncementTable } from './AnnouncementTable';
import {
    AUDIENCE_OPTIONS,
    CATEGORY_OPTIONS,
    PRIORITY_OPTIONS,
    formatShortDate,
    formatShortDateTime,
    getCategoryLabel,
    stripHtml,
} from './templates';
import styles from './StaffAnnouncementsView.module.css';

const VIEW_STORAGE_KEY = 'rollin:staff-announcements-view';
const PAGE_SIZE = 20;

type StatusTab = 'all' | AnnouncementStatus;

function extractError(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
        if (err.errors && typeof err.errors === 'object') {
            const flat = Object.values(err.errors).flat();
            const first = flat.find((v) => typeof v === 'string' && v.trim());
            if (typeof first === 'string') return first;
        }
        return err.message || fallback;
    }
    if (err instanceof Error) return err.message;
    return fallback;
}

export function StaffAnnouncementsView({ authorName }: { authorName?: string }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const handledEditParamRef = useRef<string | null>(null);

    const [items, setItems] = useState<Announcement[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [statusTab, setStatusTab] = useState<StatusTab>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [audienceFilter, setAudienceFilter] = useState('all');
    const [priorityFilter, setPriorityFilter] = useState('all');
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    const [openMenuId, setOpenMenuId] = useState<number | null>(null);
    const [busyId, setBusyId] = useState<number | null>(null);

    const [composerOpen, setComposerOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<Announcement | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const filterRef = useRef<HTMLDivElement | null>(null);

    // Hydrate saved view preference
    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
            if (saved === 'table' || saved === 'cards') {
                setViewMode(saved);
            }
        } catch {
            // ignore
        }
    }, []);

    const changeViewMode = (next: 'table' | 'cards') => {
        setViewMode(next);
        try {
            window.localStorage.setItem(VIEW_STORAGE_KEY, next);
        } catch {
            // ignore
        }
    };

    const loadAll = useCallback(async (silent = false) => {
        if (silent) setRefreshing(true);
        else setLoading(true);
        setError(null);
        try {
            const list = await announcementApi.listManage();
            setItems(list);
        } catch (err) {
            setError(extractError(err, 'Failed to load announcements.'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void loadAll(false);
    }, [loadAll]);

    // Support /announcements?edit=<id> from detail page staff bar
    useEffect(() => {
        const editParam = searchParams?.get('edit');
        if (!editParam || loading || handledEditParamRef.current === editParam) return;
        const targetId = Number(editParam);
        if (!Number.isFinite(targetId) || targetId <= 0) return;
        const match = items.find((i) => i.id === targetId);
        if (match) {
            handledEditParamRef.current = editParam;
            setEditingItem(match);
            setComposerOpen(true);
            router.replace('/announcements', { scroll: false });
        }
    }, [items, loading, router, searchParams]);

    // Close popovers on outside click
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
                setFiltersOpen(false);
            }
            const target = event.target as HTMLElement | null;
            if (openMenuId !== null && !target?.closest(`.${styles.moreWrap}`)) {
                setOpenMenuId(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [openMenuId]);

    // Reset pagination when filters change
    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [statusTab, searchQuery, categoryFilter, audienceFilter, priorityFilter]);

    const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type });
    }, []);

    // Derived stats & counts
    const stats = useMemo(() => {
        let live = 0;
        let scheduled = 0;
        let draft = 0;
        let expired = 0;
        let pinned = 0;
        let nextScheduledAt: string | null = null;
        let readRateSum = 0;
        let readRateCount = 0;
        const audienceCounts: Partial<Record<string, number>> = {};

        for (const item of items) {
            const st = computeAnnouncementStatus(item);
            if (st === 'live') {
                live += 1;
                if (typeof item.read_count === 'number' && typeof item.audience_size === 'number' && item.audience_size > 0) {
                    readRateSum += Math.min(1, item.read_count / item.audience_size);
                    readRateCount += 1;
                }
            } else if (st === 'scheduled') {
                scheduled += 1;
                if (item.published_at) {
                    if (!nextScheduledAt || Date.parse(item.published_at) < Date.parse(nextScheduledAt)) {
                        nextScheduledAt = item.published_at;
                    }
                }
            } else if (st === 'draft') {
                draft += 1;
            } else if (st === 'expired') {
                expired += 1;
            }
            if (item.is_pinned) pinned += 1;
            if (typeof item.audience_size === 'number' && audienceCounts[item.audience] === undefined) {
                audienceCounts[item.audience] = item.audience_size;
            }
        }

        const avgReadRate = readRateCount > 0 ? `${Math.round((readRateSum / readRateCount) * 100)}%` : '—';
        return {
            total: items.length,
            live,
            scheduled,
            draft,
            expired,
            pinned,
            nextScheduledAt,
            avgReadRate,
            audienceCounts,
        };
    }, [items]);

    const pinnedItems = useMemo(() => items.filter((i) => i.is_pinned).slice(0, 3), [items]);

    const activeFilterCount =
        (categoryFilter !== 'all' ? 1 : 0) +
        (audienceFilter !== 'all' ? 1 : 0) +
        (priorityFilter !== 'all' ? 1 : 0);

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return items.filter((item) => {
            const st = computeAnnouncementStatus(item);
            if (statusTab !== 'all' && st !== statusTab) return false;
            if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
            if (audienceFilter !== 'all' && item.audience !== audienceFilter) return false;
            if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
            if (q) {
                const hay = `${item.title} ${item.summary || ''} ${stripHtml(item.content)}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [items, statusTab, categoryFilter, audienceFilter, priorityFilter, searchQuery]);

    const visibleItems = useMemo(
        () => filteredItems.slice(0, visibleCount),
        [filteredItems, visibleCount],
    );

    const clearFilters = () => {
        setStatusTab('all');
        setSearchQuery('');
        setCategoryFilter('all');
        setAudienceFilter('all');
        setPriorityFilter('all');
    };

    const handleSaveComposer = async (input: AnnouncementInput, editingId: number | null) => {
        if (editingId) {
            await announcementApi.update(editingId, input);
            showToast('Announcement updated.');
        } else {
            await announcementApi.create(input);
            showToast(
                input.is_published
                    ? input.published_at && Date.parse(input.published_at) > Date.now()
                        ? 'Announcement scheduled.'
                        : 'Announcement published.'
                    : 'Draft saved.',
            );
        }
        await loadAll(true);
    };

    const handleTogglePin = async (item: Announcement) => {
        if (!item.is_pinned && stats.pinned >= 3) {
            showToast('Only 3 announcements can be pinned. Unpin one first.', 'error');
            return;
        }
        setBusyId(item.id);
        try {
            await announcementApi.patch(item.id, { is_pinned: !item.is_pinned });
            showToast(item.is_pinned ? 'Announcement unpinned.' : 'Announcement pinned to top.');
            await loadAll(true);
        } catch (err) {
            showToast(extractError(err, 'Could not update pin status.'), 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handlePublish = async (item: Announcement) => {
        setBusyId(item.id);
        try {
            await announcementApi.publish(item.id);
            showToast('Announcement is now live.');
            await loadAll(true);
        } catch (err) {
            showToast(extractError(err, 'Could not publish announcement.'), 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handleUnpublish = async (item: Announcement) => {
        setBusyId(item.id);
        try {
            await announcementApi.unpublish(item.id);
            showToast('Announcement moved to drafts.');
            await loadAll(true);
        } catch (err) {
            showToast(extractError(err, 'Could not unpublish announcement.'), 'error');
        } finally {
            setBusyId(null);
        }
    };

    const handleDuplicate = async (item: Announcement) => {
        setBusyId(item.id);
        try {
            await announcementApi.duplicate(item.id);
            showToast('Announcement duplicated as draft.');
            await loadAll(true);
        } catch (err) {
            showToast(extractError(err, 'Could not duplicate announcement.'), 'error');
        } finally {
            setBusyId(null);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleteBusy(true);
        setDeleteError(null);
        try {
            await announcementApi.delete(deleteTarget.id);
            setDeleteTarget(null);
            showToast('Announcement deleted.');
            await loadAll(true);
        } catch (err) {
            setDeleteError(extractError(err, 'Could not delete announcement.'));
        } finally {
            setDeleteBusy(false);
        }
    };

    const unpublishInsteadOfDelete = async () => {
        if (!deleteTarget) return;
        setDeleteBusy(true);
        setDeleteError(null);
        try {
            await announcementApi.unpublish(deleteTarget.id);
            setDeleteTarget(null);
            showToast('Announcement unpublished and kept as draft.');
            await loadAll(true);
        } catch (err) {
            setDeleteError(extractError(err, 'Could not unpublish announcement.'));
        } finally {
            setDeleteBusy(false);
        }
    };

    const handlers: AnnouncementActionHandlers = {
        onEdit: (item) => {
            setEditingItem(item);
            setComposerOpen(true);
        },
        onTogglePin: (item) => void handleTogglePin(item),
        onViewAsMember: (item) => router.push(`/announcements/${item.id}`),
        onDuplicate: (item) => void handleDuplicate(item),
        onPublish: (item) => void handlePublish(item),
        onUnpublish: (item) => void handleUnpublish(item),
        onDelete: (item) => {
            setDeleteError(null);
            setDeleteTarget(item);
        },
    };

    const statusTabs: Array<{ key: StatusTab; label: string; count: number }> = [
        { key: 'all', label: 'All', count: stats.total },
        { key: 'live', label: 'Live', count: stats.live },
        { key: 'scheduled', label: 'Scheduled', count: stats.scheduled },
        { key: 'draft', label: 'Drafts', count: stats.draft },
        { key: 'expired', label: 'Expired', count: stats.expired },
    ];

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div className={styles.headerCopy}>
                    <span className={styles.eyebrow}>CONTENT</span>
                    <h1 className={styles.title}>Announcements</h1>
                    <p className={styles.description}>
                        Publish official updates, schedule launches, and track member reach.
                    </p>
                </div>
                <div className={styles.headerActions}>
                    <button
                        type="button"
                        className={styles.refreshBtn}
                        onClick={() => void loadAll(true)}
                        disabled={refreshing || loading}
                    >
                        {refreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                    <button
                        type="button"
                        className={styles.newBtn}
                        onClick={() => {
                            setEditingItem(null);
                            setComposerOpen(true);
                        }}
                    >
                        New announcement
                    </button>
                </div>
            </header>

            <section className={styles.statsGrid} aria-label="Announcement statistics">
                <div className={styles.statTile}>
                    <span className={styles.statLabel}>Live</span>
                    <strong className={styles.statValue}>{loading ? '—' : stats.live}</strong>
                    <span className={styles.statSub}>Visible to members</span>
                </div>
                <div className={styles.statTile}>
                    <span className={styles.statLabel}>Scheduled</span>
                    <strong className={styles.statValue}>{loading ? '—' : stats.scheduled}</strong>
                    <span className={styles.statSub}>
                        {stats.nextScheduledAt ? `Next: ${formatShortDateTime(stats.nextScheduledAt)}` : 'None scheduled'}
                    </span>
                </div>
                <div className={styles.statTile}>
                    <span className={styles.statLabel}>Drafts</span>
                    <strong className={styles.statValue}>{loading ? '—' : stats.draft}</strong>
                    <span className={styles.statSub}>Unpublished work</span>
                </div>
                <div className={styles.statTile}>
                    <span className={styles.statLabel}>Pinned</span>
                    <strong className={styles.statValue}>{loading ? '—' : `${stats.pinned} / 3`}</strong>
                    <span className={styles.statSub}>Max 3 shown on top</span>
                </div>
                <div className={styles.statTile}>
                    <span className={styles.statLabel}>Avg read rate</span>
                    <strong className={styles.statValue}>{loading ? '—' : stats.avgReadRate}</strong>
                    <span className={styles.statSub}>Across live posts</span>
                </div>
            </section>

            {!loading && (
                <section className={styles.pinnedSection} aria-label="Pinned announcements">
                    <div className={styles.pinnedSectionHead}>
                        <span>Pinned on top ({pinnedItems.length} of 3)</span>
                    </div>
                    <div className={styles.pinnedStrip}>
                        {pinnedItems.map((item) => {
                            const initial = getCategoryLabel(item.category, item.category_label).charAt(0).toUpperCase();
                            const readText =
                                typeof item.read_count === 'number'
                                    ? `${item.read_count} reads`
                                    : null;
                            return (
                                <div key={item.id} className={styles.pinnedCard}>
                                    <span className={styles.pinnedThumb}>
                                        {item.cover_image ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img src={item.cover_image} alt="" />
                                        ) : (
                                            initial
                                        )}
                                    </span>
                                    <div className={styles.pinnedInfo}>
                                        <span className={styles.pinnedEyebrow}>PINNED</span>
                                        <button
                                            type="button"
                                            className={styles.pinnedTitle}
                                            onClick={() => handlers.onEdit(item)}
                                        >
                                            {item.title}
                                        </button>
                                        <span className={styles.pinnedMeta}>
                                            {formatShortDate(item.published_at || item.created_at)}
                                            {readText ? ` · ${readText}` : ''}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        className={styles.unpinBtn}
                                        onClick={() => void handleTogglePin(item)}
                                        disabled={busyId === item.id}
                                        aria-label={`Unpin ${item.title}`}
                                    >
                                        Unpin
                                    </button>
                                </div>
                            );
                        })}
                        {pinnedItems.length < 3 && (
                            <button
                                type="button"
                                className={styles.pinnedPlaceholder}
                                onClick={() => {
                                    setEditingItem(null);
                                    setComposerOpen(true);
                                }}
                            >
                                + Pin one more announcement
                            </button>
                        )}
                    </div>
                </section>
            )}

            <section className={styles.toolbar} aria-label="Filter announcements">
                <div className={styles.statusTabs} role="tablist" aria-label="Status filter">
                    {statusTabs.map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={statusTab === tab.key}
                            className={`${styles.statusTab} ${statusTab === tab.key ? styles.statusTabActive : ''}`}
                            onClick={() => setStatusTab(tab.key)}
                        >
                            <span>{tab.label}</span>
                            <span className={styles.tabCount}>{tab.count}</span>
                        </button>
                    ))}
                </div>

                <div className={styles.toolbarRight}>
                    <input
                        type="search"
                        className={styles.searchInput}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search title or summary..."
                        aria-label="Search announcements"
                    />

                    <div className={styles.filterWrap} ref={filterRef}>
                        <button
                            type="button"
                            className={styles.filterBtn}
                            onClick={() => setFiltersOpen((prev) => !prev)}
                            aria-expanded={filtersOpen}
                        >
                            <span>Filters</span>
                            {activeFilterCount > 0 && (
                                <span className={styles.filterCountDot}>{activeFilterCount}</span>
                            )}
                        </button>

                        {filtersOpen && (
                            <div className={styles.filterPopover}>
                                <div className={styles.filterField}>
                                    <label htmlFor="ann-filter-cat">Category</label>
                                    <select
                                        id="ann-filter-cat"
                                        value={categoryFilter}
                                        onChange={(e) => setCategoryFilter(e.target.value)}
                                    >
                                        <option value="all">All categories</option>
                                        {CATEGORY_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className={styles.filterField}>
                                    <label htmlFor="ann-filter-aud">Audience</label>
                                    <select
                                        id="ann-filter-aud"
                                        value={audienceFilter}
                                        onChange={(e) => setAudienceFilter(e.target.value)}
                                    >
                                        <option value="all">All audiences</option>
                                        {AUDIENCE_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className={styles.filterField}>
                                    <label htmlFor="ann-filter-pri">Priority</label>
                                    <select
                                        id="ann-filter-pri"
                                        value={priorityFilter}
                                        onChange={(e) => setPriorityFilter(e.target.value)}
                                    >
                                        <option value="all">All priorities</option>
                                        {PRIORITY_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <button
                                    type="button"
                                    className={styles.clearFiltersBtn}
                                    onClick={() => {
                                        setCategoryFilter('all');
                                        setAudienceFilter('all');
                                        setPriorityFilter('all');
                                    }}
                                >
                                    Reset filters
                                </button>
                            </div>
                        )}
                    </div>

                    <div className={styles.viewToggle} role="group" aria-label="View layout">
                        <button
                            type="button"
                            className={`${styles.viewBtn} ${viewMode === 'table' ? styles.viewBtnActive : ''}`}
                            onClick={() => changeViewMode('table')}
                            aria-pressed={viewMode === 'table'}
                        >
                            Table
                        </button>
                        <button
                            type="button"
                            className={`${styles.viewBtn} ${viewMode === 'cards' ? styles.viewBtnActive : ''}`}
                            onClick={() => changeViewMode('cards')}
                            aria-pressed={viewMode === 'cards'}
                        >
                            Cards
                        </button>
                    </div>
                </div>
            </section>

            {error && <ErrorBanner message={error} onRetry={() => void loadAll(false)} busy={loading} />}

            {loading ? (
                <div className={styles.skeletonList} aria-label="Loading announcements">
                    {Array.from({ length: 5 }).map((_, idx) => (
                        <div key={idx} className={styles.skeletonRow}>
                            <Skeleton width={44} height={44} radius={10} />
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <Skeleton width="42%" height={14} />
                                <Skeleton width="70%" height={12} />
                            </div>
                            <Skeleton width={76} height={24} radius={999} />
                        </div>
                    ))}
                </div>
            ) : items.length === 0 ? (
                <EmptyState
                    title="No announcements yet"
                    description="Create your first community update, bonus drop, or maintenance notice."
                    action={
                        <button
                            type="button"
                            className={styles.newBtn}
                            onClick={() => {
                                setEditingItem(null);
                                setComposerOpen(true);
                            }}
                        >
                            New announcement
                        </button>
                    }
                />
            ) : filteredItems.length === 0 ? (
                <EmptyState
                    title="No matching announcements"
                    description="Try adjusting your search term or active filters."
                    action={
                        <button type="button" className={styles.refreshBtn} onClick={clearFilters}>
                            Clear filters
                        </button>
                    }
                />
            ) : (
                <>
                    <div className={styles.desktopOnly}>
                        {viewMode === 'table' ? (
                            <AnnouncementTable
                                items={visibleItems}
                                openMenuId={openMenuId}
                                onToggleMenu={setOpenMenuId}
                                busyId={busyId}
                                handlers={handlers}
                            />
                        ) : (
                            <div className={styles.cardsGrid}>
                                {visibleItems.map((item) => (
                                    <AnnouncementCard
                                        key={item.id}
                                        item={item}
                                        openMenuId={openMenuId}
                                        onToggleMenu={setOpenMenuId}
                                        busy={busyId === item.id}
                                        handlers={handlers}
                                    />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className={styles.mobileOnly}>
                        <div className={styles.cardsGrid}>
                            {visibleItems.map((item) => (
                                <AnnouncementCard
                                    key={item.id}
                                    item={item}
                                    openMenuId={openMenuId}
                                    onToggleMenu={setOpenMenuId}
                                    busy={busyId === item.id}
                                    handlers={handlers}
                                />
                            ))}
                        </div>
                    </div>

                    {visibleCount < filteredItems.length && (
                        <div className={styles.loadMoreWrap}>
                            <button
                                type="button"
                                className={styles.loadMoreBtn}
                                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                            >
                                Load more ({filteredItems.length - visibleCount} remaining)
                            </button>
                        </div>
                    )}
                </>
            )}

            <AnnouncementComposer
                open={composerOpen}
                editing={editingItem}
                pinnedCount={stats.pinned}
                audienceCounts={stats.audienceCounts}
                authorName={authorName}
                onClose={() => {
                    setComposerOpen(false);
                    setEditingItem(null);
                }}
                onSave={handleSaveComposer}
            />

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title="Delete announcement?"
                description={
                    deleteTarget
                        ? `Permanently delete "${deleteTarget.title}"? This removes the announcement and its read history and cannot be undone.`
                        : undefined
                }
                confirmLabel="Delete"
                confirmTone="danger"
                busy={deleteBusy}
                error={deleteError}
                onConfirm={() => void confirmDelete()}
                onCancel={() => {
                    if (!deleteBusy) {
                        setDeleteTarget(null);
                        setDeleteError(null);
                    }
                }}
            >
                {deleteTarget?.is_published && (
                    <div className={styles.unpublishInsteadBox}>
                        <span>Want to hide it without losing history?</span>
                        <button
                            type="button"
                            className={styles.unpublishInsteadBtn}
                            onClick={() => void unpublishInsteadOfDelete()}
                            disabled={deleteBusy}
                        >
                            Unpublish instead
                        </button>
                    </div>
                )}
            </ConfirmDialog>

            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </div>
    );
}
