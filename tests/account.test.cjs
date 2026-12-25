const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Types } = require('mongoose');
const loader = require('./load-ts.cjs');

const userId = new Types.ObjectId();
const email = 'student@example.test';
const makeRequest = (method, body) => new Request('https://example.test/api/user/account', {
    method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
});
const models = ['Attempt', 'Bookmark', 'DailyActivity', 'GameScore', 'Report', 'Session', 'StudyCollection', 'StudyQuestion', 'OtpStore'];

function accountHarness() {
    const deletions = [];
    let cookieCleared = false;
    let avatarDeleted = false;
    const account = { _id: userId, email, password_hash: 'stored hash', profile: { avatar_url: '/avatar.png' } };
    const dataModels = Object.fromEntries(models.map(name => ['@/core/models/' + name, {
        find(query) {
            assert.equal(query.user_id, String(userId));
            return { select: () => ({ lean: async () => [{ marker: name }] }) };
        },
        async deleteMany(query, { session }) {
            assert.equal(session.tag, 'transaction');
            assert.equal(name === 'OtpStore' ? query.email : query.user_id, name === 'OtpStore' ? email : userId);
            deletions.push(name);
        },
    }]));
    const load = loader({
        ...dataModels,
        '@/lib/auth': {
            getCurrentUser: async () => ({ userId: String(userId), email }),
            verifyPassword: async (password, hash) => password === 'current password' && hash === 'stored hash',
            clearAuthCookie: async () => { cookieCleared = true; },
        },
        '@/lib/rate-limit': { rateLimit: async () => null },
        '@/lib/r2': { deleteUserAvatars: async id => { assert.equal(id, String(userId)); avatarDeleted = true; } },
        '@/core/db/connect': async () => {},
        '@/core/models/User': {
            findById(id) {
                assert.equal(id, String(userId));
                return { select: selection => ({ lean: async () => {
                    if (selection.includes('password_hash')) return account;
                    return { _id: userId, email, profile: { name: 'Student' } };
                } }) };
            },
            async deleteOne(query, { session }) {
                assert.equal(query._id, userId);
                assert.equal(query.password_hash, account.password_hash);
                assert.equal(session.tag, 'transaction');
                deletions.push('User');
                return { deletedCount: 1 };
            },
        },
        mongoose: { connection: { transaction: callback => callback({ tag: 'transaction' }) } },
    });
    return {
        route: load('src/app/api/user/account/route.ts'), deletions,
        avatarDeleted: () => avatarDeleted, cookieCleared: () => cookieCleared,
    };
}

test('export requires the password and includes personal study data without credentials', async () => {
    const { route } = accountHarness();
    assert.equal((await route.POST(makeRequest('POST', { currentPassword: 'wrong' }))).status, 403);
    const response = await route.POST(makeRequest('POST', { currentPassword: 'current password' }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const data = await response.json();
    assert.equal(data.profile.email, email);
    assert.equal(data.profile.password_hash, undefined);
    assert.equal(data.study[0].marker, 'StudyQuestion');
    assert.equal(data.collections[0].marker, 'StudyCollection');
});

test('deletion requires password and explicit confirmation, then removes owned records and clears cookies', async () => {
    const { route, deletions, avatarDeleted, cookieCleared } = accountHarness();
    const withoutConfirm = await route.DELETE(makeRequest('DELETE', { currentPassword: 'current password' }));
    assert.equal(withoutConfirm.status, 400);
    assert.deepEqual(deletions, []);
    assert.equal(avatarDeleted(), false);
    const result = await route.DELETE(makeRequest('DELETE', { currentPassword: 'current password', confirm: 'DELETE' }));
    assert.equal(result.status, 200);
    assert.deepEqual(deletions, ['User', ...models]);
    assert.equal(avatarDeleted(), true);
    assert.equal(cookieCleared(), true);
});

test('a valid cookie for a deleted account no longer authenticates', async () => {
    let token;
    let exists = true;
    const load = loader({
        'next/headers': { cookies: async () => ({ get: () => ({ value: token }) }) },
        '@/core/db/connect': async () => {},
        '@/core/models/User': { exists: async query => {
            assert.equal(query._id, String(userId));
            return exists ? { _id: userId } : null;
        } },
    });
    const { generateToken, getCurrentUser } = load('src/lib/auth.ts');
    const previous = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'fake-account-test-secret-at-least-32-characters';
    try {
        token = generateToken({ userId: String(userId), email });
        assert.equal((await getCurrentUser()).userId, String(userId));
        exists = false;
        assert.equal(await getCurrentUser(), null);
    } finally {
        if (previous === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previous;
    }
});
