// User types
export type UserType = 'player' | 'agent' | 'staff';

export interface User {
    id: number;
    username: string;
    user_type: UserType;
    is_verified?: boolean;
    verification_status?: 'pending' | 'approved' | 'rejected' | 'none';
    email?: string;
    external_user_id?: string | null;
    first_name?: string;
    last_name?: string;
    avatar?: string | null;
    profile_picture?: string | null;
    profile_thumbnail?: string | null;
    has_usable_password?: boolean;
    needs_username_setup?: boolean;
    agent_availability?: 'online' | 'busy' | 'away' | 'offline' | string;
    agent_status_note?: string;
    joined_at?: string;
    headline?: string;
    connection_status?: 'self' | 'none' | 'connected' | 'pending_outgoing' | 'pending_incoming' | 'rejected' | 'blocked' | string;
    can_connect?: boolean;
    can_disconnect?: boolean;
    can_chat?: boolean;
    primary_action?: string | null;
    secondary_action?: string | null;
    is_connected?: boolean;
    is_active?: boolean;
    is_staff?: boolean;
    is_superuser?: boolean;
    is_test_user?: boolean;
    last_login?: string | null;
}

export interface StaffUsersMeta {
    count: number;
    filtered_count?: number;
    limit: number;
    offset: number;
    has_more: boolean;
}

export interface StaffUsersStats {
    total: number;
    players: number;
    agents: number;
    staff: number;
    active: number;
    verified: number;
    test: number;
    never_logged_in?: number;
}

export interface StaffUsersResponse {
    results: User[];
    meta: StaffUsersMeta;
    stats: StaffUsersStats;
}

export interface SocialConnection {
    id: number;
    requester: User;
    receiver: User;
    connection_type: string;
    status: 'pending' | 'accepted' | 'rejected' | 'blocked' | string;
    initiated_from_onboarding: boolean;
    accepted_at?: string | null;
    rejected_at?: string | null;
    created_at: string;
    updated_at: string;
}

export interface ConnectionSearchMeta {
    section: 'all' | 'connected' | 'not_connected' | string;
    limit: number;
    offset: number;
    count: number;
    has_more: boolean;
}

export interface ConnectionSearchResult {
    results: User[];
    meta: ConnectionSearchMeta;
}

export interface Event {
    id: number;
    title: string;
    description: string;
    start_date: string;
    end_date: string;
    poster: string | null;
    is_active: boolean;
    is_registered?: boolean;
    eligibility_status?: 'pending' | 'approved' | 'rejected' | null;
    // Backend EventSerializer already returns these; previously unused/untyped on the frontend.
    base_prize_pool?: string;
    prize_increment?: string;
    max_prize_pool?: string;
    current_prize_pool?: string;
    participants_count?: number;
}

export type PresenceStatus = 'ONLINE' | 'IDLE' | 'OFFLINE' | 'DISCONNECTED';

// Only the connections API enriches a nested user with presence - the base
// User type deliberately does not carry this, matching the backend's
// scoped ConnectionUserSerializer (not a change to the shared UserSerializer).
export interface UserWithPresence extends User {
    presence_status: PresenceStatus;
}

export interface ConnectionWithPresence extends Omit<SocialConnection, 'requester' | 'receiver'> {
    requester: UserWithPresence;
    receiver: UserWithPresence;
}

// Stories - real 24h-expiring stories (own + accepted connections' only, not a public wall)
export interface Story {
    id: number;
    media: string;
    caption: string;
    created_at: string;
    expires_at: string;
    is_viewed: boolean;
}

export interface StoryGroup {
    author: User;
    stories: Story[];
    has_unviewed: boolean;
    is_own: boolean;
}

