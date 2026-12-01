'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LegacyRewardRedemptionsRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const query = params.toString();
        router.replace(query ? `/requests?${query}` : '/requests');
    }, [router]);

    return null;
}
