const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const loader = require('./load-ts.cjs');
const post = body => new Request('https://example.test/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
test('registration rejects requests without verified email proof before creating a user', async () => {
    let creates = 0;
    const { POST } = loader({
        '@/core/db/connect': async () => {}, '@/lib/rate-limit': { authRateLimit: async () => null },
        '@/lib/auth': {}, 'next/headers': { cookies: async () => ({ get: () => undefined }) },
        '@/core/models/User': { create: () => { creates++; } }, '@/core/models/OtpStore': {},
    })('src/app/api/auth/register/route.ts');
    const response = await POST(post({ name: 'Student', email: 'student@example.com', password: 'password123' }));
    assert.equal(response.status, 403); assert.equal(creates, 0);
});
test('registration rejects an unverified or expired proof without creating a user', async () => {
    let creates = 0;
    const { POST } = loader({
        mongoose: { connection: { transaction: async fn => fn({}) } },
        '@/core/db/connect': async () => {}, '@/lib/rate-limit': { authRateLimit: async () => null },
        '@/lib/auth': { hashPassword: async () => 'hash' }, 'next/headers': { cookies: async () => ({ get: () => ({ value: 'forged-proof' }) }) },
        '@/core/models/User': { findOne: async () => null, create: () => { creates++; } },
        '@/core/models/OtpStore': { findOneAndDelete: async filter => { assert.ok(filter.verification_hash); assert.ok(filter.expires_at.$gt); return null; } },
    })('src/app/api/auth/register/route.ts');
    assert.equal((await POST(post({ name: 'Student', email: 'student@example.com', password: 'password123' }))).status, 403);
    assert.equal(creates, 0);
});
test('OTP verification issues an HttpOnly proof cookie, binds email and prevents reuse', async () => {
    let consumed = false;
    const { POST } = loader({ '@/lib/rate-limit': { authRateLimit: async () => null },
        '@/core/models/OtpStore': { findOneAndUpdate: async (filter, update) => {
            assert.equal(filter.email, 'student@example.com');
            assert.equal(filter.otp_hash, crypto.createHash('sha256').update('123456').digest('hex'));
            assert.ok(filter.verified_at); assert.ok(update.$set.verification_hash);
            if (consumed) return null; consumed = true; return {};
        } },
    })('src/app/api/auth/verify-otp/route.ts');
    const result = await POST(post({ email: ' STUDENT@example.com ', otp: '123456' }));
    assert.equal(result.status, 200); assert.match(result.headers.get('set-cookie'), /HttpOnly/);
    assert.match(result.headers.get('set-cookie'), /Path=\/api\/auth/);
    assert.equal((await POST(post({ email: 'student@example.com', otp: '123456' }))).status, 400);
});
test('anonymous image uploads are rejected before storage is called', async () => {
    let uploaded = false;
    const { POST } = loader({ '@/lib/auth': { requireContentReviewer: async () => ({ error: new Response('', { status: 401 }) }) },
        '@/lib/rate-limit': {}, '@/core/models/Question': {}, '@/lib/question-media': { storeQuestionMedia: () => { uploaded = true; } },
    })('src/app/api/upload/route.ts');
    assert.equal((await POST(post({}))).status, 401); assert.equal(uploaded, false);
});
test('image validator rejects SVG, disguised content, empty and oversized files', async () => {
    const { validateImage } = loader()('src/lib/upload-validation.ts');
    assert.ok(await validateImage(new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })));
    assert.ok(await validateImage(new File(['<script/>'], 'bad.png', { type: 'image/png' })));
    assert.ok(await validateImage(new File([], 'empty.png', { type: 'image/png' })));
    assert.ok(await validateImage(new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })));
    assert.equal(await validateImage(new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'test.png', { type: 'image/png' })), null);
});
test('shared limiter admits only the configured number of concurrent requests', async () => {
    const counters = new Map();
    const { rateLimit } = loader({ '@/core/db/connect': async () => {}, '@/core/models/RateLimit': {
        findOneAndUpdate: async filter => { const count = (counters.get(filter._id) || 0) + 1; counters.set(filter._id, count); return { count }; },
    } })('src/lib/rate-limit.ts');
    const responses = await Promise.all(Array.from({ length: 20 }, () => rateLimit('test-user', 3, 60000)));
    assert.equal(responses.filter(r => !r).length, 3);
    assert.ok(responses.filter(Boolean).every(r => r.status === 429 && Number(r.headers.get('retry-after')) > 0));
});
test('non-admin cannot resolve reports', async () => {
    let modified = false;
    const { PATCH } = loader({ '@/lib/auth': { requireAdmin: async () => ({ error: new Response('', { status: 403 }) }) },
        '@/core/models/Report': { findOneAndUpdate: () => { modified = true; } },
    })('src/app/api/reports/[id]/route.ts');
    assert.equal((await PATCH(post({}), { params: Promise.resolve({ id: '111111111111111111111111' }) })).status, 403);
    assert.equal(modified, false);
});
test('settings reject zero or excessive goals', async () => {
    const { PUT } = loader({ '@/lib/auth': { getCurrentUser: async () => ({ userId: 'user' }) }, '@/core/models/User': {}, '@/core/db/connect': async () => {} })('src/app/api/user/settings/route.ts');
    for (const goal of [0, -1, 101, '10']) assert.equal((await PUT(post({ dailyQuantGoal: goal, dailyReasoningGoal: 10, targetYear: new Date().getFullYear() }))).status, 400);
});
