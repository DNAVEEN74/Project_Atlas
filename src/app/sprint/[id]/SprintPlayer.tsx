'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Flag, Grid3X3, Timer, X } from 'lucide-react';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { type SprintPlayerState, type SprintProgress } from '@/lib/sprint-player';
import { getTopicName } from '@/lib/topicMapping';

const panel = 'rounded-2xl border border-white/10 bg-neutral-900';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-40';

function timeLabel(ms: number) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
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
    const mobileDialog = useRef<HTMLDialogElement>(null);
    const remaining = initial.deadline - now;
    const question = initial.questions[index];
    const row = progress.find(item => item.question_id === question?.id);
    const answered = progress.filter(item => item.selected_option && item.selected_option !== 'SKIPPED').length;
    const skipped = progress.filter(item => item.selected_option === 'SKIPPED').length;
    const flagged = progress.filter(item => item.flagged).length;
    const timerColor = remaining <= 30_000 ? 'text-red-400' : remaining <= 60_000 ? 'text-amber-400' : 'text-white';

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
                window.scrollTo(0, 0);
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
                    const color = status === 'Answered' ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                        : status === 'Skipped' ? 'border-neutral-500 bg-neutral-800 text-neutral-300' : 'border-white/10 text-neutral-400';
                    return (
                        <button key={item.id} type="button" disabled={busy || remaining <= 0} aria-current={i === index ? 'step' : undefined}
                            aria-label={`Question ${i + 1}, ${status}${state?.flagged ? ', flagged' : ''}`}
                            onClick={() => void update(item.id, { navigate: true })}
                            className={`relative min-h-11 rounded-lg border text-sm font-semibold ${color} ${i === index ? 'ring-2 ring-white' : ''}`}>
                            {i + 1}
                            {state?.flagged && <Flag className="absolute right-0.5 top-0.5 h-3 w-3 text-amber-300" fill="currentColor" />}
                        </button>
                    );
                })}
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-[#0a0a0a] pb-24 text-white sm:pb-12">
            <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0a0a0a]/95 backdrop-blur">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
                    <div className="flex items-center gap-2 sm:gap-4">
                        <span className={`inline-flex items-center gap-2 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${timerColor}`}>
                            <Timer className="h-5 w-5" /><span aria-label="Time remaining">{timeLabel(remaining)}</span>
                        </span>
                        <span className="text-xs font-semibold text-neutral-400 sm:text-sm">{answered}/{initial.questions.length} answered</span>
                    </div>
                    <div className="flex gap-2">
                        <button type="button" aria-label="Question list" onClick={() => setShowGrid(true)} className={`${button} lg:hidden`}>
                            <Grid3X3 className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setShowFinish(true)} className={button}>End Sprint</button>
                    </div>
                </div>
                <div role="progressbar" aria-label="Questions answered" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={initial.questions.length || 1} className="h-1 bg-neutral-800">
                    <div className="h-full bg-violet-500 transition-[width]" style={{ width: `${answered / Math.max(1, initial.questions.length) * 100}%` }} />
                </div>
            </header>

            <div className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_290px]">
                <section className={`${panel} min-w-0 p-4 sm:p-7`} aria-label="Current question">
                    <div className="mb-5 flex items-center justify-between gap-2">
                        <div>
                            <h1 className="text-lg font-bold sm:text-xl">Question {index + 1} of {initial.questions.length}</h1>
                            <p className="text-xs text-neutral-400">
                                {question?.pattern ? `${getTopicName(question.pattern)} · ` : ''}
                                {timeLabel((row?.time_ms ?? 0) + Math.max(0, Math.min(now, initial.deadline) - entered))} on this question
                            </p>
                        </div>
                        {!!question && <button type="button" className={`${button} ${row?.flagged ? 'text-amber-300' : ''}`}
                            disabled={busy || remaining <= 0} aria-pressed={Boolean(row?.flagged)}
                            onClick={() => void update(question.id, { flagged: !row?.flagged })}>
                            <Flag className="h-4 w-4" fill={row?.flagged ? 'currentColor' : 'none'} /><span className="hidden sm:inline">Review later</span>
                            <span className="sr-only sm:hidden">Review later</span>
                        </button>}
                    </div>
                    <QuestionContent text={question?.text ?? 'No questions are available.'} imageUrl={question?.image} className="overflow-x-auto text-base leading-relaxed sm:text-lg" />
                    <div className="mt-6 grid gap-3">
                        {question?.options.map(option => (
                            <button type="button" key={option.id} disabled={busy || remaining <= 0}
                                aria-pressed={row?.selected_option === option.id}
                                onClick={() => void update(question.id, { selected: option.id })}
                                className={`flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left ${row?.selected_option === option.id ? 'border-violet-400 bg-violet-500/15 text-violet-100' : 'border-white/10 hover:bg-white/5'}`}>
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-semibold">{option.id}</span>
                                <QuestionContent text={option.text} imageUrl={option.image} className="min-w-0 overflow-x-auto" />
                            </button>
                        ))}
                    </div>
                    {row?.selected_option === 'SKIPPED' && <p className="mt-4 text-sm text-neutral-400">Skipped. Select an answer to change your response.</p>}
                    {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
                    {remaining <= 0 && <p className="mt-4 text-sm text-amber-300">Time expired. <button type="button" className="underline" onClick={() => void finish()}>View results</button></p>}

                    <nav aria-label="Question navigation" className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 border-t border-white/10 bg-neutral-900 px-4 py-3 sm:static sm:mt-6 sm:border-none sm:p-0">
                        <button type="button" disabled={index === 0 || busy || remaining <= 0} className={button}
                            onClick={() => void update(initial.questions[index - 1].id, { navigate: true })}><ArrowLeft className="h-4 w-4" /> Previous</button>
                        <button type="button" disabled={!question?.available || busy || remaining <= 0} className={button}
                            onClick={() => void update(question.id, { selected: 'SKIPPED' })}>Skip</button>
                        {index + 1 < initial.questions.length ? (
                            <button type="button" disabled={busy || remaining <= 0} className={`${button} bg-violet-600 hover:bg-violet-500`}
                                onClick={() => void update(initial.questions[index + 1].id, { navigate: true })}>Next <ArrowRight className="h-4 w-4" /></button>
                        ) : <button type="button" className={`${button} bg-violet-600 hover:bg-violet-500`} onClick={() => setShowFinish(true)}>Finish</button>}
                    </nav>
                </section>

                <aside className={`${panel} hidden self-start p-4 lg:sticky lg:top-24 lg:block`} aria-label="Question list">
                    <h2 className="mb-3 font-bold">Questions</h2>
                    {questionGrid()}
                    <p className="mt-4 text-xs leading-relaxed text-neutral-400">{answered} answered · {skipped} skipped · {flagged} flagged</p>
                </aside>
            </div>

            <dialog ref={mobileDialog} onClose={() => setShowGrid(false)} className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[75dvh] w-full max-w-none rounded-t-2xl border border-white/15 bg-neutral-900 p-5 text-white backdrop:bg-black/70">
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-bold">Questions</h2>
                    <button type="button" onClick={() => setShowGrid(false)} className={button} aria-label="Close question list"><X className="h-4 w-4" /></button>
                </div>
                {questionGrid()}
                <p className="mt-4 text-xs text-neutral-400">{answered} answered · {skipped} skipped · {flagged} flagged</p>
            </dialog>

            <dialog ref={finishDialog} onClose={() => setShowFinish(false)} className={`${panel} m-auto w-[calc(100%-2rem)] max-w-md p-6 text-white backdrop:bg-black/70`}>
                <h2 className="text-xl font-bold">End this sprint?</h2>
                <p className="mt-3 text-sm text-neutral-300">{answered} answered, {skipped} skipped, {initial.questions.length - answered - skipped} unanswered, {flagged} flagged. Finish to see answers and solutions.</p>
                {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                    <button type="button" className={button} onClick={() => setShowFinish(false)}>Continue sprint</button>
                    <button type="button" disabled={busy} className={`${button} bg-violet-600 hover:bg-violet-500`} onClick={() => void finish()}>Finish &amp; review</button>
                </div>
            </dialog>
        </main>
    );
}
