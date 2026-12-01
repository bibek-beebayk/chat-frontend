import { apiClient } from '@/lib/api';
import { StaffAuditActionGroup, StaffAuditLogResponse } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface StaffAuditListParams {
    actionGroup?: StaffAuditActionGroup;
    actor?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
}

function buildAuditQuery(params: StaffAuditListParams): string {
    const query = new URLSearchParams();
    if (params.actionGroup && params.actionGroup !== 'all') {
        query.set('action_group', params.actionGroup);
    }
    if (params.actor?.trim()) query.set('actor', params.actor.trim());
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.dateFrom) query.set('date_from', params.dateFrom);
    if (params.dateTo) query.set('date_to', params.dateTo);
    if (typeof params.limit === 'number') query.set('limit', String(params.limit));
    if (typeof params.offset === 'number' && params.offset > 0) {
        query.set('offset', String(params.offset));
    }
    const qs = query.toString();
    return qs ? `?${qs}` : '';
}

export const staffAuditApi = {
    list(params: StaffAuditListParams = {}): Promise<StaffAuditLogResponse> {
        return apiClient.get<StaffAuditLogResponse>(
            `/api/staff/activity-log/${buildAuditQuery(params)}`,
        );
    },

    async downloadCsv(params: StaffAuditListParams = {}): Promise<void> {
        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        const url = `${API_URL}/api/staff/activity-log/export/${buildAuditQuery(params)}`;
        const headers: Record<string, string> = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const res = await fetch(url, { headers });
        if (!res.ok) {
            throw new Error(`Export failed (${res.status}).`);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = 'staff-activity-log.csv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    },
};
