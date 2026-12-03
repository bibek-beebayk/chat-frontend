'use client';

import React, { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { UserAvatar } from '@/components/social/UserAvatar';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime } from '@/lib/chatTime';
import {
    StaffUserActiveFilter,
    StaffUserJoinedFilter,
    StaffUserLoginFilter,
    StaffUserOrdering,
    StaffUserVerifiedFilter,
    staffUsersApi,
} from '@/lib/staffUsers';
import { StaffUsersMeta, StaffUsersStats, User, UserType } from '@/types';
import styles from './page.module.css';

const PAGE_LIMIT = 24;

type ViewMode = 'table' | 'cards';

const ROLE_OPTIONS: Array<{ label: string; value: UserType | '' }> = [
    { label: 'All roles', value: '' },
    { label: 'Players', value: 'player' },
    { label: 'Agents', value: 'agent' },
    { label: 'Staff', value: 'staff' },
];

const SORT_OPTIONS: Array<{ value: StaffUserOrdering; label: string; shortLabel: string }> = [
    { value: 'newest_joined', label: 'Newest joined', shortLabel: 'Newest' },
    { value: 'oldest_joined', label: 'Oldest joined', shortLabel: 'Oldest' },
    { value: 'last_login_desc', label: 'Last login (recent first)', shortLabel: 'Last login' },
    { value: 'never_logged_in_first', label: 'Never logged in first', shortLabel: 'Never logged in' },
    { value: 'name_asc', label: 'Name A–Z', shortLabel: 'Name A–Z' },
    { value: 'email_asc', label: 'Email A–Z', shortLabel: 'Email A–Z' },
    { value: 'needs_attention_first', label: 'Needs attention first', shortLabel: 'Needs attention' },
];

const VALID_SORT_SET = new Set<string>(SORT_OPTIONS.map((o) => o.value));

const defaultStats: StaffUsersStats = {
    total: 0,
    players: 0,
    agents: 0,
    staff: 0,
    active: 0,
    verified: 0,
    test: 0,
    never_logged_in: 0,
};

const defaultMeta: StaffUsersMeta = {
    count: 0,
    filtered_count: 0,
    limit: PAGE_LIMIT,
    offset: 0,
    has_more: false,
};

function parseRole(val: string | null): UserType | '' {
    return val === 'player' || val === 'agent' || val === 'staff' ? val : '';
}

function parseActive(val: string | null): StaffUserActiveFilter {
    return val === 'active' || val === 'inactive' ? val : 'any';
}

function parseVerified(val: string | null): StaffUserVerifiedFilter {
    return val === 'verified' || val === 'unverified' ? val : 'any';
}

function parseLogin(val: string | null): StaffUserLoginFilter {
    return val === 'never' || val === 'logged_in' ? val : 'any';
}

function parseJoined(val: string | null): StaffUserJoinedFilter {
    return val === '7d' || val === '30d' ? val : 'any';
}

function parseOrdering(val: string | null): StaffUserOrdering {
    return val && VALID_SORT_SET.has(val) ? (val as StaffUserOrdering) : 'newest_joined';
}

function getDisplayName(u: User): string {
    const full = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
    return full || u.username;
}

