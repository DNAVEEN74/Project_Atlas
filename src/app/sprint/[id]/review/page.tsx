'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Flag } from 'lucide-react';
import { ArrowBackIcon, ArrowForwardIcon, CancelIcon, CheckCircleIcon, FilterIcon, RemoveCircleIcon, TimerIcon, TrendingUpIcon } from '@/components/icons';
import { type ISession } from '@/core/models/Session';
import { SprintReviewSessionLayout } from '@/components/ui/SprintReviewSessionLayout';
import Header from '@/components/layout/Header';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { getTopicName } from '@/lib/topicMapping';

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
    subject?: string;
    status: ReviewStatus;
    flagged: boolean;
    time_ms: number;
    average_time_ms?: number;
    solution_token?: string;
};
type ReviewData = {
    config: ISession['config'];
    stats: ISession['stats'];
    topic_performance: ISession['topic_performance'];
    score: { marks: number; max_marks: number };
    questions: ReviewQuestion[];
};

const statuses = {
    CORRECT: { label: 'Correct', color: 'text-emerald-500', border: 'border-emerald-500/20', icon: CheckCircleIcon },
    INCORRECT: { label: 'Incorrect', color: 'text-rose-500', border: 'border-rose-500/20', icon: CancelIcon },
    SKIPPED: { label: 'Skipped', color: 'text-amber-400', border: 'border-neutral-800', icon: RemoveCircleIcon },
    NOT_ATTEMPTED: { label: 'Unanswered', color: 'text-neutral-400', border: 'border-neutral-800', icon: RemoveCircleIcon },
};
const filters = [
    { key: 'ALL', label: 'All' },
    ...Object.entries(statuses).map(([key, value]) => ({ key, label: value.label })),
    { key: 'FLAGGED', label: 'Flagged' },
];

export default function SprintReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ question?: string | string[]; filter?: string }> }) {
    const { id } = use(params);
    const { question, filter } = use(searchParams);
    return <Review id={id} key={id} questionId={typeof question === 'string' ? question : undefined} filter={filters.some(item => item.key === filter) ? filter! : 'ALL'} />;
}

