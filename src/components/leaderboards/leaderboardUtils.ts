import {
    LeaderboardBoard,
    LeaderboardEntry,
    LeaderboardGameSlug,
    LeaderboardPeriod,
    User,
} from '@/types';

export const TIER_COLORS: Record<string, string> = {
    bronze: '#cd7f32',
    silver: '#c0c7d1',
    gold: '#f5c542',
    platinum: '#7dd3fc',
    diamond: '#a78bfa',
    rollin_elite: '#f472b6',
    rollin_legend: '#fb923c',
};

export const GAME_DISPLAY_NAMES: Record<LeaderboardGameSlug, string> = {
    plinko: 'Plinko',
    slots: 'Rollin 3x3',
    hilo: 'Rollin Hi-Lo',
    rocket: 'Rollin Rocket',
};

export function getTierColor(slug: string): string {
    return TIER_COLORS[slug] ?? '#a78bfa';
}

export function getWinMultiplierColor(score: number | string): string {
    const val = Number(score);
    if (!Number.isFinite(val) || val < 5) return '#6ee7a0';
    if (val < 20) return '#f5c542';
    return '#ff6b8a';
}

export function formatBoardScore(board: LeaderboardBoard, score: number | string): string {
    if (board === 'wins') {
        const num = Number(score);
        return Number.isFinite(num) ? `${num.toFixed(2)}x` : `${score}x`;
    }
    const num = Math.round(Number(score));
    if (board === 'xp') {
        return `${num.toLocaleString()} XP`;
    }
    return `${num.toLocaleString()} ${num === 1 ? 'round' : 'rounds'}`;
}

export function formatGapText(board: LeaderboardBoard, gap: number | string): string {
    if (board === 'wins') {
        const num = Number(gap);
        return Number.isFinite(num) ? `${num.toFixed(2)}x` : `${gap}x`;
    }
    const num = Math.round(Number(gap));
    if (board === 'xp') {
        return `${num.toLocaleString()} XP`;
    }
    return `${num.toLocaleString()} ${num === 1 ? 'round' : 'rounds'}`;
}

export function formatRelativeTime(isoDate: string | null): string {
    if (!isoDate) return '';
    const ts = new Date(isoDate).getTime();
    if (!Number.isFinite(ts)) return '';
    const diffMs = Math.max(0, Date.now() - ts);
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(ts));
}

export function formatResetCountdown(
    period: LeaderboardPeriod,
    resetsAt: string | null,
    now: Date
): string | null {
    if (period === 'all' || !resetsAt) return null;
    const msRemaining = new Date(resetsAt).getTime() - now.getTime();
    const label = period === 'week' ? 'This week' : 'This month';
    if (msRemaining <= 0) return `${label} resetting soon`;

    const totalMinutes = Math.floor(msRemaining / 60_000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    if (days >= 1) return `${label} resets in ${days}d ${hours}h`;
    if (hours >= 1) return `${label} resets in ${hours}h ${minutes}m`;
    return `${label} resets in ${minutes}m`;
}

export function toAvatarUser(entry: LeaderboardEntry): User {
    return {
        id: entry.user_id,
        username: entry.username,
        user_type: 'player',
        avatar: entry.avatar,
        profile_thumbnail: entry.avatar,
        profile_picture: entry.avatar,
    };
}