function formatExactDate(value?: string | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeCsvCell(value: unknown): string {
    const raw = value == null ? '' : String(value);
    const safe = raw && /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    if (/[",\r\n]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readViewMode(userId?: number): ViewMode {
    if (!userId || typeof window === 'undefined') return 'table';
    try {
        const raw = window.localStorage.getItem(`rollin.users.view.${userId}`);
        return raw === 'cards' ? 'cards' : 'table';
    } catch {
        return 'table';
    }
}

function writeViewMode(userId: number | undefined, mode: ViewMode) {
    if (!userId || typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(`rollin.users.view.${userId}`, mode);
    } catch {
        // Ignore storage errors
    }
}

function StaffUsersPageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();

    // Filters & sorting hydrated from URL
    const [roleFilter, setRoleFilter] = useState<UserType | ''>(() => parseRole(searchParams.get('role')));
    const [activeFilter, setActiveFilter] = useState<StaffUserActiveFilter>(() => parseActive(searchParams.get('active')));
    const [verifiedFilter, setVerifiedFilter] = useState<StaffUserVerifiedFilter>(() => parseVerified(searchParams.get('verified')));
    const [loginFilter, setLoginFilter] = useState<StaffUserLoginFilter>(() => parseLogin(searchParams.get('login')));
    const [joinedFilter, setJoinedFilter] = useState<StaffUserJoinedFilter>(() => parseJoined(searchParams.get('joined')));
    const [ordering, setOrdering] = useState<StaffUserOrdering>(() => parseOrdering(searchParams.get('ordering')));
    const [searchInput, setSearchInput] = useState<string>(() => searchParams.get('search') || '');
    const [searchTerm, setSearchTerm] = useState<string>(() => (searchParams.get('search') || '').trim());

    // Data state
    const [users, setUsers] = useState<User[]>([]);
    const [stats, setStats] = useState<StaffUsersStats>(defaultStats);
    const [meta, setMeta] = useState<StaffUsersMeta>(defaultMeta);
    const [initialLoading, setInitialLoading] = useState(true);
    const [fetching, setFetching] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [liveAnnouncement, setLiveAnnouncement] = useState('');
    const [exportingCsv, setExportingCsv] = useState(false);

    // View mode & responsive
    const [viewMode, setViewMode] = useState<ViewMode>('table');
    const [isMobile, setIsMobile] = useState(false);

    // Popovers, menus, dialogs
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [draftActive, setDraftActive] = useState<StaffUserActiveFilter>(activeFilter);
    const [draftVerified, setDraftVerified] = useState<StaffUserVerifiedFilter>(verifiedFilter);
    const [draftLogin, setDraftLogin] = useState<StaffUserLoginFilter>(loginFilter);
    const [draftJoined, setDraftJoined] = useState<StaffUserJoinedFilter>(joinedFilter);
    const [draftOrdering, setDraftOrdering] = useState<StaffUserOrdering>(ordering);
    const [draftPreviewCount, setDraftPreviewCount] = useState<number | null>(null);

    const [sortOpen, setSortOpen] = useState(false);
    const [sortActiveIdx, setSortActiveIdx] = useState(0);
    const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
    const [openRowMenuId, setOpenRowMenuId] = useState<number | null>(null);
    const [copiedEmailUserId, setCopiedEmailUserId] = useState<number | null>(null);

    // Selection & confirm modals
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [confirmTarget, setConfirmTarget] = useState<User | null>(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);

    // Toast
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({
        message: '',
        type: 'success',
        isVisible: false,
    });
    const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type, isVisible: true });
    }, []);

    // Refs
    const searchInputRef = useRef<HTMLInputElement>(null);
    const filtersWrapRef = useRef<HTMLDivElement>(null);
    const sortWrapRef = useRef<HTMLDivElement>(null);
    const sortTriggerRef = useRef<HTMLButtonElement>(null);
    const sortOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const abortRef = useRef<AbortController | null>(null);
    const requestSeqRef = useRef(0);
    const sortListboxId = useId();

    useEffect(() => {
        if (user?.id) {
            setViewMode(readViewMode(user.id));
        }
    }, [user?.id]);

    useEffect(() => {
        const updateViewport = () => setIsMobile(window.innerWidth <= 768);
        updateViewport();
        window.addEventListener('resize', updateViewport);
        return () => window.removeEventListener('resize', updateViewport);
    }, []);

    // Debounce search input (300ms)
    useEffect(() => {
        const handle = window.setTimeout(() => {
            setSearchTerm(searchInput.trim());
        }, 300);
        return () => window.clearTimeout(handle);
    }, [searchInput]);

    // "/" shortcut focuses search; Escape clears selection or closes popovers
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement | null)?.tagName;
            const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable;
            if (e.key === '/' && !isEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                searchInputRef.current?.focus();
            } else if (e.key === 'Escape') {
                if (filtersOpen) setFiltersOpen(false);
                else if (sortOpen) {
                    setSortOpen(false);
                    sortTriggerRef.current?.focus();
                } else if (mobileSheetOpen) setMobileSheetOpen(false);
                else if (openRowMenuId !== null) setOpenRowMenuId(null);
                else if (selectedIds.size > 0) setSelectedIds(new Set());
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [filtersOpen, mobileSheetOpen, openRowMenuId, selectedIds.size, sortOpen]);

    // Outside-click close for popovers & row menus
    useEffect(() => {
        const onPointerDown = (e: MouseEvent | PointerEvent) => {
            const target = e.target as Node;
            if (filtersOpen && filtersWrapRef.current && !filtersWrapRef.current.contains(target)) {
                setFiltersOpen(false);
            }
            if (sortOpen && sortWrapRef.current && !sortWrapRef.current.contains(target)) {
                setSortOpen(false);
            }
            if (openRowMenuId !== null) {
                const el = target as HTMLElement;
                if (!el.closest?.('[data-row-menu-root="true"]')) {
                    setOpenRowMenuId(null);
                }
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        return () => document.removeEventListener('pointerdown', onPointerDown);
    }, [filtersOpen, openRowMenuId, sortOpen]);

    // Sync state -> URL query string
    useEffect(() => {
        if (authLoading || !user || user.user_type !== 'staff') return;
        const params = new URLSearchParams();
        if (roleFilter) params.set('role', roleFilter);
        if (activeFilter !== 'any') params.set('active', activeFilter);
        if (verifiedFilter !== 'any') params.set('verified', verifiedFilter);
        if (loginFilter !== 'any') params.set('login', loginFilter);
        if (joinedFilter !== 'any') params.set('joined', joinedFilter);
        if (ordering !== 'newest_joined') params.set('ordering', ordering);
        if (searchTerm) params.set('search', searchTerm);
        const qs = params.toString();
        const nextUrl = qs ? `${pathname}?${qs}` : pathname;
        const currentQs = searchParams.toString();
        const currentUrl = currentQs ? `${pathname}?${currentQs}` : pathname;
        if (nextUrl !== currentUrl) {
            router.replace(nextUrl, { scroll: false });
        }
    }, [
        activeFilter,
        authLoading,
        joinedFilter,
        loginFilter,
        ordering,
        pathname,
        roleFilter,
        router,
        searchParams,
        searchTerm,
        user,
        verifiedFilter,
    ]);

    // Clear bulk selection when query criteria change
    useEffect(() => {
        setSelectedIds(new Set());
    }, [roleFilter, activeFilter, verifiedFilter, loginFilter, joinedFilter, ordering, searchTerm]);

    const loadUsers = useCallback(async (offset = 0) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        const seq = ++requestSeqRef.current;

        if (offset === 0) {
            setFetching(true);
        } else {
            setLoadingMore(true);
        }
        setError('');

        try {
            const data = await staffUsersApi.list({
                userType: roleFilter,
                active: activeFilter,
                verified: verifiedFilter,
                login: loginFilter,
                joined: joinedFilter,
                ordering,
                search: searchTerm,
                limit: PAGE_LIMIT,
                offset,
                signal: controller.signal,
            });
            if (seq !== requestSeqRef.current) return;

            setUsers((prev) => (offset === 0 ? data.results : [...prev, ...data.results]));
            setStats({ ...defaultStats, ...data.stats });
            setMeta(data.meta);
            const totalFiltered = data.meta.filtered_count ?? data.meta.count;
            setLiveAnnouncement(`Showing ${totalFiltered.toLocaleString()} users`);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') return;
            if (seq !== requestSeqRef.current) return;
            setError(err instanceof Error ? err.message : 'Failed to load users.');
        } finally {
            if (seq === requestSeqRef.current) {
                setInitialLoading(false);
                setFetching(false);
                setLoadingMore(false);
            }
        }
    }, [activeFilter, joinedFilter, loginFilter, ordering, roleFilter, searchTerm, verifiedFilter]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
            return;
        }
        if (!authLoading && user?.user_type !== 'staff') {
            router.push('/');
            return;
        }
        if (user?.user_type === 'staff') {
            void loadUsers(0);
        }
    }, [authLoading, loadUsers, router, user]);

    // Preview count for Filters popover / mobile bottom sheet
    useEffect(() => {
        if (!filtersOpen && !mobileSheetOpen) return;
        const controller = new AbortController();
        setDraftPreviewCount(null);
        const timer = window.setTimeout(() => {
            staffUsersApi
                .list({
                    userType: roleFilter,
                    active: draftActive,
                    verified: draftVerified,
                    login: draftLogin,
                    joined: draftJoined,
                    ordering: mobileSheetOpen ? draftOrdering : ordering,
                    search: searchTerm,
                    limit: 1,
                    offset: 0,
                    signal: controller.signal,
                })
                .then((res) => {
                    setDraftPreviewCount(res.meta.filtered_count ?? res.meta.count);
                })
                .catch(() => {
                    // Ignore aborted preview
                });
        }, 120);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [
        draftActive,
        draftJoined,
        draftLogin,
        draftOrdering,
        draftVerified,
        filtersOpen,
        mobileSheetOpen,
        ordering,
        roleFilter,
        searchTerm,
    ]);

    const openFiltersPopover = () => {
        if (filtersOpen) {
            setFiltersOpen(false);
            return;
        }
        setDraftActive(activeFilter);
        setDraftVerified(verifiedFilter);
        setDraftLogin(loginFilter);
        setDraftJoined(joinedFilter);
        setSortOpen(false);
        setFiltersOpen(true);
    };

    const openMobileSheet = () => {
        setDraftActive(activeFilter);
        setDraftVerified(verifiedFilter);
        setDraftLogin(loginFilter);
        setDraftJoined(joinedFilter);
        setDraftOrdering(ordering);
        setMobileSheetOpen(true);
    };

    const applyDraftFilters = (includeOrdering = false) => {
        setActiveFilter(draftActive);
        setVerifiedFilter(draftVerified);
        setLoginFilter(draftLogin);
        setJoinedFilter(draftJoined);
        if (includeOrdering) {
            setOrdering(draftOrdering);
        }
        setFiltersOpen(false);
        setMobileSheetOpen(false);
    };

    const resetDraftFilters = (includeOrdering = false) => {
        setDraftActive('any');
        setDraftVerified('any');
        setDraftLogin('any');
        setDraftJoined('any');
        if (includeOrdering) {
            setDraftOrdering('newest_joined');
        }
    };

    const clearAllFilters = () => {
        setRoleFilter('');
        setActiveFilter('any');
        setVerifiedFilter('any');
        setLoginFilter('any');
        setJoinedFilter('any');
        setSearchInput('');
        setSearchTerm('');
    };

    const hasPopoverFilters =
        activeFilter !== 'any'
        || verifiedFilter !== 'any'
        || loginFilter !== 'any'
        || joinedFilter !== 'any';

    const activeChips = useMemo(() => {
        const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
        if (roleFilter) {
            chips.push({
                key: 'role',
                label: `Role: ${roleFilter.charAt(0).toUpperCase() + roleFilter.slice(1)}`,
                onRemove: () => setRoleFilter(''),
            });
        }
        if (activeFilter !== 'any') {
            chips.push({
                key: 'active',
                label: activeFilter === 'active' ? 'Status: Active' : 'Status: Inactive',
                onRemove: () => setActiveFilter('any'),
            });
        }
        if (verifiedFilter !== 'any') {
            chips.push({
                key: 'verified',
                label: verifiedFilter === 'verified' ? 'Verified' : 'Unverified',
                onRemove: () => setVerifiedFilter('any'),
            });
        }
        if (loginFilter !== 'any') {
            chips.push({
                key: 'login',
                label: loginFilter === 'never' ? 'Never logged in' : 'Logged in',
                onRemove: () => setLoginFilter('any'),
            });
        }
        if (joinedFilter !== 'any') {
            chips.push({
                key: 'joined',
                label: joinedFilter === '7d' ? 'Joined: Last 7 days' : 'Joined: Last 30 days',
                onRemove: () => setJoinedFilter('any'),
            });
        }
        if (searchTerm) {
            chips.push({
                key: 'search',
                label: `Search: "${searchTerm}"`,
                onRemove: () => {
                    setSearchInput('');
                    setSearchTerm('');
                },
            });
        }
        return chips;
    }, [activeFilter, joinedFilter, loginFilter, roleFilter, searchTerm, verifiedFilter]);

    // Selectable rows (never allow bulk actions on staff-role accounts or self)
    const selectableUsers = useMemo(
        () => users.filter((u) => u.user_type !== 'staff' && u.id !== user?.id),
        [user?.id, users],
    );
    const allSelectableChecked =
        selectableUsers.length > 0 && selectableUsers.every((u) => selectedIds.has(u.id));

    const toggleAllSelected = () => {
        if (allSelectableChecked) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(selectableUsers.map((u) => u.id)));
        }
    };

    const toggleRowSelected = (u: User) => {
        if (u.user_type === 'staff' || u.id === user?.id) return;
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(u.id)) next.delete(u.id);
            else next.add(u.id);
            return next;
        });
    };

    const canToggleUserStatus = (target: User): boolean => {
        if (!user) return false;
        if (target.id === user.id) return false;
        if (target.user_type === 'staff' && !user.is_superuser) return false;
        return true;
    };

    const handleCopyText = async (text: string, label: string, emailUserId?: number) => {
        try {
            await navigator.clipboard.writeText(text);
            if (emailUserId) {
                setCopiedEmailUserId(emailUserId);
                window.setTimeout(() => {
                    setCopiedEmailUserId((curr) => (curr === emailUserId ? null : curr));
                }, 1500);
            }
            showToast(`${label} copied`, 'success');
        } catch {
            showToast(`Could not copy ${label.toLowerCase()}`, 'error');
        }
    };

    const handleToggleSingleStatus = async (target: User, nextActive: boolean) => {
        const previousUsers = users;
        setUsers((curr) => curr.map((u) => (u.id === target.id ? { ...u, is_active: nextActive } : u)));
        setStats((curr) => ({
            ...curr,
            active: Math.max(0, curr.active + (nextActive ? 1 : -1)),
        }));
        setConfirmBusy(true);
        try {
            await staffUsersApi.setActiveStatus(target.id, nextActive);
            showToast(
                nextActive ? `${getDisplayName(target)} reactivated` : `${getDisplayName(target)} deactivated`,
                'success',
            );
            setConfirmTarget(null);
        } catch (err: unknown) {
            // Rollback optimistic update
            setUsers(previousUsers);
            setStats((curr) => ({
                ...curr,
                active: Math.max(0, curr.active + (nextActive ? -1 : 1)),
            }));
            showToast(err instanceof Error ? err.message : 'Failed to update account status', 'error');
        } finally {
            setConfirmBusy(false);
        }
    };

    const handleBulkDeactivate = async () => {
        const chosen = users.filter((u) => selectedIds.has(u.id));
        const eligible = chosen.filter((u) => u.user_type !== 'staff' && u.id !== user?.id && u.is_active !== false);
        const skipped = chosen.length - eligible.length;

        setBulkBusy(true);
        let succeeded = 0;
        let failed = 0;
        const previousUsers = users;

        for (const target of eligible) {
            try {
                await staffUsersApi.setActiveStatus(target.id, false, 'Bulk deactivated by staff');
                succeeded += 1;
                setUsers((curr) => curr.map((u) => (u.id === target.id ? { ...u, is_active: false } : u)));
            } catch {
                failed += 1;
            }
        }

        if (succeeded > 0) {
            setStats((curr) => ({ ...curr, active: Math.max(0, curr.active - succeeded) }));
        } else if (failed > 0) {
            setUsers(previousUsers);
        }

        setBulkBusy(false);
        setBulkConfirmOpen(false);
        setSelectedIds(new Set());

        const parts = [`Deactivated ${succeeded} user${succeeded === 1 ? '' : 's'}`];
        if (skipped > 0) parts.push(`${skipped} skipped`);
        if (failed > 0) parts.push(`${failed} failed`);
        showToast(parts.join(' · '), failed > 0 && succeeded === 0 ? 'error' : 'success');
    };

    const handleExportFilteredCsv = async () => {
        setExportingCsv(true);
        try {
            const blob = await staffUsersApi.exportCsv({
                userType: roleFilter,
                active: activeFilter,
                verified: verifiedFilter,
                login: loginFilter,
                joined: joinedFilter,
                ordering,
                search: searchTerm,
            });
            downloadBlob(blob, 'rollin-users.csv');
            showToast('Exported CSV', 'success');
        } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : 'CSV export failed', 'error');
        } finally {
            setExportingCsv(false);
        }
    };

    const handleExportSelectedCsv = () => {
        const chosen = users.filter((u) => selectedIds.has(u.id));
        const header = ['id', 'username', 'name', 'email', 'role', 'active', 'verified', 'joined', 'last_login', 'hi_rollin_id'];
        const lines = [
            header.join(','),
            ...chosen.map((u) =>
                [
                    u.id,
                    u.username,
                    getDisplayName(u),
                    u.email || '',
                    u.user_type,
                    u.is_active === false ? 'false' : 'true',
                    u.is_verified ? 'true' : 'false',
                    u.joined_at || '',
                    u.last_login || '',
                    u.external_user_id || '',
                ]
                    .map(escapeCsvCell)
                    .join(','),
            ),
        ];
        downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `rollin-users-selected-${chosen.length}.csv`);
        showToast(`Exported ${chosen.length} selected users`, 'success');
    };

    const handleColumnSort = (column: 'name' | 'email' | 'joined' | 'last_login') => {
        if (column === 'name') {
            setOrdering('name_asc');
        } else if (column === 'email') {
            setOrdering('email_asc');
        } else if (column === 'joined') {
            setOrdering((curr) => (curr === 'newest_joined' ? 'oldest_joined' : 'newest_joined'));
        } else if (column === 'last_login') {
            setOrdering((curr) => (curr === 'last_login_desc' ? 'never_logged_in_first' : 'last_login_desc'));
        }
    };

    const currentSortMeta = SORT_OPTIONS.find((o) => o.value === ordering) || SORT_OPTIONS[0];
    const activePercent = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;
    const totalFiltered = meta.filtered_count ?? meta.count;

    // Stat tile active checks
    const isTotalTileActive = !roleFilter && activeFilter === 'any' && verifiedFilter === 'any' && loginFilter === 'any' && joinedFilter === 'any' && !searchTerm;
    const isPlayersTileActive = roleFilter === 'player' && activeFilter === 'any' && loginFilter === 'any';
    const isAgentsTileActive = roleFilter === 'agent' && activeFilter === 'any' && loginFilter === 'any';
    const isStaffTileActive = roleFilter === 'staff' && activeFilter === 'any' && loginFilter === 'any';
    const isActiveTileActive = activeFilter === 'active' && !roleFilter && loginFilter === 'any';
    const isNeverLoginTileActive = loginFilter === 'never' && !roleFilter && activeFilter === 'any';

    if (authLoading || !user || user.user_type !== 'staff') {
        return (
            <DashboardLayout>
                <main className={styles.loadingArea}>
                    <div className="spinner"></div>
                </main>
            </DashboardLayout>
        );
    }

    const effectiveView: ViewMode = isMobile ? 'cards' : viewMode;

    const selectedEligibleCount = users.filter(
        (u) => selectedIds.has(u.id) && u.user_type !== 'staff' && u.id !== user.id && u.is_active !== false,
    ).length;
    const selectedSkippedCount = selectedIds.size - selectedEligibleCount;

    return (
        <DashboardLayout>
            <PageShell
                title="Users"
                eyebrow="User Management"
                description="Review community accounts, filter by role or activity, and manage access."
                width="wide"
                actions={
                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            className={styles.exportBtn}
                            onClick={handleExportFilteredCsv}
                            disabled={exportingCsv}
                        >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            <span>{exportingCsv ? 'Exporting…' : 'Export CSV'}</span>
                        </button>
                    </div>
                }
            >
                {/* Stat Tiles */}
                <section className={styles.statsGrid} aria-label="User summary statistics">
                    <button
                        type="button"
                        className={`${styles.statTile} ${isTotalTileActive ? styles.statTileActive : ''}`}
                        onClick={clearAllFilters}
                        aria-pressed={isTotalTileActive}
                    >
                        <span className={styles.statLabel}>Total</span>
                        <strong className={styles.statValue}>{stats.total.toLocaleString()}</strong>
                    </button>

                    <button
                        type="button"
                        className={`${styles.statTile} ${isPlayersTileActive ? styles.statTileActive : ''}`}
                        onClick={() => {
                            setRoleFilter('player');
                            setActiveFilter('any');
                            setLoginFilter('any');
                        }}
                        aria-pressed={isPlayersTileActive}
                    >
                        <span className={styles.statLabel}>Players</span>
                        <strong className={styles.statValue}>{stats.players.toLocaleString()}</strong>
                    </button>

                    <button
                        type="button"
                        className={`${styles.statTile} ${isAgentsTileActive ? styles.statTileActive : ''}`}
                        onClick={() => {
                            setRoleFilter('agent');
                            setActiveFilter('any');
                            setLoginFilter('any');
                        }}
                        aria-pressed={isAgentsTileActive}
                    >
                        <span className={styles.statLabel}>Agents</span>
                        <strong className={styles.statValue}>{stats.agents.toLocaleString()}</strong>
                        {stats.agents === 0 && <span className={styles.statSub}>None yet</span>}
                    </button>

                    <button
                        type="button"
                        className={`${styles.statTile} ${isStaffTileActive ? styles.statTileActive : ''}`}
                        onClick={() => {
                            setRoleFilter('staff');
                            setActiveFilter('any');
                            setLoginFilter('any');
                        }}
                        aria-pressed={isStaffTileActive}
                    >
                        <span className={styles.statLabel}>Staff</span>
                        <strong className={styles.statValue}>{stats.staff.toLocaleString()}</strong>
                    </button>

                    <button
                        type="button"
                        className={`${styles.statTile} ${isActiveTileActive ? styles.statTileActive : ''}`}
                        onClick={() => {
                            setRoleFilter('');
                            setActiveFilter('active');
                            setLoginFilter('any');
                        }}
                        aria-pressed={isActiveTileActive}
                    >
                        <span className={styles.statLabel}>Active</span>
                        <strong className={styles.statValue}>{stats.active.toLocaleString()}</strong>
                        <span className={styles.statSub}>{activePercent}% of total</span>
                    </button>

                    <button
                        type="button"
                        className={`${styles.statTile} ${isNeverLoginTileActive ? styles.statTileActive : ''}`}
                        onClick={() => {
                            setRoleFilter('');
                            setActiveFilter('any');
                            setLoginFilter('never');
                        }}
                        aria-pressed={isNeverLoginTileActive}
                    >
                        <span className={styles.statLabel}>Never logged in</span>
                        <strong className={styles.statValue}>{(stats.never_logged_in ?? 0).toLocaleString()}</strong>
                    </button>
                </section>

                {/* Toolbar */}
                <section className={styles.toolbar} aria-label="User filters and controls">
                    <div className={styles.searchWrap}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="11" cy="11" r="8" />
                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                            ref={searchInputRef}
                            type="search"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Search users"
                            aria-label="Search users"
                            className={styles.searchInput}
                        />
                        {searchInput ? (
                            <button
                                type="button"
                                className={styles.searchClearBtn}
                                onClick={() => {
                                    setSearchInput('');
                                    setSearchTerm('');
                                    searchInputRef.current?.focus();
                                }}
                                aria-label="Clear search"
                            >
                                ×
                            </button>
                        ) : (
                            <kbd className={styles.searchKbd} aria-hidden="true">/</kbd>
                        )}
                    </div>

                    {/* Desktop Role Segmented Control */}
                    <div className={styles.roleSegmented} role="group" aria-label="Filter by role">
                        {ROLE_OPTIONS.map((opt) => (
                            <button
                                key={opt.label}
                                type="button"
                                className={`${styles.roleSegBtn} ${roleFilter === opt.value ? styles.roleSegBtnActive : ''}`}
                                onClick={() => setRoleFilter(opt.value)}
                                aria-pressed={roleFilter === opt.value}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {/* Desktop Controls: Filters popover, Sort listbox, Table/Cards toggle */}
                    <div className={styles.toolbarControls}>
                        <div className={styles.popoverAnchor} ref={filtersWrapRef}>
                            <button
                                type="button"
                                className={`${styles.toolbarBtn} ${hasPopoverFilters ? styles.toolbarBtnActive : ''}`}
                                onClick={openFiltersPopover}
                                aria-expanded={filtersOpen}
                                aria-haspopup="dialog"
                            >
                                {hasPopoverFilters && <span className={styles.goldDot} aria-hidden="true" />}
                                <span>Filters</span>
                            </button>

                            {filtersOpen && (
                                <div className={styles.filtersPopover} role="dialog" aria-label="Filter users">
                                    <div className={styles.popoverGroup}>
                                        <span className={styles.popoverGroupTitle}>Account status</span>
                                        <div className={styles.chipGroup}>
                                            {(['any', 'active', 'inactive'] as StaffUserActiveFilter[]).map((v) => (
                                                <button
                                                    key={v}
                                                    type="button"
                                                    className={`${styles.choiceChip} ${draftActive === v ? styles.choiceChipActive : ''}`}
                                                    onClick={() => setDraftActive(v)}
                                                    aria-pressed={draftActive === v}
                                                >
                                                    {v === 'any' ? 'Any' : v === 'active' ? 'Active' : 'Inactive'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className={styles.popoverGroup}>
                                        <span className={styles.popoverGroupTitle}>Verification</span>
                                        <div className={styles.chipGroup}>
                                            {(['any', 'verified', 'unverified'] as StaffUserVerifiedFilter[]).map((v) => (
                                                <button
                                                    key={v}
                                                    type="button"
                                                    className={`${styles.choiceChip} ${draftVerified === v ? styles.choiceChipActive : ''}`}
                                                    onClick={() => setDraftVerified(v)}
                                                    aria-pressed={draftVerified === v}
                                                >
                                                    {v === 'any' ? 'Any' : v === 'verified' ? 'Verified' : 'Unverified'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className={styles.popoverGroup}>
                                        <span className={styles.popoverGroupTitle}>Login</span>
                                        <div className={styles.chipGroup}>
                                            {(['any', 'never', 'logged_in'] as StaffUserLoginFilter[]).map((v) => (
                                                <button
                                                    key={v}
                                                    type="button"
                                                    className={`${styles.choiceChip} ${draftLogin === v ? styles.choiceChipActive : ''}`}
                                                    onClick={() => setDraftLogin(v)}
                                                    aria-pressed={draftLogin === v}
                                                >
                                                    {v === 'any' ? 'Any' : v === 'never' ? 'Never logged in' : 'Logged in'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className={styles.popoverGroup}>
                                        <span className={styles.popoverGroupTitle}>Joined</span>
                                        <div className={styles.chipGroup}>
                                            {(['any', '7d', '30d'] as StaffUserJoinedFilter[]).map((v) => (
                                                <button
                                                    key={v}
                                                    type="button"
                                                    className={`${styles.choiceChip} ${draftJoined === v ? styles.choiceChipActive : ''}`}
                                                    onClick={() => setDraftJoined(v)}
                                                    aria-pressed={draftJoined === v}
                                                >
                                                    {v === 'any' ? 'Any time' : v === '7d' ? 'Last 7 days' : 'Last 30 days'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className={styles.popoverFooter}>
                                        <button
                                            type="button"
                                            className={styles.popoverResetBtn}
                                            onClick={() => resetDraftFilters(false)}
                                        >
                                            Reset
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.popoverApplyBtn}
                                            onClick={() => applyDraftFilters(false)}
                                        >
                                            {draftPreviewCount !== null
                                                ? `Show ${draftPreviewCount.toLocaleString()} users`
                                                : 'Show users'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Sort Menu */}
                        <div className={styles.popoverAnchor} ref={sortWrapRef}>
                            <button
                                ref={sortTriggerRef}
                                type="button"
                                className={`${styles.toolbarBtn} ${ordering !== 'newest_joined' ? styles.toolbarBtnActive : ''}`}
                                aria-haspopup="listbox"
                                aria-expanded={sortOpen}
                                aria-controls={sortListboxId}
                                onClick={() => {
                                    setFiltersOpen(false);
                                    setSortOpen((open) => {
                                        const next = !open;
                                        if (next) {
                                            const idx = SORT_OPTIONS.findIndex((o) => o.value === ordering);
                                            const safeIdx = idx >= 0 ? idx : 0;
                                            setSortActiveIdx(safeIdx);
                                            requestAnimationFrame(() => sortOptionRefs.current[safeIdx]?.focus());
                                        }
                                        return next;
                                    });
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        setSortOpen(true);
                                        const idx = SORT_OPTIONS.findIndex((o) => o.value === ordering);
                                        const safeIdx = idx >= 0 ? idx : 0;
                                        setSortActiveIdx(safeIdx);
                                        requestAnimationFrame(() => sortOptionRefs.current[safeIdx]?.focus());
                                    }
                                }}
                            >
                                <span>Sort: {currentSortMeta.shortLabel}</span>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <polyline points="6 9 12 15 18 9" />
                                </svg>
                            </button>

                            {sortOpen && (
                                <div
                                    id={sortListboxId}
                                    role="listbox"
                                    aria-label="Sort users"
                                    className={styles.sortMenu}
                                >
                                    {SORT_OPTIONS.map((opt, idx) => {
                                        const selected = opt.value === ordering;
                                        return (
                                            <button
                                                key={opt.value}
                                                ref={(el) => {
                                                    sortOptionRefs.current[idx] = el;
                                                }}
                                                type="button"
                                                role="option"
                                                aria-selected={selected}
                                                tabIndex={sortActiveIdx === idx ? 0 : -1}
                                                className={`${styles.sortOption} ${selected ? styles.sortOptionSelected : ''}`}
                                                onClick={() => {
                                                    setOrdering(opt.value);
                                                    setSortOpen(false);
                                                    sortTriggerRef.current?.focus();
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'ArrowDown') {
                                                        e.preventDefault();
                                                        const n = (idx + 1) % SORT_OPTIONS.length;
                                                        setSortActiveIdx(n);
                                                        sortOptionRefs.current[n]?.focus();
                                                    } else if (e.key === 'ArrowUp') {
                                                        e.preventDefault();
                                                        const p = (idx - 1 + SORT_OPTIONS.length) % SORT_OPTIONS.length;
                                                        setSortActiveIdx(p);
                                                        sortOptionRefs.current[p]?.focus();
                                                    } else if (e.key === 'Home') {
                                                        e.preventDefault();
                                                        setSortActiveIdx(0);
                                                        sortOptionRefs.current[0]?.focus();
                                                    } else if (e.key === 'End') {
                                                        e.preventDefault();
                                                        const last = SORT_OPTIONS.length - 1;
                                                        setSortActiveIdx(last);
                                                        sortOptionRefs.current[last]?.focus();
                                                    }
                                                }}
                                            >
                                                <span>{opt.label}</span>
                                                {selected && (
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                        <polyline points="20 6 9 17 4 12" />
                                                    </svg>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Table / Cards Toggle */}
                        <div className={styles.viewToggle} role="group" aria-label="View mode">
                            <button
                                type="button"
                                className={`${styles.viewToggleBtn} ${viewMode === 'table' ? styles.viewToggleBtnActive : ''}`}
                                onClick={() => {
                                    setViewMode('table');
                                    writeViewMode(user.id, 'table');
                                }}
                                aria-pressed={viewMode === 'table'}
                            >
                                Table
                            </button>
                            <button
                                type="button"
                                className={`${styles.viewToggleBtn} ${viewMode === 'cards' ? styles.viewToggleBtnActive : ''}`}
                                onClick={() => {
                                    setViewMode('cards');
                                    writeViewMode(user.id, 'cards');
                                }}
                                aria-pressed={viewMode === 'cards'}
                            >
                                Cards
                            </button>
                        </div>
                    </div>

                    {/* Mobile Equal Filters & Sort Buttons */}
                    <div className={styles.mobileFilterSortRow}>
                        <button
                            type="button"
                            className={`${styles.toolbarBtn} ${hasPopoverFilters ? styles.toolbarBtnActive : ''}`}
                            onClick={openMobileSheet}
                        >
                            {hasPopoverFilters && <span className={styles.goldDot} aria-hidden="true" />}
                            <span>Filters</span>
                        </button>
                        <button
                            type="button"
                            className={`${styles.toolbarBtn} ${ordering !== 'newest_joined' ? styles.toolbarBtnActive : ''}`}
                            onClick={openMobileSheet}
                        >
                            <span>Sort: {currentSortMeta.shortLabel}</span>
                        </button>
                    </div>
                </section>

                {/* Active Filter Chips */}
                {activeChips.length > 0 && (
                    <div className={styles.activeChipsRow} aria-label="Active filters">
                        {activeChips.map((chip) => (
                            <button
                                key={chip.key}
                                type="button"
                                className={styles.activeChip}
                                onClick={chip.onRemove}
                                aria-label={`Remove ${chip.label}`}
                            >
                                <span>{chip.label}</span>
                                <span aria-hidden="true">×</span>
                            </button>
                        ))}
                        <button type="button" className={styles.clearAllBtn} onClick={clearAllFilters}>
                            Clear all
                        </button>
                    </div>
                )}

                {/* Error Banner */}
                {error && (
                    <section className={styles.errorBanner} role="alert">
                        <span>{error}</span>
                        <button type="button" className={styles.retryBtn} onClick={() => void loadUsers(0)}>
                            Retry
                        </button>
                    </section>
                )}

                {/* Main Content: Skeleton / Empty / Table / Cards */}
                {initialLoading ? (
                    <section className={styles.tableShell} aria-label="Loading users">
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <div key={idx} className={styles.skeletonRow}>
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                                <div className={styles.skeletonBar} />
                            </div>
                        ))}
                    </section>
                ) : users.length === 0 ? (
                    <section className={styles.emptyState}>
                        <h3>No users match these filters</h3>
                        <p>Try adjusting your search query or clearing one of the active filters.</p>
                        <button type="button" className={styles.loadMoreBtn} onClick={clearAllFilters}>
                            Clear all filters
                        </button>
                    </section>
                ) : effectiveView === 'table' ? (
                    <section className={`${styles.tableShell} ${fetching ? styles.dimmed : ''}`}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th scope="col" className={styles.checkboxCell}>
                                        <input
                                            type="checkbox"
                                            className={styles.checkbox}
                                            checked={allSelectableChecked}
                                            onChange={toggleAllSelected}
                                            disabled={selectableUsers.length === 0}
                                            aria-label="Select all loaded non-staff users"
                                        />
                                    </th>
                                    <th scope="col" aria-sort={ordering === 'name_asc' ? 'ascending' : 'none'}>
                                        <button
                                            type="button"
                                            className={`${styles.thSortBtn} ${ordering === 'name_asc' ? styles.thSortActive : ''}`}
                                            onClick={() => handleColumnSort('name')}
                                        >
                                            <span>User</span>
                                            {ordering === 'name_asc' && <span aria-hidden="true">↑</span>}
                                        </button>
                                    </th>
                                    <th scope="col">Role</th>
                                    <th scope="col" aria-sort={ordering === 'email_asc' ? 'ascending' : 'none'}>
                                        <button
                                            type="button"
                                            className={`${styles.thSortBtn} ${ordering === 'email_asc' ? styles.thSortActive : ''}`}
                                            onClick={() => handleColumnSort('email')}
                                        >
                                            <span>Email</span>
                                            {ordering === 'email_asc' && <span aria-hidden="true">↑</span>}
                                        </button>
                                    </th>
                                    <th scope="col">Status</th>
                                    <th
                                        scope="col"
                                        aria-sort={
                                            ordering === 'newest_joined'
                                                ? 'descending'
                                                : ordering === 'oldest_joined'
                                                    ? 'ascending'
                                                    : 'none'
                                        }
                                    >
                                        <button
                                            type="button"
                                            className={`${styles.thSortBtn} ${ordering === 'newest_joined' || ordering === 'oldest_joined' ? styles.thSortActive : ''}`}
                                            onClick={() => handleColumnSort('joined')}
                                        >
                                            <span>Joined</span>
                                            {ordering === 'newest_joined' && <span aria-hidden="true">↓</span>}
                                            {ordering === 'oldest_joined' && <span aria-hidden="true">↑</span>}
                                        </button>
                                    </th>
                                    <th
                                        scope="col"
                                        aria-sort={
                                            ordering === 'last_login_desc'
                                                ? 'descending'
                                                : ordering === 'never_logged_in_first'
                                                    ? 'ascending'
                                                    : 'none'
                                        }
                                    >
                                        <button
                                            type="button"
                                            className={`${styles.thSortBtn} ${ordering === 'last_login_desc' || ordering === 'never_logged_in_first' ? styles.thSortActive : ''}`}
                                            onClick={() => handleColumnSort('last_login')}
                                        >
                                            <span>Last login</span>
                                            {ordering === 'last_login_desc' && <span aria-hidden="true">↓</span>}
                                            {ordering === 'never_logged_in_first' && <span aria-hidden="true">↑</span>}
                                        </button>
                                    </th>
                                    <th scope="col">Hi-Rollin ID</th>
                                    <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.map((item) => {
                                    const name = getDisplayName(item);
                                    const isSelected = selectedIds.has(item.id);
                                    const canBulkSelect = item.user_type !== 'staff' && item.id !== user.id;
                                    const canToggle = canToggleUserStatus(item);
                                    const roleClass =
                                        item.user_type === 'agent'
                                            ? styles.roleAgent
                                            : item.user_type === 'staff'
                                                ? styles.roleStaff
                                                : styles.rolePlayer;
                                    const joinedIso = item.joined_at;
                                    const isActiveAccount = item.is_active !== false;

                                    return (
                                        <tr key={item.id} className={isSelected ? styles.rowSelected : undefined}>
                                            <td className={styles.checkboxCell}>
                                                <input
                                                    type="checkbox"
                                                    className={styles.checkbox}
                                                    checked={isSelected}
                                                    disabled={!canBulkSelect}
                                                    onChange={() => toggleRowSelected(item)}
                                                    aria-label={`Select ${name}`}
                                                />
                                            </td>
                                            <td>
                                                <Link href={`/users/${item.id}`} className={styles.userCellLink}>
                                                    <UserAvatar user={item} size={38} />
                                                    <div className={styles.userCellText}>
                                                        <span className={styles.userName}>{name}</span>
                                                        <span className={styles.userHandle}>@{item.username}</span>
                                                    </div>
                                                </Link>
                                            </td>
                                            <td>
                                                <span className={`${styles.rolePill} ${roleClass}`}>
                                                    {item.user_type}
                                                </span>
                                            </td>
                                            <td>
                                                {item.email ? (
                                                    <div className={styles.emailCell}>
                                                        <span className={styles.emailText} title={item.email}>
                                                            {item.email}
                                                        </span>
                                                        {copiedEmailUserId === item.id ? (
                                                            <span className={styles.copiedTag}>Copied</span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className={styles.copyBtn}
                                                                onClick={() => void handleCopyText(item.email!, 'Email', item.id)}
                                                                aria-label={`Copy email for ${name}`}
                                                                title="Copy email"
                                                            >
                                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                                                </svg>
                                                            </button>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className={styles.dashMuted}>—</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className={styles.statusCell}>
                                                    <span className={styles.statusDotRow}>
                                                        <span
                                                            className={`${styles.statusDot} ${isActiveAccount ? styles.dotActive : styles.dotInactive}`}
                                                            aria-hidden="true"
                                                        />
                                                        <span>{isActiveAccount ? 'Active' : 'Inactive'}</span>
                                                    </span>
                                                    {item.is_verified ? (
                                                        <span className={styles.verifiedTag}>
                                                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                                <polyline points="20 6 9 17 4 12" />
                                                            </svg>
                                                            Verified
                                                        </span>
                                                    ) : (
                                                        <span className={styles.unverifiedTag}>Unverified</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td title={formatExactDate(joinedIso)}>
                                                {joinedIso ? (
                                                    <>
                                                        <span className={styles.datePrimary}>{formatRelativeTime(joinedIso)}</span>
                                                        <span className={styles.dateSecondary}>{formatExactDate(joinedIso)}</span>
                                                    </>
                                                ) : (
                                                    <span className={styles.dashMuted}>—</span>
                                                )}
                                            </td>
                                            <td title={item.last_login ? formatExactDate(item.last_login) : 'Never logged in'}>
                                                {item.last_login ? (
                                                    <span className={styles.datePrimary}>{formatRelativeTime(item.last_login)}</span>
                                                ) : (
                                                    <span className={styles.neverTag}>Never logged in</span>
                                                )}
                                            </td>
                                            <td>
                                                {item.external_user_id ? (
                                                    <span className={styles.monoId}>{item.external_user_id}</span>
                                                ) : (
                                                    <span className={styles.dashMuted}>—</span>
                                                )}
                                            </td>
                                            <td style={{ textAlign: 'right' }}>
                                                <div className={styles.actionsCell} data-row-menu-root="true">
                                                    <Link
                                                        href={`/users/${item.id}`}
                                                        className={styles.iconActionBtn}
                                                        aria-label={`Open profile for ${name}`}
                                                        title="Open profile"
                                                    >
                                                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                                            <polyline points="15 3 21 3 21 9" />
                                                            <line x1="10" y1="14" x2="21" y2="3" />
                                                        </svg>
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        className={styles.iconActionBtn}
                                                        onClick={() => setOpenRowMenuId((curr) => (curr === item.id ? null : item.id))}
                                                        aria-label={`More actions for ${name}`}
                                                        aria-expanded={openRowMenuId === item.id}
                                                        aria-haspopup="menu"
                                                    >
                                                        ⋯
                                                    </button>
                                                    {openRowMenuId === item.id && (
                                                        <div className={styles.rowMenu} role="menu">
                                                            <Link
                                                                href={`/users/${item.id}`}
                                                                className={styles.rowMenuItem}
                                                                role="menuitem"
                                                                onClick={() => setOpenRowMenuId(null)}
                                                            >
                                                                Open profile
                                                            </Link>
                                                            {item.email && (
                                                                <button
                                                                    type="button"
                                                                    className={styles.rowMenuItem}
                                                                    role="menuitem"
                                                                    onClick={() => {
                                                                        void handleCopyText(item.email!, 'Email', item.id);
                                                                        setOpenRowMenuId(null);
                                                                    }}
                                                                >
                                                                    Copy email
                                                                </button>
                                                            )}
                                                            {item.external_user_id && (
                                                                <button
                                                                    type="button"
                                                                    className={styles.rowMenuItem}
                                                                    role="menuitem"
                                                                    onClick={() => {
                                                                        void handleCopyText(item.external_user_id!, 'Hi-Rollin ID');
                                                                        setOpenRowMenuId(null);
                                                                    }}
                                                                >
                                                                    Copy Hi-Rollin ID
                                                                </button>
                                                            )}
                                                            {canToggle && (
                                                                <button
                                                                    type="button"
                                                                    className={`${styles.rowMenuItem} ${isActiveAccount ? styles.rowMenuDanger : styles.rowMenuSuccess}`}
                                                                    role="menuitem"
                                                                    onClick={() => {
                                                                        setOpenRowMenuId(null);
                                                                        if (isActiveAccount) {
                                                                            setConfirmTarget(item);
                                                                        } else {
                                                                            void handleToggleSingleStatus(item, true);
                                                                        }
                                                                    }}
                                                                >
                                                                    {isActiveAccount ? 'Deactivate account' : 'Activate account'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </section>
                ) : (
                    /* Cards view (Desktop toggle & Mobile default) */
                    <section
                        className={`${styles.cardsGrid} ${fetching ? styles.dimmed : ''}`}
                        aria-label="User cards"
                    >
                        {users.map((item) => {
                            const name = getDisplayName(item);
                            const isActiveAccount = item.is_active !== false;
                            const canToggle = canToggleUserStatus(item);
                            const roleClass =
                                item.user_type === 'agent'
                                    ? styles.roleAgent
                                    : item.user_type === 'staff'
                                        ? styles.roleStaff
                                        : styles.rolePlayer;

                            return (
                                <article key={item.id} className={styles.userCard}>
                                    <div className={styles.cardTop}>
                                        <UserAvatar user={item} size={42} />
                                        <Link href={`/users/${item.id}`} className={styles.cardIdentity}>
                                            <strong>{name}</strong>
                                            <span>@{item.username}</span>
                                        </Link>
                                        <span className={`${styles.rolePill} ${roleClass}`}>
                                            {item.user_type}
                                        </span>
                                        <div className={styles.actionsCell} data-row-menu-root="true">
                                            <button
                                                type="button"
                                                className={styles.iconActionBtn}
                                                onClick={() => setOpenRowMenuId((curr) => (curr === item.id ? null : item.id))}
                                                aria-label={`More actions for ${name}`}
                                                aria-expanded={openRowMenuId === item.id}
                                                aria-haspopup="menu"
                                            >
                                                ⋯
                                            </button>
                                            {openRowMenuId === item.id && (
                                                <div className={styles.rowMenu} role="menu">
                                                    <Link
                                                        href={`/users/${item.id}`}
                                                        className={styles.rowMenuItem}
                                                        role="menuitem"
                                                        onClick={() => setOpenRowMenuId(null)}
                                                    >
                                                        Open profile
                                                    </Link>
                                                    {item.email && (
                                                        <button
                                                            type="button"
                                                            className={styles.rowMenuItem}
                                                            role="menuitem"
                                                            onClick={() => {
                                                                void handleCopyText(item.email!, 'Email', item.id);
                                                                setOpenRowMenuId(null);
                                                            }}
                                                        >
                                                            Copy email
                                                        </button>
                                                    )}
                                                    {item.external_user_id && (
                                                        <button
                                                            type="button"
                                                            className={styles.rowMenuItem}
                                                            role="menuitem"
                                                            onClick={() => {
                                                                void handleCopyText(item.external_user_id!, 'Hi-Rollin ID');
                                                                setOpenRowMenuId(null);
                                                            }}
                                                        >
                                                            Copy Hi-Rollin ID
                                                        </button>
                                                    )}
                                                    {canToggle && (
                                                        <button
                                                            type="button"
                                                            className={`${styles.rowMenuItem} ${isActiveAccount ? styles.rowMenuDanger : styles.rowMenuSuccess}`}
                                                            role="menuitem"
                                                            onClick={() => {
                                                                setOpenRowMenuId(null);
                                                                if (isActiveAccount) {
                                                                    setConfirmTarget(item);
                                                                } else {
                                                                    void handleToggleSingleStatus(item, true);
                                                                }
                                                            }}
                                                        >
                                                            {isActiveAccount ? 'Deactivate account' : 'Activate account'}
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {item.email && (
                                        <div className={styles.cardEmail} title={item.email}>
                                            {item.email}
                                        </div>
                                    )}

                                    <div className={styles.cardTagsRow}>
                                        <span className={styles.statusDotRow}>
                                            <span
                                                className={`${styles.statusDot} ${isActiveAccount ? styles.dotActive : styles.dotInactive}`}
                                                aria-hidden="true"
                                            />
                                            <span>{isActiveAccount ? 'Active' : 'Inactive'}</span>
                                        </span>
                                        {item.is_verified ? (
                                            <span className={styles.verifiedTag}>Verified</span>
                                        ) : (
                                            <span className={styles.unverifiedTag}>Unverified</span>
                                        )}
                                        {!item.last_login && (
                                            <span className={styles.neverTag}>Never logged in</span>
                                        )}
                                        {item.external_user_id && (
                                            <span className={styles.monoId}>{item.external_user_id}</span>
                                        )}
                                    </div>

                                    <div className={styles.cardFooterMeta}>
                                        <span title={formatExactDate(item.joined_at)}>
                                            Joined {item.joined_at ? formatRelativeTime(item.joined_at) : '—'}
                                        </span>
                                        {item.last_login && (
                                            <span title={formatExactDate(item.last_login)}>
                                                Last login {formatRelativeTime(item.last_login)}
                                            </span>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </section>
                )}

                {/* Footer Pagination */}
                {!initialLoading && users.length > 0 && (
                    <footer className={styles.footerBar}>
                        <span>
                            Showing {users.length.toLocaleString()} of {totalFiltered.toLocaleString()} users
                        </span>
                        {meta.has_more && (
                            <button
                                type="button"
                                className={styles.loadMoreBtn}
                                onClick={() => void loadUsers(users.length)}
                                disabled={loadingMore}
                            >
                                {loadingMore ? 'Loading…' : `Load ${PAGE_LIMIT} more`}
                            </button>
                        )}
                    </footer>
                )}

                {/* Floating Bulk Selection Bar (Desktop) */}
                {selectedIds.size > 0 && (
                    <div className={styles.bulkBar} role="region" aria-label="Bulk actions">
                        <span className={styles.bulkCount}>{selectedIds.size} selected</span>
                        <button type="button" className={styles.bulkBtn} onClick={handleExportSelectedCsv}>
                            Export CSV
                        </button>
                        <button
                            type="button"
                            className={`${styles.bulkBtn} ${styles.bulkDangerBtn}`}
                            onClick={() => setBulkConfirmOpen(true)}
                            disabled={selectedEligibleCount === 0}
                        >
                            Deactivate
                        </button>
                        <button
                            type="button"
                            className={styles.bulkBtn}
                            onClick={() => setSelectedIds(new Set())}
                        >
                            Clear
                        </button>
                    </div>
                )}

                {/* Mobile Combined Sort & Filter Bottom Sheet */}
                {mobileSheetOpen && (
                    <div
                        className={styles.sheetBackdrop}
                        onClick={(e) => {
                            if (e.target === e.currentTarget) setMobileSheetOpen(false);
                        }}
                    >
                        <div className={styles.bottomSheet} role="dialog" aria-modal="true" aria-label="Sort and filter users">
                            <div className={styles.sheetHeader}>
                                <h3>Sort &amp; Filter</h3>
                                <button
                                    type="button"
                                    className={styles.sheetCloseBtn}
                                    onClick={() => setMobileSheetOpen(false)}
                                    aria-label="Close sort and filter sheet"
                                >
                                    ×
                                </button>
                            </div>

                            <div className={styles.popoverGroup}>
                                <span className={styles.popoverGroupTitle}>Sort by</span>
                                <div className={styles.radioList} role="radiogroup" aria-label="Sort by">
                                    {SORT_OPTIONS.map((opt) => (
                                        <label
                                            key={opt.value}
                                            className={`${styles.radioRow} ${draftOrdering === opt.value ? styles.radioRowActive : ''}`}
                                        >
                                            <input
                                                type="radio"
                                                name="mobile-user-sort"
                                                checked={draftOrdering === opt.value}
                                                onChange={() => setDraftOrdering(opt.value)}
                                            />
                                            <span>{opt.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.popoverGroup}>
                                <span className={styles.popoverGroupTitle}>Account status</span>
                                <div className={styles.chipGroup}>
                                    {(['any', 'active', 'inactive'] as StaffUserActiveFilter[]).map((v) => (
                                        <button
                                            key={v}
                                            type="button"
                                            className={`${styles.choiceChip} ${draftActive === v ? styles.choiceChipActive : ''}`}
                                            onClick={() => setDraftActive(v)}
                                            aria-pressed={draftActive === v}
                                        >
                                            {v === 'any' ? 'Any' : v === 'active' ? 'Active' : 'Inactive'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.popoverGroup}>
                                <span className={styles.popoverGroupTitle}>Verification</span>
                                <div className={styles.chipGroup}>
                                    {(['any', 'verified', 'unverified'] as StaffUserVerifiedFilter[]).map((v) => (
                                        <button
                                            key={v}
                                            type="button"
                                            className={`${styles.choiceChip} ${draftVerified === v ? styles.choiceChipActive : ''}`}
                                            onClick={() => setDraftVerified(v)}
                                            aria-pressed={draftVerified === v}
                                        >
                                            {v === 'any' ? 'Any' : v === 'verified' ? 'Verified' : 'Unverified'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.popoverGroup}>
                                <span className={styles.popoverGroupTitle}>Login</span>
                                <div className={styles.chipGroup}>
                                    {(['any', 'never', 'logged_in'] as StaffUserLoginFilter[]).map((v) => (
                                        <button
                                            key={v}
                                            type="button"
                                            className={`${styles.choiceChip} ${draftLogin === v ? styles.choiceChipActive : ''}`}
                                            onClick={() => setDraftLogin(v)}
                                            aria-pressed={draftLogin === v}
                                        >
                                            {v === 'any' ? 'Any' : v === 'never' ? 'Never logged in' : 'Logged in'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.popoverGroup}>
                                <span className={styles.popoverGroupTitle}>Joined</span>
                                <div className={styles.chipGroup}>
                                    {(['any', '7d', '30d'] as StaffUserJoinedFilter[]).map((v) => (
                                        <button
                                            key={v}
                                            type="button"
                                            className={`${styles.choiceChip} ${draftJoined === v ? styles.choiceChipActive : ''}`}
                                            onClick={() => setDraftJoined(v)}
                                            aria-pressed={draftJoined === v}
                                        >
                                            {v === 'any' ? 'Any time' : v === '7d' ? 'Last 7 days' : 'Last 30 days'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.popoverFooter}>
                                <button
                                    type="button"
                                    className={styles.popoverResetBtn}
                                    onClick={() => resetDraftFilters(true)}
                                >
                                    Reset
                                </button>
                                <button
                                    type="button"
                                    className={styles.popoverApplyBtn}
                                    onClick={() => applyDraftFilters(true)}
                                >
                                    {draftPreviewCount !== null
                                        ? `Show ${draftPreviewCount.toLocaleString()} users`
                                        : 'Show users'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Single-User Deactivate Confirm Dialog */}
                <Modal
                    isOpen={Boolean(confirmTarget)}
                    onClose={() => !confirmBusy && setConfirmTarget(null)}
                    title="Deactivate account"
                    footer={
                        <div className={styles.modalFooter}>
                            <button
                                type="button"
                                className={styles.modalCancelBtn}
                                onClick={() => setConfirmTarget(null)}
                                disabled={confirmBusy}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className={styles.modalDangerBtn}
                                onClick={() => confirmTarget && void handleToggleSingleStatus(confirmTarget, false)}
                                disabled={confirmBusy}
                            >
                                {confirmBusy ? 'Deactivating…' : 'Deactivate'}
                            </button>
                        </div>
                    }
                >
                    <p style={{ margin: 0, lineHeight: 1.55, color: 'var(--color-text-secondary)' }}>
                        Deactivate {confirmTarget ? getDisplayName(confirmTarget) : ''}? They will be signed out and cannot log in until you reactivate the account. This is recorded in the activity log.
                    </p>
                </Modal>

                {/* Bulk Deactivate Confirm Dialog */}
                <Modal
                    isOpen={bulkConfirmOpen}
                    onClose={() => !bulkBusy && setBulkConfirmOpen(false)}
                    title={`Deactivate ${selectedEligibleCount} user${selectedEligibleCount === 1 ? '' : 's'}?`}
                    footer={
                        <div className={styles.modalFooter}>
                            <button
                                type="button"
                                className={styles.modalCancelBtn}
                                onClick={() => setBulkConfirmOpen(false)}
                                disabled={bulkBusy}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className={styles.modalDangerBtn}
                                onClick={() => void handleBulkDeactivate()}
                                disabled={bulkBusy || selectedEligibleCount === 0}
                            >
                                {bulkBusy ? 'Deactivating…' : `Deactivate ${selectedEligibleCount}`}
                            </button>
                        </div>
                    }
                >
                    <p style={{ margin: 0, lineHeight: 1.55, color: 'var(--color-text-secondary)' }}>
                        {selectedEligibleCount} active account{selectedEligibleCount === 1 ? '' : 's'} will be deactivated, signed out, and recorded in the activity log.
                        {selectedSkippedCount > 0
                            ? ` ${selectedSkippedCount} account${selectedSkippedCount === 1 ? '' : 's'} (staff, your own account, or already inactive) will be skipped.`
                            : ''}
                    </p>
                </Modal>

                {/* Screen-Reader Live Region */}
                <div className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
                    {liveAnnouncement}
                </div>

                {toast.isVisible && (
                    <Toast
                        message={toast.message}
                        type={toast.type}
                        onClose={() => setToast((t) => ({ ...t, isVisible: false }))}
                    />
                )}
            </PageShell>
        </DashboardLayout>
    );
}

export default function StaffUsersPage() {
    return (
        <Suspense
            fallback={
                <DashboardLayout>
                    <main className={styles.loadingArea}>
                        <div className="spinner"></div>
                    </main>
                </DashboardLayout>
            }
        >
            <StaffUsersPageContent />
        </Suspense>
    );
}