// Room types
export interface Room {
    id: number;
    name: string;
    room_type?: 'support' | 'direct_agent' | 'group' | string;
    // counterpart is presence-enriched server-side (ConnectionUserSerializer)
    // for direct_agent rooms - present_status falls back to 'OFFLINE' when absent.
    counterpart?: (User & { presence_status?: PresenceStatus }) | null;
    current_handler?: User;
    client?: User;
    group_admin?: User;
    group_description?: string;
    group_member_count?: number;
    user_is_group_admin?: boolean;
    created_at: string;
    last_activity?: string;
    last_message_sender_id?: number;
    last_message_preview?: string | null;
    status: 'OPEN' | 'CLOSED';
    participant_count?: number;
    unread_count?: number;
    is_staff_online?: boolean;
    queue?: number;
    queue_name?: string;
    queue_type?: string;
    can_switch_station?: boolean;
    is_message_request?: boolean;
    message_request_direction?: 'incoming' | 'outgoing' | 'none' | string;
    direct_request_status?: 'pending' | 'accepted' | 'rejected' | string;
    direct_request_initiator?: User | null;
    awaiting_reply?: boolean | null;
    waiting_since?: string | null;
    queue_position?: number | null;
}

export interface SupportRoom {
    id: number;
    name: string;
    room_type?: 'player' | 'agent' | 'event' | 'all';
    staff?: User | null;
    is_active: boolean;
    staff_since?: string | null;
    staff_last_seen?: string | null;
    is_inactive?: boolean;
    open_chats?: number;
    waiting_chats?: number;
    unread?: number;
    oldest_waiting_at?: string | null;
}

export interface SupportSummary {
    unrouted_count: number;
    waiting_total: number;
    oldest_waiting_at: string | null;
    uncovered_stations: Array<{
        id: number;
        name: string;
        waiting_chats: number;
    }>;
}

export interface RoomDetail extends Room {
    participants: RoomParticipant[];
    recent_messages: Message[];
}

// Feed types
export interface Post {
    id: number;
    title: string;
    content: string;
    raw_content?: string;
    image?: string | null;
    video?: string | null;
    link?: string | null;
    visibility?: 'public' | 'private' | 'connections' | 'all' | 'players' | 'agents' | string;
    is_pinned?: boolean;
    author: User;
    images?: PostImage[];
    like_count?: number;
    comment_count?: number;
    is_liked?: boolean;
    cta_label?: string;
    cta_link?: string;
    created_at: string;
    updated_at?: string;
    is_active?: boolean;
}

export interface PostImage {
    id: number;
    image: string;
    order: number;
}

export interface PostComment {
    id: number;
    post: number;
    author: User;
    parent: number | null;
    content: string;
    replies: PostComment[];
    created_at: string;
    updated_at: string;
}

export type AnnouncementCategory = 'general' | 'event' | 'reward' | 'maintenance' | 'security' | 'vip' | string;
export type AnnouncementAudience = 'all' | 'players' | 'agents' | 'staff' | string;
export type AnnouncementPriority = 'normal' | 'important' | 'urgent' | string;
export type AnnouncementStatus = 'live' | 'scheduled' | 'draft' | 'expired';

export interface Announcement {
    id: number;
    title: string;
    summary: string;
    content: string;
    cover_image?: string | null;
    category: AnnouncementCategory;
    category_label?: string;
    audience: AnnouncementAudience;
    audience_label?: string;
    priority: AnnouncementPriority;
    priority_label?: string;
    is_pinned: boolean;
    is_published: boolean;
    published_at?: string | null;
    expires_at?: string | null;
    notify_on_publish?: boolean;
    notified_at?: string | null;
    status?: AnnouncementStatus;
    read_count?: number | null;
    audience_size?: number | null;
    is_read?: boolean;
    created_by?: User | null;
    created_at: string;
    updated_at: string;
}

export type FAQCategory = 'general' | 'account' | 'community' | 'rewards' | 'events' | 'security' | 'technical' | string;
export type FAQAudience = 'all' | 'players' | 'agents' | 'staff' | string;

export interface FAQ {
    id: number;
    question: string;
    answer: string;
    category: FAQCategory;
    category_label?: string;
    audience: FAQAudience;
    audience_label?: string;
    sort_order: number;
    is_featured: boolean;
    is_published: boolean;
    published_at?: string | null;
    created_by?: User | null;
    created_at: string;
    updated_at: string;
}

// Message types
export interface Message {
    id: number;
    room: number;
    sender: User;
    content: string;
    attachment?: string;
    timestamp: string;
    is_read: boolean;
    is_edited?: boolean;
    edited_at?: string;
    is_pinned?: boolean;
    is_deleted?: boolean;
    is_broadcast?: boolean;
}

