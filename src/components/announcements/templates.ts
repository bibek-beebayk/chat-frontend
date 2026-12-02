export interface AnnouncementTemplate {
    id: string;
    label: string;
    title: string;
    summary: string;
    content: string;
    category: string;
    audience: string;
    priority: string;
}

export const ANNOUNCEMENT_TEMPLATES: AnnouncementTemplate[] = [
    {
        id: 'maintenance',
        label: 'Maintenance notice',
        title: 'Scheduled maintenance window',
        summary: 'Brief planned downtime for infrastructure upgrades. All balances and progress remain safe.',
        content:
            '<h3>What is happening</h3><p>We are performing scheduled maintenance to keep Rollin fast and reliable.</p><h3>When</h3><ul><li><strong>Start:</strong> [Date &amp; time]</li><li><strong>Estimated duration:</strong> 30 minutes</li></ul><p>Thank you for your patience while we complete this upgrade.</p>',
        category: 'maintenance',
        audience: 'all',
        priority: 'important',
    },
    {
        id: 'bonus',
        label: 'Bonus drop',
        title: 'Weekend bonus drop is live',
        summary: 'Log in and check your Rewards page before the window closes to claim your bonus.',
        content:
            '<h3>Claim your reward</h3><p>A limited-time bonus drop is now open for eligible community members.</p><ul><li>Open the <strong>Rewards</strong> tab before [End date].</li><li>Complete your daily check-in to unlock the full payout.</li></ul><p>Questions? Reach out in Support chat anytime.</p>',
        category: 'reward',
        audience: 'players',
        priority: 'important',
    },
    {
        id: 'event',
        label: 'Event',
        title: 'Community tournament kicks off this Friday',
        summary: 'Register on the Events page to compete for the prize pool and leaderboard badges.',
        content:
            '<h3>Event details</h3><p>Join our upcoming community event and climb the leaderboard for exclusive prizes.</p><ul><li><strong>Starts:</strong> [Start date]</li><li><strong>Ends:</strong> [End date]</li><li><strong>How to join:</strong> Head to the Events page and tap Register.</li></ul>',
        category: 'event',
        audience: 'all',
        priority: 'normal',
    },
    {
        id: 'policy',
        label: 'Policy change',
        title: 'Update to community guidelines and redemption rules',
        summary: 'Please review these updated terms taking effect next week.',
        content:
            '<h3>Summary of changes</h3><p>We have updated our community guidelines to keep redemptions fair and transparent for everyone.</p><ul><li>Updated verification requirements for reward payouts.</li><li>Clarified fair-play expectations in community channels.</li></ul><p>These updates take effect on [Effective date].</p>',
        category: 'security',
        audience: 'all',
        priority: 'urgent',
    },
];

export const CATEGORY_OPTIONS = [
    { value: 'general', label: 'General' },
    { value: 'event', label: 'Event' },
    { value: 'reward', label: 'Reward' },
    { value: 'maintenance', label: 'Maintenance' },
    { value: 'security', label: 'Security' },
    { value: 'vip', label: 'VIP' },
] as const;

export const AUDIENCE_OPTIONS = [
    { value: 'all', label: 'All Members' },
    { value: 'players', label: 'Players' },
    { value: 'agents', label: 'Agents' },
    { value: 'staff', label: 'Staff' },
] as const;

export const PRIORITY_OPTIONS = [
    { value: 'normal', label: 'Normal' },
    { value: 'important', label: 'Important' },
    { value: 'urgent', label: 'Urgent' },
] as const;

export function stripHtml(value?: string | null): string {
    if (!value) return '';
    return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatShortDate(value?: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(d);
}

export function formatShortDateTime(value?: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(d);
}

export function toLocalDateTimeInputValue(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localDateTimeToIso(localValue: string): string | null {
    if (!localValue) return null;
    const d = new Date(localValue);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
}

export function getCategoryLabel(category: string, fallback?: string): string {
    if (fallback) return fallback;
    const match = CATEGORY_OPTIONS.find((c) => c.value === category);
    return match ? match.label : category || 'General';
}

export function getAudienceLabel(audience: string, fallback?: string): string {
    if (fallback) return fallback;
    const match = AUDIENCE_OPTIONS.find((a) => a.value === audience);
    return match ? match.label : audience || 'All Members';
}

export function getPriorityLabel(priority: string, fallback?: string): string {
    if (fallback) return fallback;
    const match = PRIORITY_OPTIONS.find((p) => p.value === priority);
    return match ? match.label : priority || 'Normal';
}
