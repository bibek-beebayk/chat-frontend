'use client';

import { Fragment, Suspense, useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
    formatDayLabel,
    formatFullTimestamp,
    formatMessageTime,
    formatPreviewWithSender,
    formatRelativeTime,
    isSameCalendarDay,
} from '@/lib/chatTime';
import { resolveProfileImageUrl } from '@/lib/social';
import { PlayerSupportCard } from '@/components/chat/PlayerSupportCard';
import { PlayerEmptyState, SUPPORT_TOPICS } from '@/components/chat/PlayerEmptyState';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useTypingThrottle } from '@/hooks/useTypingThrottle';
import { apiClient } from '@/lib/api';
import { parsePostSharePayload } from '@/lib/posts';
import { supportDeskApi } from '@/lib/supportDesk';
import { emitStationsChanged } from '@/hooks/useStationHeartbeat';
import { Room, Message, SupportRoom, SupportSummary, GroupDiscoverItem, GroupJoinRequestItem, User } from '@/types';
import { MessageActionMenu } from '@/components/chat/MessageActionMenu';
import { StationBar } from '@/components/staff/support/StationBar';
import { OffDutyPanel } from '@/components/staff/support/OffDutyPanel';
import {
    DEFAULT_DESK_SORT,
    DeskSortOption,
    groupRoomsByStation,
    readDeskSortPreference,
    writeDeskSortPreference,
} from '@/lib/deskSort';
import {
    StaffChatFilter,
    StaffChatListHeader,
    filterAndSortStaffRooms,
} from '@/components/staff/support/StaffChatListHeader';
import { StaffChatRow } from '@/components/staff/support/StaffChatRow';
import { PlayerContextPanel } from '@/components/staff/support/PlayerContextPanel';
import { Modal } from '@/components/ui/Modal';
import { Toast } from '@/components/ui/Toast';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import styles from './page.module.css';

interface AgentSearchResult {
    id: number;
    username: string;
    first_name?: string;
    last_name?: string;
    is_verified?: boolean;
    agent_availability?: 'online' | 'busy' | 'away' | 'offline' | string;
    agent_status_note?: string;
}

