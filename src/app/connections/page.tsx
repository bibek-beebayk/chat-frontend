'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageShell } from '@/components/layout/PageShell';
import { UserAvatar } from '@/components/social/UserAvatar';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { emitConnectionsUpdated } from '@/hooks/usePendingConnectionsCount';
import { getPendingConnectionBuckets, socialApi } from '@/lib/social';
import { SocialConnection, User } from '@/types';
import styles from './page.module.css';

const PAGE_SIZE = 10;

type SectionKey = 'connected' | 'not_connected';
type ConnectionsTab = 'discover' | 'connected' | 'sent';

interface SectionState {
    items: User[];
    offset: number;
    hasMore: boolean;
    loadingMore: boolean;
    total: number;
}

const emptySectionState: SectionState = {
    items: [],
    offset: 0,
    hasMore: false,
    loadingMore: false,
    total: 0,
};

const TAB_ORDER: ConnectionsTab[] = ['discover', 'connected', 'sent'];

function capitalizeUsername(name: string): string {
    if (!name) return '';
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function formatRelativeTime(isoDate?: string | null): string | null {
    if (!isoDate) return null;
    const timestamp = new Date(isoDate).getTime();
    if (!Number.isFinite(timestamp)) return null;
    const diffMs = Math.max(0, Date.now() - timestamp);
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    const diffMonths = Math.floor(diffDays / 30);
    return `${diffMonths}mo ago`;
}

function formatJoinedDate(isoDate?: string | null): string | null {
    if (!isoDate) return null;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return null;
    return `Joined ${new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(date)}`;
}

function getUserSecondLine(targetUser: User): string | null {
    if (targetUser.headline && targetUser.headline.trim()) {
        return targetUser.headline.trim();
    }
    if (targetUser.joined_at) {
        return formatJoinedDate(targetUser.joined_at);
    }
    return null;
}

function isUserConnected(targetUser: User): boolean {
    return (
        targetUser.connection_status === 'connected' ||
        targetUser.is_connected === true ||
        targetUser.can_disconnect === true
    );
}

function canConnectToUser(targetUser: User): boolean {
    const status = targetUser.connection_status;
    if (
        status === 'self' ||
        status === 'blocked' ||
        status === 'pending_incoming' ||
        status === 'pending_outgoing' ||
        status === 'connected'
    ) {
        return false;
    }
    return status === 'none' || status === 'rejected' || !status || targetUser.can_connect === true;
}

function VerifiedBadge() {
    return (
        <span className={styles.verifiedIcon} aria-label="Verified" title="Verified">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2l2.39 2.09 3.16-.36.93 3.04 2.75 1.59-.64 3.11 1.51 2.79-2.22 2.27.08 3.18-3.13.69-1.83 2.6-3-1.08-3 1.08-1.83-2.6-3.13-.69.08-3.18-2.22-2.27 1.51-2.79-.64-3.11 2.75-1.59.93-3.04 3.16.36L12 2zm-1.15 13.7l5.3-5.3-1.41-1.41-3.89 3.88-1.7-1.7-1.41 1.42 3.11 3.11z" />
            </svg>
        </span>
    );
}

function SearchIcon() {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
        </svg>
    );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={spinning ? styles.spinIcon : undefined}
            aria-hidden="true"
        >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
        </svg>
    );
}

function PlusIcon() {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <path d="M12 5v14M5 12h14" />
        </svg>
    );
}

