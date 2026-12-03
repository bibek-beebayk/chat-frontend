import { Room, SupportRoom } from '@/types';

export type DeskSortOption =
    | 'longest_waiting'
    | 'newest_activity'
    | 'unread_first'
    | 'mine_first'
    | 'unclaimed_first'
    | 'by_station';

export const DEFAULT_DESK_SORT: DeskSortOption = 'longest_waiting';

export const DESK_SORT_OPTIONS: ReadonlyArray<{ value: DeskSortOption; label: string }> = [
    { value: 'longest_waiting', label: 'Longest waiting' },
    { value: 'newest_activity', label: 'Newest activity' },
    { value: 'unread_first', label: 'Unread first' },
    { value: 'mine_first', label: 'Mine first' },
    { value: 'unclaimed_first', label: 'Unclaimed first' },
    { value: 'by_station', label: 'By station' },
];

export const DESK_SORT_LABELS: Record<DeskSortOption, string> = {
    longest_waiting: 'Longest waiting',
    newest_activity: 'Newest activity',
    unread_first: 'Unread first',
    mine_first: 'Mine first',
    unclaimed_first: 'Unclaimed first',
    by_station: 'By station',
};

const VALID_OPTIONS = new Set<string>(DESK_SORT_OPTIONS.map((o) => o.value));

export function isDeskSortOption(value: unknown): value is DeskSortOption {
    return typeof value === 'string' && VALID_OPTIONS.has(value);
}

function storageKeyForUser(userId: number | string): string {
    return `rollin.desk.sort.${userId}`;
}

export function readDeskSortPreference(userId: number | string | null | undefined): DeskSortOption {
    if (userId == null || typeof window === 'undefined') return DEFAULT_DESK_SORT;
    try {
        const raw = window.localStorage.getItem(storageKeyForUser(userId));
        return isDeskSortOption(raw) ? raw : DEFAULT_DESK_SORT;
    } catch {
        return DEFAULT_DESK_SORT;
    }
}

export function writeDeskSortPreference(
    userId: number | string | null | undefined,
    option: DeskSortOption,
): void {
    if (userId == null || typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(storageKeyForUser(userId), option);
    } catch {
        // Ignore storage quota or private-mode errors
    }
}

export interface DeskSortContext {
    currentUserId: number;
    /** Station IDs ordered as they appear in the station bar. */
    stationOrder?: number[];
}

function parseTs(value: string | null | undefined): number {
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
}

function waitingTs(room: Room): number {
    return parseTs(room.waiting_since || room.last_activity || room.created_at);
}

function activityTs(room: Room): number {
    return parseTs(room.last_activity || room.created_at);
}

function isClosedRoom(room: Room): boolean {
    return room.status !== 'OPEN';
}

/**
 * Shared tiebreaker: longest waiting first (awaiting_reply rooms by oldest
 * waiting_since first, then non-awaiting by newest activity), then room id
 * descending for a stable deterministic order.
 */
function compareLongestWaitingTiebreaker(a: Room, b: Room): number {
    const aWait = Boolean(a.awaiting_reply);
    const bWait = Boolean(b.awaiting_reply);
    if (aWait !== bWait) return aWait ? -1 : 1;
    if (aWait && bWait) {
        const diff = waitingTs(a) - waitingTs(b);
        if (diff !== 0) return diff;
    } else {
        const diff = activityTs(b) - activityTs(a);
        if (diff !== 0) return diff;
    }
    return b.id - a.id;
}

function handlerRank(room: Room, currentUserId: number): number {
    if (!room.current_handler) return 1;
    return room.current_handler.id === currentUserId ? 0 : 2;
}

export function sortRooms(
    rooms: Room[],
    option: DeskSortOption,
    ctx: DeskSortContext,
): Room[] {
    if (rooms.length <= 1) return [...rooms];

    const stationRankMap = new Map<number, number>();
    if (ctx.stationOrder) {
        ctx.stationOrder.forEach((id, index) => {
            if (!stationRankMap.has(id)) {
                stationRankMap.set(id, index);
            }
        });
    }

    return [...rooms].sort((a, b) => {
        const aClosed = isClosedRoom(a);
        const bClosed = isClosedRoom(b);
        if (aClosed !== bClosed) return aClosed ? 1 : -1;
        if (aClosed && bClosed) {
            const actDiff = activityTs(b) - activityTs(a);
            return actDiff !== 0 ? actDiff : b.id - a.id;
        }

        switch (option) {
            case 'longest_waiting':
                return compareLongestWaitingTiebreaker(a, b);

            case 'newest_activity': {
                const diff = activityTs(b) - activityTs(a);
                return diff !== 0 ? diff : compareLongestWaitingTiebreaker(a, b);
            }

            case 'unread_first': {
                const aUnread = (a.unread_count || 0) > 0 ? 0 : 1;
                const bUnread = (b.unread_count || 0) > 0 ? 0 : 1;
                if (aUnread !== bUnread) return aUnread - bUnread;
                return compareLongestWaitingTiebreaker(a, b);
            }

            case 'mine_first': {
                const diff = handlerRank(a, ctx.currentUserId) - handlerRank(b, ctx.currentUserId);
                return diff !== 0 ? diff : compareLongestWaitingTiebreaker(a, b);
            }

            case 'unclaimed_first': {
                const aUnclaimed = a.current_handler ? 1 : 0;
                const bUnclaimed = b.current_handler ? 1 : 0;
                if (aUnclaimed !== bUnclaimed) return aUnclaimed - bUnclaimed;
                return compareLongestWaitingTiebreaker(a, b);
            }

            case 'by_station': {
                const aRank = typeof a.queue === 'number' && stationRankMap.has(a.queue)
                    ? stationRankMap.get(a.queue)!
                    : Number.MAX_SAFE_INTEGER;
                const bRank = typeof b.queue === 'number' && stationRankMap.has(b.queue)
                    ? stationRankMap.get(b.queue)!
                    : Number.MAX_SAFE_INTEGER;
                if (aRank !== bRank) return aRank - bRank;
                const aName = (a.queue_name || '').toLowerCase();
                const bName = (b.queue_name || '').toLowerCase();
                if (aName !== bName) return aName.localeCompare(bName);
                return compareLongestWaitingTiebreaker(a, b);
            }

            default:
                return compareLongestWaitingTiebreaker(a, b);
        }
    });
}

export interface StationRoomGroup {
    key: string;
    name: string;
    rooms: Room[];
}

/**
 * Partitions an already-sorted room list into station groups for `by_station`
 * rendering, preserving the exact relative order of rooms within each group.
 */
export function groupRoomsByStation(
    sortedRooms: Room[],
    stations: SupportRoom[],
): StationRoomGroup[] {
    const stationNameById = new Map<number, string>();
    stations.forEach((s) => stationNameById.set(s.id, s.name));

    const groups: StationRoomGroup[] = [];
    const groupMap = new Map<string, StationRoomGroup>();

    for (const room of sortedRooms) {
        const closed = isClosedRoom(room);
        const key = closed
            ? 'closed'
            : typeof room.queue === 'number'
                ? `station-${room.queue}`
                : 'unassigned';
        const name = closed
            ? 'Closed'
            : (typeof room.queue === 'number' ? stationNameById.get(room.queue) : undefined)
              || room.queue_name
              || 'Unassigned';

        let group = groupMap.get(key);
        if (!group) {
            group = { key, name, rooms: [] };
            groupMap.set(key, group);
            groups.push(group);
        }
        group.rooms.push(room);
    }

    return groups;
}