// Participant types
export interface RoomParticipant {
    id: number;
    room: number;
    user: User;
    joined_at: string;
    is_active: boolean;
}

// WebSocket message types
export interface WSMessage {
    type: 'chat_message' | 'user_join' | 'user_leave' | 'typing' | 'chat_message_update' | 'chat_message_delete' | 'chat_message_pin';
    message?: string;
    username?: string;
    user_id?: number;
    user_type?: UserType | string;
    message_id?: number;
    timestamp?: string;
    attachment?: string;
    is_edited?: boolean;
    edited_at?: string;
    is_pinned?: boolean;
    is_deleted?: boolean;
    is_broadcast?: boolean;
}

export interface GroupDiscoverItem {
    id: number;
    name: string;
    group_description?: string;
    group_admin?: string | null;
    member_count: number;
    relation: 'none' | 'pending' | 'member' | 'admin' | 'rejected' | string;
}

export interface GroupJoinRequestItem {
    id: number;
    status: 'pending' | 'approved' | 'rejected' | string;
    requested_at: string;
    reviewed_at?: string | null;
    player: User;
    room: Room;
}

export type StreakRedemptionStatus = 'pending' | 'approved' | 'completed' | 'rejected' | string;
export type RedemptionSource = 'login_streak' | 'scratch_bonus' | 'win_bonus' | string;

export interface LoginStreakEntry {
    id: number;
    login_date: string;
    created_at: string;
}

export interface StreakVerificationSummary {
    target_days: number;
    record_count: number;
    is_consecutive: boolean;
    start_date?: string | null;
    end_date?: string | null;
}

export interface StreakRedemptionRequest {
    id: number;
    user: User;
    source: RedemptionSource;
    source_label?: string;
    amount: string;
    hi_rollin_username?: string;
    status: StreakRedemptionStatus;
    status_label?: string;
    note?: string;
    staff_note?: string;
    source_payload?: Record<string, unknown>;
    reviewed_by?: User | null;
    reviewed_at?: string | null;
    completed_at?: string | null;
    created_at: string;
    updated_at: string;
    verification_entries?: LoginStreakEntry[];
    verification_summary?: StreakVerificationSummary;
}

export interface LoginStreakStatus {
    current_streak: number;
    last_login_date?: string | null;
    receivable_bonus: string;
    last_awarded_at?: string | null;
    target_days: number;
    reward_amount: string;
    days_remaining: number;
    reward_available: boolean;
    active_redemption_request?: StreakRedemptionRequest | null;
    last_redemption_request?: StreakRedemptionRequest | null;
    last_scratch_redemption_request?: StreakRedemptionRequest | null;
    last_win_redemption_request?: StreakRedemptionRequest | null;
}

export interface HomeStats {
    active_members: number;
    online_now: number;
    redeemable_bonuses: number;
    active_events: number;
    new_members_7d?: number[];
    new_members_7d_total?: number;
    pending_points_redemptions?: number;
    unanswered_support_rooms?: number;
    oldest_unanswered_support_at?: string | null;
    oldest_pending_redemption_at?: string | null;
}

export type StaffRequestKind = 'streak' | 'points';
export type StaffRequestSource = 'login_streak' | 'scratch_bonus' | 'win_bonus' | 'points';
export type StaffRequestStatus = 'pending' | 'approved' | 'completed' | 'rejected';
export type StaffRequestStatusFilter = 'needs_action' | StaffRequestStatus;

export interface StaffRequestUser {
    id: number;
    username: string;
    email: string;
    avatar: string | null;
}

export interface StaffRequestItem {
    key: string;
    kind: StaffRequestKind;
    id: number;
    source: StaffRequestSource;
    source_label: string;
    status: StaffRequestStatus;
    status_label: string;
    amount: string;
    unit?: 'usd' | 'pts';
    user: StaffRequestUser;
    hi_rollin_username: string;
    note: string;
    staff_note: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    completed_at: string | null;
    created_at: string;
    age_seconds: number;
    verification_summary: StreakVerificationSummary | null;
    detail: {
        verification_entries?: LoginStreakEntry[];
        source_payload?: Record<string, unknown>;
        points_amount?: number;
        reward_description?: string;
        conversion_rate_snapshot?: string | null;
        hi_rollin_credit_amount?: string | null;
    };
}

