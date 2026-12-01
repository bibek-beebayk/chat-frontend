import { apiClient } from '@/lib/api';
import { SupportRoom, SupportSummary } from '@/types';

export interface JoinAllResponse {
    joined: SupportRoom[];
    skipped: Array<{ id: number; reason: string }>;
}

export interface LeaveAllResponse {
    left: number[];
}

export interface HeartbeatResponse {
    ok: boolean;
    stations: number[];
}

export const supportDeskApi = {
    listStations(): Promise<SupportRoom[]> {
        return apiClient.get<SupportRoom[]>('/api/support-rooms/');
    },

    enter(stationId: number): Promise<{ status: string; room: SupportRoom }> {
        return apiClient.post<{ status: string; room: SupportRoom }>(
            `/api/support-rooms/${stationId}/enter/`,
            {},
        );
    },

    leave(stationId: number): Promise<{ status: string }> {
        return apiClient.post<{ status: string }>(
            `/api/support-rooms/${stationId}/leave/`,
            {},
        );
    },

    joinAll(roomTypes?: string[]): Promise<JoinAllResponse> {
        const body = roomTypes && roomTypes.length > 0 ? { room_types: roomTypes } : {};
        return apiClient.post<JoinAllResponse>('/api/support-rooms/join-all/', body);
    },

    leaveAll(): Promise<LeaveAllResponse> {
        return apiClient.post<LeaveAllResponse>('/api/support-rooms/leave-all/', {});
    },

    heartbeat(): Promise<HeartbeatResponse> {
        return apiClient.post<HeartbeatResponse>('/api/support-rooms/heartbeat/', {});
    },

    takeOver(stationId: number): Promise<SupportRoom> {
        return apiClient.post<SupportRoom>(
            `/api/support-rooms/${stationId}/take-over/`,
            {},
        );
    },

    summary(): Promise<SupportSummary> {
        return apiClient.get<SupportSummary>('/api/support-rooms/summary/');
    },
};