export default function ConnectionsPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState<ConnectionsTab>('discover');
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busyUserIds, setBusyUserIds] = useState<Record<number, boolean>>({});
    const [busyRequestIds, setBusyRequestIds] = useState<Record<number, boolean>>({});

    // Search state
    const [playerQuery, setPlayerQuery] = useState('');
    const [debouncedPlayerQuery, setDebouncedPlayerQuery] = useState('');

    // Section lists + real totals (preserved across active search)
    const [connectedSection, setConnectedSection] = useState<SectionState>(emptySectionState);
    const [discoverSection, setDiscoverSection] = useState<SectionState>(emptySectionState);
    const [connectedTotal, setConnectedTotal] = useState(0);
    const [discoverTotal, setDiscoverTotal] = useState(0);

    // Incoming & outgoing requests
    const [incomingRequests, setIncomingRequests] = useState<SocialConnection[]>([]);
    const [outgoingRequests, setOutgoingRequests] = useState<SocialConnection[]>([]);
    const [requestsLoaded, setRequestsLoaded] = useState(false);

    // Open "•••" menu state
    const [openMenuUserId, setOpenMenuUserId] = useState<number | null>(null);
    const openMenuWrapRef = useRef<HTMLDivElement | null>(null);
    const menuTriggerRefs = useRef<Record<number, HTMLButtonElement | null>>({});

    // Disconnect confirmation modal state
    const [disconnectTarget, setDisconnectTarget] = useState<User | null>(null);
    const [disconnecting, setDisconnecting] = useState(false);
    const disconnectReturnFocusRef = useRef<HTMLElement | null>(null);
    const cancelDisconnectBtnRef = useRef<HTMLButtonElement | null>(null);

    // Tab refs for keyboard arrow navigation
    const tabRefs = useRef<Record<ConnectionsTab, HTMLButtonElement | null>>({
        discover: null,
        connected: null,
        sent: null,
    });

    // Stale-response guard for search fetches
    const searchRequestIdRef = useRef(0);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedPlayerQuery(playerQuery.trim());
        }, 280);
        return () => window.clearTimeout(timer);
    }, [playerQuery]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [authLoading, router, user]);

    const loadPendingRequests = useCallback(async () => {
        if (!user) return;
        try {
            const connections = await socialApi.fetchConnections();
            const buckets = getPendingConnectionBuckets(connections, user.id);
            setIncomingRequests(buckets.incoming);
            setOutgoingRequests(buckets.outgoing);
        } catch {
            // If request fetch fails, hide incoming card silently
            setIncomingRequests([]);
        } finally {
            setRequestsLoaded(true);
        }
    }, [user]);

    const fetchBothSections = useCallback(
        async (query: string, options?: { silent?: boolean }) => {
            if (!user) return;
            const requestId = ++searchRequestIdRef.current;

            if (options?.silent) {
                setIsRefreshing(true);
            } else {
                setIsLoading(true);
            }
            setError(null);

            try {
                const [connectedRes, discoverRes] = await Promise.all([
                    socialApi.searchPlayers({
                        query,
                        section: 'connected',
                        limit: PAGE_SIZE,
                        offset: 0,
                    }),
                    socialApi.searchPlayers({
                        query,
                        section: 'not_connected',
                        limit: PAGE_SIZE,
                        offset: 0,
                    }),
                ]);

                if (requestId !== searchRequestIdRef.current) return;

                setConnectedSection({
                    items: connectedRes.results,
                    offset: connectedRes.results.length,
                    hasMore: connectedRes.meta.has_more,
                    loadingMore: false,
                    total: connectedRes.meta.count,
                });
                setDiscoverSection({
                    items: discoverRes.results,
                    offset: discoverRes.results.length,
                    hasMore: discoverRes.meta.has_more,
                    loadingMore: false,
                    total: discoverRes.meta.count,
                });

                if (query === '') {
                    setConnectedTotal(connectedRes.meta.count);
                    setDiscoverTotal(discoverRes.meta.count);
                }
            } catch (err) {
                if (requestId !== searchRequestIdRef.current) return;
                setError(err instanceof Error ? err.message : 'Failed to load connections.');
            } finally {
                if (requestId === searchRequestIdRef.current) {
                    setIsLoading(false);
                    setIsRefreshing(false);
                }
            }
        },
        [user]
    );

    // Single effect keyed on debouncedPlayerQuery and user
    useEffect(() => {
        if (!user) return;
        void fetchBothSections(debouncedPlayerQuery);
    }, [debouncedPlayerQuery, fetchBothSections, user]);

    // Fetch incoming & outgoing requests once on mount (or when user changes)
    useEffect(() => {
        if (!user) return;
        void loadPendingRequests();
    }, [loadPendingRequests, user]);

    // Close open action menu on outside click or Escape
    useEffect(() => {
        if (openMenuUserId === null) return;

        const handleMouseDown = (event: MouseEvent) => {
            if (
                openMenuWrapRef.current &&
                !openMenuWrapRef.current.contains(event.target as Node)
            ) {
                setOpenMenuUserId(null);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                const returnId = openMenuUserId;
                setOpenMenuUserId(null);
                window.requestAnimationFrame(() => {
                    menuTriggerRefs.current[returnId]?.focus();
                });
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [openMenuUserId]);

    // Focus Cancel button & handle Escape for Disconnect dialog
    useEffect(() => {
        if (!disconnectTarget) return;
        cancelDisconnectBtnRef.current?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !disconnecting) {
                event.preventDefault();
                setDisconnectTarget(null);
                window.requestAnimationFrame(() => {
                    disconnectReturnFocusRef.current?.focus();
                });
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [disconnectTarget, disconnecting]);

    const handleRefresh = () => {
        void fetchBothSections(debouncedPlayerQuery, { silent: true });
        void loadPendingRequests();
    };

    const loadMore = async (sectionKey: SectionKey) => {
        const current = sectionKey === 'connected' ? connectedSection : discoverSection;
        const setSection = sectionKey === 'connected' ? setConnectedSection : setDiscoverSection;

        if (current.loadingMore || !current.hasMore) return;
        setSection((prev) => ({ ...prev, loadingMore: true }));
        setError(null);

        try {
            const response = await socialApi.searchPlayers({
                query: debouncedPlayerQuery,
                section: sectionKey,
                limit: PAGE_SIZE,
                offset: current.offset,
            });

            setSection((prev) => {
                const existingIds = new Set(prev.items.map((item) => item.id));
                const dedupedNew = response.results.filter((item) => !existingIds.has(item.id));
                return {
                    items: [...prev.items, ...dedupedNew],
                    offset: current.offset + response.results.length,
                    hasMore: response.meta.has_more,
                    loadingMore: false,
                    total: response.meta.count,
                };
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load more players.');
            setSection((prev) => ({ ...prev, loadingMore: false }));
        }
    };

    const setUserBusy = (userId: number, busy: boolean) => {
        setBusyUserIds((prev) => {
            if (!busy) {
                const next = { ...prev };
                delete next[userId];
                return next;
            }
            return { ...prev, [userId]: true };
        });
    };

    const setRequestBusy = (connectionId: number, busy: boolean) => {
        setBusyRequestIds((prev) => {
            if (!busy) {
                const next = { ...prev };
                delete next[connectionId];
                return next;
            }
            return { ...prev, [connectionId]: true };
        });
    };

    const handleConnect = async (targetUser: User) => {
        setUserBusy(targetUser.id, true);
        setOpenMenuUserId(null);
        setError(null);
        try {
            const created = await socialApi.createConnection(targetUser.id);
            setDiscoverSection((prev) => ({
                ...prev,
                items: prev.items.map((item) =>
                    item.id === targetUser.id
                        ? { ...item, connection_status: 'pending_outgoing', can_connect: false }
                        : item
                ),
            }));
            setOutgoingRequests((prev) => {
                const filtered = prev.filter((conn) => conn.receiver.id !== targetUser.id);
                return [created, ...filtered];
            });
            emitConnectionsUpdated();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to send connection request.');
        } finally {
            setUserBusy(targetUser.id, false);
        }
    };

    const handleUnsend = async (targetUser: User) => {
        setUserBusy(targetUser.id, true);
        setOpenMenuUserId(null);
        setError(null);
        try {
            await socialApi.disconnectConnection(targetUser.id);
            setDiscoverSection((prev) => ({
                ...prev,
                items: prev.items.map((item) =>
                    item.id === targetUser.id
                        ? { ...item, connection_status: 'none', can_connect: true }
                        : item
                ),
            }));
            setOutgoingRequests((prev) =>
                prev.filter((conn) => conn.receiver.id !== targetUser.id)
            );
            emitConnectionsUpdated();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to unsend request.');
        } finally {
            setUserBusy(targetUser.id, false);
        }
    };

    const requestDisconnectDialog = (targetUser: User, triggerEl?: HTMLElement | null) => {
        disconnectReturnFocusRef.current =
            triggerEl ?? menuTriggerRefs.current[targetUser.id] ?? null;
        setOpenMenuUserId(null);
        setDisconnectTarget(targetUser);
    };

    const closeDisconnectDialog = () => {
        if (disconnecting) return;
        setDisconnectTarget(null);
        window.requestAnimationFrame(() => {
            disconnectReturnFocusRef.current?.focus();
        });
    };

    const confirmDisconnect = async () => {
        if (!disconnectTarget) return;
        const target = disconnectTarget;
        setDisconnecting(true);
        setUserBusy(target.id, true);
        setError(null);

        try {
            await socialApi.disconnectConnection(target.id);

            setConnectedSection((prev) => {
                const wasPresent = prev.items.some((item) => item.id === target.id);
                const nextItems = prev.items.filter((item) => item.id !== target.id);
                return {
                    ...prev,
                    items: nextItems,
                    offset: wasPresent ? Math.max(0, prev.offset - 1) : prev.offset,
                    total: Math.max(0, prev.total - 1),
                };
            });
            setConnectedTotal((prev) => Math.max(0, prev - 1));

            const normalizedTarget: User = {
                ...target,
                connection_status: 'none',
                is_connected: false,
                can_disconnect: false,
                can_connect: true,
            };
            const matchesCurrentQuery =
                !debouncedPlayerQuery ||
                target.username.toLowerCase().includes(debouncedPlayerQuery.toLowerCase());

            if (matchesCurrentQuery) {
                setDiscoverSection((prev) => {
                    const alreadyIn = prev.items.some((item) => item.id === target.id);
                    const nextItems = alreadyIn
                        ? prev.items.map((item) =>
                              item.id === target.id ? normalizedTarget : item
                          )
                        : [normalizedTarget, ...prev.items];
                    return {
                        ...prev,
                        items: nextItems,
                        offset: alreadyIn ? prev.offset : prev.offset + 1,
                        total: alreadyIn ? prev.total : prev.total + 1,
                    };
                });
            }
            setDiscoverTotal((prev) => prev + 1);

            setDisconnectTarget(null);
            emitConnectionsUpdated();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to disconnect.');
        } finally {
            setDisconnecting(false);
            setUserBusy(target.id, false);
        }
    };

    const handleChat = async (targetUser: User) => {
        setUserBusy(targetUser.id, true);
        setOpenMenuUserId(null);
        setError(null);
        try {
            const room = await socialApi.startDirectChat(targetUser);
            router.push(`/chat?room_id=${room.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to start chat.');
        } finally {
            setUserBusy(targetUser.id, false);
        }
    };

    const handleIncomingResponse = async (
        connection: SocialConnection,
        action: 'accept' | 'decline'
    ) => {
        const requester = connection.requester;
        setRequestBusy(connection.id, true);
        setUserBusy(requester.id, true);
        setOpenMenuUserId(null);
        setError(null);

        try {
            if (action === 'accept') {
                await socialApi.acceptConnection(connection.id);
            } else {
                await socialApi.rejectConnection(connection.id);
            }

            setIncomingRequests((prev) => prev.filter((item) => item.id !== connection.id));

            if (action === 'accept') {
                setConnectedTotal((prev) => prev + 1);

                const connectedUser: User = {
                    ...requester,
                    connection_status: 'connected',
                    is_connected: true,
                    can_disconnect: true,
                    can_chat: true,
                };
                const matchesQuery =
                    !debouncedPlayerQuery ||
                    requester.username
                        .toLowerCase()
                        .includes(debouncedPlayerQuery.toLowerCase());

                if (matchesQuery) {
                    setConnectedSection((prev) => {
                        if (prev.items.some((item) => item.id === requester.id)) {
                            return prev;
                        }
                        return {
                            ...prev,
                            items: [connectedUser, ...prev.items],
                            offset: prev.offset + 1,
                            total: prev.total + 1,
                        };
                    });
                }

                const inDiscover = discoverSection.items.some(
                    (item) => item.id === requester.id
                );
                if (inDiscover) {
                    setDiscoverSection((prev) => ({
                        ...prev,
                        items: prev.items.filter((item) => item.id !== requester.id),
                        offset: Math.max(0, prev.offset - 1),
                        total: Math.max(0, prev.total - 1),
                    }));
                    setDiscoverTotal((prev) => Math.max(0, prev - 1));
                }
            } else {
                // Declined: if visible in Discover, reset status to 'none'
                setDiscoverSection((prev) => ({
                    ...prev,
                    items: prev.items.map((item) =>
                        item.id === requester.id
                            ? { ...item, connection_status: 'none', can_connect: true }
                            : item
                    ),
                }));
            }

            emitConnectionsUpdated();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : action === 'accept'
                      ? 'Unable to accept connection request.'
                      : 'Unable to decline connection request.'
            );
        } finally {
            setRequestBusy(connection.id, false);
            setUserBusy(requester.id, false);
        }
    };

    const incomingByRequesterId = useMemo(() => {
        const map = new Map<number, SocialConnection>();
        for (const conn of incomingRequests) {
            map.set(conn.requester.id, conn);
        }
        return map;
    }, [incomingRequests]);

    const filteredOutgoing = useMemo(() => {
        const q = playerQuery.trim().toLowerCase();
        if (!q) return outgoingRequests;
        return outgoingRequests.filter((conn) =>
            conn.receiver.username.toLowerCase().includes(q)
        );
    }, [outgoingRequests, playerQuery]);

    const sentUsers: User[] = useMemo(() => {
        return filteredOutgoing.map((conn) => ({
            ...conn.receiver,
            connection_status: 'pending_outgoing',
        }));
    }, [filteredOutgoing]);

    const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, tab: ConnectionsTab) => {
        const currentIndex = TAB_ORDER.indexOf(tab);
        let nextIndex = -1;

        if (event.key === 'ArrowRight') {
            nextIndex = (currentIndex + 1) % TAB_ORDER.length;
        } else if (event.key === 'ArrowLeft') {
            nextIndex = (currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = TAB_ORDER.length - 1;
        }

        if (nextIndex !== -1) {
            event.preventDefault();
            const nextTab = TAB_ORDER[nextIndex];
            setActiveTab(nextTab);
            tabRefs.current[nextTab]?.focus();
        }
    };

    const openProfile = (targetUser: User) => {
        router.push(`/users/${targetUser.id}`);
    };

    if (authLoading || !user) {
        return (
            <DashboardLayout>
                <PageShell
                    title="Connections"
                    eyebrow=""
                    description="Find players, manage requests and start chats."
                    width="wide"
                >
                    <div className={styles.loadingArea}>
                        <div className="spinner"></div>
                    </div>
                </PageShell>
            </DashboardLayout>
        );
    }

    const activeSection = activeTab === 'connected' ? connectedSection : discoverSection;
    const activeItems = activeTab === 'sent' ? sentUsers : activeSection.items;
    const activeResultCount = activeSection.total;
    const remainingCount = Math.max(0, activeSection.total - activeSection.items.length);
    const showListSkeleton = activeTab === 'sent' ? !requestsLoaded : isLoading;

    return (
        <DashboardLayout>
            <PageShell
                title="Connections"
                eyebrow=""
                description="Find players, manage requests and start chats."
                width="wide"
            >
                <div className={styles.pageStack}>
                    {/* (a) Summary strip */}
                    <section className={styles.summaryStrip} aria-label="Connection summary">
                        <div className={styles.summaryTile}>
                            <span className={styles.summaryLabel}>Connected</span>
                            <strong className={styles.summaryValue}>
                                {connectedTotal.toLocaleString()}
                            </strong>
                        </div>
                        <div className={styles.summaryTile}>
                            <span className={styles.summaryLabel}>Players to discover</span>
                            <strong className={styles.summaryValue}>
                                {discoverTotal.toLocaleString()}
                            </strong>
                        </div>
                        <div className={styles.summaryTile}>
                            <span className={styles.summaryLabel}>Pending requests</span>
                            <strong className={`${styles.summaryValue} ${styles.summaryValueGold}`}>
                                {incomingRequests.length.toLocaleString()}
                            </strong>
                        </div>
                    </section>

                    {/* (b) Incoming requests card */}
                    {incomingRequests.length > 0 && (
                        <section
                            className={styles.incomingCard}
                            aria-labelledby="incoming-requests-heading"
                        >
                            <div className={styles.incomingHeader}>
                                <div className={styles.incomingTitleRow}>
                                    <h2 id="incoming-requests-heading" className={styles.incomingTitle}>
                                        Incoming requests
                                    </h2>
                                    <span className={styles.incomingBadge}>
                                        {incomingRequests.length}
                                    </span>
                                </div>
                                <Link href="/connections/pending" className={styles.viewAllLink}>
                                    View all →
                                </Link>
                            </div>

                            <ul className={styles.incomingList}>
                                {incomingRequests.slice(0, 3).map((connection) => {
                                    const requester = connection.requester;
                                    const displayName = capitalizeUsername(requester.username);
                                    const relative = formatRelativeTime(connection.created_at);
                                    const isBusy =
                                        Boolean(busyRequestIds[connection.id]) ||
                                        Boolean(busyUserIds[requester.id]);

                                    return (
                                        <li
                                            key={connection.id}
                                            className={styles.incomingRow}
                                            onClick={() => openProfile(requester)}
                                        >
                                            <div className={styles.incomingMain}>
                                                <UserAvatar user={requester} size={44} />
                                                <div className={styles.incomingInfo}>
                                                    <div className={styles.userNameRow}>
                                                        <span className={styles.userName}>
                                                            {displayName}
                                                        </span>
                                                        {requester.is_verified && <VerifiedBadge />}
                                                    </div>
                                                    <span className={styles.incomingMeta}>
                                                        Wants to connect
                                                        {relative ? ` · ${relative}` : ''}
                                                    </span>
                                                </div>
                                            </div>

                                            <div
                                                className={styles.incomingActions}
                                                onClick={(event) => event.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    className={styles.acceptBtn}
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        void handleIncomingResponse(
                                                            connection,
                                                            'accept'
                                                        )
                                                    }
                                                >
                                                    Accept
                                                </button>
                                                <button
                                                    type="button"
                                                    className={styles.declineBtn}
                                                    disabled={isBusy}
                                                    onClick={() =>
                                                        void handleIncomingResponse(
                                                            connection,
                                                            'decline'
                                                        )
                                                    }
                                                >
                                                    Decline
                                                </button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    )}

                    {/* (c) Tabs + search row */}
                    <div className={styles.controlsBar}>
                        <div
                            className={styles.tabList}
                            role="tablist"
                            aria-label="Connection lists"
                        >
                            {(
                                [
                                    { key: 'discover', label: 'Discover', count: discoverTotal },
                                    { key: 'connected', label: 'Connected', count: connectedTotal },
                                    { key: 'sent', label: 'Sent', count: outgoingRequests.length },
                                ] as const
                            ).map((tab) => {
                                const selected = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        ref={(el) => {
                                            tabRefs.current[tab.key] = el;
                                        }}
                                        id={`connections-tab-${tab.key}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        aria-controls={`connections-panel-${tab.key}`}
                                        tabIndex={selected ? 0 : -1}
                                        className={`${styles.tabBtn} ${
                                            selected ? styles.tabBtnActive : ''
                                        }`}
                                        onClick={() => setActiveTab(tab.key)}
                                        onKeyDown={(event) => handleTabKeyDown(event, tab.key)}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={styles.tabCount}>
                                            {tab.count.toLocaleString()}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.searchControls}>
                            {activeTab !== 'sent' && !isLoading && (
                                <span className={styles.resultCount}>
                                    {activeResultCount.toLocaleString()}{' '}
                                    {activeResultCount === 1 ? 'player' : 'players'}
                                </span>
                            )}

                            <div className={styles.searchPill}>
                                <span className={styles.searchIcon}>
                                    <SearchIcon />
                                </span>
                                <input
                                    type="text"
                                    value={playerQuery}
                                    onChange={(event) => setPlayerQuery(event.target.value)}
                                    placeholder="Search players"
                                    aria-label="Search players"
                                    className={styles.searchInput}
                                />
                                {playerQuery && (
                                    <button
                                        type="button"
                                        className={styles.clearSearchBtn}
                                        aria-label="Clear search"
                                        onClick={() => setPlayerQuery('')}
                                    >
                                        ×
                                    </button>
                                )}
                            </div>

                            <button
                                type="button"
                                className={styles.refreshIconBtn}
                                aria-label="Refresh connections"
                                title="Refresh"
                                disabled={isRefreshing}
                                onClick={handleRefresh}
                            >
                                <RefreshIcon spinning={isRefreshing} />
                            </button>
                        </div>
                    </div>

                    {/* Inline error box with Retry */}
                    {error && (
                        <div className={styles.errorBox} role="alert">
                            <span>{error}</span>
                            <button
                                type="button"
                                className={styles.retryBtn}
                                onClick={handleRefresh}
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {/* (d) Tab panel + user card grid */}
                    <div
                        id={`connections-panel-${activeTab}`}
                        role="tabpanel"
                        aria-labelledby={`connections-tab-${activeTab}`}
                        className={styles.tabPanel}
                    >
                        {showListSkeleton ? (
                            <div className={styles.cardGrid} aria-label="Loading players">
                                {Array.from({ length: 6 }).map((_, index) => (
                                    <div key={index} className={styles.skeletonCard}>
                                        <Skeleton width="52px" height="52px" borderRadius="9999px" />
                                        <div className={styles.skeletonText}>
                                            <Skeleton width="55%" height="1rem" />
                                            <Skeleton width="38%" height="0.85rem" />
                                        </div>
                                        <Skeleton width="90px" height="36px" borderRadius="9999px" />
                                    </div>
                                ))}
                            </div>
                        ) : activeItems.length === 0 ? (
                            activeTab === 'discover' ? (
                                <div className={styles.emptyCard}>
                                    {debouncedPlayerQuery ? (
                                        <>
                                            <p className={styles.emptyTitle}>
                                                No players match &ldquo;{debouncedPlayerQuery}&rdquo;
                                            </p>
                                            <p className={styles.emptySubtitle}>
                                                Check the spelling or try a shorter name.
                                            </p>
                                        </>
                                    ) : (
                                        <p className={styles.emptyTitle}>
                                            No players to discover right now.
                                        </p>
                                    )}
                                </div>
                            ) : activeTab === 'connected' ? (
                                <div className={styles.emptyCardDashed}>
                                    {debouncedPlayerQuery ? (
                                        <>
                                            <p className={styles.emptyTitle}>
                                                No connected players match &ldquo;
                                                {debouncedPlayerQuery}&rdquo;
                                            </p>
                                            <p className={styles.emptySubtitle}>
                                                Check the spelling or try a shorter name.
                                            </p>
                                        </>
                                    ) : (
                                        <>
                                            <span className={styles.emptyEmoji} aria-hidden="true">
                                                🤝
                                            </span>
                                            <p className={styles.emptyTitle}>No connections yet</p>
                                            <p className={styles.emptySubtitle}>
                                                Connect with players to start direct chats and keep
                                                up with your Rollin circle.
                                            </p>
                                            <button
                                                type="button"
                                                className={styles.findPlayersBtn}
                                                onClick={() => setActiveTab('discover')}
                                            >
                                                Find players
                                            </button>
                                        </>
                                    )}
                                </div>
                            ) : (
                                <div className={styles.emptyCard}>
                                    <p className={styles.emptyTitle}>
                                        {playerQuery.trim()
                                            ? `No sent requests match "${playerQuery.trim()}"`
                                            : "You haven't sent any requests."}
                                    </p>
                                </div>
                            )
                        ) : (
                            <>
                                <ul className={styles.cardGrid}>
                                    {activeItems.map((targetUser) => {
                                        const displayName = capitalizeUsername(targetUser.username);
                                        const connected = isUserConnected(targetUser);
                                        const pendingOutgoing =
                                            targetUser.connection_status === 'pending_outgoing';
                                        const pendingIncoming =
                                            targetUser.connection_status === 'pending_incoming';
                                        const incomingMatch = pendingIncoming
                                            ? incomingByRequesterId.get(targetUser.id)
                                            : undefined;
                                        const canConnect =
                                            !connected &&
                                            !pendingOutgoing &&
                                            !pendingIncoming &&
                                            canConnectToUser(targetUser);
                                        const secondLine = getUserSecondLine(targetUser);
                                        const showTypeBadge =
                                            Boolean(targetUser.user_type) &&
                                            targetUser.user_type !== 'player';
                                        const isBusy = Boolean(busyUserIds[targetUser.id]);
                                        const menuOpen = openMenuUserId === targetUser.id;

                                        return (
                                            <li
                                                key={targetUser.id}
                                                className={styles.userCard}
                                                onClick={() => openProfile(targetUser)}
                                            >
                                                <div className={styles.userMain}>
                                                    <div className={styles.avatarSlot}>
                                                        <UserAvatar user={targetUser} size={52} />
                                                    </div>
                                                    <div className={styles.userInfo}>
                                                        <div className={styles.userNameRow}>
                                                            <span className={styles.userName}>
                                                                {displayName}
                                                            </span>
                                                            {targetUser.is_verified && (
                                                                <VerifiedBadge />
                                                            )}
                                                            {showTypeBadge && (
                                                                <span className={styles.typeBadge}>
                                                                    {targetUser.user_type}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {secondLine && (
                                                            <p className={styles.userSecondLine}>
                                                                {secondLine}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                <div
                                                    className={styles.cardActions}
                                                    onClick={(event) => event.stopPropagation()}
                                                >
                                                    {connected ? (
                                                        <button
                                                            type="button"
                                                            className={styles.chatBtn}
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                void handleChat(targetUser)
                                                            }
                                                        >
                                                            Chat
                                                        </button>
                                                    ) : pendingOutgoing ? (
                                                        <div className={styles.pendingActionStack}>
                                                            <span className={styles.pendingPill}>
                                                                Pending
                                                            </span>
                                                            <button
                                                                type="button"
                                                                className={styles.unsendTextBtn}
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    void handleUnsend(targetUser)
                                                                }
                                                            >
                                                                Unsend
                                                            </button>
                                                        </div>
                                                    ) : pendingIncoming ? (
                                                        incomingMatch ? (
                                                            <div
                                                                className={styles.incomingInlineBtns}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    className={styles.acceptBtn}
                                                                    disabled={isBusy}
                                                                    onClick={() =>
                                                                        void handleIncomingResponse(
                                                                            incomingMatch,
                                                                            'accept'
                                                                        )
                                                                    }
                                                                >
                                                                    Accept
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className={styles.declineBtn}
                                                                    disabled={isBusy}
                                                                    onClick={() =>
                                                                        void handleIncomingResponse(
                                                                            incomingMatch,
                                                                            'decline'
                                                                        )
                                                                    }
                                                                >
                                                                    Decline
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <Link
                                                                href="/connections/pending"
                                                                className={styles.respondLink}
                                                            >
                                                                Respond
                                                            </Link>
                                                        )
                                                    ) : canConnect ? (
                                                        <button
                                                            type="button"
                                                            className={styles.connectBtn}
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                void handleConnect(targetUser)
                                                            }
                                                        >
                                                            <PlusIcon />
                                                            <span>Connect</span>
                                                        </button>
                                                    ) : null}

                                                    <div
                                                        ref={menuOpen ? openMenuWrapRef : null}
                                                        className={styles.menuWrap}
                                                    >
                                                        <button
                                                            ref={(el) => {
                                                                menuTriggerRefs.current[
                                                                    targetUser.id
                                                                ] = el;
                                                            }}
                                                            type="button"
                                                            className={styles.menuTrigger}
                                                            aria-label={`More actions for ${displayName}`}
                                                            aria-haspopup="menu"
                                                            aria-expanded={menuOpen}
                                                            onClick={() =>
                                                                setOpenMenuUserId(
                                                                    menuOpen ? null : targetUser.id
                                                                )
                                                            }
                                                        >
                                                            •••
                                                        </button>

                                                        {menuOpen && (
                                                            <div
                                                                className={styles.menuPanel}
                                                                role="menu"
                                                            >
                                                                {connected ? (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            disabled={isBusy}
                                                                            onClick={() =>
                                                                                void handleChat(
                                                                                    targetUser
                                                                                )
                                                                            }
                                                                        >
                                                                            Chat
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            onClick={() => {
                                                                                setOpenMenuUserId(
                                                                                    null
                                                                                );
                                                                                openProfile(
                                                                                    targetUser
                                                                                );
                                                                            }}
                                                                        >
                                                                            View profile
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            className={
                                                                                styles.menuDangerItem
                                                                            }
                                                                            disabled={isBusy}
                                                                            onClick={() =>
                                                                                requestDisconnectDialog(
                                                                                    targetUser,
                                                                                    menuTriggerRefs
                                                                                        .current[
                                                                                        targetUser
                                                                                            .id
                                                                                    ]
                                                                                )
                                                                            }
                                                                        >
                                                                            Disconnect
                                                                        </button>
                                                                    </>
                                                                ) : pendingOutgoing ? (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            onClick={() => {
                                                                                setOpenMenuUserId(
                                                                                    null
                                                                                );
                                                                                openProfile(
                                                                                    targetUser
                                                                                );
                                                                            }}
                                                                        >
                                                                            View profile
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            className={
                                                                                styles.menuDangerItem
                                                                            }
                                                                            disabled={isBusy}
                                                                            onClick={() =>
                                                                                void handleUnsend(
                                                                                    targetUser
                                                                                )
                                                                            }
                                                                        >
                                                                            Unsend request
                                                                        </button>
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        {canConnect && (
                                                                            <button
                                                                                type="button"
                                                                                role="menuitem"
                                                                                disabled={isBusy}
                                                                                onClick={() =>
                                                                                    void handleConnect(
                                                                                        targetUser
                                                                                    )
                                                                                }
                                                                            >
                                                                                Connect
                                                                            </button>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            role="menuitem"
                                                                            onClick={() => {
                                                                                setOpenMenuUserId(
                                                                                    null
                                                                                );
                                                                                openProfile(
                                                                                    targetUser
                                                                                );
                                                                            }}
                                                                        >
                                                                            View profile
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>

                                {activeTab !== 'sent' && activeSection.hasMore && (
                                    <div className={styles.showMoreWrap}>
                                        <button
                                            type="button"
                                            className={styles.showMoreBtn}
                                            disabled={activeSection.loadingMore}
                                            onClick={() =>
                                                void loadMore(
                                                    activeTab === 'connected'
                                                        ? 'connected'
                                                        : 'not_connected'
                                                )
                                            }
                                        >
                                            {activeSection.loadingMore
                                                ? 'Loading...'
                                                : `Show ${Math.min(PAGE_SIZE, remainingCount)} more · ${remainingCount.toLocaleString()} left`}
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* (f) Disconnect confirmation dialog */}
                {disconnectTarget && (
                    <div
                        className={styles.modalBackdrop}
                        role="presentation"
                        onMouseDown={closeDisconnectDialog}
                    >
                        <div
                            className={styles.modal}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="disconnect-dialog-title"
                            onMouseDown={(event) => event.stopPropagation()}
                        >
                            <h2 id="disconnect-dialog-title" className={styles.modalTitle}>
                                Disconnect from {capitalizeUsername(disconnectTarget.username)}?
                            </h2>
                            <p className={styles.modalBody}>
                                You won&apos;t be able to message each other until you connect
                                again.
                            </p>
                            <div className={styles.modalActions}>
                                <button
                                    ref={cancelDisconnectBtnRef}
                                    type="button"
                                    className={styles.modalCancelBtn}
                                    disabled={disconnecting}
                                    onClick={closeDisconnectDialog}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className={styles.modalDangerBtn}
                                    disabled={disconnecting}
                                    onClick={() => void confirmDisconnect()}
                                >
                                    {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </PageShell>
        </DashboardLayout>
    );
}
