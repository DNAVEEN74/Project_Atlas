import { NextRequest, NextResponse } from "next/server";
import crypto from 'crypto';
import mongoose from 'mongoose';
import OtpStore from '@/core/models/OtpStore';
import { cookies } from 'next/headers';
import { ApiError, apiError } from '@/lib/api-error';
import { authRateLimit } from '@/lib/rate-limit';
import dbConnect from "@/core/db/connect";
import User from "@/core/models/User";
import { hashPassword, generateToken, setAuthCookie } from "@/lib/auth";

export async function POST(req: NextRequest) {
    try {
        await dbConnect();

        const body = await req.json();
        const {
            email,
            password,
            name,
            targetExam, // Optional in UI, default SSC_CGL
            targetYear,
            dailyQuantGoal,
            dailyReasoningGoal,
        } = body;

        const blocked = await authRateLimit(req, 'register', email);
        if (blocked) return blocked;
        if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || typeof name !== 'string' || !name.trim()) throw new ApiError(400, 'Valid name, email and password are required');
        if (password.length > 128 || name.trim().length > 100 || (targetYear !== undefined && (!Number.isInteger(targetYear) || targetYear < new Date().getFullYear() || targetYear > new Date().getFullYear() + 5)) || [dailyQuantGoal, dailyReasoningGoal].some(v => v !== undefined && (!Number.isInteger(v) || v < 5 || v > 100))) throw new ApiError(400, 'Invalid account preferences');
        const proof = (await cookies()).get('atlas_registration')?.value;
        if (!proof) throw new ApiError(403, 'Verify your email before registering');
        // Validation
        if (!email || !password || !name) {
            return NextResponse.json(
                { error: "Email, password, and name are required" },
                { status: 400 }
            );
        }

        if (password.length < 6) {
            return NextResponse.json(
                { error: "Password must be at least 6 characters" },
                { status: 400 }
            );
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.trim().toLowerCase() });
        if (existingUser) {
            return NextResponse.json(
                { error: "An account with this email already exists" },
                { status: 409 }
            );
        }

        // Generate username (simple for now)
        const baseUsername = email.split('@')[0];
        const uniqueSuffix = Math.floor(Math.random() * 10000);
        const username = `${baseUsername}${uniqueSuffix}`;

        // Hash password
        const password_hash = await hashPassword(password);

        // Create user
        const user = await mongoose.connection.transaction(async tx => {
            const verified = await OtpStore.findOneAndDelete({ email: email.trim().toLowerCase(), verification_hash: crypto.createHash('sha256').update(proof).digest('hex'), verified_at: { $exists: true }, expires_at: { $gt: new Date() } }, { session: tx });
            if (!verified) throw new ApiError(403, 'Email verification expired. Request a new code.');
            const [created] = await User.create([{
            email: email.trim().toLowerCase(),
            password_hash,
            profile: {
                name,
                username,
                avatar_url: '' // optional
            },
            target_exam: 'SSC_CGL', // Currently only one supported
            target_year: targetYear || new Date().getFullYear(),
            config: {},
            preferences: {
                daily_quant_goal: Math.min(Math.max(dailyQuantGoal || 5, 5), 100),
                daily_reasoning_goal: Math.min(Math.max(dailyReasoningGoal || 5, 5), 100),
            },
            stats: {
                total_solved: 0,
                total_correct: 0,
                current_streak: 0,
                max_streak: 0,
                last_active_date: new Date().toISOString().split('T')[0]
            },
            role: 'USER', is_email_verified: true
        }], { session: tx });
            return created;
        });
        (await cookies()).set('atlas_registration', '', { path: '/api/auth', maxAge: 0 });

        // Generate JWT token
        const token = generateToken({
            userId: user._id.toString(),
            email: user.email,
        });

        // Set cookie
        await setAuthCookie(token);

        return NextResponse.json({
            success: true,
            user: {
                id: user._id,
                email: user.email,
                name: user.profile.name,
                username: user.profile.username,
                targetExam: user.target_exam,
                dailyQuantGoal: user.preferences.daily_quant_goal,
                dailyReasoningGoal: user.preferences.daily_reasoning_goal,
            },
        });
    } catch (error) {
        if ((error as { code?: number }).code === 11000) return NextResponse.json({ error: 'An account with these details already exists' }, { status: 409 });
        return apiError(error);
    }
}
