const assert = require('node:assert/strict');
const { test } = require('node:test');
const loader = require('./load-ts.cjs');

const load = () => loader()('src/lib/product-analytics.ts');

function harness(t, domain) {
    const savedDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
    const savedEndpoint = process.env.NEXT_PUBLIC_PLAUSIBLE_ENDPOINT;
    delete process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
    delete process.env.NEXT_PUBLIC_PLAUSIBLE_ENDPOINT;
    if (domain) process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN = domain;

    const requests = [];
    const document = { cookie: '' };
    const window = { location: { origin: 'https://example.test', protocol: 'https:', pathname: '/problems/private-id' } };
    const originalFetch = globalThis.fetch;
    Object.assign(globalThis, {
        document,
        window,
        fetch: async (...args) => { requests.push(args); },
    });
    t.after(() => {
        globalThis.fetch = originalFetch;
        delete globalThis.document;
        delete globalThis.window;
        if (savedDomain === undefined) delete process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
        else process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN = savedDomain;
        if (savedEndpoint === undefined) delete process.env.NEXT_PUBLIC_PLAUSIBLE_ENDPOINT;
        else process.env.NEXT_PUBLIC_PLAUSIBLE_ENDPOINT = savedEndpoint;
    });

    return { analytics: load(), document, requests };
}

test('Plausible configuration is explicit and validates endpoint and domain', () => {
    const { resolveAnalyticsConfig } = load();
    assert.equal(resolveAnalyticsConfig(), null);
    assert.equal(resolveAnalyticsConfig('https://example.test'), null);
    assert.equal(resolveAnalyticsConfig('example.test', 'http://example.test/api/event'), null);
    assert.equal(resolveAnalyticsConfig('example.test', 'https://example.test/api/event?token=secret'), null);
    assert.deepEqual(resolveAnalyticsConfig(' Example.Test ', 'https://metrics.example.test/api/event'), {
        domain: 'example.test',
        endpoint: 'https://metrics.example.test/api/event',
    });
});

test('analytics make no requests when disabled, even with persisted consent', t => {
    const { analytics, document, requests } = harness(t);
    assert.equal(analytics.analyticsEnabled, false);
    document.cookie = 'pl_analytics_consent=accepted';
    analytics.trackPageview('/dashboard');
    analytics.trackProductEvent('Practice Answer Submitted');
    assert.deepEqual(requests, []);
});

test('analytics respect consent and send only minimized payloads', t => {
    const { analytics, document, requests } = harness(t, 'example.test');
    assert.equal(analytics.analyticsEnabled, true);
    analytics.trackPageview('/dashboard');
    document.cookie = 'legacy=accepted; pl_analytics_consent=declined';
    analytics.trackProductEvent('Practice Answer Submitted');
    assert.deepEqual(requests, []);

    analytics.setAnalyticsConsent('accepted');
    assert.equal(document.cookie, 'pl_analytics_consent=accepted; Path=/; Max-Age=15552000; SameSite=Lax; Secure');
    analytics.trackPageview('/sprint/session-id/review/question-id');
    analytics.trackProductEvent('Practice Answer Submitted');
    analytics.trackPageview('/reset-password');
    analytics.trackPageview('/admin/review');
    analytics.trackPageview('/problems/id?email=someone@example.test');
    analytics.trackProductEvent('Name from user input');
    analytics.setAnalyticsConsent('declined');
    analytics.trackPageview('/dashboard');

    assert.equal(requests.length, 2);
    const payloads = requests.map(([endpoint, options]) => {
        assert.equal(endpoint, 'https://plausible.io/api/event');
        assert.equal(options.method, 'POST');
        assert.equal(options.credentials, 'omit');
        assert.equal(options.referrerPolicy, 'no-referrer');
        return JSON.parse(options.body);
    });
    assert.deepEqual(payloads, [
        { name: 'pageview', domain: 'example.test', url: 'https://example.test/sprint/session/review/question' },
        { name: 'Practice Answer Submitted', domain: 'example.test', url: 'https://example.test/problems/question' },
    ]);
});
