'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { trackPageview } from '@/lib/product-analytics';
import { useAnalyticsConsent } from './CookieConsent';

export function AnalyticsPageviews() {
    const pathname = usePathname();
    const consent = useAnalyticsConsent();
    const lastPath = useRef<string | null>(null);

    useEffect(() => {
        if (consent !== 'accepted' || !pathname || pathname === lastPath.current) return;
        lastPath.current = pathname;
        trackPageview(pathname);
    }, [pathname, consent]);

    return null;
}
