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
