import { useState } from 'react';
import { ArrowLeft, ArrowRight, Flag } from 'lucide-react';
import Link from 'next/link';
import { getTopicName } from '@/lib/topicMapping';
import {
    ArrowBackIcon,
    CheckCircleIcon,
    CancelIcon,
    RemoveCircleIcon,
    TimerIcon
} from '@/components/icons';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { SolutionContent } from '@/components/ui/SolutionContent';
import { AskAIClarification } from '@/app/problems/[id]/AskAIClarification';

interface QuestionOption {
    id: string;
    text: string;
    image?: string;
}

interface QuestionData {
    id: string;
    text: string;
    image?: string;
    options: QuestionOption[];
    correct_option?: string;
    solution?: string;
    pattern?: string;
    subject?: string;
    difficulty?: string;
    year?: number;
    status: 'CORRECT' | 'INCORRECT' | 'SKIPPED' | 'NOT_ATTEMPTED';
    flagged: boolean;
    selected_option?: string;
    time_ms: number;
    average_time_ms?: number;
    solution_token?: string;
}

interface SprintReviewSessionLayoutProps {
    question: QuestionData;
    backHref: string;
    previousHref?: string;
    nextHref?: string;
    currentQuestionIndex: number;
    totalQuestions: number;
}

export function SprintReviewSessionLayout({
    question, backHref, previousHref, nextHref, currentQuestionIndex, totalQuestions
}: SprintReviewSessionLayoutProps) {
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);
    const isSkipped = question.status === 'SKIPPED' || question.status === 'NOT_ATTEMPTED';
    const isCorrect = question.status === 'CORRECT';

    const formatTime = (ms: number) => {
        return `${(ms / 1000).toFixed(1)}s`;
    };

    return (
        <div className="fixed inset-0 bg-[#0f0f0f] z-50 flex flex-col font-sans text-neutral-200">
            {/* Header Area */}
            <header className="min-h-16 border-b border-neutral-800 bg-[#1a1a1a]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 shrink-0 z-40">
                <div className="flex items-center gap-2 sm:gap-4 text-sm">
                    <Link
                        href={backHref}
                        aria-label="Back to Review Dashboard"
                        className="p-2 -ml-2 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
                        title="Back to Review Dashboard"
                    >
                        <ArrowBackIcon />
                    </Link>
                    <div className="h-6 w-px bg-neutral-800"></div>
                    <div className="flex items-center gap-2 font-medium">
                        <span className="text-neutral-500">Q{currentQuestionIndex + 1}</span>
                        <span className="text-neutral-600">/</span>
                        <span className="text-neutral-500">{totalQuestions}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 sm:ml-4 sm:gap-2">
                        {isSkipped ? (
                            <span className="px-2 py-1 rounded bg-neutral-800 text-neutral-400 text-xs font-bold flex items-center gap-1">
                                <RemoveCircleIcon sx={{ fontSize: '14px' }} /> {question.status === 'SKIPPED' ? 'Skipped' : 'Unanswered'}
                            </span>
                        ) : isCorrect ? (
                            <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1">
                                <CheckCircleIcon sx={{ fontSize: '14px' }} /> Correct
                            </span>
                        ) : (
                            <span className="px-2 py-1 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1">
                                <CancelIcon sx={{ fontSize: '14px' }} /> Incorrect
                            </span>
                        )}

                        {question.time_ms > 0 && (
                            <span className="ml-2 px-2 py-1 rounded bg-neutral-800 text-neutral-400 text-xs font-mono flex items-center gap-1">
                                <TimerIcon sx={{ fontSize: '14px' }} /> {formatTime(question.time_ms)}
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-0">
                    {[question.subject, question.difficulty, question.year].filter(Boolean).map(value => <span key={value} className="px-2 py-1 bg-neutral-800 text-neutral-400 rounded text-[10px] font-bold uppercase tracking-wide">{value}</span>)}
                    {question.flagged && <Flag className="h-4 w-4 text-amber-300" aria-label="Flagged" />}
                    {!!question.average_time_ms && <span className="text-xs text-neutral-400">Question average {formatTime(question.average_time_ms)}</span>}
                    {question.pattern && (
                        <span className="px-2 py-1 bg-neutral-800 text-neutral-400 rounded text-[10px] font-bold uppercase tracking-wide">
                            {getTopicName(question.pattern)}
                        </span>
                    )}
                </div>
            </header>

            {/* Split Content Area */}
            <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden flex flex-col md:flex-row">

                {/* Left Side: Solution (Desktop only split, Mobile stacked) */}
                <div className="shrink-0 md:flex-1 min-w-0 md:w-1/2 border-t md:border-t-0 md:border-r border-neutral-800 bg-[#141414] md:overflow-y-auto p-4 sm:p-6 lg:p-10 order-2 md:order-1">
                    <div className="max-w-2xl mx-auto">
                        <h3 className="text-sm font-bold text-neutral-500 uppercase tracking-widest mb-6">Solution</h3>
                        {question.solution ? (
                            <div className="text-lg leading-relaxed text-neutral-200">
                                <SolutionContent solution={question.solution} />
                            </div>
                        ) : (
                            <div className="p-8 border border-neutral-800 border-dashed rounded-xl text-center text-neutral-500 bg-neutral-900/50">
                                Detailed solution not available for this question.
                            </div>
                        )}
                        {question.solution_token && <AskAIClarification questionId={question.id} solutionToken={question.solution_token} />}
                    </div>
                </div>

                {/* Right Side: Question Attempt Interface */}
                <div className="shrink-0 md:flex-1 min-w-0 md:w-1/2 md:overflow-y-auto p-4 sm:p-6 lg:p-10 order-1 md:order-2">
                    <div className="max-w-2xl mx-auto">
                        <div className="text-lg md:text-xl leading-relaxed text-neutral-100 mb-8">
                            <QuestionContent
                                text={question.text}
                                imageUrl={question.image}
                                onImageClick={setZoomedImage}
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-3 mt-8">
                            {question.options.map((option) => {
                                const isThisCorrect = option.id === question.correct_option;
                                const isUserSelected = question.selected_option === option.id;

                                let borderColor = 'border-neutral-800';
                                let bgColor = 'bg-neutral-900/40';
                                const textColor = 'text-neutral-200';
                                let IconLabel = null;
                                let letterBgColor = 'bg-neutral-800 text-neutral-400';

                                if (isThisCorrect) {
                                    borderColor = 'border-emerald-500';
                                    bgColor = 'bg-emerald-500/10';
                                    IconLabel = <div className="text-emerald-400 ml-auto flex items-center gap-1 font-bold text-sm"><CheckCircleIcon sx={{ fontSize: '1rem' }} /> {isUserSelected ? 'Correct · Your Answer' : 'Correct Answer'}</div>;
                                    letterBgColor = 'bg-emerald-500 text-black';
                                } else if (isUserSelected) {
                                    borderColor = 'border-rose-500';
                                    bgColor = 'bg-rose-500/10';
                                    IconLabel = <div className="text-rose-400 ml-auto flex items-center gap-1 font-bold text-sm"><CancelIcon sx={{ fontSize: '1rem' }} /> Your Answer</div>;
                                    letterBgColor = 'bg-rose-500 text-white';
                                }

                                return (
                                    <div
                                        key={option.id}
                                        className={`text-left p-4 rounded-xl border-2 transition-all relative overflow-hidden flex items-start gap-4 ${borderColor} ${bgColor}`}
                                    >
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 mt-1 ${letterBgColor}`}>
                                            {option.id}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <QuestionContent text={option.text} imageUrl={option.image} onImageClick={setZoomedImage} className={`overflow-x-auto text-base pt-1 ${textColor}`} />
                                            {IconLabel && <div className="mt-2">{IconLabel}</div>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

            </div>

            <nav aria-label="Review navigation" className="flex shrink-0 justify-between gap-2 border-t border-neutral-800 bg-[#1a1a1a] px-4 py-2 sm:px-6">
                {previousHref ? <Link href={previousHref} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 hover:bg-neutral-800"><ArrowLeft className="h-4 w-4" /> Previous</Link> : <span className="inline-flex min-h-10 items-center gap-2 px-3 text-neutral-500"><ArrowLeft className="h-4 w-4" /> Previous</span>}
                {nextHref ? <Link href={nextHref} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 hover:bg-neutral-800">Next <ArrowRight className="h-4 w-4" /></Link> : <span className="inline-flex min-h-10 items-center gap-2 px-3 text-neutral-500">Next <ArrowRight className="h-4 w-4" /></span>}
            </nav>

            {zoomedImage && (
                <div className="fixed inset-0 z-[100] grid place-items-center bg-black/95 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Enlarged image">
                    <button type="button" aria-label="Close enlarged image" className="absolute inset-0" onClick={() => setZoomedImage(null)} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomedImage} alt="Enlarged question content" className="pointer-events-none relative max-h-[90vh] max-w-[90vw] rounded-lg" />
                    <button type="button" autoFocus onKeyDown={event => { if (event.key === 'Escape') setZoomedImage(null); }} onClick={() => setZoomedImage(null)} className="absolute right-4 top-4 rounded-lg bg-neutral-800 px-4 py-2 text-white">Close</button>
                </div>
            )}
        </div>
    );
}
