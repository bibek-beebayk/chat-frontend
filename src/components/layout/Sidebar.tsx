import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Sidebar.module.css';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useUnreadMessagesCount } from '@/hooks/useUnreadMessagesCount';

type NavItem = {
    href: string;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    badgeTone?: 'normal' | 'vip' | 'pink';
};

type NavGroup = {
    title: string;
    items: NavItem[];
};

export function Sidebar({ onClose }: { onClose?: () => void }) {
    const pathname = usePathname();
    const { user, loading } = useAuth();
    const unreadCount = useUnreadMessagesCount();
    const { themeMode, setThemeMode } = useTheme();
    const isRoleLoading = loading && !user;
    const isStaff = user?.user_type === 'staff';
    const isPlayer = user?.user_type === 'player';
    const showStaffOnlyLinks = !isRoleLoading && isStaff;

    const homeItem = {
        href: '/',
        label: isStaff ? 'Dashboard' : 'Home',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
    };
    const chatItem = {
        href: '/chat',
        label: 'Chat',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>,
        badge: unreadCount > 0 ? (unreadCount > 99 ? '99+' : String(unreadCount)) : undefined
    };
    const announcementsItem = {
        href: '/announcements',
        label: 'Announcements',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>,
        badge: 'New'
    };
    const faqItem = {
        href: '/faq',
        label: 'FAQ',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
    };
    const usersItem = {
        href: '/users',
        label: 'Users',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><path d="M20 8v6"></path><path d="M23 11h-6"></path></svg>
    };
    const analyticsItem = {
        href: '/analytics',
        label: 'Analytics',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"></path><rect x="7" y="12" width="3" height="5"></rect><rect x="12" y="8" width="3" height="9"></rect><rect x="17" y="5" width="3" height="12"></rect></svg>
    };
    const downloadItem = {
        href: '/download',
        label: 'Download',
        icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
    };

    // The new player-only dashboard's nav (see PlayerHomePage) - kept
    // separate from agentNavGroups below so agent's sidebar is untouched.
    const newPlayerNavGroups: NavGroup[] = [
        {
            title: 'PLAY',
            items: [
                homeItem,
                { href: '/games', label: 'Games', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="6" width="20" height="12" rx="2" ry="2"></rect><path d="M12 12h.01M16 12h.01M8 12h.01"></path></svg> },
                { href: '/challenges', label: 'Challenges', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg> },
                { href: '/rewards', label: 'Rewards', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg> },
                { href: '/levels', label: 'Rollin Levels', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7z"></path><path d="M5 19h14"></path></svg> },
                { href: '/leaderboards', label: 'Leaderboard', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20v-6M6 20V10M18 20V4"></path></svg> },
            ]
        },
        {
            title: 'COMMUNITY',
            items: [
                { href: '/posts', label: 'Feed', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> },
                chatItem,
                { href: '/connections', label: 'Connections', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> },
                { href: '/events', label: 'Events', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg> },
                announcementsItem,
            ]
        },
        {
            title: 'SUPPORT',
            items: [
                faqItem,
                { href: '/guidelines', label: 'Community Guidelines', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> },
                downloadItem,
            ]
        },
    ];

    const agentNavGroups: NavGroup[] = [
        {
            title: 'COMMUNITY',
            items: [
                homeItem,
                { href: '/posts', label: 'Posts', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> },
                { href: '/connections', label: 'Connections', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> },
                chatItem,
                announcementsItem,
                // { href: '/discussion', label: 'General Discussion', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg> },
                // { href: '/tips', label: 'Tips & Strategies', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg> },
                // { href: '/bugs', label: 'Bug Reports', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path></svg> },
                // { href: '/suggestions', label: 'Suggestions', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg> },
            ]
        },
        {
            title: 'FEATURES',
            items: [
                { href: '/games', label: 'Games', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="6" width="20" height="12" rx="2" ry="2"></rect><path d="M12 12h.01M16 12h.01M8 12h.01"></path></svg> },
                // { href: '/rewards', label: 'Rewards', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 12 20 22 4 22 4 12"></polyline><rect x="2" y="7" width="20" height="5"></rect><line x1="12" y1="22" x2="12" y2="7"></line><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"></path><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"></path></svg> },
                // { href: '/events', label: 'Events', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg> },
                // { href: '/leaderboards', label: 'Leaderboards', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20v-6M6 20V10M18 20V4"></path></svg> },
                // { href: '/vip', label: 'VIP Lounge', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>, badge: 'VIP' },
            ]
        },
        {
            title: 'SUPPORT',
            items: [
                // { href: '/support', label: 'Support Center', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"></path></svg> },
                faqItem,
                { href: '/guidelines', label: 'Guidelines', icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg> },
                downloadItem,
            ]
        },
    ];

    const staffNavGroups: NavGroup[] = [
        {
            title: 'WORK',
            items: [
                homeItem,
                {
                    href: '/requests',
                    label: 'Requests',
                    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="8" width="18" height="13" rx="2"></rect><path d="M12 8v13"></path><path d="M3 12h18"></path><path d="M12 8H8.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8z"></path><path d="M12 8h3.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8z"></path></svg>,
                },
                {
                    href: '/chat',
                    label: 'Support chats',
                    icon: chatItem.icon,
                    badge: chatItem.badge,
                    badgeTone: 'pink',
                },
            ]
        },
        {
            title: 'CONTENT',
            items: [
                announcementsItem,
                {
                    href: '/events',
                    label: 'Events',
                    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>,
                },
                {
                    href: '/posts',
                    label: 'Posts',
                    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>,
                },
                faqItem,
            ]
        },
        {
            title: 'COMMUNITY',
            items: [
                usersItem,
                analyticsItem,
                {
                    href: '/activity-log',
                    label: 'Activity log',
                    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>,
                },
            ]
        },
        {
            title: 'SUPPORT',
            items: [downloadItem]
        },
    ];

    const navGroups = isRoleLoading ? [] : showStaffOnlyLinks ? staffNavGroups : isPlayer ? newPlayerNavGroups : agentNavGroups;

    return (
        <div className={styles.sidebar}>
            <div className={styles.logoSection}>
                <img src="/logo-2.png" alt="Rollin Community" className={styles.logoImage} />
            </div>


            <nav className={styles.navContainer}>
                {navGroups.map((group, idx) => (
                    <div key={idx} className={styles.navGroup}>
                        <h4 className={styles.groupTitle}>{group.title}</h4>
                        {group.items.map((item, i) => (
                            <Link 
                                key={i} 
                                href={item.href} 
                                className={`${styles.navItem} ${pathname === item.href ? styles.active : ''}`}
                                onClick={onClose}
                            >
                                <span className={styles.navIcon}>{item.icon}</span>
                                <span className={styles.navLabel}>{item.label}</span>
                                {item.badge && (
                                    <span
                                        className={`${styles.badge} ${
                                            item.badgeTone === 'pink'
                                                ? styles.badgePink
                                                : item.badge === 'VIP'
                                                  ? styles.badgeVip
                                                  : styles.badgeNormal
                                        }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </Link>
                        ))}
                    </div>
                ))}
            </nav>

            {/* <div className={styles.promoAd}>
                <img src="/shark_character_1781349162629.png" alt="Try Hi-Rollin Demo" className={styles.promoImage} />
                <div className={styles.promoText}>
                    <h5>Try Hi-Rollin Demo</h5>
                    <p>Play the latest games in demo mode!</p>
                </div>
            </div> */}

            <div className={styles.sidebarFooter}>
                <button type="button" className={styles.themeToggle} onClick={() => setThemeMode(themeMode === 'dark' ? 'light' : 'dark')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
                    <span>{themeMode === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
                </button>
                {/* <div className={styles.footerLinks}>
                    <p>&copy; 2026 Rollin Community. All rights reserved.</p>
                    <div>
                        <Link href="/privacy">Privacy Policy</Link>
                        <span>•</span>
                        <Link href="/terms">Terms of Service</Link>
                    </div>
                </div> */}
            </div>
        </div>
    );
}
