import { apiClient } from '@/lib/api';
import {
    LeaderboardBoard,
    LeaderboardGameSlug,
    LeaderboardPeriod,
    LeaderboardResponse,
} from '@/types';

export interface LeaderboardQueryParams {
    board: LeaderboardBoard;
    period: LeaderboardPeriod;
    game?: LeaderboardGameSlug | null;
}

export const leaderboardsApi = {
    get({ board, period, game }: LeaderboardQueryParams): Promise<LeaderboardResponse> {
        const params = new URLSearchParams();
        params.set('board', board);
        params.set('period', period);
        if (board === 'wins' && game) {
            params.set('game', game);
        }
        return apiClient.get<LeaderboardResponse>(`/api/leaderboards/?${params.toString()}`);
    },
};