function ChatPageContent() {
    const { user, loading: authLoading } = useAuth();
    const { resolvedTheme } = useTheme();
    // ... rest of component logic

    const router = useRouter();
    const searchParams = useSearchParams();
    const requestedRoomIdParam = Number(searchParams.get('room_id'));
    const openParam = searchParams.get('open');

    useEffect(() => {
        if (!user) return;
        if (Number.isFinite(requestedRoomIdParam)) return;
        router.replace('/chats');
    }, [requestedRoomIdParam, router, user]);
    const [supportRooms, setSupportRooms] = useState<SupportRoom[]>([]);
    const [mySupportRooms, setMySupportRooms] = useState<SupportRoom[]>([]);
    const [supportSummary, setSupportSummary] = useState<SupportSummary | null>(null);
    const [stationBusyId, setStationBusyId] = useState<number | null>(null);
    const [stationBusyGlobal, setStationBusyGlobal] = useState(false);
    const [deskToast, setDeskToast] = useState<{
        text: string;
        tone: 'success' | 'error';
        undoStationId?: number;
    } | null>(null);
    const [staffChatSearch, setStaffChatSearch] = useState('');
    const [staffChatFilter, setStaffChatFilter] = useState<StaffChatFilter>('all');
    const [staffStationFilter, setStaffStationFilter] = useState<number | 'all'>('all');
    const [staffSortOption, setStaffSortOption] = useState<DeskSortOption>(DEFAULT_DESK_SORT);
    const [displayedStaffOrderIds, setDisplayedStaffOrderIds] = useState<number[]>([]);
    const staffListHoveredRef = useRef(false);
    const staffListFocusedRef = useRef(false);
    const staffListPressLockUntilRef = useRef(0);
    const staffListPressTimerRef = useRef<NodeJS.Timeout | null>(null);
    const pendingStaffReorderRef = useRef(false);
    const lastStaffCriteriaKeyRef = useRef('');
    const latestFilteredStaffIdsRef = useRef<number[]>([]);
    const [contextSheetOpen, setContextSheetOpen] = useState(false);
    const [staffMobileView, setStaffMobileView] = useState<'list' | 'chat'>('list');
    const [rooms, setRooms] = useState<Room[]>([]);
    const [selectedRoom, setSelectedRoom] = useState<number | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const roomMessagesCacheRef = useRef<Record<number, Message[]>>({});
    const roomPinnedCacheRef = useRef<Record<number, Message[]>>({});
    const selectedRoomRef = useRef<number | null>(null);
    const roomLoadTokenRef = useRef(0);

    // Switch Station Modal
    const [switchModalOpen, setSwitchModalOpen] = useState(false);
    const [agentSearchOpen, setAgentSearchOpen] = useState(false);
    const [agentSearchQuery, setAgentSearchQuery] = useState('');
    const [agentSearchResults, setAgentSearchResults] = useState<AgentSearchResult[]>([]);
    const [isSearchingAgents, setIsSearchingAgents] = useState(false);
    const [agentSearchError, setAgentSearchError] = useState<string | null>(null);
    const [groupDiscoverOpen, setGroupDiscoverOpen] = useState(false);
    const [groupDiscoverQuery, setGroupDiscoverQuery] = useState('');
    const [groupDiscoverResults, setGroupDiscoverResults] = useState<GroupDiscoverItem[]>([]);
    const [isDiscoveringGroups, setIsDiscoveringGroups] = useState(false);
    const [groupDiscoverError, setGroupDiscoverError] = useState<string | null>(null);
    const [groupRequestsOpen, setGroupRequestsOpen] = useState(false);
    const [groupJoinRequests, setGroupJoinRequests] = useState<GroupJoinRequestItem[]>([]);
    const [isLoadingGroupRequests, setIsLoadingGroupRequests] = useState(false);
    const [pendingGroupRequestCount, setPendingGroupRequestCount] = useState(0);
    const [messageRequestRooms, setMessageRequestRooms] = useState<Room[]>([]);
    const [requestActionRoomId, setRequestActionRoomId] = useState<number | null>(null);
    const [createGroupOpen, setCreateGroupOpen] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [newGroupDescription, setNewGroupDescription] = useState('');
    const [isCreatingGroup, setIsCreatingGroup] = useState(false);
    const [groupMembersOpen, setGroupMembersOpen] = useState(false);
    const [groupMembers, setGroupMembers] = useState<User[]>([]);
    const [isLoadingGroupMembers, setIsLoadingGroupMembers] = useState(false);
    const [sendingBroadcast, setSendingBroadcast] = useState(false);
    const [deleteGroupModalOpen, setDeleteGroupModalOpen] = useState(false);
    const [isDeletingGroup, setIsDeletingGroup] = useState(false);
    const [leaveGroupModalOpen, setLeaveGroupModalOpen] = useState(false);
    const [isLeavingGroup, setIsLeavingGroup] = useState(false);
    const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
    const [agentChatFilter, setAgentChatFilter] = useState<'all' | 'needs_reply' | 'unread'>('all');
    const [internalNoteOpen, setInternalNoteOpen] = useState(false);
    const [internalNoteValue, setInternalNoteValue] = useState('');
    const [isSavingInternalNote, setIsSavingInternalNote] = useState(false);
    const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
    const [quickReplies, setQuickReplies] = useState<Array<{ id: number; title: string; content: string }>>([]);
    const [isQuickRepliesLoading, setIsQuickRepliesLoading] = useState(false);
    const [quickReplyTitle, setQuickReplyTitle] = useState('');
    const [quickReplyContent, setQuickReplyContent] = useState('');
    const [isSavingQuickReply, setIsSavingQuickReply] = useState(false);
    const [showQuickReplyCreateForm, setShowQuickReplyCreateForm] = useState(false);
    const hasHydratedCacheRef = useRef(false);

    // Toast State
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({
        message: '',
        type: 'success',
        isVisible: false
    });

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, type, isVisible: true });
    };

    const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]); // New State
    const [messageInput, setMessageInput] = useState('');
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [loading, setLoading] = useState(true);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [showRoomList, setShowRoomList] = useState(true); // Default to list on mobile
    const [isMobileViewport, setIsMobileViewport] = useState(false);
    const [chatSwitcherOpen, setChatSwitcherOpen] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
    const [uploadError, setUploadError] = useState<string | null>(null);
    const uploadAbortRef = useRef<AbortController | null>(null);
    const [playerSearchQuery, setPlayerSearchQuery] = useState('');
    const messageRequestsSectionRef = useRef<HTMLDivElement>(null);
    const composerInputRef = useRef<HTMLTextAreaElement>(null);
    const [firstUnreadMessageId, setFirstUnreadMessageId] = useState<number | null>(null);
    const pendingUnreadCountRef = useRef<number>(0);
    const unreadDividerTimerRef = useRef<NodeJS.Timeout | null>(null);
    const [isScrolledUp, setIsScrolledUp] = useState(false);
    const [hasNewWhileScrolledUp, setHasNewWhileScrolledUp] = useState(false);
    const [isReopeningSupport, setIsReopeningSupport] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const emojiPickerRef = useRef<HTMLDivElement>(null);
    const emojiButtonRef = useRef<HTMLButtonElement>(null);

    // Audio Unlock State
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);
    const storageKey = user ? `chat_page_cache_v1_${user.id}` : null;

    // Initial Audio Unlock - iOS requires user interaction to play audio
    const initAudio = () => {
        if (!isAudioUnlocked && typeof window !== 'undefined') {
            if (!audioRef.current) {
                audioRef.current = new Audio('/notification.mp3');
            }
            // Play and immediately pause to unlock logic
            audioRef.current.play().then(() => {
                audioRef.current?.pause();
                audioRef.current!.currentTime = 0;
                setIsAudioUnlocked(true);
            }).catch(e => {
                console.log("Audio unlock failed (likely waiting for interaction)", e);
            });
        }
    };

    const playNotificationSound = () => {
        if (!audioRef.current) {
            audioRef.current = new Audio('/notification.mp3');
        }
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(e => console.error("Notification sound failed:", e));
    };

    const onEmojiClick = (emojiObject: any) => {
        setMessageInput(prev => prev + emojiObject.emoji);
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                showEmojiPicker &&
                emojiPickerRef.current &&
                !emojiPickerRef.current.contains(event.target as Node) &&
                emojiButtonRef.current &&
                !emojiButtonRef.current.contains(event.target as Node)
            ) {
                setShowEmojiPicker(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showEmojiPicker]);

    useEffect(() => {
        if (!user || hasHydratedCacheRef.current || typeof window === 'undefined' || !storageKey) return;
        hasHydratedCacheRef.current = true;
        try {
            const raw = window.sessionStorage.getItem(storageKey);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            const cachedRooms = Array.isArray(parsed?.rooms) ? parsed.rooms as Room[] : [];
            const cachedSelectedRoom = typeof parsed?.selectedRoom === 'number' ? parsed.selectedRoom as number : null;
            const cachedMessages = parsed?.roomMessagesCache && typeof parsed.roomMessagesCache === 'object'
                ? parsed.roomMessagesCache as Record<number, Message[]>
                : {};
            const cachedPinned = parsed?.roomPinnedCache && typeof parsed.roomPinnedCache === 'object'
                ? parsed.roomPinnedCache as Record<number, Message[]>
                : {};
            const cachedFilter = parsed?.agentChatFilter;

            roomMessagesCacheRef.current = cachedMessages;
            roomPinnedCacheRef.current = cachedPinned;
            if (cachedRooms.length > 0) {
                setRooms(cachedRooms);
            }
            if (cachedSelectedRoom) {
                setSelectedRoom(cachedSelectedRoom);
                setMessages(cachedMessages[cachedSelectedRoom] || []);
                setPinnedMessages(cachedPinned[cachedSelectedRoom] || []);
            } else if (cachedRooms.length > 0) {
                const firstRoomId = cachedRooms[0].id;
                setSelectedRoom(firstRoomId);
                setMessages(cachedMessages[firstRoomId] || []);
                setPinnedMessages(cachedPinned[firstRoomId] || []);
            }
            if (cachedFilter === 'all' || cachedFilter === 'needs_reply' || cachedFilter === 'unread') {
                setAgentChatFilter(cachedFilter);
            }
            setLoading(false);
        } catch (error) {
            console.error('Failed to hydrate chat cache:', error);
        }
    }, [user, storageKey]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mediaQuery = window.matchMedia('(max-width: 768px)');
        const applyViewport = () => setIsMobileViewport(mediaQuery.matches);
        applyViewport();
        mediaQuery.addEventListener('change', applyViewport);
        return () => mediaQuery.removeEventListener('change', applyViewport);
    }, []);

    // Hides the bottom nav (mobile only) so the chat screen owns the full
    // viewport - same body-class convention ImmersiveGameShell uses for
    // game pages, but scoped to just the bottom nav (top bar stays).
    useEffect(() => {
        document.body.classList.add('chat-immersive-mobile');
        return () => {
            document.body.classList.remove('chat-immersive-mobile');
        };
    }, []);

    useEffect(() => {
        if (!isMobileViewport) {
            setMobileOptionsOpen(false);
            return;
        }
        setMobileOptionsOpen(false);
    }, [isMobileViewport, selectedRoom]);

    useEffect(() => {
        if (!isMobileViewport) return;
        if (!user) return;
        if (openParam !== 'list') return;

        setChatSwitcherOpen(true);
        setShowRoomList(true);

        const params = new URLSearchParams(searchParams.toString());
        params.delete('open');
        const query = params.toString();
        router.replace(`/chat${query ? `?${query}` : ''}`);
    }, [isMobileViewport, openParam, router, searchParams, user]);

    // Infinite Scroll State
    const [hasMore, setHasMore] = useState(true); // older
    const [hasMoreNewer, setHasMoreNewer] = useState(false); // newer
    const [isFetchingMore, setIsFetchingMore] = useState(false);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const wsBaselineRef = useRef(0);

    const { sendMessage, sendJsonMessage, messages: wsMessages, isConnected } = useWebSocket(selectedRoom);
    const sendTyping = useTypingThrottle(sendJsonMessage);

    const switchToRoom = (roomId: number, updateUrlForNonStaff: boolean = true) => {
        roomLoadTokenRef.current += 1;
        selectedRoomRef.current = roomId;
        const targetRoom = rooms.find((r) => r.id === roomId) || messageRequestRooms.find((r) => r.id === roomId);
        pendingUnreadCountRef.current = targetRoom?.unread_count || 0;
        setFirstUnreadMessageId(null);
        if (unreadDividerTimerRef.current) {
            clearTimeout(unreadDividerTimerRef.current);
            unreadDividerTimerRef.current = null;
        }
        setIsScrolledUp(false);
        setHasNewWhileScrolledUp(false);
        setUploadError(null);
        const cachedMessages = roomMessagesCacheRef.current[roomId] ?? [];
        const cachedPinned = roomPinnedCacheRef.current[roomId] ?? [];
        setSelectedRoom(roomId);
        setMessages(cachedMessages);
        setPinnedMessages(cachedPinned);
        setHasMore(true);
        setHasMoreNewer(false);
        wsBaselineRef.current = wsMessages.length;
        if (updateUrlForNonStaff && user?.user_type !== 'staff') {
            router.replace(`/chat?room_id=${roomId}`);
        }
        if (user?.user_type === 'staff' && isMobileViewport) {
            setStaffMobileView('chat');
        }
    };

    // Auto-resize composer textarea (1 to 5 lines)
    useEffect(() => {
        const el = composerInputRef.current;
        if (!el) return;
        el.style.height = 'auto';
        const maxHeight = 124; // ~5 lines
        el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    }, [messageInput, selectedRoom]);

    const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
        setMessageInput(e.target.value);

        if (isConnected && selectedRoom) {
            sendTyping();
        }
    };

    const handleCancelUpload = () => {
        uploadAbortRef.current?.abort();
        uploadAbortRef.current = null;
        setIsUploading(false);
        setUploadProgress({ current: 0, total: 0 });
    };

    const uploadPendingFiles = async (roomId: number, filesToUpload: File[]): Promise<boolean> => {
        if (filesToUpload.length === 0) return true;
        const controller = new AbortController();
        uploadAbortRef.current = controller;
        setUploadError(null);
        try {
            setIsUploading(true);
            setUploadProgress({ current: 0, total: filesToUpload.length });

            for (let i = 0; i < filesToUpload.length; i++) {
                if (controller.signal.aborted) return false;
                setUploadProgress({ current: i + 1, total: filesToUpload.length });
                const formData = new FormData();
                formData.append('file', filesToUpload[i]);
                await apiClient.postFormData(`/api/rooms/${roomId}/attachments/`, formData, {
                    signal: controller.signal,
                });
            }

            setSelectedFiles([]);
            setUploadProgress({ current: 0, total: 0 });
            setUploadError(null);
            return true;
        } catch (error: unknown) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                setUploadProgress({ current: 0, total: 0 });
                return false;
            }
            console.error('Upload failed:', error);
            setUploadError('Upload failed. Please try again.');
            showToast('Failed to upload files', 'error');
            setUploadProgress({ current: 0, total: 0 });
            return false;
        } finally {
            uploadAbortRef.current = null;
            setIsUploading(false);
        }
    };

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRoom) return;
        if (selectedRoomData && selectedRoomData.status !== 'OPEN') return;

        if (selectedFiles.length > 0) {
            const ok = await uploadPendingFiles(selectedRoom, selectedFiles);
            if (!ok) return;
        }

        if (messageInput.trim() && isConnected) {
            sendMessage(messageInput);
            setMessageInput('');
        }
    };

    const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key !== 'Enter') return;
        if (isMobileViewport) {
            // Mobile: Enter inserts newline, only the send button sends
            return;
        }
        if (!e.shiftKey) {
            e.preventDefault();
            if ((!messageInput.trim() && selectedFiles.length === 0) || !isConnected || isUploading) return;
            if (selectedRoomData && selectedRoomData.status !== 'OPEN') return;
            void handleSendMessage(e as unknown as React.FormEvent);
        }
    };

    const handleStartNewSupportChat = async () => {
        setIsReopeningSupport(true);
        try {
            const data = await apiClient.get<Room[]>('/api/rooms/');
            setRooms(data);
            const support = data.find((r) => r.room_type === 'support');
            if (support) {
                switchToRoom(support.id, true);
            }
        } catch (err) {
            console.error('Failed to start new support chat:', err);
            showToast('Could not start a new support chat', 'error');
        } finally {
            setIsReopeningSupport(false);
        }
    };

    const handleSelectSupportTopic = (topic: string) => {
        const prefill = `${topic}: `;
        if (clientSupportRoom) {
            if (selectedRoom !== clientSupportRoom.id) {
                switchToRoom(clientSupportRoom.id, true);
            }
            setMessageInput(prefill);
            requestAnimationFrame(() => {
                const el = composerInputRef.current;
                if (el) {
                    el.focus();
                    el.setSelectionRange(prefill.length, prefill.length);
                }
            });
        } else {
            void handleStartNewSupportChat().then(() => {
                setMessageInput(prefill);
                requestAnimationFrame(() => {
                    const el = composerInputRef.current;
                    if (el) {
                        el.focus();
                        el.setSelectionRange(prefill.length, prefill.length);
                    }
                });
            });
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        // Add new files to the selected files array
        const newFiles = Array.from(files);
        setSelectedFiles(prev => [...prev, ...newFiles]);

        // Clear the input so the same file can be selected again if needed
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    // Message Actions State
    const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
    const [editContent, setEditContent] = useState('');

    // Delete Modal State
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [messageToDelete, setMessageToDelete] = useState<number | null>(null);

    // Action Handlers
    const handleEditStart = (msg: Message) => {
        setEditingMessageId(msg.id);
        setEditContent(msg.content);
    };

    const handleEditCancel = () => {
        setEditingMessageId(null);
        setEditContent('');
    };

    const handleEditSave = async (messageId: number) => {
        if (!editContent.trim()) return;
        try {
            await apiClient.patch(`/api/messages/${messageId}/edit/`, { content: editContent });

            // Update messages
            setMessages(prev => prev.map(m =>
                m.id === messageId ? { ...m, content: editContent, is_edited: true } : m
            ));

            // Update pinned messages if applicable
            setPinnedMessages(prev => prev.map(m =>
                m.id === messageId ? { ...m, content: editContent, is_edited: true } : m
            ));

            setEditingMessageId(null);
            setEditContent('');
        } catch (error) {
            console.error('Failed to edit message:', error);
            showToast('Failed to edit message', 'error');
        }
    };

    const handleDelete = (messageId: number) => {
        setMessageToDelete(messageId);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = async () => {
        if (!messageToDelete) return;

        try {
            await apiClient.delete(`/api/messages/${messageToDelete}/delete/`);

            // Update messages
            setMessages(prev => prev.map(m =>
                m.id === messageToDelete ? { ...m, is_deleted: true, content: '', attachment: undefined } : m
            ));

            // Remove from pinned if deleted
            setPinnedMessages(prev => prev.filter(m => m.id !== messageToDelete));

            setIsDeleteModalOpen(false);
            setMessageToDelete(null);
        } catch (error) {
            console.error('Failed to delete message:', error);
            showToast('Failed to delete message', 'error');
        }
    };





    const handlePin = async (messageId: number) => {
        try {
            const response = await apiClient.post(`/api/messages/${messageId}/pin/`, {});
            // Assume API returns updated message or status. Logic usually toggles.

            // Optimistically toggle for now, or fetch updated message logic
            // Let's find current status
            const msg = messages.find(m => m.id === messageId);
            if (!msg) return;

            const newIsPinned = !msg.is_pinned; // Toggle

            setMessages(prev => prev.map(m =>
                m.id === messageId ? { ...m, is_pinned: newIsPinned } : m
            ));

            if (newIsPinned) {
                // Add to pinned list (need to fetch latest or reuse msg? Reuse for now)
                setPinnedMessages(prev => [...prev, { ...msg, is_pinned: true }]);
            } else {
                setPinnedMessages(prev => prev.filter(m => m.id !== messageId));
            }

        } catch (error) {
            console.error('Failed to pin message:', error);
            // Revert if needed, but for now just log
        }
    };

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    // ... (existing code)

    const roomDisplayName = (room: Room) => {
        if (room.room_type === 'support') {
            return user?.user_type === 'player' ? 'Rollin Support' : 'Support Chat';
        }
        if (room.room_type === 'direct_agent') {
            return room.counterpart?.username || 'Direct Chat';
        }
        if (room.room_type === 'group') {
            return room.name || 'Group Chat';
        }
        return room.name;
    };

    const roomSubtitle = (room: Room) => {
        if (room.room_type === 'support') {
            return room.queue_name || 'Support queue';
        }
        if (room.room_type === 'direct_agent') {
            return room.counterpart?.user_type === 'agent' ? 'Agent chat' : 'Player chat';
        }
        if (room.room_type === 'group') {
            const memberCount = room.group_member_count || room.participant_count || 0;
            const adminName = room.group_admin?.username;
            return `${memberCount} members${adminName ? ` • by ${adminName}` : ''}`;
        }
        return 'Chat';
    };

    const availabilityLabel = (availability?: string) => {
        switch (availability) {
            case 'online':
                return 'Online';
            case 'busy':
                return 'Busy';
            case 'away':
                return 'Away';
            case 'offline':
                return 'Offline';
            default:
                return 'Unknown';
        }
    };

    const availabilityColor = (availability?: string) => {
        switch (availability) {
            case 'online':
                return 'var(--text-success)';
            case 'busy':
                return 'var(--text-warning)';
            case 'away':
                return 'var(--text-gold)';
            case 'offline':
                return 'var(--text-danger)';
            default:
                return 'var(--color-text-muted)';
        }
    };

    const needsReply = (room: Room) => {
        if (!user?.id || !room.last_message_sender_id) return false;
        return room.last_message_sender_id !== user.id;
    };

    const loadQuickReplies = async () => {
        setIsQuickRepliesLoading(true);
        try {
            const data = await apiClient.get<Array<{ id: number; title: string; content: string }>>('/api/quick-replies/');
            setQuickReplies(data);
        } catch (error: any) {
            showToast(error?.message || 'Failed to load quick replies', 'error');
        } finally {
            setIsQuickRepliesLoading(false);
        }
    };

    const openQuickReplies = async () => {
        setQuickRepliesOpen(true);
        setShowQuickReplyCreateForm(false);
        setQuickReplyTitle('');
        setQuickReplyContent('');
        await loadQuickReplies();
    };

    const createQuickReply = async () => {
        const title = quickReplyTitle.trim();
        const content = quickReplyContent.trim();
        if (!title || !content) return;
        setIsSavingQuickReply(true);
        try {
            await apiClient.post('/api/quick-replies/', { title, content });
            setQuickReplyTitle('');
            setQuickReplyContent('');
            setShowQuickReplyCreateForm(false);
            await loadQuickReplies();
            showToast('Quick reply saved', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to save quick reply', 'error');
        } finally {
            setIsSavingQuickReply(false);
        }
    };

    const deleteQuickReply = async (id: number) => {
        try {
            await apiClient.delete(`/api/quick-replies/${id}/`);
            await loadQuickReplies();
            showToast('Quick reply removed', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to delete quick reply', 'error');
        }
    };

    const applyQuickReply = (content: string) => {
        setMessageInput(content);
        setQuickRepliesOpen(false);
    };

    const openInternalNote = async () => {
        if (!selectedRoom) return;
        try {
            const data = await apiClient.get<{ content?: string }>(`/api/rooms/${selectedRoom}/internal-note/`);
            setInternalNoteValue(data?.content || '');
            setInternalNoteOpen(true);
        } catch (error: any) {
            showToast(error?.message || 'Failed to load internal note', 'error');
        }
    };

    const saveInternalNote = async () => {
        if (!selectedRoom) return;
        setIsSavingInternalNote(true);
        try {
            await apiClient.patch(`/api/rooms/${selectedRoom}/internal-note/`, { content: internalNoteValue.trim() });
            setInternalNoteOpen(false);
            showToast('Internal note updated', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to save internal note', 'error');
        } finally {
            setIsSavingInternalNote(false);
        }
    };

    const fetchMessageRequests = async () => {
        if (!user || user.user_type === 'staff') {
            setMessageRequestRooms([]);
            return;
        }
        try {
            const data = await apiClient.get<Room[]>('/api/rooms/message-requests/');
            setMessageRequestRooms(data);
        } catch (error) {
            console.error('Error loading message requests:', error);
        }
    };

    const respondToMessageRequest = async (roomId: number, action: 'accept' | 'reject') => {
        setRequestActionRoomId(roomId);
        try {
            await apiClient.post(`/api/rooms/${roomId}/request/respond/`, { action });
            await Promise.all([fetchRooms(), fetchMessageRequests()]);
            showToast(action === 'accept' ? 'Message request accepted' : 'Message request rejected', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to respond to message request', 'error');
        } finally {
            setRequestActionRoomId(null);
        }
    };

    const fetchRooms = async () => {
        try {
            const roomType = searchParams.get('room_type');
            const url = roomType ? `/api/rooms/?room_type=${roomType}` : '/api/rooms/';

            const data = await apiClient.get<Room[]>(url);
            setRooms(data);
            if (data.length > 0) {
                const currentSelectedRoom = selectedRoomRef.current;
                const hasCurrentRoom = !!currentSelectedRoom && data.some((room) => room.id === currentSelectedRoom);
                const requestedRoomId = Number(searchParams.get('room_id'));
                const requestedRoom = Number.isFinite(requestedRoomId)
                    ? data.find((room) => room.id === requestedRoomId)
                    : undefined;

                if (requestedRoom) {
                    if (currentSelectedRoom !== requestedRoom.id) {
                        switchToRoom(requestedRoom.id, false);
                    }
                } else if (hasCurrentRoom) {
                    // Keep current selection.
                } else {
                    // Chat page should open as a list (no forced selection).
                    setSelectedRoom(null);
                    selectedRoomRef.current = null;
                    setMessages([]);
                    setPinnedMessages([]);
                }
            } else {
                setSelectedRoom(null);
                selectedRoomRef.current = null;
                setMessages([]);
                setPinnedMessages([]);
            }
        } catch (error) {
            console.error('Error loading rooms:', error);
        } finally {
            setLoading(false);
        }
    };

    // Load Support Rooms + Summary (for Staff), paused while tab is hidden
    const refreshSupportDesk = async () => {
        if (!user || user.user_type !== 'staff') return;
        try {
            const [stationsData, summaryData] = await Promise.all([
                supportDeskApi.listStations(),
                supportDeskApi.summary(),
            ]);
            setSupportRooms(stationsData);
            const myRooms = stationsData.filter((r) => r.staff?.id === user.id);
            setMySupportRooms(myRooms);
            setSupportSummary(summaryData);
            emitStationsChanged(myRooms.length);
        } catch (error) {
            console.error('Error loading support rooms:', error);
        }
    };

    useEffect(() => {
        if (!user || user.user_type !== 'staff') return;
        void refreshSupportDesk();
        const interval = setInterval(() => {
            if (!document.hidden) void refreshSupportDesk();
        }, 5000);
        const onVisible = () => {
            if (!document.hidden) void refreshSupportDesk();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [user]);

    // Load Chats (If Player or Staff in Support Room), paused while tab is hidden
    useEffect(() => {
        if (!user) return;
        if (user.user_type !== 'staff' || mySupportRooms.length > 0) {
            fetchRooms();
            fetchMessageRequests();
            const interval = setInterval(() => {
                if (!document.hidden) {
                    fetchRooms();
                    fetchMessageRequests();
                }
            }, 5000);
            const onVisible = () => {
                if (!document.hidden) {
                    fetchRooms();
                    fetchMessageRequests();
                }
            };
            document.addEventListener('visibilitychange', onVisible);
            return () => {
                clearInterval(interval);
                document.removeEventListener('visibilitychange', onVisible);
            };
        } else {
            setLoading(false);
        }
    }, [user, mySupportRooms.length]);

    useEffect(() => {
        if (!agentSearchOpen || user?.user_type !== 'player') return;
        const timeoutId = setTimeout(async () => {
            setIsSearchingAgents(true);
            setAgentSearchError(null);
            try {
                const q = agentSearchQuery.trim();
                const endpoint = q
                    ? `/api/agents/search/?q=${encodeURIComponent(q)}`
                    : '/api/agents/search/';
                const data = await apiClient.get<AgentSearchResult[]>(endpoint);
                setAgentSearchResults(data);
            } catch (error: any) {
                setAgentSearchResults([]);
                setAgentSearchError(error?.message || 'Failed to search agents');
            } finally {
                setIsSearchingAgents(false);
            }
        }, 300);

        return () => clearTimeout(timeoutId);
    }, [agentSearchOpen, agentSearchQuery, user?.user_type]);

    useEffect(() => {
        if (!groupDiscoverOpen || (user?.user_type !== 'player' && user?.user_type !== 'agent')) return;
        const timeoutId = setTimeout(async () => {
            setIsDiscoveringGroups(true);
            setGroupDiscoverError(null);
            try {
                const q = groupDiscoverQuery.trim();
                const endpoint = q
                    ? `/api/groups/discover/?q=${encodeURIComponent(q)}`
                    : '/api/groups/discover/';
                const data = await apiClient.get<GroupDiscoverItem[]>(endpoint);
                setGroupDiscoverResults(data);
            } catch (error: any) {
                setGroupDiscoverResults([]);
                setGroupDiscoverError(error?.message || 'Failed to load groups');
            } finally {
                setIsDiscoveringGroups(false);
            }
        }, 300);

        return () => clearTimeout(timeoutId);
    }, [groupDiscoverOpen, groupDiscoverQuery, user?.user_type]);

    const startDirectAgentChat = async (agentId: number) => {
        try {
            const room = await apiClient.post<Room>('/api/rooms/direct/start/', { agent_id: agentId });
            setAgentSearchOpen(false);
            setAgentSearchQuery('');
            await fetchRooms();
            switchToRoom(room.id, true);
            showToast('Direct chat started', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Unable to start chat with this agent', 'error');
        }
    };

    const requestGroupJoin = async (groupId: number) => {
        try {
            await apiClient.post(`/api/groups/${groupId}/join-requests/`, {});
            showToast('Join request sent', 'success');
            const q = groupDiscoverQuery.trim();
            const endpoint = q ? `/api/groups/discover/?q=${encodeURIComponent(q)}` : '/api/groups/discover/';
            const data = await apiClient.get<GroupDiscoverItem[]>(endpoint);
            setGroupDiscoverResults(data);
        } catch (error: any) {
            showToast(error?.message || 'Failed to send join request', 'error');
        }
    };

    const createGroup = async () => {
        const name = newGroupName.trim();
        if (!name) return;
        setIsCreatingGroup(true);
        try {
            const room = await apiClient.post<Room>('/api/groups/', {
                name,
                group_description: newGroupDescription.trim(),
            });
            setCreateGroupOpen(false);
            setNewGroupName('');
            setNewGroupDescription('');
            await fetchRooms();
            switchToRoom(room.id, true);
            showToast('Group created', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to create group', 'error');
        } finally {
            setIsCreatingGroup(false);
        }
    };

    const loadManagedGroupRequests = async () => {
        setIsLoadingGroupRequests(true);
        try {
            const data = await apiClient.get<GroupJoinRequestItem[]>('/api/groups/managed/requests/');
            setGroupJoinRequests(data);
            setPendingGroupRequestCount(data.length);
        } catch (error: any) {
            showToast(error?.message || 'Failed to load join requests', 'error');
        } finally {
            setIsLoadingGroupRequests(false);
        }
    };

    const openGroupRequests = async () => {
        setGroupRequestsOpen(true);
        await loadManagedGroupRequests();
    };

    const reviewGroupJoinRequest = async (requestId: number, action: 'approve' | 'reject') => {
        try {
            await apiClient.post(`/api/groups/join-requests/${requestId}/review/`, { action });
            await loadManagedGroupRequests();
            await fetchRooms();
            showToast(action === 'approve' ? 'Player added to group' : 'Join request rejected', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to review request', 'error');
        }
    };

    useEffect(() => {
        if (user?.user_type !== 'agent') {
            setPendingGroupRequestCount(0);
            return;
        }

        const refreshPendingCount = async () => {
            try {
                const data = await apiClient.get<GroupJoinRequestItem[]>('/api/groups/managed/requests/');
                setPendingGroupRequestCount(data.length);
            } catch {
                // keep current badge value on transient failures
            }
        };

        refreshPendingCount();
        const intervalId = setInterval(refreshPendingCount, 10000);
        return () => clearInterval(intervalId);
    }, [user?.user_type]);

    const openGroupMembers = async () => {
        const currentRoom = rooms.find((r) => r.id === selectedRoom);
        if (!currentRoom || currentRoom.room_type !== 'group') return;
        setIsLoadingGroupMembers(true);
        setGroupMembersOpen(true);
        try {
            const data = await apiClient.get<User[]>(`/api/groups/${currentRoom.id}/members/`);
            setGroupMembers(data);
        } catch (error: any) {
            showToast(error?.message || 'Failed to load group members', 'error');
            setGroupMembers([]);
        } finally {
            setIsLoadingGroupMembers(false);
        }
    };

    const startDirectFromGroup = async (playerId: number) => {
        const currentRoom = rooms.find((r) => r.id === selectedRoom);
        if (!currentRoom || currentRoom.room_type !== 'group') return;
        try {
            const room = await apiClient.post<Room>(`/api/groups/${currentRoom.id}/direct/${playerId}/start/`, {});
            setGroupMembersOpen(false);
            await fetchRooms();
            switchToRoom(room.id, true);
            showToast('Direct chat opened', 'success');
        } catch (error: any) {
            showToast(error?.message || 'Failed to start direct chat', 'error');
        }
    };

    const sendBroadcast = async () => {
        const currentRoom = rooms.find((r) => r.id === selectedRoom);
        if (!currentRoom || currentRoom.room_type !== 'group') return;
        if (!messageInput.trim()) return;
        setSendingBroadcast(true);
        try {
            await apiClient.post(`/api/groups/${currentRoom.id}/broadcast/`, {
                content: messageInput.trim(),
            });
            setMessageInput('');
        } catch (error: any) {
            showToast(error?.message || 'Failed to send broadcast', 'error');
        } finally {
            setSendingBroadcast(false);
        }
    };

    const deleteCurrentGroup = async () => {
        const currentRoom = rooms.find((r) => r.id === selectedRoom);
        if (!currentRoom || currentRoom.room_type !== 'group') return;
        setIsDeletingGroup(true);
        try {
            await apiClient.delete(`/api/groups/${currentRoom.id}/`);
            setDeleteGroupModalOpen(false);
            setGroupMembersOpen(false);
            showToast('Group deleted', 'success');
            await fetchRooms();
        } catch (error: any) {
            showToast(error?.message || 'Failed to delete group', 'error');
        } finally {
            setIsDeletingGroup(false);
        }
    };

    const leaveCurrentGroup = async () => {
        const currentRoom = rooms.find((r) => r.id === selectedRoom);
        if (!currentRoom || currentRoom.room_type !== 'group') return;
        setIsLeavingGroup(true);
        try {
            await apiClient.post(`/api/groups/${currentRoom.id}/leave/`, {});
            setLeaveGroupModalOpen(false);
            setGroupMembersOpen(false);
            showToast('You left the group', 'success');
            await fetchRooms();
        } catch (error: any) {
            showToast(error?.message || 'Failed to leave group', 'error');
        } finally {
            setIsLeavingGroup(false);
        }
    };

    useEffect(() => {
        if (!Number.isFinite(requestedRoomIdParam) || rooms.length === 0) return;
        const requestedRoom = rooms.find((room) => room.id === requestedRoomIdParam);
        if (requestedRoom && selectedRoom !== requestedRoom.id) {
            switchToRoom(requestedRoom.id, false);
        }
    }, [requestedRoomIdParam, rooms, selectedRoom]);

    // ... (rest of message loading logic logic)
    // Load Messages Function
    const loadMessages = async (
        direction: 'older' | 'newer' | 'around' | 'initial' = 'initial',
        referenceId?: number,
        roomIdOverride?: number
    ) => {
        const roomId = roomIdOverride ?? selectedRoom;
        if (!roomId) return;
        if (isFetchingMore) return;
        const requestToken = roomLoadTokenRef.current;

        try {
            setIsFetchingMore(true);
            const params = new URLSearchParams();
            params.append('limit', '20');

            if (direction === 'older' && referenceId) params.append('before_id', referenceId.toString());
            if (direction === 'newer' && referenceId) params.append('after_id', referenceId.toString());
            if (direction === 'around' && referenceId) params.append('around_id', referenceId.toString());

            const url = `/api/rooms/${roomId}/messages/?${params.toString()}`;
            const data = await apiClient.get<Message[]>(url);
            const isCurrentRoom = selectedRoomRef.current === roomId;
            const isCurrentToken = requestToken === roomLoadTokenRef.current;

            if (direction === 'initial') {
                if (isCurrentRoom && isCurrentToken) {
                    setMessages(data);
                }
                roomMessagesCacheRef.current[roomId] = data;
                setHasMore(data.length >= 20);
                setHasMoreNewer(false);
                setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'auto' }), 100);
            }
            else if (direction === 'older') {
                if (data.length < 20) setHasMore(false);
                if (isCurrentRoom && isCurrentToken) {
                    setMessages(prev => {
                        const merged = [...data, ...prev];
                        roomMessagesCacheRef.current[roomId] = merged;
                        return merged;
                    });
                }
            }
            else if (direction === 'newer') {
                if (data.length < 20) setHasMoreNewer(false);
                if (isCurrentRoom && isCurrentToken) {
                    setMessages(prev => {
                        const merged = [...prev, ...data];
                        roomMessagesCacheRef.current[roomId] = merged;
                        return merged;
                    });
                }
            }
            else if (direction === 'around') {
                if (isCurrentRoom && isCurrentToken) {
                    setMessages(data);
                }
                roomMessagesCacheRef.current[roomId] = data;
                setHasMore(true); // Assumption: history exists
                setHasMoreNewer(true); // Assumption: newer messages exist

                // Scroll to target message
                setTimeout(() => {
                    document.getElementById(`msg-${referenceId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 100);
            }

        } catch (error) {
            console.error('Error loading messages:', error);
        } finally {
            setIsFetchingMore(false);
        }
    };

    // Load Pinned Messages
    const loadPinnedMessages = async (roomIdOverride?: number) => {
        const roomId = roomIdOverride ?? selectedRoom;
        if (!roomId) return;
        const requestToken = roomLoadTokenRef.current;
        try {
            const data = await apiClient.get<Message[]>(`/api/rooms/${roomId}/pinned/`);
            roomPinnedCacheRef.current[roomId] = data;
            if (selectedRoomRef.current === roomId && requestToken === roomLoadTokenRef.current) {
                setPinnedMessages(data);
            }
        } catch (error) {
            console.error('Error loading pinned messages:', error);
        }
    };

    useEffect(() => {
        if (selectedRoom) {
            selectedRoomRef.current = selectedRoom;
            const cachedMessages = roomMessagesCacheRef.current[selectedRoom];
            const cachedPinned = roomPinnedCacheRef.current[selectedRoom];

            if (cachedMessages) {
                setMessages(cachedMessages);
            } else {
                setMessages([]);
            }
            if (cachedPinned) {
                setPinnedMessages(cachedPinned);
            } else {
                setPinnedMessages([]);
            }
            setHasMore(true);
            setHasMoreNewer(false);
            // Refresh in background to keep cache accurate without blocking UI.
            loadMessages('initial', undefined, selectedRoom);
            loadPinnedMessages(selectedRoom);

            const joinRoom = async () => {
                try {
                    await apiClient.post(`/api/rooms/${selectedRoom}/join/`);
                } catch (error) {
                    console.error('Error joining room:', error);
                }
            };
            joinRoom();
        }
    }, [selectedRoom]);

    useEffect(() => {
        wsBaselineRef.current = wsMessages.length;
    }, [selectedRoom]);

    useEffect(() => {
        if (selectedRoom) {
            roomMessagesCacheRef.current[selectedRoom] = messages;
        }
    }, [selectedRoom, messages]);

    useEffect(() => {
        if (selectedRoom) {
            roomPinnedCacheRef.current[selectedRoom] = pinnedMessages;
        }
    }, [selectedRoom, pinnedMessages]);

    useEffect(() => {
        if (!user || !storageKey || typeof window === 'undefined') return;
        try {
            const payload = {
                rooms,
                selectedRoom,
                roomMessagesCache: roomMessagesCacheRef.current,
                roomPinnedCache: roomPinnedCacheRef.current,
                agentChatFilter,
            };
            window.sessionStorage.setItem(storageKey, JSON.stringify(payload));
        } catch (error) {
            console.error('Failed to persist chat cache:', error);
        }
    }, [rooms, selectedRoom, messages, pinnedMessages, agentChatFilter, user, storageKey]);

    // Jump / Scroll to Bottom Helper
    const scrollToBottom = () => {
        setMessages([]);
        setHasMoreNewer(false);
        loadMessages('initial');
    };

    const handleJumpToMessage = (messageId: number) => {
        loadMessages('around', messageId);
    };

    // Handle Scroll for Infinite Loading + Unread Divider / Jump-to-Latest
    const handleScroll = () => {
        if (messagesContainerRef.current && !isFetchingMore) {
            const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
            const distanceFromBottom = scrollHeight - (scrollTop + clientHeight);
            const nearBottom = distanceFromBottom < 80;
            setIsScrolledUp(!nearBottom);
            if (nearBottom) {
                setHasNewWhileScrolledUp(false);
                if (firstUnreadMessageId !== null) {
                    setFirstUnreadMessageId(null);
                    if (unreadDividerTimerRef.current) {
                        clearTimeout(unreadDividerTimerRef.current);
                        unreadDividerTimerRef.current = null;
                    }
                }
            }

            // Scroll Up (Older)
            if (scrollTop === 0 && hasMore && messages.length > 0) {
                const oldestMessageId = messages[0].id;
                const currentScrollHeight = scrollHeight;

                loadMessages('older', oldestMessageId).then(() => {
                    requestAnimationFrame(() => {
                        if (messagesContainerRef.current) {
                            const newScrollHeight = messagesContainerRef.current.scrollHeight;
                            messagesContainerRef.current.scrollTop = newScrollHeight - currentScrollHeight;
                        }
                    });
                });
            }

            // Scroll Down (Newer)
            if (scrollTop + clientHeight >= scrollHeight - 10 && hasMoreNewer && messages.length > 0) {
                const newestMessageId = messages[messages.length - 1].id;
                loadMessages('newer', newestMessageId);
            }
        }
    };

    // Unified Message List Logic
    const unifiedMessages = useMemo(() => {
        // 1. Start with historical messages
        let allMessages = [...messages];
        const scopedWsMessages = wsMessages.slice(wsBaselineRef.current);

        // 2. Merge Pinned Messages (deduplicated)
        pinnedMessages.forEach(pinMsg => {
            if (!allMessages.some(m => m.id === pinMsg.id)) {
                allMessages.push(pinMsg);
            }
        });

        // Sort after merging to ensure order
        allMessages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

        // 3. Add NEW WS messages (chat_message type)
        const newWsMessages = scopedWsMessages
            .filter(msg => msg.type === 'chat_message')
            .map(msg => ({
                id: msg.message_id || Date.now() + Math.random(),
                room: selectedRoom || 0,
                sender: {
                    id: msg.user_id || 0,
                    username: msg.username || 'Unknown',
                    user_type: (msg as any).user_type || 'player'
                },
                content: msg.message || '',
                attachment: msg.attachment,
                timestamp: msg.timestamp || new Date().toISOString(),
                is_read: false,
                is_edited: false,
                is_pinned: false,
                is_deleted: false,
                is_broadcast: !!msg.is_broadcast,
            } as Message));

        // Deduplicate and Append
        newWsMessages.forEach(wsMsg => {
            if (!allMessages.some(m => m.id === wsMsg.id)) {
                allMessages.push(wsMsg);
            }
        });

        // 4. Apply Update/Delete/Pin events to the FULL list
        scopedWsMessages.forEach(wsMsg => {
            // ... (existing logic)
        });

        console.log('Unified Debug:', {
            messagesCount: messages.length,
            pinnedCount: pinnedMessages.length,
            wsCount: wsMessages.length,
            finalCount: allMessages.length,
            pinnedIds: pinnedMessages.map(m => m.id)
        });

        return allMessages;
    }, [messages, pinnedMessages, wsMessages, selectedRoom]);

    useEffect(() => {
        // Simple logic: if we are near bottom, or it's a new message just added

        // For now, let's auto scroll if we are not fetching more
        if (!isFetchingMore && messages.length > 0) {
            // Only if last message is recent?
            // Or if it's an initial load?
            // Ideally we check if user was at bottom.
            // For simplicity, we just scroll to bottom if it's a websocket update (length changed by 1 and at end)
            // But here we just scroll to bottom for now as per classic chat behavior, 
            // unless user is scrolling up?
            // Let's rely on refs.

            // Check if the last message is new/from ws.
            // Actually, simplest is: if not fetching more, we scroll.
            // But prepending changes messages array too.
            // So we should only scroll to bottom if the LAST message changed?
            // messages[messages.length-1]
        }
    }, [messages, wsMessages]);

    // Compute first unread message once on room open (when unread_count > 0), then clear after 5s
    useEffect(() => {
        if (!selectedRoom || !user || pendingUnreadCountRef.current <= 0) return;
        if (messages.length === 0) return;
        const unreadCount = pendingUnreadCountRef.current;
        pendingUnreadCountRef.current = 0;
        const incoming = messages.filter((m) => m.sender.id !== user.id && !m.is_deleted);
        if (incoming.length === 0) return;
        const idx = Math.max(0, incoming.length - unreadCount);
        const firstUnread = incoming[idx];
        if (firstUnread) {
            setFirstUnreadMessageId(firstUnread.id);
            if (unreadDividerTimerRef.current) clearTimeout(unreadDividerTimerRef.current);
            unreadDividerTimerRef.current = setTimeout(() => {
                setFirstUnreadMessageId(null);
                unreadDividerTimerRef.current = null;
            }, 5000);
        }
    }, [messages, selectedRoom, user]);

    useEffect(() => {
        return () => {
            if (unreadDividerTimerRef.current) {
                clearTimeout(unreadDividerTimerRef.current);
            }
        };
    }, []);

    // Separate effect for WS messages to scroll to bottom - ONLY for new messages
    useEffect(() => {
        if (!isFetchingMore && wsMessages.length > 0) {
            const lastMsg = wsMessages[wsMessages.length - 1];
            // Only scroll for new messages if we are NOT viewing history (hasMoreNewer is false)
            if (lastMsg.type === 'chat_message' && !hasMoreNewer) {
                const isFromMe = !!(user?.username && lastMsg.username === user.username);
                if (isScrolledUp && !isFromMe) {
                    setHasNewWhileScrolledUp(true);
                } else {
                    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                }

                // Play notification sound if message is not from current user
                if (user?.username && lastMsg.username !== user.username) {
                    playNotificationSound();
                }
            }
        }
    }, [wsMessages, hasMoreNewer, user, isScrolledUp]);


    const closeChat = async () => {
        if (!selectedRoom) return;

        try {
            await apiClient.post(`/api/rooms/${selectedRoom}/close/`);
            // Refresh rooms
            const data = await apiClient.get<Room[]>('/api/rooms/');
            setRooms(data);
            setSelectedRoom(null);
            showToast('Chat closed successfully');
        } catch (err: any) {
            showToast(err.message || 'Failed to close chat', 'error');
        }
    };

    const handleSwitchStation = () => {
        setSwitchModalOpen(true);
    };

    const confirmSwitchStation = async () => {
        try {
            const res = await apiClient.post<any>('/api/rooms/switch-station/');
            showToast(res.message || 'Switched station successfully', 'success');

            // Refresh rooms/chat
            const data = await apiClient.get<Room[]>('/api/rooms/');
            setRooms(data);
            // Ensure valid room is selected
            if (data.length > 0) switchToRoom(data[0].id);
            setSwitchModalOpen(false);
        } catch (error: any) {
            console.error('Error switching station:', error);
            showToast(error.response?.data?.error || 'Failed to switch station', 'error');
            setSwitchModalOpen(false);
        }
    };

    const [typingUser, setTypingUser] = useState<string | null>(null);
    const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // ... (existing helper functions)

    // Handle WebSocket Messages including Typing
    useEffect(() => {
        const lastMsg = wsMessages[wsMessages.length - 1];
        if (lastMsg && lastMsg.type === 'typing' && lastMsg.username !== user?.username) {
            setTypingUser(lastMsg.username || 'Someone');

            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => {
                setTypingUser(null);
            }, 3000);
        }
    }, [wsMessages, user]);




    // Global Notification Listener
    useEffect(() => {
        if (!user || user.user_type !== 'staff') return;

        const wsUrl = (process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000') + '/ws/notifications/?token=' + localStorage.getItem('accessToken');
        const notificationWs = new WebSocket(wsUrl);

        notificationWs.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'new_message_notification') {
                    // Play sound IF:
                    // 1. It's not the room I'm currently looking at (selectedRoom)
                    // OR
                    // 2. I have no room selected
                    // Note: If I AM looking at the room, the existing chat socket logic handles the sound (or we rely on this one and remove the other? 
                    // Let's rely on this one for "background" and the other for "active" to be safe, BUT duplications might happen.
                    // Better approach: The chat socket logic plays sound if *message received*.
                    // This socket plays sound if *notification received*.

                    // IF selectedRoom === data.room_id, we let the Chat socket handle it (it has better context like scroll).
                    // So here we only play if room_id !== selectedRoom.

                    if (selectedRoom !== data.room_id) {
                        playNotificationSound();
                    }
                }
            } catch (e) {
                console.error('Notification WS error', e);
            }
        };

        return () => {
            notificationWs.close();
        };
    }, [user, selectedRoom]);

    const handleJoinStation = async (station: SupportRoom) => {
        setStationBusyId(station.id);
        try {
            const res = await supportDeskApi.enter(station.id);
            const waiting = res.room?.waiting_chats ?? station.waiting_chats ?? 0;
            await refreshSupportDesk();
            await fetchRooms();
            setDeskToast({
                text: `You joined ${station.name}. ${waiting} waiting ${waiting === 1 ? 'chat' : 'chats'} in queue.`,
                tone: 'success',
                undoStationId: station.id,
            });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to join station.';
            const conflict = msg.toLowerCase().includes('occupied') || msg.toLowerCase().includes('active');
            setDeskToast({
                text: conflict ? 'Someone just took that station.' : msg,
                tone: 'error',
            });
            await refreshSupportDesk();
        } finally {
            setStationBusyId(null);
        }
    };

    const handleLeaveStation = async (station: SupportRoom) => {
        setStationBusyId(station.id);
        try {
            await supportDeskApi.leave(station.id);
            await refreshSupportDesk();
            await fetchRooms();
            setDeskToast({ text: `Left ${station.name}.`, tone: 'success' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to leave station.';
            setDeskToast({ text: msg, tone: 'error' });
        } finally {
            setStationBusyId(null);
        }
    };

    const handleTakeOverStation = async (station: SupportRoom) => {
        setStationBusyId(station.id);
        try {
            await supportDeskApi.takeOver(station.id);
            await refreshSupportDesk();
            await fetchRooms();
            setDeskToast({ text: `Took over ${station.name}.`, tone: 'success' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to take over station.';
            const conflict = msg.toLowerCase().includes('active');
            setDeskToast({
                text: conflict ? 'Someone just took that station.' : msg,
                tone: 'error',
            });
            await refreshSupportDesk();
        } finally {
            setStationBusyId(null);
        }
    };

    const handleJoinAllStations = async () => {
        setStationBusyGlobal(true);
        try {
            const res = await supportDeskApi.joinAll();
            await refreshSupportDesk();
            await fetchRooms();
            setDeskToast({
                text: `Joined ${res.joined.length} ${res.joined.length === 1 ? 'station' : 'stations'}.`,
                tone: 'success',
            });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to start shift.';
            setDeskToast({ text: msg, tone: 'error' });
        } finally {
            setStationBusyGlobal(false);
        }
    };

    const handleLeaveAllStations = async () => {
        setStationBusyGlobal(true);
        try {
            await supportDeskApi.leaveAll();
            setSelectedRoom(null);
            await refreshSupportDesk();
            await fetchRooms();
            setDeskToast({ text: 'Shift ended. You are now off duty.', tone: 'success' });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to end shift.';
            setDeskToast({ text: msg, tone: 'error' });
        } finally {
            setStationBusyGlobal(false);
        }
    };

    useEffect(() => {
        if (!user || user.user_type !== 'staff') return;
        setStaffSortOption(readDeskSortPreference(user.id));
    }, [user]);

    useEffect(() => {
        return () => {
            if (staffListPressTimerRef.current) {
                clearTimeout(staffListPressTimerRef.current);
            }
        };
    }, []);

    const handleStaffSortChange = (next: DeskSortOption) => {
        setStaffSortOption(next);
        if (user?.user_type === 'staff') {
            writeDeskSortPreference(user.id, next);
        }
    };

    const isStaffListInteracting = () =>
        staffListHoveredRef.current
        || staffListFocusedRef.current
        || Date.now() < staffListPressLockUntilRef.current;

    const flushDeferredStaffReorder = () => {
        if (!pendingStaffReorderRef.current) return;
        if (isStaffListInteracting()) return;
        pendingStaffReorderRef.current = false;
        setDisplayedStaffOrderIds(latestFilteredStaffIdsRef.current);
    };

    const handleStaffListPress = () => {
        staffListPressLockUntilRef.current = Date.now() + 1500;
        if (staffListPressTimerRef.current) {
            clearTimeout(staffListPressTimerRef.current);
        }
        staffListPressTimerRef.current = setTimeout(() => {
            staffListPressTimerRef.current = null;
            flushDeferredStaffReorder();
        }, 1550);
    };

    const stationOrderIds = useMemo(
        () => supportRooms.map((s) => s.id),
        [supportRooms],
    );

    const filteredStaffRooms = useMemo(() => {
        if (!user || user.user_type !== 'staff') return [];
        return filterAndSortStaffRooms(rooms, {
            search: staffChatSearch,
            filter: staffChatFilter,
            stationFilterId: staffStationFilter,
            currentUserId: user.id,
            sortOption: staffSortOption,
            stationOrder: stationOrderIds,
        });
    }, [rooms, staffChatFilter, staffChatSearch, staffStationFilter, staffSortOption, stationOrderIds, user]);

    useEffect(() => {
        if (!user || user.user_type !== 'staff') return;
        const nextIds = filteredStaffRooms.map((r) => r.id);
        latestFilteredStaffIdsRef.current = nextIds;
        const criteriaKey = `${user.id}|${staffSortOption}|${staffChatFilter}|${staffStationFilter}|${staffChatSearch}`;
        const criteriaChanged = criteriaKey !== lastStaffCriteriaKeyRef.current;
        if (criteriaChanged || !isStaffListInteracting()) {
            lastStaffCriteriaKeyRef.current = criteriaKey;
            pendingStaffReorderRef.current = false;
            setDisplayedStaffOrderIds(nextIds);
            return;
        }
        pendingStaffReorderRef.current = true;
        setDisplayedStaffOrderIds((prev) => {
            const nextSet = new Set(nextIds);
            const kept = prev.filter((id) => nextSet.has(id));
            const keptSet = new Set(kept);
            const added = nextIds.filter((id) => !keptSet.has(id));
            return [...kept, ...added];
        });
    }, [filteredStaffRooms, staffChatFilter, staffChatSearch, staffSortOption, staffStationFilter, user]);

    const displayedStaffRooms = useMemo(() => {
        if (filteredStaffRooms.length === 0) return [];
        if (displayedStaffOrderIds.length === 0) return filteredStaffRooms;
        const byId = new Map(filteredStaffRooms.map((r) => [r.id, r]));
        const ordered: Room[] = [];
        for (const id of displayedStaffOrderIds) {
            const room = byId.get(id);
            if (room) {
                ordered.push(room);
                byId.delete(id);
            }
        }
        byId.forEach((room) => ordered.push(room));
        return ordered;
    }, [displayedStaffOrderIds, filteredStaffRooms]);

    const groupedStaffRooms = useMemo(() => {
        if (staffSortOption !== 'by_station') return null;
        return groupRoomsByStation(displayedStaffRooms, supportRooms);
    }, [displayedStaffRooms, staffSortOption, supportRooms]);

    const staffFilterCounts = useMemo(() => {
        if (!user || user.user_type !== 'staff') return { all: 0, mine: 0, unanswered: 0 };
        return {
            all: rooms.length,
            mine: rooms.filter((r) => !r.current_handler || r.current_handler.id === user.id).length,
            unanswered: rooms.filter((r) => Boolean(r.awaiting_reply)).length,
        };
    }, [rooms, user]);

    const selectedRoomData = rooms.find(r => r.id === selectedRoom);
    const messageRequestRoomIds = useMemo(
        () => new Set(messageRequestRooms.map((room) => room.id)),
        [messageRequestRooms]
    );
    const directAgentChatCount = rooms.filter((r) => r.room_type === 'direct_agent' && !messageRequestRoomIds.has(r.id)).length;
    const orderedClientRooms = useMemo(() => {
        const supportRoom = rooms.find((r) => r.room_type === 'support');
        const nonSupportRooms = rooms.filter((r) => r.room_type !== 'support' && !messageRequestRoomIds.has(r.id));
        const directRooms = nonSupportRooms.filter((r) => r.room_type === 'direct_agent');
        const groupRooms = nonSupportRooms.filter((r) => r.room_type === 'group');
        const otherNonSupportRooms = nonSupportRooms.filter((r) => r.room_type !== 'direct_agent' && r.room_type !== 'group');

        const sortedDirectRooms = [...directRooms].sort((a, b) => {
            if (user?.user_type === 'agent') {
                const aNeedsReply = needsReply(a);
                const bNeedsReply = needsReply(b);
                if (aNeedsReply !== bNeedsReply) return aNeedsReply ? -1 : 1;
            }
            const aUnread = a.unread_count || 0;
            const bUnread = b.unread_count || 0;
            if (aUnread !== bUnread) return bUnread - aUnread;
            const aTs = a.last_activity ? new Date(a.last_activity).getTime() : 0;
            const bTs = b.last_activity ? new Date(b.last_activity).getTime() : 0;
            return bTs - aTs;
        }).filter((room) => {
            if (user?.user_type !== 'agent') return true;
            if (agentChatFilter === 'needs_reply') return needsReply(room);
            if (agentChatFilter === 'unread') return (room.unread_count || 0) > 0;
            return true;
        });

        const sortedGroupRooms = [...groupRooms].sort((a, b) => {
            const aUnread = a.unread_count || 0;
            const bUnread = b.unread_count || 0;
            if (aUnread !== bUnread) return bUnread - aUnread;
            const aTs = a.last_activity ? new Date(a.last_activity).getTime() : 0;
            const bTs = b.last_activity ? new Date(b.last_activity).getTime() : 0;
            return bTs - aTs;
        });

        const combined = [...sortedDirectRooms, ...sortedGroupRooms, ...otherNonSupportRooms];
        return supportRoom ? [supportRoom, ...combined] : combined;
    }, [rooms, user?.user_type, user?.id, agentChatFilter, messageRequestRoomIds]);

    const renderRoomListButton = (room: Room, onSelect?: () => void) => {
        const displayName = user?.user_type === 'staff'
            ? (room.client ? room.client.username : room.name)
            : roomDisplayName(room);
        const initial = displayName.charAt(0).toUpperCase();
        const isPlayer = user?.user_type === 'player';
        const unread = room.unread_count || 0;
        const counterpartImage = isPlayer && room.room_type === 'direct_agent'
            ? resolveProfileImageUrl(room.counterpart || null)
            : null;
        const isDirectOnline = room.room_type === 'direct_agent' && room.counterpart?.presence_status === 'ONLINE';
        const previewText = isPlayer
            ? (formatPreviewWithSender(room.last_message_preview, room.last_message_sender_id === user?.id) || roomSubtitle(room))
            : (user?.user_type === 'staff'
                ? 'Support chat'
                : `${roomSubtitle(room)}${user?.user_type === 'agent' && needsReply(room) ? ' • Needs reply' : ''}`);

        return (
            <button
                key={room.id}
                type="button"
                className={`${styles.roomButton} ${selectedRoom === room.id ? styles.active : ''} ${isPlayer ? styles.playerRoomButton : ''}`}
                onClick={() => {
                    switchToRoom(room.id, true);
                    onSelect?.();
                }}
            >
                <div className={styles.roomAvatar}>
                    {counterpartImage ? (
                        <img src={counterpartImage} alt={displayName} className={styles.roomAvatarImg} />
                    ) : (
                        initial
                    )}
                    {isPlayer && room.room_type === 'direct_agent' && isDirectOnline && (
                        <span className={styles.playerOnlineDot} aria-hidden="true" />
                    )}
                    {room.room_type === 'group' && (
                        <span className={styles.roomTypeBadge} title="Group chat" aria-label="Group chat">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                <circle cx="9" cy="7" r="4" />
                                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                            </svg>
                        </span>
                    )}
                </div>

                <div className={styles.roomInfo}>
                    <div className={styles.roomName}>
                        {displayName}
                    </div>
                    <div className={`${styles.roomSubtext} ${isPlayer && unread > 0 ? styles.playerRoomSubtextUnread : ''}`}>
                        {previewText}
                    </div>
                </div>

                <div className={styles.roomMeta}>
                    {isPlayer && room.last_activity && (
                        <span className={`${styles.playerRoomTime} ${unread > 0 ? styles.playerRoomTimeUnread : ''}`}>
                            {formatRelativeTime(room.last_activity)}
                        </span>
                    )}
                    {unread > 0 ? (
                        <span className={`${styles.unreadBadge} ${isPlayer ? styles.playerUnreadBadge : ''}`}>
                            {unread > 99 ? '99+' : unread}
                        </span>
                    ) : null}
                </div>
            </button>
        );
    };
    const renderMessageRequestItem = (room: Room, onSelect?: () => void) => {
        const displayName = roomDisplayName(room);
        const isPlayer = user?.user_type === 'player';
        const incoming = room.message_request_direction === 'incoming';
        const subtitle = isPlayer
            ? (incoming ? 'wants to chat' : 'Pending request')
            : (incoming ? 'Incoming message request' : 'Pending request (outgoing)');
        const avatarImg = isPlayer ? resolveProfileImageUrl(room.counterpart || null) : null;

        if (isPlayer) {
            return (
                <div key={`request-${room.id}`} className={styles.playerRequestCard}>
                    <button
                        type="button"
                        className={styles.playerRequestMain}
                        onClick={() => {
                            switchToRoom(room.id, true);
                            onSelect?.();
                        }}
                    >
                        <div className={styles.roomAvatar}>
                            {avatarImg ? (
                                <img src={avatarImg} alt={displayName} className={styles.roomAvatarImg} />
                            ) : (
                                displayName.charAt(0).toUpperCase()
                            )}
                        </div>
                        <div className={styles.roomInfo}>
                            <div className={styles.roomName}>{displayName}</div>
                            <div className={styles.roomSubtext}>{subtitle}</div>
                        </div>
                    </button>
                    {incoming && (
                        <div className={styles.playerRequestBtns}>
                            <button
                                type="button"
                                className={styles.playerRequestAcceptBtn}
                                onClick={() => respondToMessageRequest(room.id, 'accept')}
                                disabled={requestActionRoomId === room.id}
                            >
                                {requestActionRoomId === room.id ? '...' : 'Accept'}
                            </button>
                            <button
                                type="button"
                                className={styles.playerRequestRejectBtn}
                                onClick={() => respondToMessageRequest(room.id, 'reject')}
                                disabled={requestActionRoomId === room.id}
                                aria-label={`Reject message request from ${displayName}`}
                                title="Reject"
                            >
                                ×
                            </button>
                        </div>
                    )}
                </div>
            );
        }

        return (
            <div key={`request-${room.id}`} className={styles.messageRequestCard}>
                <button
                    className={`${styles.roomButton} ${selectedRoom === room.id ? styles.active : ''}`}
                    onClick={() => {
                        switchToRoom(room.id, true);
                        onSelect?.();
                    }}
                >
                    <div className={styles.roomAvatar}>
                        {displayName.charAt(0).toUpperCase()}
                    </div>

                    <div className={styles.roomInfo}>
                        <div className={styles.roomName}>{displayName}</div>
                        <div className={styles.roomSubtext}>{subtitle}</div>
                    </div>

                    <div className={styles.roomMeta}>
                        {room.unread_count && room.unread_count > 0 ? (
                            <span className={styles.unreadBadge}>{room.unread_count}</span>
                        ) : null}
                    </div>
                </button>
                {incoming && (
                    <div className={styles.messageRequestActions}>
                        <button
                            className={styles.messageRequestRejectBtn}
                            onClick={() => respondToMessageRequest(room.id, 'reject')}
                            disabled={requestActionRoomId === room.id}
                        >
                            {requestActionRoomId === room.id ? 'Processing...' : 'Reject'}
                        </button>
                        <button
                            className={styles.messageRequestAcceptBtn}
                            onClick={() => respondToMessageRequest(room.id, 'accept')}
                            disabled={requestActionRoomId === room.id}
                        >
                            {requestActionRoomId === room.id ? 'Processing...' : 'Accept'}
                        </button>
                    </div>
                )}
            </div>
        );
    };
    const agentSupportRoom = user?.user_type === 'agent'
        ? orderedClientRooms.find((room) => room.room_type === 'support')
        : undefined;
    const agentOtherRooms = user?.user_type === 'agent'
        ? orderedClientRooms.filter((room) => room.room_type !== 'support')
        : [];
    const agentDirectRooms = user?.user_type === 'agent'
        ? agentOtherRooms.filter((room) => room.room_type === 'direct_agent')
        : [];
    const agentGroupRooms = user?.user_type === 'agent'
        ? agentOtherRooms.filter((room) => room.room_type === 'group')
        : [];
    const clientSupportRoom = user?.user_type !== 'staff'
        ? orderedClientRooms.find((room) => room.room_type === 'support')
        : undefined;
    const clientDirectRooms = user?.user_type !== 'staff'
        ? orderedClientRooms.filter((room) => room.room_type === 'direct_agent')
        : [];
    const clientGroupRooms = user?.user_type !== 'staff'
        ? orderedClientRooms.filter((room) => room.room_type === 'group')
        : [];
    // Direct chats and groups interleaved by recency (not grouped by type) -
    // used by the mobile "Chats" switcher, which shows one clean list
    // instead of separate headered sections.
    const clientCombinedChats = [...clientDirectRooms, ...clientGroupRooms].sort((a, b) => {
        const aTs = a.last_activity ? new Date(a.last_activity).getTime() : 0;
        const bTs = b.last_activity ? new Date(b.last_activity).getTime() : 0;
        return bTs - aTs;
    });

    if (authLoading || !user) {
        return (
            <DashboardLayout>
                <main className={styles.main}>
                    <div className={styles.container}>
                        <div className={styles.loading}>
                            <div className="spinner"></div>
                        </div>
                    </div>
                </main>
            </DashboardLayout>
        );
    }

    const isStaffMobile = user.user_type === 'staff' && isMobileViewport;
    const isStaffMobileList = isStaffMobile && mySupportRooms.length > 0 && staffMobileView === 'list';
    const isStaffMobileChat = isStaffMobile && mySupportRooms.length > 0 && staffMobileView === 'chat';

    return (
        <DashboardLayout>
            <main
                className={`${styles.main} ${isStaffMobile ? styles.staffMobileMain : ''}`}
                onClick={initAudio}
                onTouchStart={initAudio}
            >
                <div className={`${styles.container} ${isStaffMobile ? styles.staffMobileContainer : ''}`}>
                    {user.user_type === 'staff' && !isStaffMobileChat && (
                        <div className={styles.staffDeskHeaderWrap}>
                            <div className={styles.staffDeskTitleRow}>
                                <h1 className={styles.staffDeskTitle}>Support desk</h1>
                                <span className={styles.staffDeskLive}>
                                    Live · updated every 5s
                                </span>
                            </div>
                            <StationBar
                                stations={supportRooms}
                                summary={supportSummary}
                                currentUserId={user.id}
                                busyStationId={stationBusyId}
                                busyGlobal={stationBusyGlobal}
                                toast={deskToast}
                                onDismissToast={() => setDeskToast(null)}
                                onJoinStation={handleJoinStation}
                                onLeaveStation={handleLeaveStation}
                                onTakeOverStation={handleTakeOverStation}
                                onLeaveAll={handleLeaveAllStations}
                            />
                        </div>
                    )}

                    {user.user_type === 'staff' && mySupportRooms.length === 0 ? (
                        <div className={isStaffMobile ? styles.staffMobileScrollPane : undefined}>
                            <OffDutyPanel
                                stations={supportRooms}
                                summary={supportSummary}
                                busyStationId={stationBusyId}
                                busyGlobal={stationBusyGlobal}
                                onJoinAll={handleJoinAllStations}
                                onJoinStation={handleJoinStation}
                                onTakeOverStation={handleTakeOverStation}
                            />
                        </div>
                    ) : (
                    <div
                        className={`${styles.chatContainer} ${
                            isStaffMobile
                                ? styles.staffMobileDeskContainer
                                : user.user_type !== 'staff' || isMobileViewport
                                  ? styles.clientLayout
                                  : styles.staffDeskGrid
                        }`}
                    >
                        {(!isMobileViewport || isStaffMobileList) && (
                            <div
                                className={`${styles.roomList} glass ${
                                    isStaffMobileList ? styles.staffMobileListPane : ''
                                } ${!showRoomList && user.user_type !== 'staff' ? styles.hidden : ''}`}
                            >
                                {user.user_type === 'staff' ? (
                                    <StaffChatListHeader
                                        search={staffChatSearch}
                                        onSearchChange={setStaffChatSearch}
                                        filter={staffChatFilter}
                                        onFilterChange={setStaffChatFilter}
                                        stationFilterId={staffStationFilter}
                                        onStationFilterChange={setStaffStationFilter}
                                        sortOption={staffSortOption}
                                        onSortChange={handleStaffSortChange}
                                        myStations={mySupportRooms}
                                        counts={staffFilterCounts}
                                    />
                                ) : (
                                <div className={styles.clientRoomHeader}>
                                    <h2>Chats</h2>
                                    {/* <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                                        {user.user_type === 'player' && (
                                            <button
                                                className={styles.findAgentsBtn}
                                                onClick={() => setAgentSearchOpen(true)}
                                            >
                                                Find Agents
                                            </button>
                                        )}
                                    </div> */}
                                </div>
                                )}
                                <div className={styles.rooms}>
                                    {user.user_type === 'agent' ? (
                                        <>
                                            {agentSupportRoom ? (
                                                renderRoomListButton(agentSupportRoom)
                                            ) : (
                                                <div className={styles.noRooms}>Support chat unavailable</div>
                                            )}

                                            <div className={styles.agentChatsHeader}>Message Requests</div>
                                            {messageRequestRooms.length > 0 ? (
                                                messageRequestRooms.map((room) => renderMessageRequestItem(room))
                                            ) : (
                                                <div className={styles.noRooms}>No message requests</div>
                                            )}

                                            <div className={styles.agentChatsHeader}>Chats</div>
                                            {directAgentChatCount > 0 && (
                                                <div className={styles.agentFilterRow}>
                                                    <button
                                                        className={`${styles.agentFilterPill} ${agentChatFilter === 'all' ? styles.activeFilter : ''}`}
                                                        onClick={() => setAgentChatFilter('all')}
                                                    >
                                                        All
                                                    </button>
                                                    <button
                                                        className={`${styles.agentFilterPill} ${agentChatFilter === 'needs_reply' ? styles.activeFilter : ''}`}
                                                        onClick={() => setAgentChatFilter('needs_reply')}
                                                    >
                                                        Needs Reply
                                                    </button>
                                                    <button
                                                        className={`${styles.agentFilterPill} ${agentChatFilter === 'unread' ? styles.activeFilter : ''}`}
                                                        onClick={() => setAgentChatFilter('unread')}
                                                    >
                                                        Unread
                                                    </button>
                                                </div>
                                            )}
                                            {agentDirectRooms.length > 0 ? (
                                                agentDirectRooms.map((room) => renderRoomListButton(room))
                                            ) : (
                                                <div className={styles.noRooms}>No direct chats</div>
                                            )}
                                            <div className={styles.agentChatsHeader}>Groups</div>
                                            <div className={styles.agentFilterRow}>
                                                <button
                                                    className={styles.agentFilterPill}
                                                    onClick={() => setGroupDiscoverOpen(true)}
                                                >
                                                    Browse
                                                </button>
                                                <button
                                                    className={styles.agentFilterPill}
                                                    onClick={() => setCreateGroupOpen(true)}
                                                >
                                                    New
                                                </button>
                                                <button
                                                    className={styles.agentFilterPill}
                                                    onClick={openGroupRequests}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                                                >
                                                    Requests
                                                    {pendingGroupRequestCount > 0 && (
                                                        <span className={styles.unreadBadge} style={{ minWidth: '16px', height: '16px', fontSize: '0.62rem', padding: '0 4px', marginTop: 0 }}>
                                                            {pendingGroupRequestCount}
                                                        </span>
                                                    )}
                                                </button>
                                            </div>
                                            {agentGroupRooms.length > 0 ? (
                                                agentGroupRooms.map((room) => renderRoomListButton(room))
                                            ) : (
                                                <div className={styles.noRooms}>No groups</div>
                                            )}
                                        </>
                                    ) : user.user_type === 'player' ? (
                                        (() => {
                                            const q = playerSearchQuery.trim().toLowerCase();
                                            const matchesPlayerRoom = (r: Room) => {
                                                if (!q) return true;
                                                const name = roomDisplayName(r).toLowerCase();
                                                const preview = (r.last_message_preview || roomSubtitle(r)).toLowerCase();
                                                return name.includes(q) || preview.includes(q);
                                            };
                                            const filteredRequests = messageRequestRooms.filter(matchesPlayerRoom);
                                            const filteredDirect = clientDirectRooms.filter(matchesPlayerRoom);
                                            const filteredGroups = clientGroupRooms.filter(matchesPlayerRoom);
                                            const hasNoChatsOrGroups = clientDirectRooms.length === 0 && clientGroupRooms.length === 0;
                                            const hasSearchNoResults = Boolean(q) && filteredRequests.length === 0 && filteredDirect.length === 0 && filteredGroups.length === 0;

                                            return (
                                                <>
                                                    {clientSupportRoom && (
                                                        <PlayerSupportCard
                                                            room={clientSupportRoom}
                                                            selected={selectedRoom === clientSupportRoom.id}
                                                            onClick={() => switchToRoom(clientSupportRoom.id, true)}
                                                        />
                                                    )}

                                                    <div className={styles.playerSearchWrap}>
                                                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                            <circle cx="11" cy="11" r="8" />
                                                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                                        </svg>
                                                        <input
                                                            type="search"
                                                            value={playerSearchQuery}
                                                            onChange={(e) => setPlayerSearchQuery(e.target.value)}
                                                            placeholder="Search chats..."
                                                            aria-label="Search chats"
                                                            className={styles.playerSearchInput}
                                                        />
                                                    </div>

                                                    {filteredRequests.length > 0 && (
                                                        <div ref={messageRequestsSectionRef} tabIndex={-1} className={styles.playerSection}>
                                                            <div className={styles.playerSectionHeader}>
                                                                <span>Message requests</span>
                                                                <span className={styles.playerSectionCount}>{filteredRequests.length}</span>
                                                            </div>
                                                            {filteredRequests.map((room) => renderMessageRequestItem(room))}
                                                        </div>
                                                    )}

                                                    {filteredDirect.length > 0 && (
                                                        <div className={styles.playerSection}>
                                                            <div className={styles.playerSectionHeader}>
                                                                <span>Chats</span>
                                                            </div>
                                                            {filteredDirect.map((room) => renderRoomListButton(room))}
                                                        </div>
                                                    )}

                                                    {filteredGroups.length > 0 && (
                                                        <div className={styles.playerSection}>
                                                            <div className={styles.playerSectionHeader}>
                                                                <span>Groups</span>
                                                                <button
                                                                    type="button"
                                                                    className={styles.playerBrowsePill}
                                                                    onClick={() => setGroupDiscoverOpen(true)}
                                                                >
                                                                    Browse
                                                                </button>
                                                            </div>
                                                            {filteredGroups.map((room) => renderRoomListButton(room))}
                                                        </div>
                                                    )}

                                                    {hasSearchNoResults && (
                                                        <div className={styles.playerEmptyListCard}>
                                                            <p>No chats match &ldquo;{playerSearchQuery.trim()}&rdquo;.</p>
                                                        </div>
                                                    )}

                                                    {!q && hasNoChatsOrGroups && (
                                                        <div className={styles.playerEmptyListCard}>
                                                            <p>No chats yet. Add friends from Connections, or join a group.</p>
                                                            <button
                                                                type="button"
                                                                className={styles.playerBrowseBtn}
                                                                onClick={() => setGroupDiscoverOpen(true)}
                                                            >
                                                                Browse groups
                                                            </button>
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()
                                    ) : user.user_type === 'staff' ? (
                                        <div
                                            className={styles.staffRoomsRegion}
                                            onMouseEnter={() => {
                                                staffListHoveredRef.current = true;
                                            }}
                                            onMouseLeave={() => {
                                                staffListHoveredRef.current = false;
                                                flushDeferredStaffReorder();
                                            }}
                                            onFocus={() => {
                                                staffListFocusedRef.current = true;
                                            }}
                                            onBlur={(e) => {
                                                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                                                    staffListFocusedRef.current = false;
                                                    flushDeferredStaffReorder();
                                                }
                                            }}
                                            onPointerDown={handleStaffListPress}
                                        >
                                            {displayedStaffRooms.length > 0 ? (
                                                groupedStaffRooms ? (
                                                    groupedStaffRooms.map((group) => (
                                                        <div key={group.key} className={styles.staffStationGroup}>
                                                            <div className={styles.staffStationGroupHeader}>
                                                                <span className={styles.staffStationGroupName}>{group.name}</span>
                                                                <span className={styles.staffStationGroupCount}>{group.rooms.length}</span>
                                                            </div>
                                                            {group.rooms.map((room) => (
                                                                <StaffChatRow
                                                                    key={room.id}
                                                                    room={room}
                                                                    selected={selectedRoom === room.id}
                                                                    currentUserId={user.id}
                                                                    onClick={() => switchToRoom(room.id)}
                                                                />
                                                            ))}
                                                        </div>
                                                    ))
                                                ) : (
                                                    displayedStaffRooms.map((room) => (
                                                        <StaffChatRow
                                                            key={room.id}
                                                            room={room}
                                                            selected={selectedRoom === room.id}
                                                            currentUserId={user.id}
                                                            onClick={() => switchToRoom(room.id)}
                                                        />
                                                    ))
                                                )
                                            ) : (
                                                <div className={styles.noRooms}>No matching chats</div>
                                            )}
                                        </div>
                                    ) : orderedClientRooms.length > 0 ? (
                                        orderedClientRooms.map((room) => renderRoomListButton(room))
                                    ) : (
                                        <div className={styles.noRooms}>No active chats</div>
                                    )}
                                </div>
                            </div>
                        )}

                        {!isStaffMobileList && (
                        <div className={`${styles.chatArea} glass ${isStaffMobileChat ? styles.staffMobileChatPane : ''} ${user.user_type === 'player' ? styles.playerChatArea : ''}`}>
                            {user.user_type === 'player' && !selectedRoomData ? (
                                <PlayerEmptyState
                                    isStaffOnline={Boolean(clientSupportRoom?.is_staff_online || clientSupportRoom?.current_handler)}
                                    hasMessageRequests={messageRequestRooms.length > 0}
                                    messageRequestCount={messageRequestRooms.length}
                                    onOpenSupport={() => {
                                        if (clientSupportRoom) {
                                            switchToRoom(clientSupportRoom.id, true);
                                        } else {
                                            void handleStartNewSupportChat();
                                        }
                                    }}
                                    onSelectTopic={handleSelectSupportTopic}
                                    onBrowseGroups={() => setGroupDiscoverOpen(true)}
                                    onFocusMessageRequests={() => {
                                        messageRequestsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                        messageRequestsSectionRef.current?.focus();
                                    }}
                                />
                            ) : (
                            <>
                            <div className={styles.chatHeader}>
                                {/* Left Side: Title & Back Button */}
                                <div className={styles.chatHeaderTitleWrap}>
                                    {/* Back Button for non-staff */}
                                    {user.user_type !== 'staff' && !isMobileViewport && (
                                        <button
                                            type="button"
                                            className={styles.backButton}
                                            onClick={() => setShowRoomList(true)}
                                            aria-label="Show chat list"
                                        >
                                            ←
                                        </button>
                                    )}
                                    {/* Mobile: back to list (staff -> in-page list screen, non-staff -> /chats) */}
                                    {isMobileViewport && (
                                        <button
                                            type="button"
                                            className={user.user_type === 'player' ? styles.playerMobileBackBtn : styles.mobileBackButton}
                                            onClick={() => {
                                                if (user.user_type === 'staff') {
                                                    setStaffMobileView('list');
                                                } else {
                                                    router.push('/chats');
                                                }
                                            }}
                                            aria-label="Back to chat list"
                                        >
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M15 18l-6-6 6-6" />
                                            </svg>
                                        </button>
                                    )}
                                    {user.user_type === 'player' && selectedRoomData ? (
                                        (() => {
                                            const headerName = roomDisplayName(selectedRoomData);
                                            const isSupport = selectedRoomData.room_type === 'support';
                                            const isDirect = selectedRoomData.room_type === 'direct_agent';
                                            const isGroup = selectedRoomData.room_type === 'group';
                                            const headerImg = isSupport
                                                ? '/icon-192.png'
                                                : isDirect
                                                    ? resolveProfileImageUrl(selectedRoomData.counterpart || null)
                                                    : null;
                                            const supportOnline = Boolean(selectedRoomData.is_staff_online || selectedRoomData.current_handler);
                                            const directOnline = selectedRoomData.counterpart?.presence_status === 'ONLINE';
                                            let statusDotClass = styles.headerDotOffline;
                                            let statusLabel = '';
                                            if (isSupport) {
                                                if (supportOnline) {
                                                    statusDotClass = styles.headerDotOnline;
                                                    statusLabel = selectedRoomData.queue_name
                                                        ? `Online · ${selectedRoomData.queue_name}`
                                                        : 'Online · Support';
                                                } else {
                                                    statusDotClass = styles.headerDotAway;
                                                    statusLabel = 'Away · replies may be delayed';
                                                }
                                            } else if (isDirect) {
                                                statusDotClass = directOnline ? styles.headerDotOnline : styles.headerDotOffline;
                                                statusLabel = directOnline ? 'Online' : 'Offline';
                                            } else if (isGroup) {
                                                const memberCount = selectedRoomData.group_member_count || selectedRoomData.participant_count || 0;
                                                statusLabel = `${memberCount} members`;
                                            }
                                            return (
                                                <div className={styles.playerHeaderIdentity}>
                                                    <div className={styles.playerHeaderAvatar}>
                                                        {headerImg ? (
                                                            <img src={headerImg} alt={headerName} className={styles.playerHeaderAvatarImg} />
                                                        ) : (
                                                            <span>{headerName.charAt(0).toUpperCase()}</span>
                                                        )}
                                                    </div>
                                                    <div className={styles.playerHeaderText}>
                                                        <h2 className={styles.chatHeaderTitle}>{headerName}</h2>
                                                        {statusLabel && (
                                                            <div className={styles.playerHeaderStatus}>
                                                                {!isGroup && <span className={`${styles.headerStatusDot} ${statusDotClass}`} aria-hidden="true" />}
                                                                <span>{statusLabel}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })()
                                    ) : (
                                        <h2 className={styles.chatHeaderTitle}>
                                            {user.user_type === 'staff'
                                                ? (selectedRoomData
                                                    ? (selectedRoomData.client ? `${selectedRoomData.client.username}` : selectedRoomData.name)
                                                    : 'Select a chat')
                                                : (selectedRoomData ? roomDisplayName(selectedRoomData) : 'Select a chat')}
                                        </h2>
                                    )}
                                </div>

                                {/* Right Side: Actions & Status */}
                                <div className={styles.chatHeaderActions}>
                                    {user.user_type === 'staff' && selectedRoomData && (
                                        <button
                                            type="button"
                                            className={styles.headerActionBtn}
                                            onClick={() => setContextSheetOpen(true)}
                                            aria-label="Open player context"
                                        >
                                            Info
                                        </button>
                                    )}
                                    {isMobileViewport && user.user_type !== 'staff' && (
                                        <button
                                            className={styles.headerActionBtn}
                                            onClick={() => setChatSwitcherOpen(true)}
                                        >
                                            Chats
                                        </button>
                                    )}
                                    {/* Close Chat button disabled for now 
                                    {user.user_type === 'staff' && selectedRoomData && (
                                        <button
                                            onClick={closeChat}
                                            style={{
                                                padding: '0.25rem 0.75rem',
                                                fontSize: '0.8rem',
                                                backgroundColor: '#ef4444',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '4px',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Close Chat
                                        </button>
                                    )}
                                    */}

                                    {/* Switch Station for Clients */}
                                    {user.user_type !== 'staff' && selectedRoomData?.can_switch_station && !isMobileViewport && (
                                        <button
                                            onClick={handleSwitchStation}
                                            style={{
                                                padding: '0.3rem 0.8rem',
                                                fontSize: '0.8rem',
                                                backgroundColor: 'var(--color-bg-tertiary)',
                                                color: 'var(--color-text-primary)',
                                                border: '1px solid var(--color-border)',
                                                borderRadius: '20px',
                                                cursor: 'pointer',
                                                fontWeight: 500,
                                                whiteSpace: 'nowrap'
                                            }}
                                            title="Switch to another support agent"
                                        >
                                            Switch Station ⇄
                                        </button>
                                    )}
                                    {user.user_type === 'agent' && selectedRoomData?.room_type === 'direct_agent' && !isMobileViewport && (
                                        <>
                                            <button
                                                onClick={openQuickReplies}
                                                className={styles.headerActionBtn}
                                                title="Quick replies"
                                            >
                                                Replies
                                            </button>
                                            <button
                                                onClick={openInternalNote}
                                                className={styles.headerActionBtn}
                                                title="Internal notes"
                                            >
                                                Notes
                                            </button>
                                            <button
                                                onClick={closeChat}
                                                className={styles.resolveBtn}
                                                title="Resolve chat"
                                            >
                                                Resolve
                                            </button>
                                        </>
                                    )}
                                    {user.user_type === 'agent' && selectedRoomData?.room_type === 'group' && selectedRoomData.user_is_group_admin && !isMobileViewport && (
                                        <>
                                            <button
                                                onClick={openGroupMembers}
                                                className={styles.headerActionBtn}
                                                title="Open group members"
                                            >
                                                Members
                                            </button>
                                            <button
                                                onClick={() => setDeleteGroupModalOpen(true)}
                                                className={styles.resolveBtn}
                                                title="Delete group"
                                            >
                                                Delete Group
                                            </button>
                                        </>
                                    )}
                                    {user.user_type === 'player' && selectedRoomData?.room_type === 'group' && !isMobileViewport && (
                                        <button
                                            onClick={() => setLeaveGroupModalOpen(true)}
                                            className={styles.resolveBtn}
                                            title="Leave group"
                                        >
                                            Leave Group
                                        </button>
                                    )}
                                    {user.user_type !== 'staff' && isMobileViewport && selectedRoomData && (
                                        selectedRoomData.can_switch_station
                                        || (user.user_type === 'agent' && selectedRoomData.room_type === 'direct_agent')
                                        || (user.user_type === 'agent' && selectedRoomData.room_type === 'group' && selectedRoomData.user_is_group_admin)
                                        || (user.user_type === 'player' && selectedRoomData.room_type === 'group')
                                    ) && (
                                        <div className={styles.mobileOptionsWrapper}>
                                            <button
                                                className={styles.mobileOptionsTrigger}
                                                onClick={() => setMobileOptionsOpen((prev) => !prev)}
                                                title="Chat options"
                                            >
                                                ⋮
                                            </button>
                                            {mobileOptionsOpen && (
                                                <div className={styles.mobileOptionsMenu}>
                                                    {selectedRoomData.can_switch_station && (
                                                        <button
                                                            className={styles.mobileOptionsItem}
                                                            onClick={() => {
                                                                setMobileOptionsOpen(false);
                                                                handleSwitchStation();
                                                            }}
                                                        >
                                                            Switch Station
                                                        </button>
                                                    )}
                                                    {user.user_type === 'agent' && selectedRoomData.room_type === 'direct_agent' && (
                                                        <>
                                                            <button
                                                                className={styles.mobileOptionsItem}
                                                                onClick={() => {
                                                                    setMobileOptionsOpen(false);
                                                                    openQuickReplies();
                                                                }}
                                                            >
                                                                Replies
                                                            </button>
                                                            <button
                                                                className={styles.mobileOptionsItem}
                                                                onClick={() => {
                                                                    setMobileOptionsOpen(false);
                                                                    openInternalNote();
                                                                }}
                                                            >
                                                                Notes
                                                            </button>
                                                            <button
                                                                className={styles.mobileOptionsItem}
                                                                onClick={() => {
                                                                    setMobileOptionsOpen(false);
                                                                    closeChat();
                                                                }}
                                                            >
                                                                Resolve
                                                            </button>
                                                        </>
                                                    )}
                                                    {user.user_type === 'agent' && selectedRoomData.room_type === 'group' && selectedRoomData.user_is_group_admin && (
                                                        <>
                                                            <button
                                                                className={styles.mobileOptionsItem}
                                                                onClick={() => {
                                                                    setMobileOptionsOpen(false);
                                                                    openGroupMembers();
                                                                }}
                                                            >
                                                                Members
                                                            </button>
                                                            <button
                                                                className={`${styles.mobileOptionsItem} ${styles.mobileOptionsDanger}`}
                                                                onClick={() => {
                                                                    setMobileOptionsOpen(false);
                                                                    setDeleteGroupModalOpen(true);
                                                                }}
                                                            >
                                                                Delete Group
                                                            </button>
                                                        </>
                                                    )}
                                                    {user.user_type === 'player' && selectedRoomData.room_type === 'group' && (
                                                        <button
                                                            className={`${styles.mobileOptionsItem} ${styles.mobileOptionsDanger}`}
                                                            onClick={() => {
                                                                setMobileOptionsOpen(false);
                                                                setLeaveGroupModalOpen(true);
                                                            }}
                                                        >
                                                            Leave Group
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    {user.user_type === 'player' ? (
                                        <div
                                            className={`${styles.playerConnPill} ${isConnected ? styles.playerConnOnline : styles.playerConnOffline}`}
                                            role="status"
                                            aria-label={isConnected ? 'Connected' : 'Reconnecting'}
                                            title={isConnected ? 'Connected' : 'Reconnecting'}
                                        >
                                            <span className={isConnected ? styles.connected : styles.disconnected} aria-hidden="true" />
                                            <span className={styles.playerConnLabel}>
                                                {isConnected ? 'Connected' : 'Reconnecting'}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className={styles.status}>
                                            <span className={isConnected ? styles.connected : styles.disconnected} title={isConnected ? 'Connected' : 'Disconnected'}></span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Conversation Status Banner (Player: priority closed > reconnecting > queue > away; Agent: existing away banner) */}
                            {user.user_type === 'player' && selectedRoomData ? (
                                selectedRoomData.status !== 'OPEN' ? (
                                    <div className={`${styles.playerBanner} ${styles.playerBannerClosed}`} role="status">
                                        <span>This chat was closed by support. Start a new chat if you still need help.</span>
                                        <button
                                            type="button"
                                            className={styles.playerBannerActionBtn}
                                            onClick={handleStartNewSupportChat}
                                            disabled={isReopeningSupport}
                                        >
                                            {isReopeningSupport ? 'Starting…' : 'Start new chat'}
                                        </button>
                                    </div>
                                ) : !isConnected ? (
                                    <div className={`${styles.playerBanner} ${styles.playerBannerReconnecting}`} role="status">
                                        <span className={styles.playerBannerSpinner} aria-hidden="true" />
                                        <span>Reconnecting… Messages you type will send once you&apos;re back online.</span>
                                    </div>
                                ) : selectedRoomData.room_type === 'support' && typeof selectedRoomData.queue_position === 'number' && selectedRoomData.queue_position > 0 ? (
                                    <div className={`${styles.playerBanner} ${styles.playerBannerQueue}`} role="status">
                                        <span>You&apos;re #{selectedRoomData.queue_position} in line.</span>
                                    </div>
                                ) : selectedRoomData.room_type === 'support' && !selectedRoomData.current_handler && !selectedRoomData.is_staff_online ? (
                                    <div className={`${styles.playerBanner} ${styles.playerBannerAway}`} role="status">
                                        <span>Our team is away right now. Leave your message and we&apos;ll reply as soon as someone is back.</span>
                                    </div>
                                ) : null
                            ) : (
                                user.user_type !== 'staff'
                                    && selectedRoomData
                                    && selectedRoomData.room_type === 'support'
                                    && (!selectedRoomData.current_handler && !selectedRoomData.is_staff_online) && (
                                    <div className={styles.awayMessageBanner}>
                                        All our staffs are away right now. Your messages might take some time to be responded.
                                    </div>
                                )
                            )}

                            {/* Pinned Messages Header - Show if any pinned messages exists in current room */}
                            {unifiedMessages.some(m => m.is_pinned && !m.is_deleted) && (
                                user.user_type === 'player' ? (
                                    (() => {
                                        const latestPinned = unifiedMessages.filter(m => m.is_pinned && !m.is_deleted).slice(-1)[0];
                                        if (!latestPinned) return null;
                                        return (
                                            <button
                                                type="button"
                                                className={styles.playerPinnedBar}
                                                onClick={() => handleJumpToMessage(latestPinned.id)}
                                                aria-label={`Jump to pinned message from ${latestPinned.sender.username}`}
                                            >
                                                <svg className={styles.playerPinnedIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <line x1="12" y1="17" x2="12" y2="22" />
                                                    <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
                                                </svg>
                                                <span className={styles.playerPinnedText}>
                                                    <strong>{latestPinned.sender.username}:</strong> {latestPinned.content}
                                                </span>
                                            </button>
                                        );
                                    })()
                                ) : (
                                    <div className={styles.pinnedMessagesBar}>
                                        <div className={styles.pinnedIcon}>📌</div>
                                        <div className={styles.pinnedContent}>
                                            {unifiedMessages.filter(m => m.is_pinned && !m.is_deleted).map(m => (
                                                <div key={m.id} className={styles.pinnedItem} onClick={() => handleJumpToMessage(m.id)}>
                                                    <span className={styles.pinnedSender}>{m.sender.username}: </span>
                                                    {m.content.substring(0, 50)}{m.content.length > 50 ? '...' : ''}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )
                            )}

                            {/* Scroll to Bottom / Jump to Latest Pill */}
                            {(hasMoreNewer || hasNewWhileScrolledUp) && (
                                <button
                                    type="button"
                                    className={styles.jumpToLatestPill}
                                    onClick={() => {
                                        if (hasMoreNewer) {
                                            scrollToBottom();
                                        } else {
                                            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                                        }
                                        setHasNewWhileScrolledUp(false);
                                    }}
                                    aria-label="Jump to latest messages"
                                >
                                    <span>Jump to latest</span>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <polyline points="6 9 12 15 18 9" />
                                    </svg>
                                </button>
                            )}

                            <div
                                className={styles.messagesContainer}
                                ref={messagesContainerRef}
                                onScroll={handleScroll}
                            >
                                <div className={styles.messagesList}>
                                    {isFetchingMore && (
                                        <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--color-text-secondary)' }}>
                                            <div className="spinner-small" style={{ display: 'inline-block', marginRight: '0.5rem' }}></div>
                                            Loading previous messages...
                                        </div>
                                    )}
                                    {unifiedMessages.map((msg, index) => {
                                        const prevMsg = unifiedMessages[index - 1];
                                        const startsNewDay = !prevMsg || !isSameCalendarDay(prevMsg.timestamp, msg.timestamp);
                                        const dayDivider = startsNewDay ? (
                                            <div className={styles.dateDivider} role="separator" aria-label={formatDayLabel(msg.timestamp)}>
                                                <span>{formatDayLabel(msg.timestamp)}</span>
                                            </div>
                                        ) : null;

                                        if (msg.is_deleted) {
                                            // Render deleted placeholder? Or hide?
                                            // Let's render a simpler deleted placeholder
                                            return (
                                                <Fragment key={msg.id}>
                                                    {dayDivider}
                                                    <div className={`${styles.message} ${msg.sender.id === user.id ? styles.own : ''}`}>
                                                        <div className={styles.messageContent} style={{ fontStyle: 'italic', color: 'var(--color-text-muted)' }}>
                                                            This message was deleted
                                                        </div>
                                                    </div>
                                                </Fragment>
                                            )
                                        }

                                        const isGrouped = prevMsg && !startsNewDay &&
                                            prevMsg.sender.username === msg.sender.username &&
                                            (new Date(msg.timestamp).getTime() - new Date(prevMsg.timestamp).getTime() < 5 * 60 * 1000) &&
                                            !prevMsg.is_deleted; // Don't group if prev is deleted/placeholder

                                        const isEditing = editingMessageId === msg.id;
                                        const sharedPost = parsePostSharePayload(msg.content || '');
                                        const isOwn = msg.sender.id === user.id;
                                        const isPlayerView = user.user_type === 'player';
                                        const showUnreadDivider = isPlayerView && firstUnreadMessageId !== null && msg.id === firstUnreadMessageId;

                                        return (
                                            <Fragment key={msg.id}>
                                            {dayDivider}
                                            {showUnreadDivider && (
                                                <div className={styles.newMessagesDivider} role="separator" aria-label="New messages">
                                                    <span>NEW MESSAGES</span>
                                                </div>
                                            )}
                                            <div
                                                id={`msg-${msg.id}`}
                                                className={`${styles.message} ${isOwn ? styles.own : ''} ${isGrouped ? styles.grouped : ''} ${msg.is_pinned ? styles.pinnedMessage : ''} ${isPlayerView ? styles.playerMessage : ''}`}
                                            >
                                                {!isPlayerView && !isGrouped && (
                                                    <div className={styles.messageHeader}>
                                                        <span className={styles.sender}>{msg.sender.username}</span>
                                                        <span className={styles.time} title={formatFullTimestamp(msg.timestamp)}>
                                                            {formatMessageTime(msg.timestamp)}
                                                            {msg.is_pinned && <span style={{ marginLeft: '6px' }}>📌</span>}
                                                        </span>
                                                    </div>
                                                )}

                                                {isEditing ? (
                                                    <div className={styles.editContainer}>
                                                        <input
                                                            type="text"
                                                            value={editContent}
                                                            onChange={(e) => setEditContent(e.target.value)}
                                                            className={styles.editInput}
                                                            autoFocus
                                                        />
                                                        <div className={styles.editActions}>
                                                            <button onClick={() => handleEditSave(msg.id)} className={styles.saveButton}>Save</button>
                                                            <button onClick={handleEditCancel} className={styles.cancelButton}>Cancel</button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        {msg.attachment && (
                                                            <div className={styles.mediaContent} style={{ marginBottom: (!msg.attachment || !msg.content.startsWith('Sent a file:')) && msg.content ? '0.5rem' : '0' }}>
                                                                {msg.attachment.match(/\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i) ? (
                                                                    <a href={msg.attachment} target="_blank" rel="noopener noreferrer" className={styles.attachmentImageLink}>
                                                                        <img
                                                                            src={msg.attachment}
                                                                            alt="Attachment"
                                                                            className={isPlayerView ? styles.playerAttachmentThumb : undefined}
                                                                            style={isPlayerView ? undefined : { maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', cursor: 'pointer', display: 'block' }}
                                                                        />
                                                                    </a>
                                                                ) : msg.attachment.match(/\.(mp4|webm|ogg|mov)(\?.*)?$/i) ? (
                                                                    <video src={msg.attachment} controls style={{ maxWidth: '100%', borderRadius: '8px', display: 'block' }} />
                                                                ) : (
                                                                    <a href={msg.attachment} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-primary-text)', textDecoration: 'none', padding: '0.5rem', background: 'var(--surface-sunken)', borderRadius: '6px' }}>
                                                                        <span style={{ fontSize: '1.2rem' }}>📄</span>
                                                                        <span>Download File</span>
                                                                    </a>
                                                                )}
                                                            </div>
                                                        )}

                                                        {(!msg.attachment || !msg.content.startsWith('Sent a file:')) && msg.content && (
                                                            <div className={`${styles.messageContent} ${isPlayerView ? styles.playerBubble : ''}`}>
                                                                {msg.is_broadcast && (
                                                                    <span className={styles.broadcastBadge}>Broadcast</span>
                                                                )}
                                                                {sharedPost ? (
                                                                    <div
                                                                        style={{
                                                                            border: '1px solid var(--color-border)',
                                                                            borderRadius: '10px',
                                                                            padding: '0.6rem',
                                                                            background: 'var(--surface-raised)',
                                                                            display: 'flex',
                                                                            flexDirection: 'column',
                                                                            gap: '0.45rem',
                                                                        }}
                                                                    >
                                                                        {sharedPost.image_url && (
                                                                            <img
                                                                                src={sharedPost.image_url}
                                                                                alt={sharedPost.title || 'Shared post image'}
                                                                                style={{
                                                                                    width: '100%',
                                                                                    maxHeight: '180px',
                                                                                    objectFit: 'cover',
                                                                                    borderRadius: '8px',
                                                                                }}
                                                                            />
                                                                        )}
                                                                        <div style={{ fontWeight: 700 }}>
                                                                            {sharedPost.title || 'Shared Post'}
                                                                        </div>
                                                                        {sharedPost.excerpt && (
                                                                            <div style={{ color: 'var(--color-text-secondary)', fontSize: '0.86rem' }}>
                                                                                {sharedPost.excerpt}
                                                                            </div>
                                                                        )}
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => router.push(`/posts/${sharedPost.post_id}`)}
                                                                            style={{
                                                                                alignSelf: 'flex-start',
                                                                                border: '1px solid var(--color-border)',
                                                                                borderRadius: '999px',
                                                                                padding: '0.28rem 0.7rem',
                                                                                fontSize: '0.8rem',
                                                                                color: 'var(--color-primary-text)',
                                                                            }}
                                                                        >
                                                                            View Post
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    msg.content
                                                                )}
                                                                {msg.is_edited && <span className={styles.editedLabel}>(edited)</span>}
                                                            </div>
                                                        )}

                                                        {isPlayerView && (
                                                            <div className={`${styles.playerMsgMeta} ${isOwn ? styles.playerMsgMetaOwn : ''}`} title={formatFullTimestamp(msg.timestamp)}>
                                                                {isOwn ? (
                                                                    <>
                                                                        <span>{formatMessageTime(msg.timestamp)}</span>
                                                                        {msg.is_read && <span> · Seen</span>}
                                                                    </>
                                                                ) : (
                                                                    <span>{msg.sender.username} · {formatMessageTime(msg.timestamp)}</span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </>
                                                )}

                                                {/* Action Menu - Show for all messages to allow pinning, but specific actions are protected inside the component */}
                                                {!isEditing && !msg.is_deleted && (
                                                    <div className={styles.actionMenuWrapper}>
                                                        <MessageActionMenu
                                                            isOwner={msg.sender.id === user.id}
                                                            isStaff={user.user_type === 'staff'}
                                                            isPinned={!!msg.is_pinned}
                                                            onEdit={() => handleEditStart(msg)}
                                                            onDelete={() => handleDelete(msg.id)}
                                                            onPin={() => handlePin(msg.id)}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                            </Fragment>
                                        );
                                    })}

                                    <div ref={messagesEndRef} />
                                </div>
                            </div>

                            {typingUser && (
                                <div style={{
                                    padding: '0.5rem 1rem',
                                    fontSize: '0.8rem',
                                    color: 'var(--color-text-secondary)',
                                    fontStyle: 'italic'
                                }}>
                                    {typingUser} is typing...
                                </div>
                            )}



                            {/* Empty support thread topic chips (above composer, disappear after first message) */}
                            {user.user_type === 'player'
                                && selectedRoomData?.room_type === 'support'
                                && selectedRoomData.status === 'OPEN'
                                && unifiedMessages.length === 0 && (
                                <div className={styles.composerTopicsRow} role="group" aria-label="Quick support topics">
                                    {SUPPORT_TOPICS.map((topic) => (
                                        <button
                                            key={topic}
                                            type="button"
                                            className={styles.composerTopicChip}
                                            onClick={() => handleSelectSupportTopic(topic)}
                                        >
                                            {topic}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {/* Attachment upload progress / error row above composer */}
                            {(isUploading || uploadError) && (
                                <div
                                    className={`${styles.uploadRow} ${uploadError ? styles.uploadRowError : ''}`}
                                    role={uploadError ? 'alert' : 'status'}
                                >
                                    <div className={styles.uploadRowThumb} aria-hidden="true">
                                        {selectedFiles[0]?.type.startsWith('image/') ? (
                                            <img
                                                src={URL.createObjectURL(selectedFiles[0])}
                                                alt=""
                                                className={styles.uploadRowThumbImg}
                                            />
                                        ) : (
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                <polyline points="14 2 14 8 20 8" />
                                            </svg>
                                        )}
                                    </div>
                                    <div className={styles.uploadRowBody}>
                                        <div className={styles.uploadRowTop}>
                                            <span className={styles.uploadRowName}>
                                                {selectedFiles[0]?.name || 'Attachment'}
                                                {selectedFiles.length > 1 ? ` (+${selectedFiles.length - 1})` : ''}
                                            </span>
                                            <span className={styles.uploadRowStatus}>
                                                {uploadError
                                                    ? uploadError
                                                    : uploadProgress.total > 1
                                                        ? `Uploading · ${uploadProgress.current}/${uploadProgress.total}`
                                                        : 'Uploading…'}
                                            </span>
                                        </div>
                                        {isUploading && (
                                            <div className={styles.uploadIndeterminateTrack}>
                                                <div className={styles.uploadIndeterminateFill} />
                                            </div>
                                        )}
                                    </div>
                                    {uploadError ? (
                                        <div className={styles.uploadRowActions}>
                                            <button
                                                type="button"
                                                className={styles.uploadRetryBtn}
                                                onClick={() => selectedRoom && void uploadPendingFiles(selectedRoom, selectedFiles)}
                                            >
                                                Retry
                                            </button>
                                            <button
                                                type="button"
                                                className={styles.uploadCancelBtn}
                                                onClick={() => setUploadError(null)}
                                                aria-label="Dismiss upload error"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            className={styles.uploadCancelBtn}
                                            onClick={handleCancelUpload}
                                            aria-label="Cancel upload"
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
                            )}

                            <form
                                className={`${styles.messageForm} ${user.user_type === 'player' ? styles.playerMessageForm : ''}`}
                                onSubmit={handleSendMessage}
                            >
                                {showEmojiPicker && (
                                    <div ref={emojiPickerRef} className={styles.emojiPickerPopover}>
                                        <EmojiPicker
                                            onEmojiClick={onEmojiClick}
                                            theme={resolvedTheme === 'light' ? Theme.LIGHT : Theme.DARK}
                                            width={300}
                                            height={400}
                                            autoFocusSearch={false}
                                        />
                                    </div>
                                )}
                                {/* File Preview Section */}
                                {selectedFiles.length > 0 && !isUploading && (
                                    <div className={styles.filePreviewContainer}>
                                        {selectedFiles.map((file, index) => {
                                            const isImage = file.type.startsWith('image/');
                                            const previewUrl = isImage ? URL.createObjectURL(file) : null;

                                            return (
                                                <div key={index} className={styles.filePreviewItem}>
                                                    <button
                                                        type="button"
                                                        className={styles.removeFileBtn}
                                                        onClick={() => removeFile(index)}
                                                        aria-label={`Remove ${file.name}`}
                                                        title="Remove file"
                                                    >
                                                        ×
                                                    </button>
                                                    {isImage && previewUrl ? (
                                                        <img src={previewUrl} alt={file.name} className={styles.previewImage} />
                                                    ) : (
                                                        <div className={styles.fileIcon}>📄</div>
                                                    )}
                                                    <div className={styles.fileName}>{file.name}</div>
                                                    <div className={styles.fileSize}>
                                                        {(file.size / 1024).toFixed(1)} KB
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileSelect}
                                    style={{ display: 'none' }}
                                    multiple
                                />
                                <div className={styles.composerRow}>
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className={styles.composerIconBtn}
                                        disabled={!isConnected || Boolean(selectedRoomData && selectedRoomData.status !== 'OPEN')}
                                        aria-label="Attach a file"
                                        title="Attach a file"
                                    >
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                        </svg>
                                    </button>
                                    {user.user_type === 'agent' && selectedRoomData?.room_type === 'direct_agent' && (
                                        <button
                                            type="button"
                                            onClick={openQuickReplies}
                                            className={styles.composerIconBtn}
                                            aria-label="Instant replies"
                                            title="Instant replies"
                                        >
                                            ⚡
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        ref={emojiButtonRef}
                                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                        className={styles.composerIconBtn}
                                        disabled={!isConnected || Boolean(selectedRoomData && selectedRoomData.status !== 'OPEN')}
                                        aria-label="Add emoji"
                                        title="Add emoji"
                                    >
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <circle cx="12" cy="12" r="10" />
                                            <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                                            <line x1="9" y1="9" x2="9.01" y2="9" />
                                            <line x1="15" y1="9" x2="15.01" y2="9" />
                                        </svg>
                                    </button>
                                    <textarea
                                        ref={composerInputRef}
                                        rows={1}
                                        value={messageInput}
                                        onChange={handleInput}
                                        onKeyDown={handleComposerKeyDown}
                                        placeholder={selectedRoomData && selectedRoomData.status !== 'OPEN' ? 'This chat is closed' : 'Type your message…'}
                                        aria-label="Message"
                                        className={styles.messageTextarea}
                                        disabled={!isConnected || Boolean(selectedRoomData && selectedRoomData.status !== 'OPEN')}
                                    />
                                    <button
                                        type="submit"
                                        aria-label="Send message"
                                        className={`${styles.sendButton} ${user.user_type === 'player' ? styles.playerSendBtn : ''}`}
                                        disabled={(!messageInput.trim() && selectedFiles.length === 0) || !isConnected || isUploading || Boolean(selectedRoomData && selectedRoomData.status !== 'OPEN')}
                                    >
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <line x1="22" y1="2" x2="11" y2="13"></line>
                                            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                                        </svg>
                                    </button>
                                    {user.user_type === 'agent' && selectedRoomData?.room_type === 'group' && selectedRoomData.user_is_group_admin && (
                                        <button
                                            type="button"
                                            className={styles.headerActionBtn}
                                            onClick={sendBroadcast}
                                            disabled={!messageInput.trim() || sendingBroadcast}
                                            title="Send as broadcast message"
                                        >
                                            {sendingBroadcast ? '...' : 'Broadcast'}
                                        </button>
                                    )}
                                </div>
                            </form>
                            </>
                            )}
                        </div>
                        )}
                        {user.user_type === 'staff' && !isMobileViewport && (
                            <PlayerContextPanel
                                room={selectedRoomData || null}
                                internalNoteValue={internalNoteValue}
                                onOpenInternalNote={openInternalNote}
                            />
                        )}
                    </div>
                    )}
                </div >
            </main >

            {user.user_type === 'staff' && contextSheetOpen && (
                <PlayerContextPanel
                    room={selectedRoomData || null}
                    internalNoteValue={internalNoteValue}
                    onOpenInternalNote={openInternalNote}
                    asSheet
                    onCloseSheet={() => setContextSheetOpen(false)}
                />
            )}

            <Modal
                isOpen={agentSearchOpen}
                onClose={() => setAgentSearchOpen(false)}
                title="Find Agents"
            >
                <div className={styles.agentSearchModalContent}>
                    <input
                        type="text"
                        value={agentSearchQuery}
                        onChange={(e) => setAgentSearchQuery(e.target.value)}
                        placeholder="Search agents by username"
                        className={styles.agentSearchInput}
                    />

                    {isSearchingAgents && (
                        <div className={styles.agentSearchInfo}>Searching...</div>
                    )}
                    {agentSearchError && (
                        <div className={styles.agentSearchError}>{agentSearchError}</div>
                    )}

                    <div className={styles.agentSearchList}>
                        {agentSearchResults.length === 0 && !isSearchingAgents ? (
                            <div className={styles.agentSearchInfo}>No agents found.</div>
                        ) : (
                            agentSearchResults.map((agent) => (
                                <div key={agent.id} className={styles.agentSearchItem}>
                                    <div className={styles.agentSearchIdentity}>
                                        <div className={styles.agentSearchAvatar}>
                                            {(agent.username || 'A').charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <div className={styles.agentSearchName}>{agent.username}</div>
                                            <div className={styles.agentSearchNote}>
                                                {agent.agent_status_note || (agent.is_verified ? 'Verified agent' : 'Agent')}
                                            </div>
                                        </div>
                                    </div>
                                    <div className={styles.agentSearchActions}>
                                        <span
                                            className={styles.agentAvailabilityBadge}
                                            style={{
                                                borderColor: availabilityColor(agent.agent_availability),
                                                color: availabilityColor(agent.agent_availability),
                                                background: `${availabilityColor(agent.agent_availability)}22`,
                                            }}
                                        >
                                            {availabilityLabel(agent.agent_availability)}
                                        </span>
                                        <button
                                            className={styles.agentChatBtn}
                                            onClick={() => startDirectAgentChat(agent.id)}
                                            disabled={agent.agent_availability === 'offline'}
                                        >
                                            {agent.agent_availability === 'offline' ? 'Offline' : 'Chat'}
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={chatSwitcherOpen}
                onClose={() => setChatSwitcherOpen(false)}
                title="Chats"
            >
                <div className={styles.mobileChatSwitcherList}>
                    {user.user_type === 'staff' ? (
                        <>
                            {rooms.length > 0 ? (
                                rooms.map((room) => renderRoomListButton(room, () => setChatSwitcherOpen(false)))
                            ) : (
                                <div className={styles.noRooms}>No active support chats</div>
                            )}
                        </>
                    ) : user.user_type === 'agent' ? (
                        <>
                            {agentSupportRoom && renderRoomListButton(agentSupportRoom, () => setChatSwitcherOpen(false))}
                            <div className={styles.agentChatsHeader}>Message Requests</div>
                            {messageRequestRooms.length > 0 ? (
                                messageRequestRooms.map((room) => renderMessageRequestItem(room, () => setChatSwitcherOpen(false)))
                            ) : (
                                <div className={styles.noRooms}>No message requests</div>
                            )}
                            <div className={styles.agentChatsHeader}>Chats</div>
                            <div className={styles.agentFilterRow}>
                                <button
                                    className={`${styles.agentFilterPill} ${agentChatFilter === 'all' ? styles.activeFilter : ''}`}
                                    onClick={() => setAgentChatFilter('all')}
                                >
                                    All
                                </button>
                                <button
                                    className={`${styles.agentFilterPill} ${agentChatFilter === 'needs_reply' ? styles.activeFilter : ''}`}
                                    onClick={() => setAgentChatFilter('needs_reply')}
                                >
                                    Needs Reply
                                </button>
                                <button
                                    className={`${styles.agentFilterPill} ${agentChatFilter === 'unread' ? styles.activeFilter : ''}`}
                                    onClick={() => setAgentChatFilter('unread')}
                                >
                                    Unread
                                </button>
                            </div>
                            {agentDirectRooms.length > 0 ? (
                                agentDirectRooms.map((room) => renderRoomListButton(room, () => setChatSwitcherOpen(false)))
                            ) : (
                                <div className={styles.noRooms}>No direct chats</div>
                            )}
                            <div className={styles.agentChatsHeader}>Groups</div>
                            <div className={styles.agentFilterRow}>
                                <button
                                    className={styles.agentFilterPill}
                                    onClick={() => {
                                        setChatSwitcherOpen(false);
                                        setGroupDiscoverOpen(true);
                                    }}
                                >
                                    Browse
                                </button>
                                <button
                                    className={styles.agentFilterPill}
                                    onClick={() => {
                                        setChatSwitcherOpen(false);
                                        setCreateGroupOpen(true);
                                    }}
                                >
                                    New
                                </button>
                                <button
                                    className={styles.agentFilterPill}
                                    onClick={() => {
                                        setChatSwitcherOpen(false);
                                        openGroupRequests();
                                    }}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                                >
                                    Requests
                                    {pendingGroupRequestCount > 0 && (
                                        <span className={styles.unreadBadge} style={{ minWidth: '16px', height: '16px', fontSize: '0.62rem', padding: '0 4px', marginTop: 0 }}>
                                            {pendingGroupRequestCount}
                                        </span>
                                    )}
                                </button>
                            </div>
                            {agentGroupRooms.length > 0 ? (
                                agentGroupRooms.map((room) => renderRoomListButton(room, () => setChatSwitcherOpen(false)))
                            ) : (
                                <div className={styles.noRooms}>No groups</div>
                            )}
                        </>
                    ) : (
                        <>
                            {/* Agent flow removed - "Find Agents" entry point hidden (agent-search endpoint is unexposed). */}
                            {/* Support chat, message requests, and the group-discovery entry point are
                                intentionally excluded here - this is just a clean, headerless list of
                                1:1 chats and groups by recent activity. */}
                            {clientCombinedChats.length > 0 ? (
                                clientCombinedChats.map((room) => renderRoomListButton(room, () => setChatSwitcherOpen(false)))
                            ) : (
                                <div className={styles.noRooms}>No active chats</div>
                            )}
                        </>
                    )}
                </div>
            </Modal>

            <Modal
                isOpen={groupDiscoverOpen}
                onClose={() => setGroupDiscoverOpen(false)}
                title="Discover Groups"
            >
                <div className={styles.agentSearchModalContent}>
                    <input
                        type="text"
                        value={groupDiscoverQuery}
                        onChange={(e) => setGroupDiscoverQuery(e.target.value)}
                        placeholder="Search groups by name"
                        className={styles.agentSearchInput}
                    />
                    {isDiscoveringGroups && (
                        <div className={styles.agentSearchInfo}>Loading groups...</div>
                    )}
                    {groupDiscoverError && (
                        <div className={styles.agentSearchError}>{groupDiscoverError}</div>
                    )}
                    <div className={styles.agentSearchList}>
                        {groupDiscoverResults.length === 0 && !isDiscoveringGroups ? (
                            <div className={styles.agentSearchInfo}>No groups found.</div>
                        ) : (
                            groupDiscoverResults.map((group) => (
                                <div key={group.id} className={styles.agentSearchItem}>
                                    <div className={styles.agentSearchIdentity}>
                                        <div className={styles.agentSearchAvatar}>
                                            {(group.name || 'G').charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <div className={styles.agentSearchName}>{group.name}</div>
                                            <div className={styles.agentSearchNote}>
                                                {group.group_description || 'No description'}
                                            </div>
                                            <div className={styles.agentSearchNote}>
                                                {group.member_count} members {group.group_admin ? `• admin ${group.group_admin}` : ''}
                                            </div>
                                        </div>
                                    </div>
                                    <div className={styles.agentSearchActions}>
                                        {group.relation === 'member' || group.relation === 'admin' ? (
                                            <button
                                                className={styles.agentChatBtn}
                                                onClick={async () => {
                                                    await fetchRooms();
                                                    switchToRoom(group.id, true);
                                                    setGroupDiscoverOpen(false);
                                                }}
                                            >
                                                Open
                                            </button>
                                        ) : group.relation === 'pending' ? (
                                            <span className={styles.agentAvailabilityBadge}>Pending</span>
                                        ) : user.user_type === 'player' ? (
                                            <button
                                                className={styles.agentChatBtn}
                                                onClick={() => requestGroupJoin(group.id)}
                                            >
                                                Request Join
                                            </button>
                                        ) : (
                                            <span className={styles.agentAvailabilityBadge}>View</span>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={createGroupOpen}
                onClose={() => setCreateGroupOpen(false)}
                title="Create Group"
            >
                <div className={styles.quickReplyCreator}>
                    <input
                        type="text"
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="Group name"
                        className={styles.quickReplyInput}
                    />
                    <textarea
                        value={newGroupDescription}
                        onChange={(e) => setNewGroupDescription(e.target.value)}
                        placeholder="Description (optional)"
                        className={styles.quickReplyTextarea}
                        rows={3}
                    />
                    <button
                        className={styles.quickReplySaveBtn}
                        onClick={createGroup}
                        disabled={isCreatingGroup || !newGroupName.trim()}
                    >
                        {isCreatingGroup ? 'Creating...' : 'Create Group'}
                    </button>
                </div>
            </Modal>

            <Modal
                isOpen={groupRequestsOpen}
                onClose={() => setGroupRequestsOpen(false)}
                title="Group Join Requests"
            >
                <div className={styles.quickRepliesList}>
                    {isLoadingGroupRequests ? (
                        <div className={styles.agentSearchInfo}>Loading requests...</div>
                    ) : groupJoinRequests.length === 0 ? (
                        <div className={styles.agentSearchInfo}>No pending requests.</div>
                    ) : (
                        groupJoinRequests.map((requestItem) => (
                            <div key={requestItem.id} className={styles.quickReplyItem}>
                                <div className={styles.quickReplyTexts}>
                                    <div className={styles.quickReplyTitle}>{requestItem.player.username}</div>
                                    <div className={styles.quickReplyContent}>wants to join {requestItem.room.name}</div>
                                </div>
                                <div className={styles.quickReplyActions}>
                                    <button
                                        className={styles.quickReplyUseBtn}
                                        onClick={() => reviewGroupJoinRequest(requestItem.id, 'approve')}
                                    >
                                        Approve
                                    </button>
                                    <button
                                        className={styles.quickReplyDeleteBtn}
                                        onClick={() => reviewGroupJoinRequest(requestItem.id, 'reject')}
                                    >
                                        Reject
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </Modal>

            <Modal
                isOpen={groupMembersOpen}
                onClose={() => setGroupMembersOpen(false)}
                title="Group Members"
            >
                <div className={styles.quickRepliesList}>
                    {isLoadingGroupMembers ? (
                        <div className={styles.agentSearchInfo}>Loading members...</div>
                    ) : groupMembers.length === 0 ? (
                        <div className={styles.agentSearchInfo}>No members available.</div>
                    ) : (
                        groupMembers.map((member) => (
                            <div key={member.id} className={styles.quickReplyItem}>
                                <div className={styles.quickReplyTexts}>
                                    <div className={styles.quickReplyTitle}>{member.username}</div>
                                    <div className={styles.quickReplyContent}>{member.user_type}</div>
                                </div>
                                {member.user_type === 'player' && (
                                    <div className={styles.quickReplyActions}>
                                        <button
                                            className={styles.quickReplyUseBtn}
                                            onClick={() => startDirectFromGroup(member.id)}
                                        >
                                            Direct Chat
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </Modal>

            <Modal
                isOpen={deleteGroupModalOpen}
                onClose={() => setDeleteGroupModalOpen(false)}
                title="Delete Group"
                footer={
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button
                            onClick={() => setDeleteGroupModalOpen(false)}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: '1px solid var(--color-border)',
                                background: 'transparent',
                                color: 'var(--color-text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={deleteCurrentGroup}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#ef4444',
                                color: 'white',
                                cursor: 'pointer',
                                fontWeight: 600
                            }}
                            disabled={isDeletingGroup}
                        >
                            {isDeletingGroup ? 'Deleting...' : 'Delete'}
                        </button>
                    </div>
                }
            >
                <p>This will permanently delete this group and its messages. This action cannot be undone.</p>
            </Modal>

            <Modal
                isOpen={leaveGroupModalOpen}
                onClose={() => setLeaveGroupModalOpen(false)}
                title="Leave Group"
                footer={
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button
                            onClick={() => setLeaveGroupModalOpen(false)}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: '1px solid var(--color-border)',
                                background: 'transparent',
                                color: 'var(--color-text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={leaveCurrentGroup}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#ef4444',
                                color: 'white',
                                cursor: 'pointer',
                                fontWeight: 600
                            }}
                            disabled={isLeavingGroup}
                        >
                            {isLeavingGroup ? 'Leaving...' : 'Leave Group'}
                        </button>
                    </div>
                }
            >
                <p>You will no longer receive messages from this group unless you request to join again.</p>
            </Modal>

            <Modal
                isOpen={quickRepliesOpen}
                onClose={() => {
                    setQuickRepliesOpen(false);
                    setShowQuickReplyCreateForm(false);
                    setQuickReplyTitle('');
                    setQuickReplyContent('');
                }}
                title="Instant Replies"
            >
                <div className={styles.quickRepliesModal}>
                    {isQuickRepliesLoading ? (
                        <div className={styles.agentSearchInfo}>Loading replies...</div>
                    ) : quickReplies.length === 0 ? (
                        <div className={styles.agentSearchInfo}>No quick replies yet.</div>
                    ) : (
                        <div className={styles.quickRepliesList}>
                            {quickReplies.map((reply) => (
                                <div key={reply.id} className={styles.quickReplyItem}>
                                    <div className={styles.quickReplyTexts}>
                                        <div className={styles.quickReplyTitle}>{reply.title}</div>
                                        <div className={styles.quickReplyContent}>{reply.content}</div>
                                    </div>
                                    <div className={styles.quickReplyActions}>
                                        <button
                                            className={styles.quickReplyUseBtn}
                                            onClick={() => applyQuickReply(reply.content)}
                                        >
                                            Use
                                        </button>
                                        <button
                                            className={styles.quickReplyDeleteBtn}
                                            onClick={() => deleteQuickReply(reply.id)}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {showQuickReplyCreateForm ? (
                        <div className={styles.quickReplyCreator}>
                            <input
                                type="text"
                                value={quickReplyTitle}
                                onChange={(e) => setQuickReplyTitle(e.target.value)}
                                placeholder="Reply title"
                                className={styles.quickReplyInput}
                            />
                            <textarea
                                value={quickReplyContent}
                                onChange={(e) => setQuickReplyContent(e.target.value)}
                                placeholder="Reply content"
                                className={styles.quickReplyTextarea}
                                rows={3}
                            />
                            <div className={styles.quickReplyCreateActions}>
                                <button
                                    className={styles.quickReplyCancelBtn}
                                    onClick={() => {
                                        setShowQuickReplyCreateForm(false);
                                        setQuickReplyTitle('');
                                        setQuickReplyContent('');
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    className={styles.quickReplySaveBtn}
                                    onClick={createQuickReply}
                                    disabled={isSavingQuickReply || !quickReplyTitle.trim() || !quickReplyContent.trim()}
                                >
                                    {isSavingQuickReply ? 'Saving...' : 'Save Reply'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button
                            className={styles.quickReplyAddBtn}
                            onClick={() => setShowQuickReplyCreateForm(true)}
                        >
                            Add New
                        </button>
                    )}
                </div>
            </Modal>

            <Modal
                isOpen={internalNoteOpen}
                onClose={() => setInternalNoteOpen(false)}
                title="Internal Note"
                footer={
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button
                            onClick={() => setInternalNoteOpen(false)}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: '1px solid var(--color-border)',
                                background: 'transparent',
                                color: 'var(--color-text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={saveInternalNote}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '6px',
                                border: 'none',
                                background: 'var(--color-primary)',
                                color: 'white',
                                cursor: 'pointer',
                                fontWeight: 600
                            }}
                            disabled={isSavingInternalNote}
                        >
                            {isSavingInternalNote ? 'Saving...' : 'Save'}
                        </button>
                    </div>
                }
            >
                <textarea
                    value={internalNoteValue}
                    onChange={(e) => setInternalNoteValue(e.target.value)}
                    rows={8}
                    className={styles.internalNoteTextarea}
                    placeholder="Add private notes for this chat..."
                />
            </Modal>

            <Modal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                title="Delete Message"
                footer={
                    <>
                        <button
                            onClick={() => setIsDeleteModalOpen(false)}
                            style={{
                                padding: '0.5rem 1rem',
                                background: 'transparent',
                                border: '1px solid var(--glass-border)',
                                color: 'var(--color-text-primary)',
                                borderRadius: '6px',
                                cursor: 'pointer'
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={confirmDelete}
                            style={{
                                padding: '0.5rem 1rem',
                                background: '#ef4444',
                                border: 'none',
                                color: 'white',
                                borderRadius: '6px',
                                cursor: 'pointer'
                            }}
                        >
                            Delete
                        </button>
                    </>
                }
            >
                <p>Are you sure you want to delete this message? This action cannot be undone.</p>
            </Modal>

            {/* Switch Station Modal */}
            <Modal
                isOpen={switchModalOpen}
                onClose={() => setSwitchModalOpen(false)}
                title="Switch Support Station"
                footer={
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button
                            onClick={() => setSwitchModalOpen(false)}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '5px',
                                background: 'transparent',
                                border: '1px solid var(--color-border)',
                                color: 'var(--color-text-primary)',
                                cursor: 'pointer'
                            }}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={confirmSwitchStation}
                            style={{
                                padding: '0.5rem 1rem',
                                borderRadius: '5px',
                                border: 'none',
                                background: 'var(--color-primary)',
                                color: 'white',
                                fontWeight: 'bold',
                                cursor: 'pointer'
                            }}
                        >
                            Switch Station
                        </button>
                    </div>
                }
            >
                <p>Are you sure you want to switch to a different support station? You will be moved to the next available queue.</p>
            </Modal>

            {/* Toast Notification */}
            {
                toast.isVisible && (
                    <Toast
                        message={toast.message}
                        type={toast.type}
                        onClose={() => setToast(prev => ({ ...prev, isVisible: false }))}
                    />
                )
            }
    </DashboardLayout>
    );
}

export default function ChatPage() {
    return (
        <Suspense
            fallback={
                <DashboardLayout>
                    <main className={styles.main}>
                        <div className={styles.container}>
                            <div className={styles.loading}>
                                <div className="spinner"></div>
                            </div>
                        </div>
                    </main>
                </DashboardLayout>
            }
        >
            <ChatPageContent />
        </Suspense>
    );
}

