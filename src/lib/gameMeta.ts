export const GAME_ROUTES: Record<string, string> = {
    plinko: '/games/plinko',
    slots: '/games/slots',
    rocket: '/games/rocket',
    hilo: '/games/hilo',
};

export const GAME_ICONS: Record<string, string> = {
    plinko: '🔴',
    slots: '🎰',
    rocket: '🚀',
    hilo: '🃏',
};

export const GAME_TAGS: Record<string, 'Popular' | 'New'> = {
    plinko: 'Popular',
    slots: 'Popular',
    rocket: 'New',
    hilo: 'New',
};

// Real, sourced figures (not invented for display) - see the code comments
// they're pulled from: plinko/constants.py (rows=8 is the only offered
// config; RTP band + per-risk max multiplier documented there), slots
// services/constants (10M-spin simulation result), rocket/constants.py
// (HOUSE_EDGE and MAX_CRASH_MULTIPLIER), hilo/constants.py (HOUSE_EDGE and
// MAX_MULTIPLIER). Plinko's volatility is player-
// selectable in-game rather than one fixed value, so it's labeled as such
// instead of picking one risk tier to represent all of them.
export const GAME_STATS: Record<string, { rtp: string; maxWin: string; volatility: string }> = {
    plinko: { rtp: 'Up to 98.5%', maxWin: '27x', volatility: 'Adjustable' },
    slots: { rtp: '95.71%', maxWin: '81x', volatility: 'Medium' },
    rocket: { rtp: '~96%', maxWin: '1000x', volatility: 'High' },
    hilo: { rtp: '~97%', maxWin: '100x', volatility: 'Medium' },
};

export const PLINKO_MODE_LABEL: Record<string, string> = {
    classic: 'Plinko',
    free_drop: 'Plinko: Free Drop',
};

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
