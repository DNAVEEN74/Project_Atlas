import mongoose, { Schema, Document, Model } from 'mongoose';
import { userRoles, type UserRole } from '@/lib/user-roles';

export interface IUser extends Document {
    email: string;                    // unique, indexed
    password_hash: string;
    profile: {
        name: string;
        username: string;               // unique, indexed
        avatar_url?: string;
    };
    target_exam: 'SSC_CGL';
    target_year: number; // e.g., 2025
    config: Record<string, never>;
    preferences: {
        daily_quant_goal: number;       // 5-100
        daily_reasoning_goal: number;   // 5-100
    };
    stats: {
        total_solved: number;
        total_correct: number;
        current_streak: number;
        max_streak: number;
        last_active_date: string;       // "YYYY-MM-DD"
        ai_questions_today?: number;
        ai_questions_date?: string;       // "YYYY-MM-DD"
    };
    sprint_configs: {
        name: string;
        subject: 'QUANT' | 'REASONING';
        topics: string[];
        difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'MIXED';
        question_count: number;
        years?: number[];
        difficulties?: ('EASY' | 'MEDIUM' | 'HARD')[];
        duration_seconds?: number;
        penalty?: number;
        created_at: Date;
        last_used?: Date;
    }[];
    role: UserRole;
    // Password reset
    password_reset_token?: string;
    password_reset_expires?: Date;
    // Email OTP verification
    email_otp?: string;
    email_otp_expires?: Date;
    is_email_verified?: boolean;
    created_at: Date;
    updated_at: Date;
}

const UserSchema: Schema = new Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true
        },
        password_hash: { type: String, required: true },

        profile: {
            name: { type: String, required: true },
            username: { type: String, required: true, unique: true, index: true },
            avatar_url: { type: String },
        },

        target_exam: {
            type: String,
            enum: ['SSC_CGL'],
            default: 'SSC_CGL',
        },

        target_year: {
            type: Number,
            default: () => new Date().getFullYear(),
        },

        config: {
        },

        preferences: {
            daily_quant_goal: { type: Number, default: 5, min: 5, max: 100 },
            daily_reasoning_goal: { type: Number, default: 5, min: 5, max: 100 },
        },

        stats: {
            total_solved: { type: Number, default: 0 },
            total_correct: { type: Number, default: 0 },
            current_streak: { type: Number, default: 0 },
            max_streak: { type: Number, default: 0 },
            last_active_date: { type: String, default: () => new Date().toISOString().split('T')[0] },
            ai_questions_today: { type: Number, default: 0 },
            ai_questions_date: { type: String, default: '' },
        },

        sprint_configs: {
            type: [{
                name: { type: String, required: true },
                subject: { type: String, enum: ['QUANT', 'REASONING'], required: true },
                topics: [{ type: String }],
                difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD', 'MIXED'], required: true },
                question_count: { type: Number, required: true, min: 1, max: 50 },
                years: [Number],
                difficulties: [String],
                duration_seconds: Number,
                penalty: Number,
                created_at: { type: Date, default: Date.now },
                last_used: { type: Date }
            }],
            default: [],
            validate: {
                validator: function (configs: IUser['sprint_configs']) {
                    return configs.length <= 5;
                },
                message: 'Maximum 5 sprint configurations allowed'
            }
        },

        role: {
            type: String,
            enum: userRoles,
            default: 'USER',
        },

        // Password reset
        password_reset_token: { type: String },
        password_reset_expires: { type: Date },
        // Email OTP
        email_otp: { type: String },
        email_otp_expires: { type: Date },
        is_email_verified: { type: Boolean, default: false },
    },
    { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Prevent overwriting model during compile in development
const User: Model<IUser> =
    mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;
