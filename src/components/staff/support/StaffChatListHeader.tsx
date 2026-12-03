'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Room, SupportRoom } from '@/types';
import {
    DEFAULT_DESK_SORT,
    DESK_SORT_LABELS,
    DESK_SORT_OPTIONS,
    DeskSortOption,
    sortRooms,
} from '@/lib/deskSort';
import styles from './StaffChatListHeader.module.css';

export type StaffChatFilter = 'all' | 'mine' | 'unanswered';

export interface StaffChatListHeaderProps {
    search: string;
    onSearchChange: (value: string) => void;
    filter: StaffChatFilter;
    onFilterChange: (filter: StaffChatFilter) => void;
    stationFilterId: number | 'all';
    onStationFilterChange: (stationId: number | 'all') => void;
    sortOption: DeskSortOption;
    onSortChange: (option: DeskSortOption) => void;
    myStations: SupportRoom[];
    counts: {
        all: number;
        mine: number;
        unanswered: number;
    };
}

export function filterAndSortStaffRooms(
    rooms: Room[],
    opts: {
        search: string;
        filter: StaffChatFilter;
        stationFilterId: number | 'all';
        currentUserId: number;
        sortOption?: DeskSortOption;
        stationOrder?: number[];
    },
): Room[] {
    const q = opts.search.trim().toLowerCase();

    const filtered = rooms.filter((room) => {
        if (opts.stationFilterId !== 'all' && room.queue !== opts.stationFilterId) {
            return false;
        }
        if (opts.filter === 'mine') {
            const handlerId = room.current_handler?.id;
            if (handlerId && handlerId !== opts.currentUserId) return false;
        } else if (opts.filter === 'unanswered') {
            if (!room.awaiting_reply) return false;
        }
        if (q) {
            const name = (room.client?.username || room.name || '').toLowerCase();
            const preview = (room.last_message_preview || '').toLowerCase();
            if (!name.includes(q) && !preview.includes(q)) return false;
        }
        return true;
    });

    return sortRooms(filtered, opts.sortOption ?? DEFAULT_DESK_SORT, {
        currentUserId: opts.currentUserId,
        stationOrder: opts.stationOrder,
    });
}

