'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import ChatPage from '../chat/page';

export default function StaffDashboardPage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && user?.user_type === 'staff') {
            router.replace('/');
        }
    }, [loading, router, user]);

    if (loading || user?.user_type === 'staff') {
        return null;
    }

    return <ChatPage />;
}
