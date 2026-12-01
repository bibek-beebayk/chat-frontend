import { apiClient } from '@/lib/api';
import { pointsApi } from '@/lib/points';
import { rewardsApi } from '@/lib/rewards';
import {
    StaffRequestItem,
    StaffRequestSource,
    StaffRequestStatus,
    StaffRequestStatusFilter,
    StaffRequestsResponse,
} from '@/types';

export interface StaffRequestsListParams {
    status?: StaffRequestStatusFilter;
    source?: StaffRequestSource | '';
    search?: string;
    ordering?: 'oldest' | 'newest';
    limit?: number;
    offset?: number;
}

export const staffRequestsApi = {
    list(params: StaffRequestsListParams = {}): Promise<StaffRequestsResponse> {
        const query = new URLSearchParams();
        if (params.status) query.set('status', params.status);
        if (params.source) query.set('source', params.source);
        if (params.search && params.search.trim()) query.set('search', params.search.trim());
        if (params.ordering) query.set('ordering', params.ordering);
        if (typeof params.limit === 'number') query.set('limit', String(params.limit));
        if (typeof params.offset === 'number' && params.offset > 0) {
            query.set('offset', String(params.offset));
        }
        const suffix = query.toString() ? `?${query.toString()}` : '';
        return apiClient.get<StaffRequestsResponse>(`/api/rewards/requests/${suffix}`);
    },

    act(
        item: Pick<StaffRequestItem, 'id' | 'kind'>,
        status: Exclude<StaffRequestStatus, 'pending'>,
        staffNote = '',
    ): Promise<unknown> {
        const payload = { status, staff_note: staffNote };
        if (item.kind === 'points') {
            return pointsApi.updateRedemption(item.id, payload);
        }
        return rewardsApi.updateRedemption(item.id, payload);
    },
};
