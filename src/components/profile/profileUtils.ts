export type StatsRange = 'all' | 'week' | 'month';
export type GameSlug = 'plinko' | 'slots' | 'rocket' | 'hilo';

export const RANK_TEXT_COLORS: Record<string, string> = {
    bronze: '#cd7f32',
    silver: '#c7ccd1',
    gold: '#f5c542',
    platinum: '#8fc9e0',
    diamond: '#3fa8e0',
    rollin_elite: '#f472b6',
    rollin_legend: '#f7d774',
};

export const GAME_ROWS: { slug: GameSlug; name: string; icon: string }[] = [
    { slug: 'plinko', name: 'Plinko', icon: '🎯' },
    { slug: 'slots', name: 'Rollin 3×3', icon: '🎰' },
    { slug: 'rocket', name: 'Rocket', icon: '🚀' },
    { slug: 'hilo', name: 'Hi-Lo', icon: '🃏' },
];

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB (no explicit serializer limit)
export const USERNAME_MAX_LENGTH = 150;
export const USERNAME_RULES_HINT = '3–150 characters. Letters, digits, and @/./+/-/_ only.';

export function capitalizeRankSlug(slug: string): string {
    return slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function computeWinRate(totalWins: number, roundsPlayed: number): number | null {
    if (!roundsPlayed || roundsPlayed <= 0) return null;
    return Math.round((totalWins / roundsPlayed) * 100);
}

export function formatWinRate(totalWins: number, roundsPlayed: number): string {
    const pct = computeWinRate(totalWins, roundsPlayed);
    return pct === null ? '—' : `${pct}%`;
}

export function formatMultiplier(value: string | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (!Number.isFinite(num)) return '—';
    return `${num.toFixed(2)}x`;
}

export function formatEarnedDate(isoDate: string | null): string {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(date);
}