export interface StaffRequestsCounts {
    pending: number;
    approved: number;
    completed_today: number;
    rejected_today: number;
    by_source: {
        login_streak: number;
        scratch_bonus: number;
        win_bonus: number;
        points: number;
    };
    amount_awaiting: string;
}

export interface StaffRequestsResponse {
    count: number;
    next_offset: number | null;
    counts: StaffRequestsCounts;
    oldest_needs_action_at: string | null;
    results: StaffRequestItem[];
}

export type StaffAuditActionGroup = 'all' | 'redemptions' | 'users' | 'announcements' | 'posts';

export interface StaffAuditLogEntry {
    id: number;
    created_at: string;
    actor_username: string;
    action: string;
    action_label: string;
    target_type: string;
    target_id: string;
    target_label: string;
    detail: string;
}

export interface StaffAuditLogResponse {
    count: number;
    next_offset: number | null;
    results: StaffAuditLogEntry[];
}

export interface StaffUserNote {
    id: number;
    author_username: string;
    body: string;
    created_at: string;
}

export interface StaffUserDetail {
    id: number;
    username: string;
    email: string;
    user_type: UserType;
    is_active: boolean;
    is_verified: boolean;
    is_test_user: boolean;
    date_joined: string | null;
    last_login: string | null;
    avatar: string | null;
    hi_rollin_username: string | null;
    email_marketing_opt_in: boolean;
    streak: {
        current_streak: number;
        receivable_bonus: string;
        last_awarded_at: string | null;
        target_days: number;
    };
    rewards: {
        lifetime_paid: string;
        counts: {
            paid: number;
            pending: number;
            approved: number;
            rejected: number;
        };
        avg_hours_to_approve: number | null;
    };
    recent_requests: StaffRequestItem[];
    notes_count: number;
}

export interface StaffUserRequestsResponse {
    count: number;
    next_offset: number | null;
    results: StaffRequestItem[];
}

export type StaffPostTab = 'recent' | 'pinned' | 'hidden' | 'staff';
export type StaffPostAction = 'hide' | 'restore' | 'pin' | 'unpin' | 'delete';

export interface StaffPostItem {
    id: number;
    author: {
        id: number;
        username: string;
        avatar: string | null;
        user_type: UserType;
    };
    excerpt: string;
    likes_count: number;
    comments_count: number;
    is_pinned: boolean;
    is_active: boolean;
    created_at: string;
}

export interface StaffPostsResponse {
    count: number;
    next_offset: number | null;
    counts: {
        pinned: number;
        hidden: number;
    };
    results: StaffPostItem[];
}

export interface BusinessAnalyticsKpis {
    paid_out: string;
    requests_total: number;
    paid_count: number;
    rejected_count: number;
    median_hours_to_approve: number | null;
    oldest_waiting_hours: number | null;
    approval_rate: number;
    paid_out_change_percent: number;
}

export interface BusinessDailyPayout {
    date: string;
    amount: string;
}

export interface BusinessFunnelStep {
    key: string;
    label: string;
    count: number;
}

export interface BusinessSourceBucket {
    source: string;
    label: string;
    count: number;
}

export interface BusinessRejectionReason {
    reason: string;
    count: number;
}

export interface BusinessAnalyticsResponse {
    range: {
        start: string;
        end: string;
        days: number;
    };
    kpis: BusinessAnalyticsKpis;
    paid_out_by_day: BusinessDailyPayout[];
    funnel: BusinessFunnelStep[];
    requests_by_source: BusinessSourceBucket[];
    rejection_reasons: BusinessRejectionReason[];
}

export type PointsRedemptionStatus = 'pending' | 'approved' | 'completed' | 'rejected' | string;

export interface PointAction {
    id: number;
    slug: string;
    label: string;
    points_value: number;
    is_active: boolean;
    description?: string;
    max_awards_per_day?: number | null;
}

export interface PointsBalance {
    // Decimal fields serialize as strings (DRF DecimalField default) to
    // preserve precision - parse with Number() before display/arithmetic.
    balance: string;
    lifetime_earned: number;
    active_redemption_request?: PointsRedemptionRequest | null;
    updated_at: string;
}

