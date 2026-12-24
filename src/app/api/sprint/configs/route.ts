import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import User from '@/core/models/User';
import { getCurrentUser } from '@/lib/auth';
import { apiError, ApiError } from '@/lib/api-error';
import { parseSprintConfig } from '@/lib/sprint-pool';

async function getUserId() {
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, 'Authentication required');
    await dbConnect();
    return user.userId;
}

export async function GET(req: Request) {
    try {
        const id = await getUserId();
        const subject = new URL(req.url).searchParams.get('subject');
        const user = await User.findById(id).select('sprint_configs').lean();
        if (!user) throw new ApiError(404, 'User not found');
        const configs = (user.sprint_configs ?? []).filter(config => !subject || config.subject === subject)
            .sort((a, b) => new Date(b.last_used ?? b.created_at).getTime() - new Date(a.last_used ?? a.created_at).getTime());
        return NextResponse.json({ success: true, configs });
    } catch (error) {
        return apiError(error);
    }
}

export async function POST(req: Request) {
    try {
        const id = await getUserId();
        const body = await req.json().catch(() => null);
        if (typeof body?.name !== 'string' || !body.name.trim() || body.name.trim().length > 60) {
            throw new ApiError(400, 'Enter a preset name up to 60 characters');
        }
        const input = parseSprintConfig({ ...body, questionCount: body.question_count, timeLimitSeconds: body.duration_seconds });
        const config = {
            name: body.name.trim(), subject: input.subject, topics: input.topics, years: input.years,
            difficulty: input.difficulty, difficulties: input.difficulties, question_count: input.questionCount,
            duration_seconds: input.timeLimitSeconds, penalty: input.penalty, created_at: new Date(),
        };
        const update = await User.updateOne({
            _id: id, 'sprint_configs.4': { $exists: false },
            sprint_configs: { $not: { $elemMatch: { name: config.name, subject: config.subject } } },
        }, { $push: { sprint_configs: config } });
        if (!update.modifiedCount) throw new ApiError(409, 'A preset with this name already exists for the subject, or you have reached the five-preset limit');
        return NextResponse.json({ success: true, config });
    } catch (error) {
        return apiError(error);
    }
}

export async function DELETE(req: Request) {
    try {
        const id = await getUserId();
        const params = new URL(req.url).searchParams;
        const name = params.get('name');
        const subject = params.get('subject');
        if (!name) throw new ApiError(400, 'Configuration name is required');
        const update = await User.updateOne({ _id: id }, {
            $pull: { sprint_configs: { name, ...(subject ? { subject } : {}) } },
        });
        if (!update.modifiedCount) throw new ApiError(404, 'Configuration not found');
        return NextResponse.json({ success: true });
    } catch (error) {
        return apiError(error);
    }
}

export async function PATCH(req: Request) {
    try {
        const id = await getUserId();
        const body = await req.json().catch(() => null);
        if (typeof body?.name !== 'string' || !body.name) throw new ApiError(400, 'Configuration name is required');
        const updated = await User.updateOne({ _id: id, sprint_configs: { $elemMatch: {
            name: body.name, ...(['QUANT', 'REASONING'].includes(body.subject) ? { subject: body.subject } : {}),
        } } }, { $set: { 'sprint_configs.$.last_used': new Date() } });
        if (!updated.matchedCount) throw new ApiError(404, 'Configuration not found');
        return NextResponse.json({ success: true });
    } catch (error) {
        return apiError(error);
    }
}