export function StaffChatListHeader({
    search,
    onSearchChange,
    filter,
    onFilterChange,
    stationFilterId,
    onStationFilterChange,
    sortOption,
    onSortChange,
    myStations,
    counts,
}: StaffChatListHeaderProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState<number>(0);
    const [announcement, setAnnouncement] = useState('');
    const sortWrapRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const listboxId = useId();

    const isNonDefault = sortOption !== DEFAULT_DESK_SORT;
    const menuItems: Array<{ kind: 'option'; value: DeskSortOption; label: string } | { kind: 'reset'; label: string }> = [
        ...DESK_SORT_OPTIONS.map((o) => ({ kind: 'option' as const, value: o.value, label: o.label })),
        ...(isNonDefault ? [{ kind: 'reset' as const, label: 'Reset' }] : []),
    ];

    useEffect(() => {
        if (!menuOpen) return;
        const onPointerDown = (event: MouseEvent | PointerEvent) => {
            if (sortWrapRef.current && !sortWrapRef.current.contains(event.target as Node)) {
                setMenuOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setMenuOpen(false);
                triggerRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [menuOpen]);

    useEffect(() => {
        if (!menuOpen) return;
        const currentIdx = DESK_SORT_OPTIONS.findIndex((o) => o.value === sortOption);
        const initialIdx = currentIdx >= 0 ? currentIdx : 0;
        setActiveIndex(initialIdx);
        requestAnimationFrame(() => {
            optionRefs.current[initialIdx]?.focus();
        });
    }, [menuOpen, sortOption]);

    const selectSort = (next: DeskSortOption) => {
        setMenuOpen(false);
        if (next !== sortOption) {
            onSortChange(next);
            setAnnouncement(`Sorted by ${DESK_SORT_LABELS[next].toLowerCase()}`);
        }
        triggerRef.current?.focus();
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setMenuOpen(true);
        }
    };

    const handleOptionKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
        const total = menuItems.length;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = (idx + 1) % total;
            setActiveIndex(next);
            optionRefs.current[next]?.focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = (idx - 1 + total) % total;
            setActiveIndex(prev);
            optionRefs.current[prev]?.focus();
        } else if (e.key === 'Home') {
            e.preventDefault();
            setActiveIndex(0);
            optionRefs.current[0]?.focus();
        } else if (e.key === 'End') {
            e.preventDefault();
            const last = total - 1;
            setActiveIndex(last);
            optionRefs.current[last]?.focus();
        } else if (e.key === 'Tab') {
            setMenuOpen(false);
        }
    };

    return (
        <div className={styles.wrap}>
            <input
                type="search"
                className={styles.searchInput}
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search player or message..."
                aria-label="Search support chats"
            />

            <div className={styles.filterRow} role="tablist" aria-label="Filter support chats">
                <button
                    type="button"
                    role="tab"
                    aria-selected={filter === 'all'}
                    className={`${styles.filterTab} ${filter === 'all' ? styles.filterTabActive : ''}`}
                    onClick={() => onFilterChange('all')}
                >
                    All <span>{counts.all}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={filter === 'mine'}
                    className={`${styles.filterTab} ${filter === 'mine' ? styles.filterTabActive : ''}`}
                    onClick={() => onFilterChange('mine')}
                >
                    Mine <span>{counts.mine}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={filter === 'unanswered'}
                    className={`${styles.filterTab} ${filter === 'unanswered' ? styles.filterTabActive : ''}`}
                    onClick={() => onFilterChange('unanswered')}
                >
                    Unanswered <span>{counts.unanswered}</span>
                </button>
            </div>

            <div className={styles.bottomRow}>
                <div className={styles.sortWrap} ref={sortWrapRef}>
                    <button
                        ref={triggerRef}
                        type="button"
                        className={`${styles.sortTrigger} ${isNonDefault ? styles.sortTriggerActive : ''}`}
                        aria-haspopup="listbox"
                        aria-expanded={menuOpen}
                        aria-controls={listboxId}
                        onClick={() => setMenuOpen((open) => !open)}
                        onKeyDown={handleTriggerKeyDown}
                    >
                        {isNonDefault && <span className={styles.sortGoldDot} aria-hidden="true" />}
                        <span className={styles.sortTriggerLabel}>
                            Sort: {DESK_SORT_LABELS[sortOption]}
                        </span>
                        <svg
                            className={`${styles.sortChevron} ${menuOpen ? styles.sortChevronOpen : ''}`}
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <polyline points="6 9 12 15 18 9" />
                        </svg>
                    </button>

                    {menuOpen && (
                        <div
                            id={listboxId}
                            role="listbox"
                            aria-label="Sort support chats"
                            className={styles.sortMenu}
                        >
                            {menuItems.map((item, idx) => {
                                if (item.kind === 'reset') {
                                    return (
                                        <React.Fragment key="reset">
                                            <div className={styles.sortDivider} role="presentation" />
                                            <button
                                                ref={(el) => {
                                                    optionRefs.current[idx] = el;
                                                }}
                                                type="button"
                                                role="option"
                                                aria-selected={false}
                                                tabIndex={activeIndex === idx ? 0 : -1}
                                                className={`${styles.sortOption} ${styles.sortResetOption}`}
                                                onClick={() => selectSort(DEFAULT_DESK_SORT)}
                                                onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                                            >
                                                <span>Reset to Longest waiting</span>
                                            </button>
                                        </React.Fragment>
                                    );
                                }
                                const isSelected = item.value === sortOption;
                                return (
                                    <button
                                        key={item.value}
                                        ref={(el) => {
                                            optionRefs.current[idx] = el;
                                        }}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        tabIndex={activeIndex === idx ? 0 : -1}
                                        className={`${styles.sortOption} ${isSelected ? styles.sortOptionSelected : ''}`}
                                        onClick={() => selectSort(item.value)}
                                        onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                                    >
                                        <span>{item.label}</span>
                                        {isSelected && (
                                            <svg
                                                className={styles.sortCheck}
                                                width="14"
                                                height="14"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2.75"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                aria-hidden="true"
                                            >
                                                <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {myStations.length > 1 && (
                    <select
                        className={styles.stationSelect}
                        aria-label="Filter by station"
                        value={stationFilterId === 'all' ? 'all' : String(stationFilterId)}
                        onChange={(e) =>
                            onStationFilterChange(
                                e.target.value === 'all' ? 'all' : Number(e.target.value),
                            )
                        }
                    >
                        <option value="all">All stations</option>
                        {myStations.map((st) => (
                            <option key={st.id} value={String(st.id)}>
                                {st.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            <div className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">
                {announcement}
            </div>
        </div>
    );
}
