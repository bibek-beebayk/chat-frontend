import { RedemptionSource } from '@/types';

export function formatCount(value: number): string {
    if (value >= 1000) {
        return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
    }
    return new Intl.NumberFormat('en').format(value);
}

export function formatCurrency(value: number | string): string {
    const numeric = typeof value === 'string' ? Number(value) : value;
    return new Intl.NumberFormat('en', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number.isFinite(numeric) ? numeric : 0);
}

export function formatRelativeAge(isoDate: string | null | undefined, nowMs: number = Date.now()): string {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Math.max(0, nowMs - date.getTime());
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatWaitDuration(isoDate: string | null | undefined, nowMs: number = Date.now()): string {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Math.max(0, nowMs - date.getTime());
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return '<1m';
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 48) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
}

export function isOlderThanHours(isoDate: string | null | undefined, hours: number, nowMs: number = Date.now()): boolean {
    if (!isoDate) return false;
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return false;
    return nowMs - date.getTime() >= hours * 3_600_000;
}

export function formatUpdatedAgo(lastUpdated: number | null, nowTick: number): string {
    if (lastUpdated === null) return 'Not yet synced';
    const diffMs = Math.max(0, nowTick - lastUpdated);
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return 'Updated just now';
    if (mins < 60) return `Updated ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `Updated ${hours}h ago`;
}

export function getSourceLabel(source: RedemptionSource, fallback?: string): string {
    if (fallback) return fallback;
    switch (source) {
        case 'login_streak':
            return 'Login Streak';
        case 'scratch_bonus':
            return 'Scratch Bonus';
        case 'win_bonus':
            return 'Win Bonus';
        default:
            return source.replace(/_/g, ' ');
    }
}

export function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'RC';
}
