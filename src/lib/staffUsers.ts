import { apiClient } from '@/lib/api';
import {
    StaffUserDetail,
    StaffUserNote,
    StaffUserRequestsResponse,
    StaffUsersResponse,
    UserType,
} from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type StaffUserStatusFilter = '' | 'active' | 'inactive' | 'verified' | 'unverified' | 'test';
export type StaffUserOrdering =
    | 'newest_joined'
    | 'oldest_joined'
    | 'last_login_desc'
    | 'never_logged_in_first'
    | 'name_asc'
    | 'email_asc'
    | 'needs_attention_first';
export type StaffUserActiveFilter = 'any' | 'active' | 'inactive';
export type StaffUserVerifiedFilter = 'any' | 'verified' | 'unverified';
export type StaffUserLoginFilter = 'any' | 'never' | 'logged_in';
export type StaffUserJoinedFilter = 'any' | '7d' | '30d';

export interface StaffUserListParams {
    userType?: UserType | '';
    status?: StaffUserStatusFilter;
    active?: StaffUserActiveFilter;
    verified?: StaffUserVerifiedFilter;
    login?: StaffUserLoginFilter;
    joined?: StaffUserJoinedFilter;
    ordering?: StaffUserOrdering;
    search?: string;
    limit?: number;
    offset?: number;
    signal?: AbortSignal;
}

function buildStaffUsersQuery(params: StaffUserListParams = {}, includePagination = true): string {
    const query = new URLSearchParams();

    if (params.userType) {
        query.set('user_type', params.userType);
    }
    if (params.status) {
        query.set('status', params.status);
    }
    if (params.active && params.active !== 'any') {
        query.set('active', params.active);
    }
    if (params.verified && params.verified !== 'any') {
        query.set('verified', params.verified);
    }
    if (params.login && params.login !== 'any') {
        query.set('login', params.login);
    }
    if (params.joined && params.joined !== 'any') {
        query.set('joined', params.joined);
    }
    if (params.ordering && params.ordering !== 'newest_joined') {
        query.set('ordering', params.ordering);
    }
    if (params.search?.trim()) {
        query.set('search', params.search.trim());
    }
    if (includePagination) {
        if (params.limit) {
            query.set('limit', String(params.limit));
        }
        if (params.offset) {
            query.set('offset', String(params.offset));
        }
    }

    const qs = query.toString();
    return qs ? `?${qs}` : '';
}

export const staffUsersApi = {
    list(params: StaffUserListParams = {}): Promise<StaffUsersResponse> {
        const suffix = buildStaffUsersQuery(params, true);
        return apiClient.get<StaffUsersResponse>(`/api/auth/users/${suffix}`, {
            signal: params.signal,
        });
    },

    async exportCsv(params: StaffUserListParams = {}): Promise<Blob> {
        const suffix = buildStaffUsersQuery(params, false);
        const token = typeof window !== 'undefined' ? window.localStorage.getItem('accessToken') : null;
        const headers: HeadersInit = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const res = await fetch(`${API_URL}/api/auth/users/export/${suffix}`, {
            method: 'GET',
            headers,
        });
        if (!res.ok) {
            throw new Error(`Export failed (${res.status})`);
        }
        return res.blob();
    },

    setActiveStatus(
        userId: number,
        isActive: boolean,
        reason?: string,
    ): Promise<{ id: number; is_active: boolean }> {
        return apiClient.post<{ id: number; is_active: boolean }>(
            `/api/auth/staff/users/${userId}/status/`,
            { is_active: isActive, ...(reason ? { reason } : {}) },
        );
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
