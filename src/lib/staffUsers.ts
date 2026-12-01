import { apiClient } from '@/lib/api';
import {
    StaffUserDetail,
    StaffUserNote,
    StaffUserRequestsResponse,
    StaffUsersResponse,
    UserType,
} from '@/types';

export type StaffUserStatusFilter = '' | 'active' | 'inactive' | 'verified' | 'unverified' | 'test';

export interface StaffUserListParams {
    userType?: UserType | '';
    status?: StaffUserStatusFilter;
    search?: string;
    limit?: number;
    offset?: number;
}

export const staffUsersApi = {
    list(params: StaffUserListParams = {}): Promise<StaffUsersResponse> {
        const query = new URLSearchParams();

        if (params.userType) {
            query.set('user_type', params.userType);
        }
        if (params.status) {
            query.set('status', params.status);
        }
        if (params.search?.trim()) {
            query.set('search', params.search.trim());
        }
        if (params.limit) {
            query.set('limit', String(params.limit));
        }
        if (params.offset) {
            query.set('offset', String(params.offset));
        }

        const suffix = query.toString() ? `?${query.toString()}` : '';
        return apiClient.get<StaffUsersResponse>(`/api/auth/users/${suffix}`);
    },

    getDetail(userId: number): Promise<StaffUserDetail> {
        return apiClient.get<StaffUserDetail>(`/api/auth/staff/users/${userId}/`);
    },

    listRequests(
        userId: number,
        params: { limit?: number; offset?: number } = {},
    ): Promise<StaffUserRequestsResponse> {
        const query = new URLSearchParams();
        if (params.limit) query.set('limit', String(params.limit));
        if (params.offset) query.set('offset', String(params.offset));
        const suffix = query.toString() ? `?${query.toString()}` : '';
        return apiClient.get<StaffUserRequestsResponse>(
            `/api/auth/staff/users/${userId}/requests/${suffix}`,
        );
    },

    listNotes(userId: number): Promise<StaffUserNote[]> {
        return apiClient.get<StaffUserNote[]>(`/api/auth/staff/users/${userId}/notes/`);
    },

    addNote(userId: number, body: string): Promise<StaffUserNote> {
        return apiClient.post<StaffUserNote>(`/api/auth/staff/users/${userId}/notes/`, { body });
    },

    deactivate(userId: number, reason: string): Promise<{ id: number; is_active: boolean }> {
        return apiClient.post<{ id: number; is_active: boolean }>(
            `/api/auth/staff/users/${userId}/deactivate/`,
            { reason },
        );
    },

    reactivate(userId: number): Promise<{ id: number; is_active: boolean }> {
        return apiClient.post<{ id: number; is_active: boolean }>(
            `/api/auth/staff/users/${userId}/reactivate/`,
            {},
        );
    },

    setTestUser(
        userId: number,
        isTestUser: boolean,
    ): Promise<{ id: number; is_test_user: boolean }> {
        return apiClient.patch<{ id: number; is_test_user: boolean }>(
            `/api/auth/staff/users/${userId}/test-user/`,
            { is_test_user: isTestUser },
        );
    },
};
