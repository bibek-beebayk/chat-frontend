// Shared chat timestamp helpers (message times, day dividers, tooltips).

function toDate(value: string | number | Date): Date {
    return value instanceof Date ? value : new Date(value);
}

export function isSameCalendarDay(a: string | number | Date, b: string | number | Date): boolean {
    const da = toDate(a);
    const db = toDate(b);
    return (
        da.getFullYear() === db.getFullYear() &&
        da.getMonth() === db.getMonth() &&
        da.getDate() === db.getDate()
    );
}

export function formatMessageTime(value: string | number | Date): string {
    return toDate(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** "Today", "Yesterday", "Mon, Nov 30", or "Mon, Nov 30, 2025" for other years. */
export function formatDayLabel(value: string | number | Date, now: Date = new Date()): string {
    const date = toDate(value);
    if (isSameCalendarDay(date, now)) return 'Today';
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (isSameCalendarDay(date, yesterday)) return 'Yesterday';
    const sameYear = date.getFullYear() === now.getFullYear();
    return date.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        ...(sameYear ? {} : { year: 'numeric' }),
    });
}

/** Full date and time for tooltips, e.g. "Mon, Nov 30, 2026, 2:14 PM". */
export function formatFullTimestamp(value: string | number | Date): string {
    return toDate(value).toLocaleString([], {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/** Compact relative timestamp for chat list rows: "now", "2m", "1h", "Mon", or "Dec 2". */
export function formatRelativeTime(value: string | number | Date, now: Date = new Date()): string {
    const date = toDate(value);
    const diffMs = now.getTime() - date.getTime();
    if (diffMs < 60_000) return 'now';
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24 && isSameCalendarDay(date, now)) return `${diffHr}h`;
    const diffDays = Math.floor(diffMs / 86_400_000);
    if (diffDays < 7) {
        return date.toLocaleDateString([], { weekday: 'short' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** Adds "You: " prefix for own previews without duplicating an existing "You:" prefix. */
export function formatPreviewWithSender(preview: string | null | undefined, isOwn: boolean): string {
    if (!preview) return '';
    const trimmed = preview.trim();
    if (!trimmed) return '';
    if (!isOwn) return trimmed;
    if (/^you:\s*/i.test(trimmed)) return trimmed;
    return `You: ${trimmed}`;
}
