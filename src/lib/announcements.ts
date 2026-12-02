import { apiClient } from '@/lib/api';
import { Announcement, AnnouncementStatus } from '@/types';

export interface AnnouncementInput {
    title: string;
    summary?: string;
    content?: string;
    category: string;
    audience: string;
    priority: string;
    is_pinned: boolean;
    is_published: boolean;
    published_at?: string | null;
    expires_at?: string | null;
    notify_on_publish?: boolean;
    cover_image?: File | null;
}

export interface AnnouncementManageParams {
    status?: string;
    q?: string;
    category?: string;
    audience?: string;
    priority?: string;
}

export function computeAnnouncementStatus(item: Pick<Announcement, 'is_published' | 'published_at' | 'expires_at' | 'status'>): AnnouncementStatus {
    if (
        item.status === 'live' ||
        item.status === 'scheduled' ||
        item.status === 'draft' ||
        item.status === 'expired'
    ) {
        return item.status;
    }
    const now = Date.now();
    if (!item.is_published) return 'draft';
    if (item.published_at) {
        const pubMs = Date.parse(item.published_at);
        if (Number.isFinite(pubMs) && pubMs > now) return 'scheduled';
    }
    if (item.expires_at) {
        const expMs = Date.parse(item.expires_at);
        if (Number.isFinite(expMs) && expMs <= now) return 'expired';
    }
    return 'live';
}

function normalizeAnnouncement(item: Announcement): Announcement {
    return {
        ...item,
        status: computeAnnouncementStatus(item),
        read_count: typeof item.read_count === 'number' ? item.read_count : null,
        audience_size: typeof item.audience_size === 'number' ? item.audience_size : null,
        notify_on_publish: Boolean(item.notify_on_publish),
    };
}

function unwrapList(data: Announcement[] | { results: Announcement[] }): Announcement[] {
    const raw = Array.isArray(data) ? data : data.results || [];
    return raw.map(normalizeAnnouncement);
}

function buildAnnouncementFormData(input: AnnouncementInput): FormData {
    const formData = new FormData();
    formData.append('title', input.title);
    formData.append('summary', input.summary || '');
    formData.append('content', input.content || '');
    formData.append('category', input.category);
    formData.append('audience', input.audience);
    formData.append('priority', input.priority);
    formData.append('is_pinned', String(input.is_pinned));
    formData.append('is_published', String(input.is_published));
    if (input.published_at !== undefined) {
        formData.append('published_at', input.published_at || '');
    }
    if (input.expires_at !== undefined) {
        formData.append('expires_at', input.expires_at || '');
    }
    if (input.notify_on_publish !== undefined) {
        formData.append('notify_on_publish', String(input.notify_on_publish));
    }
    if (input.cover_image) {
        formData.append('cover_image', input.cover_image);
    }
    return formData;
}

export const announcementApi = {
    async list(): Promise<Announcement[]> {
        const data = await apiClient.get<Announcement[] | { results: Announcement[] }>('/api/announcements/');
        return unwrapList(data);
    },

    async listManage(params?: AnnouncementManageParams): Promise<Announcement[]> {
        const search = new URLSearchParams();
        if (params?.status && params.status !== 'all') search.set('status', params.status);
        if (params?.q?.trim()) search.set('q', params.q.trim());
        if (params?.category && params.category !== 'all') search.set('category', params.category);
        if (params?.audience && params.audience !== 'all') search.set('audience', params.audience);
        if (params?.priority && params.priority !== 'all') search.set('priority', params.priority);
        const query = search.toString();
        const url = query ? `/api/announcements/manage/?${query}` : '/api/announcements/manage/';
        const data = await apiClient.get<Announcement[] | { results: Announcement[] }>(url);
        return unwrapList(data);
    },

    async listPinned(): Promise<Announcement[]> {
        const data = await apiClient.get<Announcement[] | { results: Announcement[] }>('/api/announcements/pinned/');
        return unwrapList(data);
    },

    async getById(id: number): Promise<Announcement> {
        const data = await apiClient.get<Announcement>(`/api/announcements/${id}/`);
        return normalizeAnnouncement(data);
    },

    async create(input: AnnouncementInput): Promise<Announcement> {
        const data = await apiClient.postFormData<Announcement>('/api/announcements/', buildAnnouncementFormData(input));
        return normalizeAnnouncement(data);
    },

    async update(id: number, input: AnnouncementInput): Promise<Announcement> {
        const data = await apiClient.patchFormData<Announcement>(`/api/announcements/${id}/`, buildAnnouncementFormData(input));
        return normalizeAnnouncement(data);
    },

    async patch(id: number, data: Partial<AnnouncementInput>): Promise<Announcement> {
        const res = await apiClient.patch<Announcement>(`/api/announcements/${id}/`, data);
        return normalizeAnnouncement(res);
    },

    async publish(id: number): Promise<Announcement> {
        const data = await apiClient.post<Announcement>(`/api/announcements/${id}/publish/`);
        return normalizeAnnouncement(data);
    },

    async unpublish(id: number): Promise<Announcement> {
        const data = await apiClient.post<Announcement>(`/api/announcements/${id}/unpublish/`);
        return normalizeAnnouncement(data);
    },

    async duplicate(id: number): Promise<Announcement> {
        const data = await apiClient.post<Announcement>(`/api/announcements/${id}/duplicate/`);
        return normalizeAnnouncement(data);
    },

    async markRead(id: number): Promise<void> {
        await apiClient.post<unknown>(`/api/announcements/${id}/read/`);
    },

    delete(id: number): Promise<void> {
        return apiClient.delete<void>(`/api/announcements/${id}/`);
    },
};