export interface PointsEarnAction {
    slug: string;
    label: string;
    points_value: number;
    description: string;
}

export interface PointsInfo {
    min_redemption_points: number;
    rp_to_credit_rate: string;
    earn_actions: PointsEarnAction[];
}

export type RankSlug = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'rollin_elite' | 'rollin_legend';

export interface XpStatus {
    total_xp: number;
    rank: RankSlug;
    rank_label: string;
    rank_badge_url: string | null;
    rank_min_xp: number;
    next_rank: RankSlug | null;
    next_rank_xp: number | null;
    xp_to_next_rank: number;
    rank_progress_percent: number;
    global_rank: number;
    sub_level: number | null;
    sub_level_label: string | null;
    sub_level_progress_percent: number | null;
    pending_level_up: PendingLevelUp | null;
    updated_at: string;
}

export interface PendingLevelUp {
    rank: RankSlug;
    rank_label: string;
    bonus_rp: number | null;
}

export interface RankSubRange {
    sub_level: number;
    sub_level_label: string;
    min_xp: number;
    max_xp: number;
}

export interface RankTierEntry {
    slug: RankSlug;
    label: string;
    min_xp: number;
    max_xp: number | null;
    sub_ranges: RankSubRange[] | null;
    rank_up_bonus_rp: number | null;
    tagline: string;
    badge_url: string | null;
    is_current: boolean;
    is_unlocked: boolean;
}

export interface RankTiersResponse {
    caller: {
        total_xp: number;
        rank: RankSlug;
    };
    tiers: RankTierEntry[];
}

export interface Achievement {
    slug: string;
    label: string;
    description: string;
    /** Optional emoji from admin; fall back to a local default when blank. */
    icon: string;
    unlocked: boolean;
    earned_at: string | null;
}

export interface PlayerGameBreakdown {
    rounds_played: number;
    total_wins: number;
    highest_multiplier: string | null;
}

export interface PlayerGameStats {
    range: 'all' | 'week' | 'month';
    rounds_played: number;
    total_wins: number;
    highest_multiplier: string | null;
    games?: Record<'plinko' | 'slots' | 'rocket' | 'hilo', PlayerGameBreakdown>;
}

export type ChallengePeriod = 'daily' | 'weekly' | 'event';

export interface DailyProgressItem {
    slug: string;
    // Already player-ready: any {target} placeholder is resolved server-side
    // (XPAction.display_label), so render this as-is - never re-derive it
    // from the slug.
    label: string;
    description: string;
    /** Optional emoji from admin; fall back to a local default when blank. */
    icon: string;
    /** Blank means not directly actionable - render the tile without a link. */
    action_url: string;
    xp_value: number;
    target_count: number;
    current_count: number;
    completed: boolean;
    // How often this challenge's progress resets - drives display only
    // (a countdown/badge), never slug-specific logic, so a new weekly or
    // event challenge created in admin renders correctly with no frontend
    // change. See lib/xp.ts::describeChallengeTiming.
    challenge_period: ChallengePeriod;
    // ISO datetime this window next resets (daily/weekly) or closes for
    // good (event).
    resets_at: string;
}

// Discriminated union (not a fixed tuple) so PromoCarousel stays reusable
// for future promo types (e.g. referrals) without a refactor.
export type PromoCard =
    | { kind: 'challenge'; slug: string; label: string; current: number; target: number; xpValue: number; href: string }
    | { kind: 'streak'; currentStreak: number; targetDays: number; rewardAmount: number; href: string }
    | { kind: 'static'; title: string; body: string; ctaLabel?: string; href?: string };

export interface PointsLedgerEntry {
    id: number;
    entry_type: string;
    delta: string;
    balance_after: string;
    action?: PointAction | null;
    note?: string;
    metadata?: Record<string, unknown>;
    created_at: string;
}

export interface PointsLedgerMeta {
    limit: number;
    offset: number;
    count: number;
    has_more: boolean;
}

export interface PointsLedgerPage {
    results: PointsLedgerEntry[];
    meta: PointsLedgerMeta;
}

