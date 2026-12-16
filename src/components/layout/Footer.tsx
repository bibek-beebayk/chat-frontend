'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const Footer: React.FC = () => {
    const pathname = usePathname();
    const isChatPage = pathname?.startsWith('/chat') || pathname?.startsWith('/staff-dashboard');
    const isAuthPage = ['/login', '/register', '/verify-otp', '/set-password', '/forgot-password', '/username-setup'].some((prefix) => pathname?.startsWith(prefix));

    if (isChatPage || isAuthPage) return null;

    return (
        <footer data-app-footer="true" style={{
            marginTop: 'auto',
            textAlign: 'center',
            color: 'var(--color-text-muted)',
            fontSize: '0.9rem',
            padding: '2rem 1rem',
            borderTop: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-bg-secondary)'
        }}>
            <p>&copy; {new Date().getFullYear()} Rollin Community. All rights reserved.</p>
            <div style={{ marginTop: '0.5rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                <Link href="/privacy" style={{ cursor: 'pointer', color: 'var(--color-text-muted)', textDecoration: 'none' }}>Privacy Policy</Link>
                <Link href="/terms" style={{ cursor: 'pointer', color: 'var(--color-text-muted)', textDecoration: 'none' }}>Terms of Service</Link>
                <Link href="/download" style={{ cursor: 'pointer', color: 'var(--color-text-muted)', textDecoration: 'none' }}>Download App</Link>
            </div>
        </footer>
    );
};
