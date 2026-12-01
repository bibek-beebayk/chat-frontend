import { apiClient } from '@/lib/api';
import { Game, PaidGame, PlayerGameStats, RecentWin } from '@/types';

export const gamesApi = {
    list(): Promise<Game[]> {
        return apiClient.get<Game[]>('/api/games/');
    },

    listPaid(): Promise<PaidGame[]> {
        return apiClient.get<PaidGame[]>('/api/games/paid/');
    },

    getStats(range: 'all' | 'week' | 'month' = 'all'): Promise<PlayerGameStats> {
        return apiClient.get<PlayerGameStats>(`/api/games/stats/?range=${range}`);
    },

    getRecentWins(slug: string): Promise<RecentWin[]> {
        return apiClient.get<RecentWin[]>(`/api/games/${slug}/recent-wins/`);
    },
};