export interface PointsRedemptionRequest {
    id: number;
    user: User;
    points_amount: number;
    reward_description?: string;
    status: PointsRedemptionStatus;
    status_label?: string;
    note?: string;
    staff_note?: string;
    reviewed_by?: User | null;
    reviewed_at?: string | null;
    completed_at?: string | null;
    created_at: string;
    updated_at: string;
}

export interface Game {
    id: number;
    name: string;
    slug: string;
    kind?: 'in_app' | 'paid';
    description?: string;
    thumbnail: string | null;
    is_active: boolean;
}

export interface PaidGame {
    id: number;
    name: string;
    slug: string;
    description?: string;
    thumbnail: string | null;
    download_url: string;
    sort_order: number;
}

export interface RecentWin {
    username: string;
    multiplier: string;
    created_at: string;
}

export type PlinkoRows = 8 | 12 | 16;
export type PlinkoRiskLevel = 'low' | 'medium' | 'high';

export type PlinkoWager = 5 | 10;

export type PlinkoMode = 'classic' | 'free_drop';

export interface PlinkoConfig {
    rows_options: PlinkoRows[];
    risk_options: PlinkoRiskLevel[];
    multipliers: Record<string, Record<PlinkoRiskLevel, number[]>>;
    wager_options: PlinkoWager[];
}

// Same shape as PlinkoConfig today (rows_options currently [8] for both
// modes), kept as its own type since Free Drop's rows/multiplier options
// are backed by a separate backend table and may diverge later.
export type FreeDropConfig = PlinkoConfig;

export interface PlinkoRound {
    id: number;
    mode: PlinkoMode;
    rows: PlinkoRows;
    risk_level: PlinkoRiskLevel;
    wager_amount: number;
    slot_index: number;
    multiplier: string;
    // Decimal - serializes as a string, parse with Number() before display/arithmetic.
    payout_amount: string;
    path: number[];
    drop_offset: number;
    // Free Drop only - the normalized [-1, 1] horizontal position the
    // player chose before dropping. null for Classic rounds.
    drop_position: number | null;
    // Free Drop only - the server-selected deterministic physics seed used
    // to spawn/replay the Matter.js ball at drop_position. null for Classic.
    physics_seed: number | null;
    balance_after: string;
    created_at: string;
}

export type SlotSymbolId = 'coin' | 'gem' | 'cards' | 'bell' | 'crown' | 'seven';

export interface SlotSymbolInfo {
    id: SlotSymbolId;
    label: string;
}

// Each entry is [row_for_reel0, row_for_reel1, row_for_reel2], row 0 = top,
// 1 = middle, 2 = bottom - matches slots/constants.py::PAYLINES exactly.
export type SlotPayline = [number, number, number];

export interface SlotConfig {
    enabled: boolean;
    game_version: string;
    min_wager: number;
    max_wager: number;
    wager_presets: number[];
    symbols: SlotSymbolInfo[];
    // Multiplier per symbol, serialized as a string (Decimal) - Number() before arithmetic.
    paytable: Record<SlotSymbolId, string>;
    paylines: SlotPayline[];
    // Real reel strip content/order per reel - lets the frontend animate
    // through the actual strip instead of faking symbols. Exposing the
    // order is safe: it never reveals which stop the server will pick.
    reel_strips: SlotSymbolId[][];
}

export interface SlotWinningLine {
    line_index: number;
    symbol: SlotSymbolId;
    // Both Decimal, serialized as strings - Number() before arithmetic.
    multiplier: string;
    payout: string;
}

export interface SlotRound {
    round_id: number;
    game_version: string;
    wager: number;
    reel_stops: [number, number, number];
    // grid[reel][row] = symbol id, row 0 = top, 1 = middle, 2 = bottom.
    grid: SlotSymbolId[][];
    winning_lines: SlotWinningLine[];
    // Decimal fields - serialize as strings, Number() before arithmetic.
    total_multiplier: string;
    payout: string;
    net: string;
    balance: string;
    created_at: string;
}

