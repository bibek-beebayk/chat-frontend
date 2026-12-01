'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { staffRequestsApi } from '@/lib/staffRequests';
import {
    StaffRequestItem,
    StaffRequestSource,
    StaffRequestStatusFilter,
    StaffRequestsCounts,
} from '@/types';
import { ConfirmDialog } from '@/components/staff/ConfirmDialog';
import {
    AgeLabel,
    Avatar,
    CopyButton,
    EmptyState,
    ErrorBanner,
    Skeleton,
    SourceChip,
    StatusChip,
    formatRequestAmount,
    statusToneFor,
} from '@/components/staff/StaffUi';
import { SourceDetails, VerificationRecords } from '@/components/staff/RequestDetails';
import { formatCount, formatCurrency, formatWaitDuration } from '@/components/staff/formatters';
import styles from './page.module.css';

const PAGE_LIMIT = 20;

const QUICK_REJECT_REASONS = [
    'Duplicate request',
    'Streak no longer active',
    'Wrong Hi-Rollin username',
];

const SOURCE_TABS: Array<{ id: StaffRequestSource | ''; label: string }> = [
    { id: '', label: 'All' },
    { id: 'login_streak', label: 'Streak' },
    { id: 'scratch_bonus', label: 'Scratch' },
    { id: 'win_bonus', label: 'Win' },
    { id: 'points', label: 'Points' },
];

const STATUS_CHIPS: Array<{ id: StaffRequestStatusFilter; label: string }> = [
    { id: 'needs_action', label: 'Needs action' },
    { id: 'approved', label: 'Approved' },
    { id: 'completed', label: 'Completed' },
    { id: 'rejected', label: 'Rejected' },
];

function getActionCopy(kind: 'streak' | 'points', action: 'approved' | 'completed' | 'rejected') {
    if (action === 'approved') {
        return {
            title: 'Approve redemption?',
            description:
                kind === 'points'
                    ? 'This moves the request to the approved queue. Complete it once the reward has been delivered.'
                    : 'This moves the request to the approved queue. You can complete it after applying the credit.',
            confirmLabel: 'Approve Request',
        };
    }
    if (action === 'completed') {
        return {
            title: 'Complete redemption?',
            description:
                kind === 'points'
                    ? 'This marks the reward as delivered. Points were already deducted when the request was submitted.'
                    : 'This marks the credit as paid. Streak-based requests reset the player streak after completion.',
            confirmLabel: 'Complete Request',
        };
    }
    return {
        title: 'Reject redemption?',
        description:
            kind === 'points'
                ? 'This refunds the held points back to the player and closes the request. A reason is required.'
                : 'This closes the request and lets the player submit a new request when eligible. A reason is required.',
        confirmLabel: 'Reject Request',
    };
}

function isAlreadyHandledError(message: string): boolean {
    const lower = message.toLowerCase();
    return (
        lower.includes('already completed') ||
        lower.includes('already rejected') ||
        lower.includes('already handled') ||
        lower.includes('can only be completed') ||
        lower.includes('cannot be completed')
    );
}

function formatFullDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(d);
}

