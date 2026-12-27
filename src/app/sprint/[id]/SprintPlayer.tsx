'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Flag, Grid3X3, X } from 'lucide-react';
import { TimerIcon } from '@/components/icons';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { type SprintPlayerState, type SprintProgress } from '@/lib/sprint-player';
import { getTopicName } from '@/lib/topicMapping';

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-neutral-700 px-3 py-2 text-sm font-bold text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white disabled:opacity-40';

function timeLabel(ms: number) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function SprintPlayer({ initial }: { initial: SprintPlayerState }) {
    const router = useRouter();
    const [index, setIndex] = useState(initial.current_index);
    const [progress, setProgress] = useState(initial.progress);
    const [entered, setEntered] = useState(initial.question_entered_at);
    const [now, setNow] = useState(initial.server_now);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [showGrid, setShowGrid] = useState(false);
    const [showFinish, setShowFinish] = useState(false);
    const finishing = useRef(false);
    const pending = useRef(false);
    const timeoutTried = useRef(false);
    const finishDialog = useRef<HTMLDialogElement>(null);
    const questionScroll = useRef<HTMLElement>(null);
    const mobileDialog = useRef<HTMLDialogElement>(null);
    const remaining = initial.deadline - now;
    const question = initial.questions[index];
    const row = progress.find(item => item.question_id === question?.id);
    const answered = progress.filter(item => item.selected_option && item.selected_option !== 'SKIPPED').length;
    const skipped = progress.filter(item => item.selected_option === 'SKIPPED').length;
    const flagged = progress.filter(item => item.flagged).length;
    const questionElapsed = (row?.time_ms ?? 0) + Math.max(0, Math.min(now, initial.deadline) - entered);
    const timerColor = remaining <= 30_000 ? 'text-rose-500' : remaining <= 60_000 ? 'text-orange-500' : 'text-white';

    useEffect(() => {
        const start = performance.now();
        let offset = initial.server_now - start;
        const tick = () => setNow(performance.now() + offset);
        const timer = window.setInterval(tick, 250);
        const sync = async () => {
            try {
                const response = await fetch(`/api/sprint/${initial.id}`, { cache: 'no-store' });
                if (!response.ok) return;
                const data = await response.json();
                if (data.status && data.status !== 'IN_PROGRESS') router.replace(`/sprint/${initial.id}/summary`);
                // The server can advance the displayed clock after a suspended tab.
                if (typeof data.session?.server_now === 'number') {
                    offset = Math.max(offset, data.session.server_now - performance.now());
                    tick();
                }
            } catch {
                // The deadline remains enforced by the server when the connection returns.
            }
        };
        const onVisible = () => { if (!document.hidden) void sync(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [initial.id, initial.server_now, router]);

    useEffect(() => {
        const dialog = finishDialog.current;
        if (showFinish && !dialog?.open) dialog?.showModal();
        if (!showFinish && dialog?.open) dialog.close();
    }, [showFinish]);

    useEffect(() => {
        const dialog = mobileDialog.current;
        if (showGrid && !dialog?.open) dialog?.showModal();
        if (!showGrid && dialog?.open) dialog.close();
    }, [showGrid]);

    useEffect(() => {
        if (remaining > 0 || busy || timeoutTried.current || finishing.current) return;
        timeoutTried.current = true;
        finishing.current = true;
        fetch(`/api/sprint/${initial.id}/timeout`, { method: 'PUT' })
            .then(async response => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Could not finish the sprint.');
                if (data.status === 'COMPLETED') trackProductEvent('Sprint Completed');
                router.replace(`/sprint/${initial.id}/summary`);
            })
            .catch((reason: Error) => {
                finishing.current = false;
                setError(reason.message);
            });
    }, [remaining, busy, initial.id, router]);

    async function update(questionId: string, update: { selected?: string; navigate?: boolean; flagged?: boolean }) {
        if (remaining <= 0 || pending.current || finishing.current) return;
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            const action = update.selected === 'SKIPPED' ? '/skip' : update.selected ? '/attempt' : '';
            const method = action === '/skip' ? 'PUT' : action === '/attempt' ? 'POST' : 'PATCH';
            const response = await fetch(`/api/sprint/${initial.id}${action}`, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question_id: questionId, selected_option: update.selected, navigate: update.navigate, flagged: update.flagged }),
            });
            const data = await response.json();
            if (response.status === 410 || response.status === 409) {
                router.refresh();
                if (response.status === 410) setNow(initial.deadline);
            }
            if (!response.ok) throw new Error(data.error || 'Could not save your progress.');
            setProgress(previous => (data.progress as SprintProgress[]).map(item => ({
                ...item,
                selected_option: item.selected_option ?? previous.find(old => old.question_id === item.question_id)?.selected_option,
            })));
            setEntered(data.question_entered_at);
            setIndex(data.current_index);
            if (update.navigate) {
                setShowGrid(false);
                questionScroll.current?.scrollTo(0, 0);
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not save your progress.');
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }

    async function finish() {
        if (pending.current || finishing.current) return;
        finishing.current = true;
        setBusy(true);
        setError('');
        try {
            const action = remaining <= 0 ? 'timeout' : 'complete';
            const response = await fetch(`/api/sprint/${initial.id}/${action}`, { method: 'PUT' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not finish the sprint.');
            if (data.status === 'COMPLETED') trackProductEvent('Sprint Completed');
            router.replace(`/sprint/${initial.id}/summary`);
        } catch (reason) {
            finishing.current = false;
            setError(reason instanceof Error ? reason.message : 'Could not finish the sprint.');
            setBusy(false);
        }
    }

    function questionGrid() {
        return (
            <div className="grid grid-cols-5 gap-2">
                {initial.questions.map((item, i) => {
                    const state = progress.find(entry => entry.question_id === item.id);
                    const status = state?.selected_option === 'SKIPPED' ? 'Skipped' : state?.selected_option ? 'Answered' : 'Unanswered';
                    const color = status === 'Answered' ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                        : status === 'Skipped' ? 'border-neutral-500 bg-neutral-800 text-neutral-300' : 'border-white/10 text-neutral-400';
                    return (
                        <button key={item.id} type="button" disabled={busy || remaining <= 0} aria-current={i === index ? 'step' : undefined}
                            aria-label={`Question ${i + 1}, ${status}${state?.flagged ? ', flagged' : ''}`}
                            onClick={() => void update(item.id, { navigate: true })}
                            className={`relative min-h-11 rounded-lg border text-sm font-semibold ${color} ${i === index ? 'ring-2 ring-amber-500/60' : ''}`}>
                            {i + 1}
                            {state?.flagged && <Flag className="absolute right-0.5 top-0.5 h-3 w-3 text-amber-300" fill="currentColor" />}
                        </button>
                    );
                })}
            </div>
        );
    }

    return (
        <main className="fixed inset-0 z-50 flex flex-col bg-[#0f0f0f] font-sans text-neutral-200">
            <header className="relative z-20 flex min-h-20 shrink-0 items-center justify-between gap-3 border-b border-neutral-800 bg-[#1a1a1a]/90 px-4 py-2 backdrop-blur-md sm:px-6 lg:px-8">
                <div className="flex items-center gap-6">
                    <div className="flex flex-col">
                        <span className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Time Remaining</span>
                        <span className={`inline-flex items-center gap-1.5 font-mono text-2xl font-black tracking-tight tabular-nums sm:text-3xl ${timerColor}`}>
                            <TimerIcon sx={{ fontSize: '1.8rem' }} /><span aria-label="Time remaining">{timeLabel(remaining)}</span>
                        </span>
                    </div>
                    <div className="hidden h-10 flex-col justify-center border-l border-neutral-800 pl-6 sm:flex">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Current Question</span>
                        <span className="font-mono text-sm text-neutral-300">{timeLabel(questionElapsed)}</span>
                    </div>
                </div>
                <div className="hidden min-w-0 max-w-[34%] flex-col items-center lg:absolute lg:left-1/2 lg:flex lg:-translate-x-1/2">
                    <h1 className="mb-1 text-xs font-bold uppercase tracking-widest text-neutral-400">Question <span className="mx-1 text-lg text-white">{index + 1}</span> / {initial.questions.length}</h1>
                    <div className="flex max-w-full gap-1.5 overflow-x-auto px-2 py-1" aria-label={`${answered} of ${initial.questions.length} answered`}>
                        {initial.questions.map((item, position) => {
                            const state = progress.find(entry => entry.question_id === item.id);
                            const tone = position === index ? 'scale-125 bg-amber-500 ring-2 ring-amber-500/30' : state?.selected_option && state.selected_option !== 'SKIPPED' ? 'bg-neutral-500' : 'border border-neutral-700 bg-neutral-800';
                            return <span key={item.id} aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone}`} />;
                        })}
                    </div>
                </div>
                <span aria-label={`Question ${index + 1} of ${initial.questions.length}`} className="rounded-full border border-neutral-700 bg-neutral-800/80 px-3 py-1.5 text-sm font-bold text-white lg:hidden">{index + 1} <span className="text-xs text-neutral-400">/ {initial.questions.length}</span></span>
                <div className="flex shrink-0 gap-2">
                    <button type="button" aria-label="Question list" onClick={() => setShowGrid(true)} className={`${button} lg:hidden`}>
                        <Grid3X3 className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="End Sprint" onClick={() => setShowFinish(true)} className={`${button} hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400`}><X className="h-4 w-4" /><span className="hidden sm:inline">End Sprint</span></button>
                </div>
            </header>

            <div role="progressbar" aria-label="Questions answered" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={initial.questions.length || 1} className="h-1 shrink-0 bg-neutral-800 lg:hidden">
                <div className="h-full bg-amber-500 transition-[width]" style={{ width: `${answered / Math.max(1, initial.questions.length) * 100}%` }} />
            </div>

            <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_290px]">
                <section ref={questionScroll} className="min-w-0 overflow-y-auto" aria-label="Current question">
                    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
                        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs font-bold uppercase tracking-wide text-neutral-400">{initial.config.subject}</span>
                                {question?.pattern && <span className="rounded-md border border-neutral-700 bg-neutral-800 px-3 py-1 text-xs font-bold uppercase tracking-wide text-neutral-400">{getTopicName(question.pattern)}</span>}
                            </div>
                            {!!question && <button type="button" className={`${button} ${row?.flagged ? 'border-amber-500/50 text-amber-300' : ''}`}
                                disabled={busy || remaining <= 0} aria-pressed={Boolean(row?.flagged)}
                                onClick={() => void update(question.id, { flagged: !row?.flagged })}>
                                <Flag className="h-4 w-4" fill={row?.flagged ? 'currentColor' : 'none'} /><span>Review later</span>
                            </button>}
                        </div>
                        <QuestionContent text={question?.text ?? 'No questions are available.'} imageUrl={question?.image} className="overflow-x-auto text-lg leading-relaxed text-neutral-100 md:text-xl" />
                        <div className="mt-8 grid max-w-2xl gap-3">
                            {question?.options.map(option => {
                                const selected = row?.selected_option === option.id;
                                return <button type="button" key={option.id} disabled={busy || remaining <= 0} aria-pressed={selected}
                                    onClick={() => void update(question.id, { selected: option.id })}
                                    className={`group flex min-h-14 w-full min-w-0 items-start gap-4 rounded-xl border-2 p-3 text-left transition-colors sm:p-4 ${selected ? 'border-amber-500 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.15)]' : 'border-neutral-800 bg-neutral-900/40 hover:border-neutral-600 hover:bg-neutral-800'}`}>
                                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${selected ? 'bg-amber-500 text-black' : 'bg-neutral-800 text-neutral-400 group-hover:bg-neutral-700'}`}>{option.id}</span>
                                    <QuestionContent text={option.text} imageUrl={option.image} className="min-w-0 overflow-x-auto pt-1" />
                                </button>;
                            })}
                        </div>
                        {row?.selected_option === 'SKIPPED' && <p className="mt-4 text-sm text-neutral-400">Skipped. Select an answer to change your response.</p>}
                        {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
                        {remaining <= 0 && <p className="mt-4 text-sm text-amber-300">Time expired. <button type="button" className="underline" onClick={() => void finish()}>View results</button></p>}
                    </div>
                </section>

                <aside className="hidden overflow-y-auto border-l border-neutral-800 bg-[#141414] p-6 lg:block" aria-label="Question list">
                    <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-neutral-400">Questions</h2>
                    {questionGrid()}
                    <p className="mt-4 text-xs leading-relaxed text-neutral-400">{answered} answered · {skipped} skipped · {flagged} flagged</p>
                </aside>
            </div>

            <nav aria-label="Question navigation" className="flex shrink-0 items-center gap-2 border-t border-neutral-800 bg-[#1a1a1a] px-4 py-3 sm:gap-3 lg:px-8">
                <button type="button" disabled={index === 0 || busy || remaining <= 0} className={`${button} flex-1 sm:max-w-48`}
                    onClick={() => void update(initial.questions[index - 1].id, { navigate: true })}><ArrowLeft className="h-4 w-4" /> Previous</button>
                <button type="button" disabled={!question?.available || busy || remaining <= 0} className={`${button} flex-1 sm:max-w-48`}
                    onClick={() => void update(question.id, { selected: 'SKIPPED' })}>Skip</button>
                {index + 1 < initial.questions.length ? (
                    <button type="button" disabled={busy || remaining <= 0} className={`${button} flex-[1.3] border-transparent bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-500 sm:max-w-64`}
                        onClick={() => void update(initial.questions[index + 1].id, { navigate: true })}>Next <ArrowRight className="h-4 w-4" /></button>
                ) : <button type="button" className={`${button} flex-[1.3] border-transparent bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-500 sm:max-w-64`} onClick={() => setShowFinish(true)}>Finish</button>}
            </nav>

            <dialog ref={mobileDialog} onClose={() => setShowGrid(false)} className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[75dvh] w-full max-w-none rounded-t-2xl border border-neutral-700 bg-[#1a1a1a] p-5 text-white backdrop:bg-black/70">
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-bold">Questions</h2>
                    <button type="button" onClick={() => setShowGrid(false)} className={button} aria-label="Close question list"><X className="h-4 w-4" /></button>
                </div>
                {questionGrid()}
                <p className="mt-4 text-xs text-neutral-400">{answered} answered · {skipped} skipped · {flagged} flagged</p>
            </dialog>

            <dialog ref={finishDialog} onClose={() => setShowFinish(false)} className={`rounded-2xl border border-neutral-700 bg-[#1a1a1a] shadow-2xl m-auto w-[calc(100%-2rem)] max-w-md p-6 text-white backdrop:bg-black/70`}>
                <h2 className="text-xl font-bold">End this sprint?</h2>
                <p className="mt-3 text-sm text-neutral-300">{answered} answered, {skipped} skipped, {initial.questions.length - answered - skipped} unanswered, {flagged} flagged. Finish to see answers and solutions.</p>
                {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                    <button type="button" className={button} onClick={() => setShowFinish(false)}>Continue sprint</button>
                    <button type="button" disabled={busy} className={`${button} border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 hover:text-rose-300`} onClick={() => void finish()}>Finish &amp; review</button>
                </div>
            </dialog>
        </main>
    );
}
