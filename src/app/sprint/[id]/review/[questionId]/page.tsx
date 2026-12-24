import { redirect } from 'next/navigation';

export default async function LegacyQuestionReview({ params }: { params: Promise<{ id: string; questionId: string }> }) {
    const { id, questionId } = await params;
    redirect(`/sprint/${encodeURIComponent(id)}/review?question=${encodeURIComponent(questionId)}`);
}
