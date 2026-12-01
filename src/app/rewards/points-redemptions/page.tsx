'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LegacyPointsRedemptionsRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        params.set('source', 'points');
        router.replace(`/requests?${params.toString()}`);
    }, [router]);

    return null;
}
