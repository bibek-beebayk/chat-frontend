'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { staffAuditApi } from '@/lib/staffAudit';
import { StaffAuditActionGroup, StaffAuditLogEntry } from '@/types';
import {
    Avatar,
    ChipTone,
    EmptyState,
    ErrorBanner,
    Skeleton,
    StatusChip,
} from '@/components/staff/StaffUi';
import { formatRelativeAge } from '@/components/staff/formatters';
import styles from './page.module.css';

const PAGE_LIMIT = 25;

const GROUP_TABS: Array<{ id: StaffAuditActionGroup; label: string }> = [
    { id: 'all', label: 'All actions' },
    { id: 'redemptions', label: 'Redemptions' },
    { id: 'users', label: 'Users' },
    { id: 'announcements', label: 'Announcements' },
    { id: 'posts', label: 'Posts' },
];

function toneForAction(action: string): ChipTone {
    if (
        action.includes('approved') ||
        action.includes('completed') ||
        action.includes('restored') ||
        action.includes('reactivated')
    ) {
        return 'green';
    }
    if (
        action.includes('rejected') ||
        action.includes('deactivated') ||
        action.includes('hidden') ||
        action.includes('deleted')
    ) {
        return 'pink';
    }
    if (action.includes('published') || action.includes('test_') || action.includes('created')) {
        return 'blue';
    }
    return 'gold';
}

export default function StaffActivityLogPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();

    const [actionGroup, setActionGroup] = useState<StaffAuditActionGroup>('all');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [actorFilter, setActorFilter] = useState('');

    const [entries, setEntries] = useState<StaffAuditLogEntry[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [nextOffset, setNextOffset] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.replace('/login');
            return;
        }
        if (!authLoading && user && user.user_type !== 'staff') {
            router.replace('/');
        }
    }, [authLoading, router, user]);

    const loadEntries = useCallback(
        async (offset = 0, append = false) => {
            if (!user || user.user_type !== 'staff') return;
            if (append) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }
            setError(null);
            try {
                const res = await staffAuditApi.list({
                    actionGroup,
                    actor: actorFilter,
                    search: debouncedSearch,
                    limit: PAGE_LIMIT,
                    offset,
                });
                setTotalCount(res.count);
                setNextOffset(res.next_offset);
                setEntries((prev) => (append ? [...prev, ...res.results] : res.results));
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load activity log.');
            } finally {
                setLoading(false);
                setLoadingMore(false);
            }
        },
        [actionGroup, actorFilter, debouncedSearch, user],
    );

    useEffect(() => {
        if (user?.user_type === 'staff') {
            void loadEntries(0, false);
        }
    }, [loadEntries, user]);

    const handleExport = async () => {
        setExporting(true);
        setError(null);
        try {
            await staffAuditApi.downloadCsv({
                actionGroup,
                actor: actorFilter,
                search: debouncedSearch,
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to export CSV.');
        } finally {
            setExporting(false);
        }
    };

    if (authLoading || !user || user.user_type !== 'staff') {
        return (
            <DashboardLayout>
                <div className={styles.loadingArea}>
                    <div className="spinner" />
                </div>
            </DashboardLayout>
        );
    }

    return (
        <DashboardLayout>
            <div className={styles.page}>
                <header className={styles.header}>
                    <div>
                        <span className={styles.eyebrow}>ADMIN</span>
                        <h1>Activity log</h1>
                        <p className={styles.subtitle}>Who did what, and when. Read-only.</p>
                    </div>
                    <button
                        type="button"
                        className={styles.exportBtn}
                        onClick={() => void handleExport()}
                        disabled={exporting}
                    >
                        {exporting ? 'Exporting...' : 'Export CSV'}
                    </button>
                </header>

                {error && <ErrorBanner message={error} onRetry={() => void loadEntries(0, false)} />}

                <section className={styles.panel} aria-label="Audit log filters and table">
                    <div className={styles.tabs} role="tablist" aria-label="Action group filter">
                        {GROUP_TABS.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={actionGroup === tab.id}
                                className={`${styles.tabBtn} ${actionGroup === tab.id ? styles.tabBtnActive : ''}`}
                                onClick={() => setActionGroup(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className={styles.filterBar}>
                        <input
                            type="search"
                            className={styles.input}
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Search target or detail..."
                            aria-label="Search activity log"
                        />
                        <input
                            type="text"
                            className={styles.actorInput}
                            value={actorFilter}
                            onChange={(e) => setActorFilter(e.target.value)}
                            placeholder="Filter by staff username"
                            aria-label="Filter by staff username"
                        />
                    </div>

                    {loading ? (
                        <div className={styles.skeletonStack}>
                            {Array.from({ length: 6 }).map((_, i) => (
                                <Skeleton key={i} width="100%" height={44} radius={12} />
                            ))}
                        </div>
                    ) : entries.length === 0 ? (
                        <EmptyState
                            title="No matching activity"
                            description="Audit entries appear here automatically as staff take actions."
                        />
                    ) : (
                        <>
                            <div className={styles.tableWrap}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>When</th>
                                            <th>Staff</th>
                                            <th>Action</th>
                                            <th>Target</th>
                                            <th>Detail</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {entries.map((row) => (
                                            <tr key={row.id}>
                                                <td className={styles.whenCell} title={row.created_at}>
                                                    {formatRelativeAge(row.created_at)}
                                                </td>
                                                <td>
                                                    <div className={styles.staffCell}>
                                                        <Avatar
                                                            user={{
                                                                username: row.actor_username,
                                                                avatar: null,
                                                            }}
                                                            size={26}
                                                        />
                                                        <span>{row.actor_username}</span>
                                                    </div>
                                                </td>
                                                <td>
                                                    <StatusChip
                                                        tone={toneForAction(row.action)}
                                                        label={row.action_label}
                                                    />
                                                </td>
                                                <td className={styles.targetCell}>{row.target_label}</td>
                                                <td className={styles.detailCell}>{row.detail || '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <ul className={styles.mobileCards}>
                                {entries.map((row) => (
                                    <li key={row.id} className={styles.mobileCard}>
                                        <div className={styles.mobileCardTop}>
                                            <div className={styles.staffCell}>
                                                <Avatar
                                                    user={{
                                                        username: row.actor_username,
                                                        avatar: null,
                                                    }}
                                                    size={26}
                                                />
                                                <strong>{row.actor_username}</strong>
                                            </div>
                                            <span title={row.created_at}>
                                                {formatRelativeAge(row.created_at)}
                                            </span>
                                        </div>
                                        <div className={styles.mobileCardMid}>
                                            <StatusChip
                                                tone={toneForAction(row.action)}
                                                label={row.action_label}
                                            />
                                            <span className={styles.targetCell}>{row.target_label}</span>
                                        </div>
                                        {row.detail && <p className={styles.mobileDetail}>{row.detail}</p>}
                                    </li>
                                ))}
                            </ul>

                            <footer className={styles.footer}>
                                <span>
                                    Showing {entries.length} of {totalCount} · entries cannot be
                                    edited or deleted
                                </span>
                                {nextOffset !== null && (
                                    <button
                                        type="button"
                                        className={styles.loadMoreBtn}
                                        disabled={loadingMore}
                                        onClick={() => void loadEntries(nextOffset, true)}
                                    >
                                        {loadingMore ? 'Loading...' : 'Load more'}
                                    </button>
                                )}
                            </footer>
                        </>
                    )}
                </section>
            </div>
        </DashboardLayout>
    );
}