function Review({ id, questionId, filter }: { id: string; questionId?: string; filter: string }) {
    const router = useRouter();
    const [data, setData] = useState<ReviewData>();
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
                setData(data.review);
            })
            .catch(reason => { if (!request.signal.aborted) setError(reason.message); });
        return () => request.abort();
    }, [id, router]);


    const reviewHref = (question?: string, status = filter) => {
        const params = new URLSearchParams();
        if (question) params.set('question', question);
        if (status !== 'ALL') params.set('filter', status);
        const query = params.toString();
        return `/sprint/${id}/review${query ? `?${query}` : ''}`;
    };

    if (!data) return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200">
            <Header activePage="sprint" />
            <main className="grid place-content-center gap-4 px-6 py-20 text-center">
                <Link href={`/sprint/${id}/summary`} className="text-sm text-neutral-400 hover:text-white">Back to Summary</Link>
                {error ? <p role="alert" className="text-sm text-rose-400">{error}</p> : <p role="status"><span className="mx-auto mb-4 block h-10 w-10 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />Loading questions…</p>}
            </main>
        </div>
    );

    const filteredQuestions = data.questions.filter(question => filter === 'ALL' || (filter === 'FLAGGED' ? question.flagged : question.status === filter));
    const active = data.questions.find(question => question.question_id === questionId);
    if (active) {
        const questions = filteredQuestions.some(question => question.question_id === active.question_id) ? filteredQuestions : data.questions;
        const index = questions.findIndex(question => question.question_id === active.question_id);
        return <SprintReviewSessionLayout
            key={active.question_id}
            question={{ ...active, id: active.question_id, subject: active.subject ?? data.config.subject }}
            currentQuestionIndex={active.order - 1}
            totalQuestions={data.questions.length}
            backHref={reviewHref()}
            previousHref={index > 0 ? reviewHref(questions[index - 1].question_id) : undefined}
            nextHref={index + 1 < questions.length ? reviewHref(questions[index + 1].question_id) : undefined}
        />;
    }

    const isQuant = data.config.subject === 'QUANT';
    const primaryColor = isQuant ? 'text-amber-500' : 'text-violet-500';
    const performance = data.stats.accuracy >= 80
        ? { label: 'Excellent', color: 'text-emerald-400' }
        : data.stats.accuracy >= 50
            ? { label: 'Good', color: 'text-amber-400' }
            : { label: 'Needs Practice', color: 'text-rose-400' };
    const formatTime = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
    const difficulty = (data.config.difficulties?.length ? data.config.difficulties : [data.config.difficulty]).filter(Boolean).map(level => level.toLowerCase()).join(', ');

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-[#E6E1E5] font-sans selection:bg-amber-500/30">
            <Header activePage="sprint" />

            <main className="w-full px-4 sm:px-6 lg:px-12 py-8 max-w-[1600px] mx-auto">
                <div className="mb-8">
                    <Link
                        href={`/sprint/${id}/summary`}
                        className="inline-flex items-center gap-2 text-[#CAC4D0] hover:text-[#E6E1E5] transition-colors mb-6 rounded-full px-3 py-1.5 hover:bg-[#1f1f1f] -ml-3"
                    >
                        <ArrowBackIcon sx={{ fontSize: '1rem' }} />
                        <span className="font-medium text-sm tracking-wide">Back to Summary</span>
                    </Link>
                    <h1 className="text-3xl md:text-4xl font-medium tracking-tight flex items-center gap-4">
                        <TrendingUpIcon className="text-amber-500 w-8 h-8" />
                        Sprint Review
                    </h1>
                </div>

                {/* Dashboard / Summary Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-8">
                    {/* LEFT COLUMN - Quick Stats (4 cols) */}
                    <div className="lg:col-span-4 flex flex-col gap-4">
                        <div className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 flex flex-col justify-center">
                            <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-3">Sprint Score</h2>
                            <div className="flex items-end gap-3 mb-4">
                                <span className={`text-5xl font-black ${primaryColor} leading-none tracking-tighter`}>{data.stats.correct}</span>
                                <span className="text-2xl font-bold text-neutral-600 leading-none pb-1">/ {data.stats.total_questions}</span>
                            </div>

                            <div className="flex items-center gap-3">
                                <span className={`text-xs font-bold ${performance.color} bg-[#0a0a0a] border border-[#1f1f1f] px-3 py-1.5 rounded-full`}>
                                    {data.stats.attempted ? `${data.stats.accuracy}% Accuracy · ${performance.label}` : 'No answers'}
                                </span>
                                {data.config.time_limit_ms > 0 && <span className="text-xs font-bold text-neutral-300">{data.score.marks}/{data.score.max_marks} marks</span>}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-5">
                                <p className="text-[10px] text-neutral-500 uppercase tracking-widest mb-1.5">Avg Time</p>
                                <div className="flex items-baseline gap-1.5">
                                    <span className="text-xl font-bold text-[#E6E1E5] font-mono">{formatTime(data.stats.avg_time_ms)}</span>
                                </div>
                            </div>
                            <div className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-5">
                                <p className="text-[10px] text-neutral-500 uppercase tracking-widest mb-1.5">Config</p>
                                <div className="flex items-center gap-1.5">
                                    <span className={`text-sm font-bold ${primaryColor}`}>{data.config.subject}</span>
                                    <span className="text-neutral-600 text-xs">•</span>
                                    <span className="text-xs font-bold text-[#CAC4D0] capitalize">{difficulty}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN - Topic Breakdown (8 cols) */}
                    <div className="lg:col-span-8 flex flex-col">
                        <div className="bg-[#141414] border border-[#1f1f1f] rounded-[24px] p-6 h-full">
                            <h3 className="text-sm font-bold text-[#E6E1E5] mb-6 flex items-center gap-2">
                                <TrendingUpIcon sx={{ fontSize: '1rem' }} className="text-[#CAC4D0]" />
                                Topic Performance
                            </h3>

                            {data.topic_performance && data.topic_performance.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                                    {data.topic_performance.map(tp => {
                                        let color = 'bg-[#4B191D]';
                                        let textColor = 'text-[#FFB4AB]';
                                        if (tp.accuracy >= 80) { color = 'bg-[#143224]'; textColor = 'text-[#6DD58C]'; }
                                        else if (tp.accuracy >= 50) { color = 'bg-[#594100]'; textColor = 'text-[#FFB951]'; }

                                        // Format topic name nicely: "speed_distance_time" -> "Speed Distance Time"
                                        const formattedTopic = getTopicName(tp.topic);

                                        return (
                                            <div key={tp.topic} className="w-full">
                                                <div className="flex justify-between items-center mb-1.5">
                                                    <span className="text-xs font-bold text-[#CAC4D0] truncate pr-2">{formattedTopic}</span>
                                                    <div className="text-right shrink-0">
                                                        <span className={`text-xs font-bold ${textColor}`}>{tp.correct}/{tp.total}</span>
                                                        <span className="text-[10px] text-neutral-600 ml-1 font-mono">({tp.accuracy}%)</span>
                                                    </div>
                                                </div>
                                                <div className="h-1 w-full bg-[#1f1f1f] rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full ${color} transition-all duration-500`}
                                                        style={{ width: `${Math.max(tp.accuracy, 5)}%` }} // Min 5% so bar is visible
                                                    ></div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="h-32 flex items-center justify-center text-neutral-600 text-xs">
                                    No topic data available
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
                    <div>
                        <h2 className="text-xl font-medium tracking-tight text-[#E6E1E5] flex items-center gap-2">
                            Detailed Question Review
                        </h2>
                    </div>

                    <div className="flex max-w-full flex-wrap gap-1 self-start rounded-[24px] border border-[#1f1f1f] bg-[#141414] p-1.5 md:self-center">
                        {filters.map(item => (
                            <Link key={item.key} href={reviewHref(undefined, item.key)} scroll={false}
                                aria-current={filter === item.key ? 'true' : undefined}
                                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === item.key ? 'bg-[#36343B] text-[#E6E1E5]' : 'text-[#CAC4D0] hover:bg-[#1f1f1f] hover:text-[#E6E1E5]'}`}>
                                {item.label}
                            </Link>
                        ))}
                    </div>
                </div>

                {/* Question Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredQuestions.map(question => {
                        const status = statuses[question.status];
                        const StatusIcon = status.icon;
                        return (
                            <article key={question.question_id} className={`flex h-full min-w-0 flex-col rounded-[24px] border bg-[#141414] p-6 transition-colors hover:border-[#CAC4D0] ${status.border}`}>
                                <div className="mb-4 flex items-start justify-between gap-2">
                                    <span className="rounded-full border border-[#1f1f1f] bg-[#0a0a0a] px-3 py-1.5 text-[10px] font-bold text-[#CAC4D0]">Q{question.order}</span>
                                    <div className="flex items-center gap-2">
                                        {question.flagged && <Flag className="h-4 w-4 text-amber-300" aria-label="Flagged" />}
                                        <span className={`flex items-center gap-1.5 rounded-full border border-[#1f1f1f] bg-[#0a0a0a] px-3 py-1.5 text-[10px] font-bold ${status.color}`}>
                                            <StatusIcon sx={{ fontSize: '0.8rem' }} />{status.label}
                                        </span>
                                    </div>
                                </div>

                                <div className="mb-5 flex-1">
                                    <div className="mb-3 flex flex-wrap gap-2">
                                        {[question.pattern ? getTopicName(question.pattern) : '', question.difficulty, question.year].filter(Boolean).map(value => (
                                            <span key={value} className="rounded-full border border-[#1f1f1f] bg-[#0a0a0a] px-2 py-1 text-[10px] uppercase tracking-wider text-[#938F99]">{value}</span>
                                        ))}
                                    </div>
                                    <QuestionContent text={question.text} className="line-clamp-2 break-words text-[15px] font-medium leading-relaxed text-[#E6E1E5]" />
                                </div>

                                <div className="mt-auto flex items-center justify-between border-t border-[#1f1f1f] pt-4">
                                    <div className="flex items-center gap-3">
                                        {question.time_ms > 0 && <span className="flex items-center gap-1.5 text-xs text-[#CAC4D0]"><TimerIcon sx={{ fontSize: '0.9rem' }} /><span className="font-mono">{formatTime(question.time_ms)}</span></span>}
                                        {question.status === 'INCORRECT' && <span className="text-xs"><span className="mr-1 font-bold text-[#FFB4AB] line-through">{question.selected_option}</span><span className="text-[#938F99]">→</span><span className="ml-1 font-bold text-[#6DD58C]">{question.correct_option}</span></span>}
                                    </div>
                                    <Link href={reviewHref(question.question_id)} aria-label={`Review question ${question.order}`} className="rounded-full p-2 text-[#CAC4D0] transition-colors hover:bg-[#1f1f1f] hover:text-[#E6E1E5]"><ArrowForwardIcon sx={{ fontSize: '1.2rem' }} /></Link>
                                </div>
                            </article>
                        );
                    })}
                </div>

                {filteredQuestions.length === 0 && (
                    <div className="text-center py-20 text-neutral-500">
                        <FilterIcon sx={{ fontSize: '3rem' }} className="mb-4 opacity-50" />
                        <p>No questions found with this filter.</p>
                    </div>
                )}
            </main>
        </div>
    );
}
