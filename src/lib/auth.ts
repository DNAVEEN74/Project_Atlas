import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isContentRole, type ContentRole } from '@/lib/user-roles';

function jwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
    return secret;
}
const JWT_EXPIRES_IN = '7d';
const COOKIE_NAME = 'atlas_auth_token';

export interface JWTPayload {
    userId: string;
    email: string;
}

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
    const saltRounds = 12;
    return bcrypt.hash(password, saltRounds);
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

/**
 * Generate a JWT token
 */
export function generateToken(payload: JWTPayload): string {
    return jwt.sign(payload, jwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verify and decode a JWT token
 */
export function verifyToken(token: string): JWTPayload | null {
    try {
        const claims = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] });
        if (typeof claims === 'string' || typeof claims.userId !== 'string' || typeof claims.email !== 'string') return null;
        if (!/^[0-9a-f]{24}$/i.test(claims.userId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email)) return null;
        return { userId: claims.userId, email: claims.email };
    } catch {
        return null;
    }
}

/**
 * Set auth cookie (server-side)
 */
export async function setAuthCookie(token: string): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
        path: '/',
    });
}

/**
 * Get auth cookie (server-side)
 */
export async function getAuthCookie(): Promise<string | undefined> {
    const cookieStore = await cookies();
    return cookieStore.get(COOKIE_NAME)?.value;
}

/**
 * Clear auth cookie (server-side)
 */
export async function clearAuthCookie(): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE_NAME);
}

/**
 * Get current user from cookie
 */
export async function getCurrentUser(): Promise<JWTPayload | null> {
    const token = await getAuthCookie();
    if (!token) return null;
    const claims = verifyToken(token);
    if (!claims) return null;
    const dbConnect = (await import('@/core/db/connect')).default;
    const User = (await import('@/core/models/User')).default;
    await dbConnect();
    return await User.exists({ _id: claims.userId }) ? claims : null;
}

/**
 * Verify the current user is an admin. Returns { user, error? }.
 * If error is set, return it directly as the route response.
 */
type ContentAuthorization =
    | { user: JWTPayload; role: ContentRole; error: null }
    | { user: null; role: null; error: NextResponse };

export async function requireContentReviewer(adminOnly = false): Promise<ContentAuthorization> {
    const authUser = await getCurrentUser();
    if (!authUser) {
        return {
            user: null,
            role: null,
            error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
        };
    }

    // Lazy import to avoid circular deps — only needed for admin check
    const dbConnect = (await import('@/core/db/connect')).default;
    const User = (await import('@/core/models/User')).default;

    await dbConnect();
    const user = await User.findById(authUser.userId).select('email role').lean();

    if (!user || user.email !== authUser.email || !isContentRole(user.role) || (adminOnly && user.role !== 'ADMIN')) {
        return {
            user: null,
            role: null,
            error: NextResponse.json({ error: adminOnly ? 'Admin access required' : 'Content review access required' }, { status: 403 }),
        };
    }

    return { user: authUser, role: user.role, error: null };
}

export function requireAdmin(): Promise<ContentAuthorization> {
    return requireContentReviewer(true);
}
