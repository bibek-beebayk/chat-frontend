'use client';

import React from 'react';
import { Room, SupportRoom } from '@/types';
import styles from './StaffChatListHeader.module.css';

export type StaffChatFilter = 'all' | 'mine' | 'unanswered';

export interface StaffChatListHeaderProps {
    search: string;
    onSearchChange: (value: string) => void;
    filter: StaffChatFilter;
    onFilterChange: (filter: StaffChatFilter) => void;
    stationFilterId: number | 'all';
    onStationFilterChange: (stationId: number | 'all') => void;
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

    return [...filtered].sort((a, b) => {
        const aWait = Boolean(a.awaiting_reply);
        const bWait = Boolean(b.awaiting_reply);
        if (aWait !== bWait) return aWait ? -1 : 1;
        if (aWait && bWait) {
            const aTs = Date.parse(a.waiting_since || a.last_activity || a.created_at) || 0;
            const bTs = Date.parse(b.waiting_since || b.last_activity || b.created_at) || 0;
            return aTs - bTs; // longest waiting first
        }
        const aAct = Date.parse(a.last_activity || a.created_at) || 0;
        const bAct = Date.parse(b.last_activity || b.created_at) || 0;
        return bAct - aAct;
    });
}

export function StaffChatListHeader({
    search,
    onSearchChange,
    filter,
    onFilterChange,
    stationFilterId,
    onStationFilterChange,
    myStations,
    counts,
}: StaffChatListHeaderProps) {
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
                <span className={styles.caption}>Longest waiting first</span>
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
        </div>
    );
}
