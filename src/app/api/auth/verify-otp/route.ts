import { NextResponse } from 'next/server';
import crypto from 'crypto';
import OtpStore from '@/core/models/OtpStore';
import { authRateLimit } from '@/lib/rate-limit';
import { apiError, ApiError } from '@/lib/api-error';
export async function POST(req: Request) {
    try {
        const { email, otp } = await req.json();
        const blocked = await authRateLimit(req, 'verify-otp', email);
        if (blocked) return blocked;
        if (typeof email !== 'string' || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new ApiError(400, 'Email and six-digit OTP are required');
        const proof = crypto.randomBytes(32).toString('hex');
        const record = await OtpStore.findOneAndUpdate({ email: email.trim().toLowerCase(),
            otp_hash: crypto.createHash('sha256').update(otp).digest('hex'), expires_at: { $gt: new Date() }, verified_at: { $exists: false },
        }, { $set: { verification_hash: crypto.createHash('sha256').update(proof).digest('hex'), verified_at: new Date() } });
        if (!record) throw new ApiError(400, 'Invalid or expired OTP. Please request a new one.');
        const response = NextResponse.json({ success: true, verified: true });
        response.cookies.set('atlas_registration', proof, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth', maxAge: 600 });
        return response;
    } catch (error) { return apiError(error); }
}
