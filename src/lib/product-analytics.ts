const CONSENT_COOKIE = 'pl_analytics_consent';
const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
const DEFAULT_ENDPOINT = 'https://plausible.io/api/event';
const STATIC_PATHS = new Set([
    '/', '/login', '/register', '/problems', '/sprint', '/sprint/history',
    '/dashboard', '/dashboard/topics', '/bookmarks', '/games',
]);

const PRODUCT_EVENTS = [
    'Account Created',
    'Practice Answer Submitted',
    'Sprint Started',
    'Sprint Completed',
] as const;

type ProductEvent = typeof PRODUCT_EVENTS[number];
export type AnalyticsConsent = 'accepted' | 'declined';

export function resolveAnalyticsConfig(domainValue?: string, endpointValue?: string) {
    const domain = domainValue?.trim().toLowerCase();
    if (!domain || !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/.test(domain)) return null;

    try {
        const endpoint = new URL(endpointValue?.trim() || DEFAULT_ENDPOINT);
        if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
            return null;
        }
        return { domain, endpoint: endpoint.href };
    } catch {
        return null;
    }
}

const config = resolveAnalyticsConfig(
    process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN,
    process.env.NEXT_PUBLIC_PLAUSIBLE_ENDPOINT,
);

export const analyticsEnabled = config !== null;

export function readAnalyticsConsent(cookieHeader: string): AnalyticsConsent | null {
    for (const entry of cookieHeader.split(';')) {
        const cookie = entry.trim();
        if (cookie === `${CONSENT_COOKIE}=accepted`) return 'accepted';
        if (cookie === `${CONSENT_COOKIE}=declined`) return 'declined';
    }
    return null;
}

export function getAnalyticsConsent() {
    if (typeof document === 'undefined') return null;

    try {
        return readAnalyticsConsent(document.cookie);
    } catch {
        return null;
    }
}

const consentListeners = new Set<() => void>();

export function subscribeToAnalyticsConsent(listener: () => void) {
    consentListeners.add(listener);
    window.addEventListener('focus', listener);
    document.addEventListener('visibilitychange', listener);
    return () => {
        consentListeners.delete(listener);
        window.removeEventListener('focus', listener);
        document.removeEventListener('visibilitychange', listener);
    };
}

export function setAnalyticsConsent(consent: AnalyticsConsent) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    try {
        document.cookie = `${CONSENT_COOKIE}=${consent}; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax${secure}`;
    } catch {
        // The browser may block cookies. Tracking requires a readable consent cookie.
    }
    consentListeners.forEach(listener => listener());
}

export function analyticsPath(pathname: string) {
    if (STATIC_PATHS.has(pathname)) return pathname;
    if (/^\/problems\/[^/?#]+$/.test(pathname)) return '/problems/question';
    if (/^\/sprint\/[^/?#]+\/review\/[^/?#]+$/.test(pathname)) return '/sprint/session/review/question';
    const sprint = pathname.match(/^\/sprint\/[^/?#]+(\/(?:summary|review))?$/);
    return sprint ? `/sprint/session${sprint[1] ?? ''}` : null;
}

function sendEvent(name: ProductEvent | 'pageview', pathname: string) {
    if (!config || getAnalyticsConsent() !== 'accepted') return;
    const path = analyticsPath(pathname);
    if (!path) return;

    void fetch(config.endpoint, {
        method: 'POST',
        body: JSON.stringify({ name, domain: config.domain, url: window.location.origin + path }),
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        keepalive: true,
    }).catch(() => {
        // Analytics delivery must not interrupt the user's interaction.
    });
}

export function trackPageview(pathname: string) {
    sendEvent('pageview', pathname);
}

export function trackProductEvent(event: ProductEvent) {
    if (typeof window === 'undefined' || !PRODUCT_EVENTS.includes(event)) return;
    sendEvent(event, window.location.pathname);
}
