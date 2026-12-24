import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import dbConnect from '@/core/db/connect';
import { duplicateQuestionNumbers, findPracticeQuestion, questionSlug } from '@/lib/practice-catalog';
import { publicQuestion } from '@/lib/practice';
import { getTopicName } from '@/lib/topicMapping';
import ProblemClient from './ProblemClient';

type Props = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';
const loadQuestion = cache(async (id: string) => {
    await dbConnect();
    const question = await findPracticeQuestion(id);
    if (!question) return null;
    const duplicates = await duplicateQuestionNumbers([question.question_number]);
    return publicQuestion(question, questionSlug(question, duplicates));
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const question = await loadQuestion((await params).id);
    if (!question) return { title: 'Question not found', robots: { index: false } };
    const topic = question.topic || getTopicName(question.pattern);
    const description = question.text.replace(/<[^>]*>|\[IMAGE\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 150);
    return {
        title: [question.number && 'Question #' + question.number, topic, 'SSC CGL ' + question.source.year].filter(Boolean).join(' · '),
        description: description || 'Practice this SSC CGL question on PrepLeague.',
        alternates: { canonical: '/problems/' + question.slug },
    };
}

export default async function ProblemPage({ params }: Props) {
    const question = await loadQuestion((await params).id);
    if (!question) notFound();
    return <ProblemClient key={question.id} question={question} />;
}