export interface RocketConfig {
    enabled: boolean;
    game_version: string;
    // Decimal fields - serialize as strings, Number() before arithmetic.
    min_wager: string;
    max_wager: string;
    wager_quick_amounts: number[];
    min_auto_cashout_multiplier: string;
    max_auto_cashout_multiplier: string;
    auto_cashout_quick_options: string[];
    countdown_seconds: string;
    growth_rate: string;
    accel_exponent: string;
}

export type RocketRoundStatus = 'active' | 'cashed_out' | 'crashed';
export type RocketRoundPhase = 'countdown' | 'running' | 'cashed_out' | 'crashed';

export interface RocketRoundState {
    round_id: number;
    status: RocketRoundStatus;
    phase: RocketRoundPhase;
    // Decimal fields - serialize as strings, Number() before arithmetic.
    wager_amount: string;
    auto_cashout_multiplier: string | null;
    multiplier: string;
    seconds_remaining: string | null;
    // Server-authoritative "elapsed flight seconds" snapshot at the moment
    // this response was generated (null unless status=active) - anchor a
    // local performance.now()-based interpolation clock to this instead of
    // computing elapsed time from started_at + Date.now(), which assumes
    // client/server wall clocks agree.
    elapsed_seconds: string | null;
    started_at: string;
    cashout_multiplier: string | null;
    payout_amount: string;
    balance_after: string | null;
    created_at: string;
    resolved_at: string | null;
}

export interface RocketHistoryItem {
    round_id: number;
    status: RocketRoundStatus;
    wager_amount: string;
    result_multiplier: string | null;
    payout_amount: string;
    created_at: string;
}

export interface HiLoConfig {
    enabled: boolean;
    game_version: string;
    // Decimal fields - serialize as strings, Number() before arithmetic.
    min_wager: string;
    max_wager: string;
    wager_quick_amounts: number[];
    max_multiplier: string;
    max_payout: string;
    max_steps: number;
    // The odds formula is not secret - nothing about a Hi-Lo round is, since
    // the next card doesn't exist until it's requested - so the client can
    // price both buttons locally with these and stay in step with the
    // server between requests. See components/games/hilo/odds.ts.
    house_edge: string;
    min_step_multiplier: string;
    ranks: string[];
    suits: string[];
}

export type HiLoRank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export type HiLoSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type HiLoDirection = 'higher' | 'lower';
export type HiLoRoundStatus = 'active' | 'cashed_out' | 'busted';
export type HiLoOutcome = 'win' | 'push' | 'loss';

export interface HiLoCard {
    rank: HiLoRank;
    suit: HiLoSuit;
}

export interface HiLoSideQuote {
    available: boolean;
    probability: string;
    multiplier: string | null;
}

export interface HiLoOdds {
    higher: HiLoSideQuote;
    lower: HiLoSideQuote;
    push_probability: string;
}

export interface HiLoRoundState {
    round_id: number;
    status: HiLoRoundStatus;
    // Decimal fields - serialize as strings, Number() before arithmetic.
    wager_amount: string;
    current_card: HiLoCard;
    multiplier: string;
    streak: number;
    // The index of the NEXT prediction - echo it back on predict so a
    // duplicate click is rejected server-side instead of drawing a second
    // card. See hilo/services.py::predict.
    steps_taken: number;
    // Null once the round has resolved (no prediction left to price).
    odds: HiLoOdds | null;
    potential_payout: string;
    can_cash_out: boolean;
    // True when the server force-settled the round at a ceiling rather than
    // the player cashing out - drives the jackpot animation.
    capped: boolean;
    payout_amount: string;
    balance_after: string | null;
    created_at: string;
    resolved_at: string | null;
}

export interface HiLoStepResult {
    step_index: number;
    from_card: HiLoCard;
    prediction: HiLoDirection;
    to_card: HiLoCard;
    outcome: HiLoOutcome;
    step_multiplier: string;
    multiplier_after: string;
    created_at: string;
}

export interface HiLoPredictResponse {
    step: HiLoStepResult;
    round: HiLoRoundState;
}

export interface HiLoHistoryItem {
    round_id: number;
    status: HiLoRoundStatus;
    wager_amount: string;
    multiplier: string;
    streak: number;
    payout_amount: string;
    capped: boolean;
    created_at: string;
    steps: HiLoStepResult[];
}