function RequestsQueueContent() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();

    const initialSourceParam = (searchParams.get('source') || '') as StaffRequestSource | '';
    const initialStatusParam = (searchParams.get('status') || 'needs_action') as StaffRequestStatusFilter;
    const initialKeyParam = searchParams.get('key') || '';

    const [sourceFilter, setSourceFilter] = useState<StaffRequestSource | ''>(
        ['', 'login_streak', 'scratch_bonus', 'win_bonus', 'points'].includes(initialSourceParam)
            ? initialSourceParam
            : '',
    );
    const [statusFilter, setStatusFilter] = useState<StaffRequestStatusFilter>(
        ['needs_action', 'pending', 'approved', 'completed', 'rejected'].includes(initialStatusParam)
            ? initialStatusParam
            : 'needs_action',
    );
    const [ordering, setOrdering] = useState<'oldest' | 'newest'>('oldest');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const [items, setItems] = useState<StaffRequestItem[]>([]);
    const [counts, setCounts] = useState<StaffRequestsCounts | null>(null);
    const [oldestNeedsActionAt, setOldestNeedsActionAt] = useState<string | null>(null);
    const [nextOffset, setNextOffset] = useState<number | null>(null);
    const [initialLoading, setInitialLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [selectedKey, setSelectedKey] = useState<string>(initialKeyParam);
    const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
    const [staffNote, setStaffNote] = useState('');

    const [dialogState, setDialogState] = useState<{
        item: StaffRequestItem;
        action: 'approved' | 'completed' | 'rejected';
        rejectReason: string;
        busy: boolean;
        error: string | null;
    } | null>(null);

    const selectedKeyRef = useRef<string>(initialKeyParam);
    selectedKeyRef.current = selectedKey;
    const hasLoadedRef = useRef(false);

    // Debounce search input by 300ms
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    // Auth guard
    useEffect(() => {
        if (!authLoading && !user) {
            router.replace('/login');
            return;
        }
        if (!authLoading && user && user.user_type !== 'staff') {
            router.replace('/');
        }
    }, [authLoading, router, user]);

    const fetchRequests = useCallback(
        async (opts: { append?: boolean; offset?: number; silent?: boolean } = {}) => {
            if (!user || user.user_type !== 'staff') return;
            const append = Boolean(opts.append);
            const offset = opts.offset ?? 0;

            if (append) {
                setLoadingMore(true);
            } else if (!hasLoadedRef.current) {
                setInitialLoading(true);
            } else if (!opts.silent) {
                setRefreshing(true);
            }

            try {
                const response = await staffRequestsApi.list({
                    status: statusFilter,
                    source: sourceFilter,
                    search: debouncedSearch,
                    ordering,
                    limit: PAGE_LIMIT,
                    offset,
                });

                setCounts(response.counts);
                setOldestNeedsActionAt(response.oldest_needs_action_at);
                setNextOffset(response.next_offset);
                setError(null);

                setItems((prev) => {
                    const nextList = append ? [...prev, ...response.results] : response.results;
                    const currentKey = selectedKeyRef.current;
                    const stillExists = nextList.some((row) => row.key === currentKey);
                    if (!stillExists) {
                        setSelectedKey(nextList[0]?.key || '');
                    }
                    return nextList;
                });
                hasLoadedRef.current = true;
            } catch (err) {
                const msg = err instanceof Error ? err.message : 'Failed to load requests.';
                setError(
                    hasLoadedRef.current
                        ? `Could not refresh requests (${msg}). Showing previous list.`
                        : msg,
                );
            } finally {
                setInitialLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
        },
        [debouncedSearch, ordering, sourceFilter, statusFilter, user],
    );

    useEffect(() => {
        if (user?.user_type === 'staff') {
            void fetchRequests({ append: false, offset: 0 });
        }
    }, [fetchRequests, user]);

    const selectedItem = useMemo(
        () => items.find((item) => item.key === selectedKey) || items[0] || null,
        [items, selectedKey],
    );

    // Sync staffNote when switching selected item
    useEffect(() => {
        setStaffNote(selectedItem?.staff_note || '');
    }, [selectedItem?.key, selectedItem?.staff_note]);

    const openActionDialog = useCallback(
        (item: StaffRequestItem, action: 'approved' | 'completed' | 'rejected') => {
            setDialogState({
                item,
                action,
                rejectReason: action === 'rejected' ? staffNote.trim() : '',
                busy: false,
                error: null,
            });
        },
        [staffNote],
    );

    const handleConfirmAction = useCallback(async () => {
        if (!dialogState || dialogState.busy) return;
        const { item, action, rejectReason } = dialogState;
        const noteToSend = action === 'rejected' ? rejectReason.trim() : staffNote.trim();

        if (action === 'rejected' && !noteToSend) {
            setDialogState((prev) =>
                prev ? { ...prev, error: 'Rejection reason is required.' } : prev,
            );
            return;
        }

        setDialogState((prev) => (prev ? { ...prev, busy: true, error: null } : prev));

        try {
            await staffRequestsApi.act(item, action, noteToSend);

            // Queue flow: remove or update row and auto-select the NEXT item in the list.
            setItems((prev) => {
                const idx = prev.findIndex((row) => row.key === item.key);
                const staysInList =
                    (statusFilter === 'needs_action' && action === 'approved') ||
                    statusFilter === action;

                if (staysInList) {
                    const updated = prev.map((row) =>
                        row.key === item.key
                            ? {
                                  ...row,
                                  status: action,
                                  status_label:
                                      action.charAt(0).toUpperCase() + action.slice(1),
                                  staff_note: noteToSend,
                              }
                            : row,
                    );
                    const nextRow = updated[idx + 1] || updated[idx];
                    if (nextRow) setSelectedKey(nextRow.key);
                    return updated;
                }

                const filtered = prev.filter((row) => row.key !== item.key);
                const nextRow = filtered[idx] || filtered[idx - 1] || null;
                setSelectedKey(nextRow?.key || '');
                if (!nextRow) setMobileSheetOpen(false);
                return filtered;
            });

            setStaffNote('');
            setDialogState(null);
            // Background refresh for updated counts & pagination
            void fetchRequests({ append: false, offset: 0, silent: true });
        } catch (err) {
            const rawMessage = err instanceof Error ? err.message : 'Failed to update request.';
            if (isAlreadyHandledError(rawMessage)) {
                setDialogState((prev) =>
                    prev
                        ? { ...prev, busy: false, error: 'That request was already handled.' }
                        : prev,
                );
                void fetchRequests({ append: false, offset: 0, silent: true });
            } else {
                setDialogState((prev) =>
                    prev ? { ...prev, busy: false, error: rawMessage } : prev,
                );
            }
        }
    }, [dialogState, fetchRequests, staffNote, statusFilter]);

    // Keyboard shortcuts: J/K next/prev, A approve, R reject, Esc close mobile sheet
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (dialogState) return;
            const target = event.target as HTMLElement | null;
            const tag = target?.tagName?.toLowerCase();
            if (
                tag === 'input' ||
                tag === 'textarea' ||
                tag === 'select' ||
                target?.isContentEditable
            ) {
                return;
            }

            if (event.key === 'Escape' && mobileSheetOpen) {
                event.preventDefault();
                setMobileSheetOpen(false);
                return;
            }

            if (items.length === 0) return;
            const currentIdx = items.findIndex((row) => row.key === selectedItem?.key);

            if (event.key === 'j' || event.key === 'J') {
                event.preventDefault();
                const next = items[Math.min(items.length - 1, currentIdx + 1)];
                if (next) setSelectedKey(next.key);
            } else if (event.key === 'k' || event.key === 'K') {
                event.preventDefault();
                const prev = items[Math.max(0, currentIdx - 1)];
                if (prev) setSelectedKey(prev.key);
            } else if ((event.key === 'a' || event.key === 'A') && selectedItem?.status === 'pending') {
                event.preventDefault();
                openActionDialog(selectedItem, 'approved');
            } else if ((event.key === 'r' || event.key === 'R') && selectedItem?.status === 'pending') {
                event.preventDefault();
                openActionDialog(selectedItem, 'rejected');
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [dialogState, items, mobileSheetOpen, openActionDialog, selectedItem]);

    if (authLoading || !user || user.user_type !== 'staff') {
        return (
            <DashboardLayout>
                <div className={styles.loadingPage}>
                    <div className="spinner" />
                </div>
            </DashboardLayout>
        );
    }

    const totalNeedsAction = counts ? counts.pending + counts.approved : 0;

    const getSourceCount = (id: StaffRequestSource | ''): number | null => {
        if (!counts) return null;
        if (id === '') return totalNeedsAction;
        return counts.by_source[id] ?? 0;
    };

    const renderDetailBody = (item: StaffRequestItem, isSheet: boolean) => {
        const isPending = item.status === 'pending';
        const isApproved = item.status === 'approved';
        const isFinal = item.status === 'completed' || item.status === 'rejected';

        return (
            <div className={styles.detailInner}>
                <div className={styles.detailHeader}>
                    <div className={styles.detailUserBlock}>
                        <Avatar user={item.user} size={46} />
                        <div className={styles.detailUserMeta}>
                            <div className={styles.detailNameRow}>
                                <h2>{item.user.username}</h2>
                                <StatusChip tone={statusToneFor(item.status)} label={item.status_label} />
                            </div>
                            <p className={styles.detailEmail}>{item.user.email}</p>
                            <Link href={`/users/${item.user.id}`} className={styles.profileLink}>
                                View profile →
                            </Link>
                        </div>
                    </div>
                    <div className={styles.detailAmountBox}>
                        <span>Amount</span>
                        <strong>{formatRequestAmount(item.amount, item.unit)}</strong>
                    </div>
                </div>

                <div className={styles.hiRollinBox}>
                    <div>
                        <span className={styles.boxLabel}>Hi-Rollin Username</span>
                        <strong className={styles.hiRollinValue}>
                            {item.hi_rollin_username || 'Not provided'}
                        </strong>
                    </div>
                    {item.hi_rollin_username && <CopyButton text={item.hi_rollin_username} />}
                </div>

                <dl className={styles.metaGrid}>
                    <div>
                        <dt>Source</dt>
                        <dd>
                            <SourceChip source={item.source} label={item.source_label} />
                        </dd>
                    </div>
                    <div>
                        <dt>Requested</dt>
                        <dd className={styles.requestedValue}>
                            <span>{formatFullDate(item.created_at)}</span>
                            <AgeLabel createdAt={item.created_at} prefix="·" />
                        </dd>
                    </div>
                </dl>

                {item.source === 'login_streak' ? (
                    <VerificationRecords item={item} />
                ) : (
                    <SourceDetails item={item} />
                )}

                {item.note && (
                    <div className={styles.noteCard}>
                        <span className={styles.boxLabel}>Player Note</span>
                        <p>{item.note}</p>
                    </div>
                )}

                {isFinal ? (
                    <div className={styles.readonlyBox}>
                        <span className={styles.boxLabel}>Resolution</span>
                        <p>
                            {item.status_label}
                            {item.reviewed_by ? ` by ${item.reviewed_by}` : ''}
                            {item.completed_at
                                ? ` on ${formatFullDate(item.completed_at)}`
                                : item.reviewed_at
                                  ? ` on ${formatFullDate(item.reviewed_at)}`
                                  : ''}
                        </p>
                        {item.staff_note && (
                            <p className={styles.staffNoteReadonly}>Note: {item.staff_note}</p>
                        )}
                    </div>
                ) : (
                    <>
                        <label className={styles.staffNoteField}>
                            <span>Staff Note {isPending ? '(optional for approve, required for reject)' : '(optional)'}</span>
                            <textarea
                                rows={3}
                                value={staffNote}
                                onChange={(e) => setStaffNote(e.target.value)}
                                placeholder="Add context for audit trail or rejection reason..."
                            />
                        </label>

                        <div className={isSheet ? styles.stickyActionBar : styles.actionBar}>
                            {isPending && (
                                <>
                                    <button
                                        type="button"
                                        className={styles.rejectBtn}
                                        onClick={() => openActionDialog(item, 'rejected')}
                                    >
                                        Reject
                                    </button>
                                    <button
                                        type="button"
                                        className={styles.approveBtn}
                                        onClick={() => openActionDialog(item, 'approved')}
                                    >
                                        Approve
                                    </button>
                                </>
                            )}
                            {isApproved && (
                                <button
                                    type="button"
                                    className={styles.approveBtn}
                                    onClick={() => openActionDialog(item, 'completed')}
                                >
                                    Complete Payout
                                </button>
                            )}
                        </div>

                        {!isSheet && (
                            <p className={styles.shortcutHint}>
                                Shortcuts: <kbd>J</kbd>/<kbd>K</kbd> next &amp; previous ·{' '}
                                <kbd>A</kbd> approve · <kbd>R</kbd> reject · <kbd>Esc</kbd> close
                            </p>
                        )}
                    </>
                )}
            </div>
        );
    };

    const dialogCopy = dialogState
        ? getActionCopy(dialogState.item.kind, dialogState.action)
        : null;

    return (
        <DashboardLayout>
            <div className={styles.page}>
                <header className={styles.header}>
                    <div>
                        <span className={styles.eyebrow}>REWARDS</span>
                        <h1>Requests</h1>
                        <p className={styles.subtitle}>
                            Streak, scratch, win and points redemptions in one queue.
                        </p>
                    </div>
                    <button
                        type="button"
                        className={styles.refreshBtn}
                        onClick={() => void fetchRequests({ append: false, offset: 0 })}
                        disabled={refreshing || initialLoading}
                    >
                        {refreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                </header>

                <section className={styles.summaryPills} aria-label="Queue summary">
                    <div className={styles.summaryPill}>
                        <span>Pending</span>
                        <strong>{counts ? formatCount(counts.pending) : '—'}</strong>
                    </div>
                    <div className={styles.summaryPill}>
                        <span>Approved</span>
                        <strong>{counts ? formatCount(counts.approved) : '—'}</strong>
                    </div>
                    <div className={styles.summaryPill}>
                        <span>Awaiting payout</span>
                        <strong>{counts ? formatCurrency(counts.amount_awaiting) : '—'}</strong>
                    </div>
                    <div className={styles.summaryPill}>
                        <span>Oldest</span>
                        <strong>
                            {oldestNeedsActionAt ? formatWaitDuration(oldestNeedsActionAt) : '—'}
                        </strong>
                    </div>
                </section>

                {error && (
                    <ErrorBanner
                        message={error}
                        onRetry={() => void fetchRequests({ append: false, offset: 0 })}
                        busy={refreshing}
                    />
                )}

                <div className={styles.twoPane}>
                    <section className={styles.listPane} aria-label="Requests list">
                        <div className={styles.sourceTabs} role="tablist" aria-label="Filter by source">
                            {SOURCE_TABS.map((tab) => {
                                const selected = sourceFilter === tab.id;
                                const tabCount = getSourceCount(tab.id);
                                return (
                                    <button
                                        key={tab.id || 'all'}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        className={`${styles.sourceTab} ${selected ? styles.sourceTabActive : ''}`}
                                        onClick={() => setSourceFilter(tab.id)}
                                    >
                                        <span>{tab.label}</span>
                                        {tabCount !== null && (
                                            <span className={styles.sourceTabCount}>{tabCount}</span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.controlsRow}>
                            <input
                                type="search"
                                className={styles.searchInput}
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search username, email or Hi-Rollin ID"
                                aria-label="Search requests by username, email or Hi-Rollin ID"
                            />
                            <button
                                type="button"
                                className={styles.sortToggle}
                                onClick={() =>
                                    setOrdering((prev) => (prev === 'oldest' ? 'newest' : 'oldest'))
                                }
                            >
                                {ordering === 'oldest' ? 'Oldest first' : 'Newest first'}
                            </button>
                        </div>

                        <div className={styles.statusChips} role="tablist" aria-label="Filter by status">
                            {STATUS_CHIPS.map((chip) => {
                                const selected = statusFilter === chip.id;
                                return (
                                    <button
                                        key={chip.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        className={`${styles.statusChip} ${selected ? styles.statusChipActive : ''}`}
                                        onClick={() => setStatusFilter(chip.id)}
                                    >
                                        {chip.label}
                                    </button>
                                );
                            })}
                        </div>

                        {initialLoading ? (
                            <div className={styles.listStack}>
                                {Array.from({ length: 5 }).map((_, i) => (
                                    <div key={i} className={styles.listRowSkeleton}>
                                        <Skeleton width={36} height={36} radius="999px" />
                                        <div className={styles.skeletonLines}>
                                            <Skeleton width="55%" height={14} />
                                            <Skeleton width="35%" height={12} />
                                        </div>
                                        <Skeleton width={64} height={18} />
                                    </div>
                                ))}
                            </div>
                        ) : items.length === 0 ? (
                            statusFilter === 'needs_action' && !debouncedSearch && !sourceFilter ? (
                                <EmptyState
                                    tone="success"
                                    title="Queue is clear"
                                    description="All pending and approved redemption requests have been handled."
                                    action={
                                        <button
                                            type="button"
                                            className={styles.secondaryBtn}
                                            onClick={() => setStatusFilter('completed')}
                                        >
                                            Show completed
                                        </button>
                                    }
                                />
                            ) : (
                                <EmptyState
                                    title="No matching requests"
                                    description="Try clearing your search or switching status and source filters."
                                />
                            )
                        ) : (
                            <>
                                <ul className={styles.listStack}>
                                    {items.map((item) => {
                                        const isSelected = selectedItem?.key === item.key;
                                        return (
                                            <li key={item.key} className={styles.listItemWrap}>
                                                <button
                                                    type="button"
                                                    className={`${styles.listRow} ${isSelected ? styles.listRowSelected : ''}`}
                                                    onClick={() => {
                                                        setSelectedKey(item.key);
                                                        if (window.innerWidth <= 640) {
                                                            setMobileSheetOpen(true);
                                                        }
                                                    }}
                                                >
                                                    <Avatar user={item.user} size={36} />
                                                    <div className={styles.rowCenter}>
                                                        <div className={styles.rowTop}>
                                                            <strong>{item.user.username}</strong>
                                                            <SourceChip
                                                                source={item.source}
                                                                label={item.source_label}
                                                            />
                                                        </div>
                                                        <div className={styles.rowSub}>
                                                            <AgeLabel createdAt={item.created_at} />
                                                            <span>·</span>
                                                            <span>{item.status_label}</span>
                                                        </div>
                                                    </div>
                                                    <span className={styles.rowAmount}>
                                                        {formatRequestAmount(item.amount, item.unit)}
                                                    </span>
                                                </button>

                                                <div className={styles.mobileCardActions}>
                                                    <button
                                                        type="button"
                                                        className={styles.mobileOpenBtn}
                                                        onClick={() => {
                                                            setSelectedKey(item.key);
                                                            setMobileSheetOpen(true);
                                                        }}
                                                    >
                                                        Open
                                                    </button>
                                                    {item.status === 'pending' && (
                                                        <button
                                                            type="button"
                                                            className={styles.mobileApproveBtn}
                                                            onClick={() => {
                                                                setSelectedKey(item.key);
                                                                openActionDialog(item, 'approved');
                                                            }}
                                                        >
                                                            Approve
                                                        </button>
                                                    )}
                                                    {item.status === 'approved' && (
                                                        <button
                                                            type="button"
                                                            className={styles.mobileApproveBtn}
                                                            onClick={() => {
                                                                setSelectedKey(item.key);
                                                                openActionDialog(item, 'completed');
                                                            }}
                                                        >
                                                            Complete
                                                        </button>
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
                                        onClick={() =>
                                            void fetchRequests({ append: true, offset: nextOffset })
                                        }
                                    >
                                        {loadingMore ? 'Loading more...' : 'Load more'}
                                    </button>
                                )}
                            </>
                        )}
                    </section>

                    <aside className={styles.detailPane} aria-label="Selected request details">
                        {initialLoading ? (
                            <div className={styles.detailSkeleton}>
                                <Skeleton width="50%" height={22} />
                                <Skeleton width="100%" height={68} radius={14} />
                                <Skeleton width="100%" height={140} radius={16} />
                            </div>
                        ) : selectedItem ? (
                            renderDetailBody(selectedItem, false)
                        ) : (
                            <EmptyState
                                title="Select a request"
                                description="Pick a request from the queue to inspect verification details and take action."
                            />
                        )}
                    </aside>
                </div>

                {mobileSheetOpen && selectedItem && (
                    <div
                        className={styles.sheetBackdrop}
                        onMouseDown={(e) => {
                            if (e.target === e.currentTarget) setMobileSheetOpen(false);
                        }}
                    >
                        <div
                            className={styles.sheetCard}
                            role="dialog"
                            aria-modal="true"
                            aria-label="Request details"
                        >
                            <div className={styles.sheetHandleRow}>
                                <span className={styles.sheetHandle} aria-hidden="true" />
                                <button
                                    type="button"
                                    className={styles.sheetCloseBtn}
                                    onClick={() => setMobileSheetOpen(false)}
                                >
                                    Close
                                </button>
                            </div>
                            <div className={styles.sheetScrollBody}>
                                {renderDetailBody(selectedItem, true)}
                            </div>
                        </div>
                    </div>
                )}

                {dialogState && dialogCopy && (
                    <ConfirmDialog
                        open
                        title={dialogCopy.title}
                        description={dialogCopy.description}
                        confirmLabel={dialogCopy.confirmLabel}
                        confirmTone={dialogState.action === 'rejected' ? 'danger' : 'gold'}
                        busy={dialogState.busy}
                        error={dialogState.error}
                        confirmDisabled={
                            dialogState.action === 'rejected' &&
                            !dialogState.rejectReason.trim()
                        }
                        onConfirm={() => void handleConfirmAction()}
                        onCancel={() => !dialogState.busy && setDialogState(null)}
                    >
                        <dl className={styles.dialogSummary}>
                            <div>
                                <dt>Player</dt>
                                <dd>{dialogState.item.user.username}</dd>
                            </div>
                            <div>
                                <dt>Source</dt>
                                <dd>{dialogState.item.source_label}</dd>
                            </div>
                            <div>
                                <dt>Amount</dt>
                                <dd>
                                    {formatRequestAmount(
                                        dialogState.item.amount,
                                        dialogState.item.unit,
                                    )}
                                </dd>
                            </div>
                            {dialogState.item.hi_rollin_username && (
                                <div>
                                    <dt>Hi-Rollin ID</dt>
                                    <dd>{dialogState.item.hi_rollin_username}</dd>
                                </div>
                            )}
                        </dl>

                        {dialogState.action === 'rejected' && (
                            <div className={styles.rejectExtras}>
                                <div className={styles.quickReasonRow}>
                                    {QUICK_REJECT_REASONS.map((reason) => (
                                        <button
                                            key={reason}
                                            type="button"
                                            className={styles.quickReasonChip}
                                            onClick={() =>
                                                setDialogState((prev) =>
                                                    prev
                                                        ? {
                                                              ...prev,
                                                              rejectReason: reason,
                                                              error: null,
                                                          }
                                                        : prev,
                                                )
                                            }
                                        >
                                            {reason}
                                        </button>
                                    ))}
                                </div>
                                <label className={styles.rejectReasonField}>
                                    <span>Rejection reason (required)</span>
                                    <textarea
                                        rows={3}
                                        value={dialogState.rejectReason}
                                        onChange={(e) =>
                                            setDialogState((prev) =>
                                                prev
                                                    ? {
                                                          ...prev,
                                                          rejectReason: e.target.value,
                                                          error: null,
                                                      }
                                                    : prev,
                                            )
                                        }
                                        placeholder="Explain why this request is being rejected..."
                                    />
                                </label>
                            </div>
                        )}
                    </ConfirmDialog>
                )}
            </div>
        </DashboardLayout>
    );
}

export default function StaffRequestsPage() {
    return (
        <Suspense
            fallback={
                <DashboardLayout>
                    <div className={styles.loadingPage}>
                        <div className="spinner" />
                    </div>
                </DashboardLayout>
            }
        >
            <RequestsQueueContent />
        </Suspense>
    );
}
