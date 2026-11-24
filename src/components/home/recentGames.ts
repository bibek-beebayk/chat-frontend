import { PlinkoRound, SlotRound } from '@/types';

const MODE_LABEL: Record<string, string> = {
    classic: 'Plinko',
    free_drop: 'Plinko: Free Drop',
};

export interface RecentGameEntry {
    key: string;
    slug: string;
    label: string;
    href: string;
    createdAt: string;
}

export function buildRecentGameEntries(
    plinkoRounds: PlinkoRound[] | null,
    slotsRounds: SlotRound[] | null
): RecentGameEntry[] {
    const entries: RecentGameEntry[] = [];

    if (plinkoRounds) {
        const byMode = new Map<string, PlinkoRound>();
        for (const round of plinkoRounds) {
            const existing = byMode.get(round.mode);
            if (!existing || new Date(round.created_at) > new Date(existing.created_at)) {
                byMode.set(round.mode, round);
            }
        }
        for (const round of byMode.values()) {
            entries.push({
                key: `plinko-${round.mode}`,
                slug: 'plinko',
                label: MODE_LABEL[round.mode] || round.mode,
                href: '/games/plinko',
                createdAt: round.created_at,
            });
        }
    }

    if (slotsRounds && slotsRounds.length > 0) {
        const latest = slotsRounds.reduce((a, b) =>
            new Date(b.created_at) > new Date(a.created_at) ? b : a
        );
        entries.push({
            key: 'slots',
            slug: 'slots',
            label: 'Rollin 3x3',
            href: '/games/slots',
            createdAt: latest.created_at,
        });
    }

    return entries.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export function formatRelativeTime(value: string): string {
    const seconds = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(value).toLocaleDateString('en', { month: 'short', day: 'numeric' });
}
