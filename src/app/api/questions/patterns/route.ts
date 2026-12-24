import { NextResponse } from 'next/server';
import dbConnect from '@/core/db/connect';
import Pattern from '@/core/models/Pattern';
import Question from '@/core/models/Question';
import { practiceQuestions } from '@/lib/practice-catalog';
import { getTopicName } from '@/lib/topicMapping';
import { apiError } from '@/lib/api-error';

export async function GET() {
    try {
        await dbConnect();
        const [patterns, counts, years] = await Promise.all([
            Pattern.find({}).select('name code').lean(),
            Question.aggregate<{ _id: { code: string; subject: string }; count: number }>([
                { $match: practiceQuestions },
                { $group: { _id: { code: '$pattern', subject: '$subject' }, count: { $sum: 1 } } },
            ]),
            Question.find(practiceQuestions).distinct('source.year'),
        ]);
        const names = new Map(patterns.map(pattern => [pattern.code, pattern.name]));
        const data = counts.map(({ _id: { code, subject }, count }) => ({
            code, subject, count, name: names.get(code) || getTopicName(code),
        })).sort((a, b) => a.name.localeCompare(b.name));
        return NextResponse.json({ data, years: years.sort((a, b) => b - a) });
    } catch (error) { return apiError(error); }
}
