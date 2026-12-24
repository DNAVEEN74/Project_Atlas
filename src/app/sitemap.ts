import type { MetadataRoute } from 'next';
import dbConnect from '@/core/db/connect';
import Question from '@/core/models/Question';
import { duplicateQuestionNumbers, practiceQuestions, questionSlug } from '@/lib/practice-catalog';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://prepleague.in').replace(/\/$/, '');
    const routes = [
        { path: '', priority: 1 },
        { path: '/problems', priority: 0.9 },
        { path: '/sprint', priority: 0.8 },
        { path: '/privacy', priority: 0.4 },
        { path: '/terms', priority: 0.4 },
    ].map(({ path, priority }) => ({ url: baseUrl + path, priority }));

    try {
        await dbConnect();
        const questions = await Question.find(practiceQuestions).select('_id question_number created_at')
            .sort({ created_at: -1 }).limit(5000).lean();
        const duplicates = await duplicateQuestionNumbers(questions.map(question => question.question_number));
        return [...routes, ...questions.map(question => ({
            url: baseUrl + '/problems/' + questionSlug(question, duplicates),
            lastModified: question.created_at,
            changeFrequency: 'monthly' as const,
            priority: 0.6,
        }))];
    } catch (error) {
        console.error('Question sitemap unavailable:', error);
        return routes;
    }
}
