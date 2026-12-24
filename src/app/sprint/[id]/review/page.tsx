'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Flag } from 'lucide-react';
import Header from '@/components/layout/Header';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { SolutionContent } from '@/components/ui/SolutionContent';
import { getTopicName } from '@/lib/topicMapping';
import { AskAIClarification } from '@/app/problems/[id]/AskAIClarification';

type ReviewStatus = 'CORRECT' | 'INCORRECT' | 'SKIPPED' | 'NOT_ATTEMPTED';
type ReviewQuestion = {
    question_id: string;
    order: number;
    text: string;
    image?: string;
    options: { id: string; text: string; image?: string }[];
    correct_option?: string;
    selected_option?: string;
    solution?: string;
    difficulty?: string;
    pattern?: string;
    year?: number;
    status: ReviewStatus;
    flagged: boolean;
    time_ms: number;
    average_time_ms?: number;
    solution_token?: string;
};
const labels = { CORRECT: 'Correct', INCORRECT: 'Incorrect', SKIPPED: 'Skipped', NOT_ATTEMPTED: 'Unanswered' };
const colors = { CORRECT: 'text-emerald-300', INCORRECT: 'text-red-300', SKIPPED: 'text-amber-300', NOT_ATTEMPTED: 'text-neutral-400' };
const panel = 'rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-6';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40';

export default function SprintReviewPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [initialQuestion, setInitialQuestion] = useState<string>();
    useEffect(() => {
        const question = new URLSearchParams(window.location.search).get('question');
        if (question) setInitialQuestion(question);
    }, []);
    return <Review id={id} key={initialQuestion ?? id} initialQuestion={initialQuestion} />;
}

function Review({ id, initialQuestion }: { id: string; initialQuestion?: string }) {
    const router = useRouter();
    const [questions, setQuestions] = useState<ReviewQuestion[]>();
    const [selected, setSelected] = useState(initialQuestion);
    const [filter, setFilter] = useState<ReviewStatus | 'ALL' | 'FLAGGED'>('ALL');
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        fetch(`/api/sprint/${id}/review`, { signal: request.signal })
            .then(async response => {
                if (response.status === 409 || response.status === 401) {
                    router.replace(response.status === 401 ? '/login' : `/sprint/${id}`);
                    return;
                }
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Could not load review.');
                setQuestions(data.review.questions);
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [id, router]);

    const filtered = (questions ?? []).filter(question => filter === 'ALL' || (filter === 'FLAGGED' ? question.flagged : question.status === filter));
    const active = filtered.find(question => question.question_id === selected) ?? filtered[0];
    const index = filtered.findIndex(question => question.question_id === active?.question_id);

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="sprint" />
            <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
                <Link href={`/sprint/${id}/summary`} className="inline-flex min-h-9 items-center gap-2 text-sm text-neutral-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Back to summary</Link>
                <h1 className="text-2xl font-bold text-white">Review answers</h1>
                {!questions && !error && <p role="status">Loading questions…</p>}
                {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                {questions && <div className="grid gap-5 lg:grid-cols-[275px_1fr]">
                    <aside className={`${panel} space-y-3 self-start lg:sticky lg:top-24`}>
                        <label className="block text-sm font-semibold">
                            Show questions
                            <select value={filter} onChange={event => setFilter(event.target.value as typeof filter)} className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-neutral-950 px-3 text-white">
                                <option value="ALL">All questions</option>
                                {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                                <option value="FLAGGED">Flagged</option>
                            </select>
                        </label>
                        <div className="flex max-w-full gap-2 overflow-x-auto pb-2 lg:max-h-[55vh] lg:flex-col lg:overflow-y-auto">
                            {filtered.map(question => (
                                <button type="button" key={question.question_id} onClick={() => setSelected(question.question_id)}
                                    aria-current={active?.question_id === question.question_id ? 'true' : undefined}
                                    className={`min-h-12 shrink-0 rounded-xl border px-3 py-2 text-left text-xs ${active?.question_id === question.question_id ? 'border-violet-400/60 bg-violet-500/15' : 'border-white/10 hover:bg-white/5'}`}>
                                    <span className="flex items-center gap-2 font-bold text-white">Q{question.order}{question.flagged && <Flag className="h-3 w-3 text-amber-300" aria-label="Flagged" />}</span>
                                    <span className={colors[question.status]}>{labels[question.status]}</span> · {(question.time_ms / 1000).toFixed(1)}s
                                </button>
                            ))}
                        </div>
                    </aside>
                    {active ? <section className={`${panel} min-w-0`}>
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="font-bold text-white">Question {active.order} <span className={`ml-2 text-sm ${colors[active.status]}`}>{labels[active.status]}</span></h2>
                                <p className="text-xs text-neutral-400">{[active.pattern ? getTopicName(active.pattern) : '', active.difficulty?.toLowerCase(), active.year].filter(Boolean).join(' · ')}</p>
                            </div>
                            <p className="text-xs text-neutral-400">
                                Your time {(active.time_ms / 1000).toFixed(1)}s
                                {Boolean(active.average_time_ms) && ` · Question average ${((active.average_time_ms ?? 0) / 1000).toFixed(1)}s`}
                            </p>
                        </div>
                        <QuestionContent text={active.text} imageUrl={active.image} className="overflow-x-auto text-base sm:text-lg" />
                        <div className="mt-5 grid gap-3">
                            {active.options.map(option => {
                                const correct = option.id === active.correct_option;
                                const yours = option.id === active.selected_option;
                                const color = correct ? 'border-emerald-400/50 bg-emerald-500/10' : yours ? 'border-red-400/50 bg-red-500/10' : 'border-white/10';
                                return <div key={option.id} className={`flex min-h-14 items-start gap-3 rounded-xl border p-3 ${color}`}>
                                    <span className="rounded-md bg-white/10 px-2 py-1 text-sm font-bold">{option.id}</span>
                                    <div className="min-w-0 flex-1">
                                        {(correct || yours) && <p className={`mb-1 text-xs font-semibold ${correct ? 'text-emerald-300' : 'text-red-300'}`}>{correct ? 'Correct answer' : ''}{correct && yours ? ' · ' : ''}{yours ? 'Your answer' : ''}</p>}
                                        <QuestionContent text={option.text} imageUrl={option.image} className="overflow-x-auto" />
                                    </div>
                                </div>;
                            })}
                        </div>
                        <div className="mt-6 border-t border-white/10 pt-4">
                            <h3 className="font-semibold text-white">Solution</h3>
                            {active.solution ? <SolutionContent solution={active.solution} /> : <p className="mt-2 text-sm text-neutral-400">Solution unavailable.</p>}
                            {active.solution_token && <AskAIClarification key={active.question_id} questionId={active.question_id} solutionToken={active.solution_token} />}
                        </div>
                        <nav aria-label="Review navigation" className="mt-4 flex justify-between gap-2">
                            <button type="button" disabled={index <= 0} onClick={() => setSelected(filtered[index - 1].question_id)} className={button}><ArrowLeft className="h-4 w-4" /> Previous</button>
                            <button type="button" disabled={index + 1 >= filtered.length} onClick={() => setSelected(filtered[index + 1].question_id)} className={button}>Next <ArrowRight className="h-4 w-4" /></button>
                        </nav>
                    </section> : <p className={panel}>No questions match this filter.</p>}
                </div>}
            </main>
        </div>
    );
}
