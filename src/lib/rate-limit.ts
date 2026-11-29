import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import RateLimit from '@/core/models/RateLimit';

// Shared, atomic fixed-window counters. TTL cleanup is not required for correctness.
export async function rateLimit(key: string, limit: number, windowMs: number) {
    await dbConnect();
    const bucket = Math.floor(Date.now() / windowMs);
    const id = createHash('sha256').update(`${key}:${bucket}`).digest('hex');
    const expires = new Date((bucket + 1) * windowMs);
    let counter;
    try {
        counter = await RateLimit.findOneAndUpdate({ _id: id }, {
            $inc: { count: 1 }, $setOnInsert: { expires_at: expires },
        }, { upsert: true, new: true });
    } catch (error) {
        if ((error as { code?: number }).code !== 11000) throw error;
        counter = await RateLimit.findOneAndUpdate({ _id: id }, { $inc: { count: 1 } }, { new: true });
    }
    if (!counter || counter.count > limit) {
        return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, {
            status: 429, headers: { 'Retry-After': String(Math.max(1, Math.ceil((expires.getTime() - Date.now()) / 1000))) },
        });
    }
    return null;
}

export async function authRateLimit(req: Request, action: string, email?: unknown) {
    // Only trust Vercel's overwritten proxy header. Locally use a shared fallback.
    const ip = process.env.VERCEL ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown' : 'local';
    const blocked = await rateLimit(`auth:${action}:ip:${ip}`, action === 'login' ? 30 : 15, 15 * 60_000);
    if (blocked) return blocked;
    if (typeof email === 'string') return rateLimit(`auth:${action}:email:${email.trim().toLowerCase()}`, action === 'verify-otp' ? 10 : 5, 15 * 60_000);
    return null;
}