export interface HiLoStats {
    rounds_played: number;
    total_predictions: number;
    correct_predictions: number;
    incorrect_predictions: number;
    pushes: number;
    longest_streak: number;
    highest_multiplier: string;
    highest_payout: string;
    total_wagered: string;
    total_won: string;
}

export interface ActivityEvent {
    id: number;
    kind: 'account' | 'post' | 'comment' | 'event' | 'reward' | string;
    actor: Pick<User, 'id' | 'username' | 'avatar' | 'profile_picture' | 'profile_thumbnail'> | null;
    action: string;
    target_title: string;
    target_url: string;
    created_at: string;
}

export type AnalyticsEventType = 'page_view' | 'register' | 'login' | 'logout' | 'redemption' | 'event_registration' | 'custom' | string;

export interface AnalyticsTrackInput {
    event_type: AnalyticsEventType;
    event_name?: string;
    path?: string;
    full_path?: string;
    referrer?: string;
    anonymous_id?: string;
    session_id?: string;
    source?: string;
    medium?: string;
    campaign?: string;
    metadata?: Record<string, unknown>;
}

export interface AnalyticsBucket {
    label: string;
    count: number;
}

export interface AnalyticsTrendPoint {
    date: string;
    visits: number;
    registrations: number;
    logins: number;
}

export interface AnalyticsRecentEvent {
    id: number;
    event_type: AnalyticsEventType;
    event_name: string;
    user: Pick<User, 'id' | 'username' | 'user_type'> | null;
    user_type: string;
    path: string;
    source: string;
    device_type: string;
    browser: string;
    country: string;
    metadata: Record<string, unknown>;
    created_at: string;
}

export interface AnalyticsDashboard {
    range: {
        start: string;
        end: string;
        days: number;
    };
    kpis: {
        visits: number;
        unique_visitors: number;
        registrations: number;
        logins: number;
        registration_rate: number;
        visit_change_percent: number;
    };
    trends: AnalyticsTrendPoint[];
    user_types: AnalyticsBucket[];
    event_types: AnalyticsBucket[];
    top_pages: AnalyticsBucket[];
    traffic_sources: AnalyticsBucket[];
    devices: AnalyticsBucket[];
    browsers: AnalyticsBucket[];
    locations: AnalyticsBucket[];
    recent_events: AnalyticsRecentEvent[];
}

// Auth types
export interface LoginData {
    username: string;
    password: string;
}

export interface RegisterData {
    username: string;
    password: string;
    confirm_password: string;
    user_type: UserType;
    email?: string;
    email_marketing_opt_in?: boolean;
}

// API response types
export interface APIResponse<T = any> {
    data?: T;
    message?: string;
    error?: string;
}

// Staff dashboard types
export interface StaffDashboard {
    room: Room;
    statistics: {
        total_participants: number;
        total_messages: number;
        assigned_rooms_count: number;
    };
    recent_messages: Message[];
}

// Leaderboards types
export type LeaderboardBoard = 'xp' | 'wins' | 'activity';
export type LeaderboardPeriod = 'all' | 'month' | 'week';
export type LeaderboardGameSlug = 'plinko' | 'slots' | 'rocket' | 'hilo';

export interface LeaderboardEntry {
    rank: number;
    user_id: number;
    username: string;
    avatar: string | null;
    tier_slug: string;
    tier_label: string;
    score: number | string;
    game: LeaderboardGameSlug | null;
    achieved_at: string | null;
}

export interface LeaderboardMe {
    rank: number | null;
    score: number | string;
    gap_to_next: number | string | null;
    entry: LeaderboardEntry | null;
}

export interface LeaderboardResponse {
    board: LeaderboardBoard;
    period: LeaderboardPeriod;
    game: LeaderboardGameSlug | null;
    period_start: string | null;
    resets_at: string | null;
    total: number;
    entries: LeaderboardEntry[];
    me: LeaderboardMe | null;
}

// Home Intro Video types
export interface IntroVideoSource {
    video: string;
    poster: string | null;
}

export interface IntroVideoConfig {
    revision: number;
    title: string;
    duration_seconds: number;
    landscape: IntroVideoSource | null;
    portrait: IntroVideoSource | null;
    captions: string | null;
}
