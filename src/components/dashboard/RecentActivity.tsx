'use client';

import Link from 'next/link';
import { MathText } from '@/components/ui/MathText';
import { formatDate } from '@/utils/format';
import { BoltIcon, CancelIcon, CheckCircleIcon, ChevronRightIcon, HistoryIcon } from '@/components/icons';
import type { DashboardData } from '@/lib/dashboard-metrics';

type RecentAttempt = DashboardData['recent'][number];
const attemptNames = { first: 'First attempt', retry: 'Retry', assisted: 'Assisted' };

export default function RecentActivity({ attempts, className }: { attempts: RecentAttempt[]; className?: string }) {
    const byQuestion = new Map<string, RecentAttempt & { count: number }>();
    for (const attempt of attempts) {
        const key = attempt.questionId || attempt.id;
        const previous = byQuestion.get(key);
        if (previous) {
            previous.count++;
        } else {
            byQuestion.set(key, { ...attempt, count: 1 });
        }
    }
    const displayAttempts = [...byQuestion.values()].slice(0, 6);

    return (
        <div className={'bg-[#141414] rounded-[24px] border border-[#1f1f1f] overflow-hidden flex flex-col h-full ' + (className ?? '')}>
            <div className="flex justify-between items-center p-4 border-b border-[#1f1f1f] shrink-0">
                <div className="flex items-center gap-2">
                    <HistoryIcon className="text-[#FFB951] w-5 h-5" />
                    <h3 className="font-bold text-[#E6E1E5] text-lg">Recent Submissions</h3>
                </div>
                <Link href="/submissions" className="text-xs font-medium text-[#FFB951] hover:text-[#FFDE9C] transition-colors">View All →</Link>
            </div>
            {displayAttempts.length === 0 && <div className="text-center py-8 text-[#938F99] text-sm font-medium">No recent activity.</div>}
            <div className="divide-y divide-[#1f1f1f] flex-1 flex flex-col justify-center">
                {displayAttempts.map(attempt => {
                    const seconds = attempt.timeMs > 0 ? Math.round(attempt.timeMs / 1000) : null;
                    const isFastWrong = !attempt.correct && seconds !== null && seconds < 10;
                    const rowClass = 'flex items-center gap-4 p-4 group transition-colors';
                    const content = <>
                        <div className="shrink-0">
                            <span className="sr-only">{attempt.correct ? 'Correct' : 'Incorrect'}</span>
                            {attempt.correct ? <CheckCircleIcon className="text-[#6DD58C] w-5 h-5" />
                                : <CancelIcon className="text-[#FFB4AB] w-5 h-5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="text-sm text-[#CAC4D0] font-medium truncate group-hover:text-[#E6E1E5] transition-colors">
                                <MathText>{(attempt.questionText || attempt.topic).slice(0, 100)}</MathText>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#938F99]">
                                <span className="uppercase tracking-wide text-[10px] font-semibold text-[#CAC4D0]">
                                    {attempt.subject === 'QUANT' ? 'Quant' : 'Reasoning'}
                                </span>
                                <span>•</span>
                                <span>{formatDate(attempt.date)}</span>
                                <span>•</span>
                                <span>{attemptNames[attempt.kind]}</span>
                                {seconds !== null && <>
                                    <span>•</span>
                                    <span className="flex items-center gap-1">
                                        {seconds}s
                                        {isFastWrong && (
                                            <span title="Very fast - did you rush?" className="text-[#FFB951]">
                                                <BoltIcon className="w-3 h-3" />
                                            </span>
                                        )}
                                    </span>
                                </>}
                                {attempt.count > 1 && <>
                                    <span>•</span>
                                    <span className="text-[9px] font-bold bg-[#1f1f1f] text-[#CAC4D0] px-1.5 py-0.5 rounded">{attempt.count} tries</span>
                                </>}
                            </div>
                        </div>
                        {attempt.questionId && <ChevronRightIcon className="text-[#49454F] group-hover:text-[#938F99] transition-colors w-5 h-5 shrink-0" />}
                    </>;
                    return attempt.questionId
                        ? <Link key={attempt.id} href={'/problems/' + attempt.questionId} className={rowClass + ' hover:bg-[#1f1f1f]/50'}>{content}</Link>
                        : <div key={attempt.id} className={rowClass}>{content}</div>;
                })}
            </div>
        </div>
    );
}
