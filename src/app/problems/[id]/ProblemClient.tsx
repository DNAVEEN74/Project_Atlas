'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock, Flag, Lightbulb, List, RotateCcw, X } from 'lucide-react';
import { AuthActionGuard } from '@/components/auth/AuthActionGuard';
import { MathText } from '@/components/ui/MathText';
import { QuestionContent } from '@/components/ui/QuestionContent';
import { ReportModal } from '@/components/ui/ReportModal';
import { SolutionContent } from '@/components/ui/SolutionContent';
import StudyTools from '@/components/StudyTools';
import { useAuth } from '@/contexts/AuthContext';
import type { PracticeAttempt, PracticeListItem, PracticeQuestion } from '@/lib/practice';
import { guestProgress, practiceFetch, saveGuestProgress } from '@/lib/practice-browser';
import { getTopicName } from '@/lib/topicMapping';
import { AskAIClarification } from './AskAIClarification';

type Navigation = { previous: string | null; next: string | null; position: number | null; total: number };
type Reveal = { correctOption: string; solution: string | null; solutionToken: string };
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-40';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-neutral-950 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-40';
const json = { 'Content-Type': 'application/json' };
const duration = (ms: number) => Math.floor(ms / 60_000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

export default function ProblemClient({ question }: { question: PracticeQuestion }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const userId = user?.id;
    const [navigation, setNavigation] = useState<Navigation>();
    const [selected, setSelected] = useState('');
    const [attempt, setAttempt] = useState<PracticeAttempt | null>(null);
    const [restoredIdentity, setRestoredIdentity] = useState<string>();
    const [retry, setRetry] = useState(false);
    const [hint, setHint] = useState('');
    const [hintToken, setHintToken] = useState('');
    const [reveal, setReveal] = useState<Reveal>();
    const [previousSolutionToken, setPreviousSolutionToken] = useState('');
    const [pending, setPending] = useState('');
    const [error, setError] = useState('');
    const [restoreError, setRestoreError] = useState('');
    const [reportOpen, setReportOpen] = useState(false);
    const [zoom, setZoom] = useState('');
    const [elapsed, setElapsed] = useState(0);
    const [timerVisible, setTimerVisible] = useState(false);
    const [started, setStarted] = useState<number>();
    const [clock, setClock] = useState(0);
    const [showList, setShowList] = useState(false);
    const [listPage, setListPage] = useState(1);
    const [list, setList] = useState<{ data: PracticeListItem[]; pagination: { totalPages: number } }>();
    const [listError, setListError] = useState(false);
    const [restores, setRestores] = useState(0);
    const submission = useRef<{ option: string; id: string; timeMs: number } | null>(null);
    const busy = useRef(false);
    const drawer = useRef<HTMLDialogElement>(null);
    const zoomDialog = useRef<HTMLDialogElement>(null);
    const identity = userId || 'guest';
    const ready = !authLoading && restoredIdentity === identity;
    const freshReview = searchParams.get('review') === '1';
    const study = searchParams.get('study');
    const query = new URLSearchParams(searchParams);
    if (!query.has('section')) query.set('section', question.subject);
    query.delete('page');
    query.delete('limit');
    const queryString = query.toString();
    const catalogHref = study && ['bookmarks', 'notes', 'due', 'revision', 'mistakes', 'collection'].includes(study)
        ? '/bookmarks?' + new URLSearchParams({ view: study, collection: searchParams.get('collection') || '' })
        : '/problems?' + queryString;
    const detailHref = (slug: string) => '/problems/' + slug + '?' + queryString;
    const time = elapsed + (started == null ? 0 : Math.max(0, clock - started));

    useEffect(() => {
        if (authLoading) return;
        const controller = new AbortController();
        let active = true;
        async function restore() {
            let saved;
            if (freshReview) saved = null;
            else if (userId) {
                const response = await practiceFetch<{ data: PracticeAttempt[] }>('/api/attempts?mode=practice&limit=1&questionId=' + question.id, { signal: controller.signal });
                saved = response.data[0];
            } else {
                const local = guestProgress(question.id);
                if (local !== 'skipped') saved = local;
            }
            if (active) {
                setAttempt(saved || null);
                setSelected(saved?.option_selected || '');
                setRestoredIdentity(identity);
                setRestoreError('');
            }
        }
        restore().catch(error => { if (active) setRestoreError(error.message); });
        return () => { active = false; controller.abort(); };
    }, [question.id, userId, identity, authLoading, restores, freshReview]);

    useEffect(() => {
        if (study) return;
        const controller = new AbortController();
        practiceFetch<{ data: Navigation }>('/api/questions/' + question.id + '/navigation?' + queryString, { signal: controller.signal })
            .then(response => { setNavigation(response.data); if (response.data.position) setListPage(Math.ceil(response.data.position / 20)); })
            .catch(() => {});
        return () => controller.abort();
    }, [question.id, queryString, userId, study]);

    useEffect(() => {
        if (started == null) return;
        const interval = setInterval(() => setClock(Date.now()), 250);
        return () => clearInterval(interval);
    }, [started]);

    useEffect(() => {
        if (showList) drawer.current?.showModal();
        else drawer.current?.close();
    }, [showList]);

    useEffect(() => {
        if (zoom) zoomDialog.current?.showModal();
        else zoomDialog.current?.close();
    }, [zoom]);

    useEffect(() => {
        if (!showList) return;
        const controller = new AbortController();
        const params = new URLSearchParams(queryString);
        params.set('page', String(listPage));
        practiceFetch<{ data: PracticeListItem[]; pagination: { totalPages: number } }>('/api/questions?' + params, { signal: controller.signal })
            .then(response => { setList(response); setListError(false); })
            .catch(() => { if (!controller.signal.aborted) setListError(true); });
        return () => controller.abort();
    }, [showList, listPage, queryString]);

    function pauseTimer() {
        if (started != null) setElapsed(elapsed + Math.max(0, Date.now() - started));
        setStarted(undefined);
    }

    function toggleTimer() {
        if (started != null) pauseTimer();
        else {
            const now = Date.now();
            setTimerVisible(true);
            setClock(now);
            setStarted(now);
        }
    }

    function select(id: string) {
        if (!attempt && ready && !busy.current) setSelected(id);
    }

    async function request<T>(url: string, kind: string, body: unknown): Promise<T | undefined> {
        if (busy.current) return;
        busy.current = true;
        setPending(kind);
        setError('');
        try {
            return await practiceFetch<T>(url, { method: 'POST', headers: json, body: JSON.stringify(body) });
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Please try again.');
        } finally {
            busy.current = false;
            setPending('');
        }
    }

    async function submit() {
        if (!selected || attempt || !ready || busy.current) return;
        if (submission.current?.option !== selected) {
            submission.current = {
                option: selected,
                id: crypto.randomUUID(),
                timeMs: elapsed + (started == null ? 0 : Math.max(0, Date.now() - started)),
            };
        }
        pauseTimer();
        const result = await request<{ attempt: PracticeAttempt }>('/api/attempts', 'answer', {
            questionId: question.id, optionSelected: selected, requestId: submission.current.id,
            timeMs: submission.current.timeMs, hintToken, solutionToken: previousSolutionToken, retry,
        });
        if (result) {
            trackProductEvent('Practice Answer Submitted');
            setAttempt(result.attempt);
            if (!userId) saveGuestProgress(question.id, result.attempt);
        }
    }

    async function revealHint() {
        const data = await request<{ hint: string; hintToken: string }>('/api/questions/' + question.id + '/reveal', 'hint', { action: 'hint' });
        if (data) { setHint(data.hint); setHintToken(data.hintToken); }
    }

    async function revealSolution() {
        if (reveal) { setReveal(undefined); return; }
        const data = await request<Reveal>('/api/questions/' + question.id + '/reveal', 'solution', {
            action: 'solution', answerToken: attempt?.answerToken, attemptId: attempt?.id,
        });
        if (data) { setReveal(data); setPreviousSolutionToken(data.solutionToken); }
    }

    function tryAgain() {
        setRetry(true);
        setAttempt(null);
        setSelected('');
        setReveal(undefined);
        setError('');
        setElapsed(0);
        submission.current = null;
    }

    function next() {
        if (busy.current) return;
        if (!attempt && !userId) saveGuestProgress(question.id, 'skipped');
        router.push(navigation?.next ? detailHref(navigation.next) : catalogHref);
    }

    const shortcuts = useEffectEvent((event: KeyboardEvent) => {
        const target = event.target;
        if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || showList || reportOpen || zoom ||
            target instanceof HTMLElement && target.closest('input, textarea, select, button, a, [contenteditable], [role="dialog"]')) return;
        const optionId = event.key.toUpperCase();
        if (question.options.some(option => option.id === optionId) && !attempt) {
            event.preventDefault();
            select(optionId);
        } else if (event.key === 'Enter' && selected && !attempt) {
            event.preventDefault();
            void submit();
        } else if (event.key === 'ArrowRight' && navigation?.next) {
            event.preventDefault();
            next();
        } else if (event.key === 'ArrowLeft' && navigation?.previous && !busy.current) {
            event.preventDefault();
            router.push(detailHref(navigation.previous));
        }
    });

    useEffect(() => {
        function onKey(event: KeyboardEvent) { shortcuts(event); }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <main className="mx-auto max-w-6xl px-4 pb-12 pt-4 sm:px-7 sm:pt-7">
            <nav aria-label="Question navigation" className="mb-5 flex flex-wrap items-center gap-2">
                <Link href={catalogHref} className={secondary}><ArrowLeft size={16} /> <span className="hidden sm:inline">Back to</span> {study ? 'Study library' : 'Questions'}</Link>
                {!study && <button type="button" onClick={() => setShowList(true)} className={secondary}><List size={16} /> {navigation?.position ? navigation.position + ' of ' + navigation.total : 'Question list'}</button>}
                <div className="ml-auto flex gap-2">
                    {navigation?.previous && <Link aria-label="Previous question" title="Previous question" href={detailHref(navigation.previous)} className={secondary}><ChevronLeft size={18} /></Link>}
                    {navigation?.next && <Link aria-label="Next question" title="Next question" href={detailHref(navigation.next)} className={secondary}><ChevronRight size={18} /></Link>}
                </div>
            </nav>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
                <section aria-labelledby="practice-question" className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 id="practice-question" className="text-base font-bold text-amber-400">{question.number ? 'Question #' + question.number : 'Practice question'}</h1>
                        <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize text-muted-foreground">{question.difficulty.toLowerCase()}</span>
                        <span className="text-xs text-muted-foreground">{question.topic || getTopicName(question.pattern)}</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{question.source.exam.includes(String(question.source.year)) ? question.source.exam : question.source.exam + ' ' + question.source.year}{question.source.shift && ' · ' + question.source.shift}</p>
                    <QuestionContent text={question.text} imageUrl={question.image} onImageClick={setZoom} className="mt-4 min-w-0 overflow-x-auto text-base leading-relaxed sm:mt-6 sm:text-lg" />
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                        {user && <StudyTools questionId={question.id} canReview={Boolean(attempt)} />}
                        <AuthActionGuard onAction={() => setReportOpen(true)}><button type="button" className={secondary}><Flag size={15} /> Report issue</button></AuthActionGuard>
                        {question.hasHint && !attempt && !hint && <button type="button" onClick={() => void revealHint()} disabled={!ready || Boolean(pending)} className={secondary}><Lightbulb size={16} /> {pending === 'hint' ? 'Loading hint…' : 'Show hint'}</button>}
                    </div>
                    {hint && <aside className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                        <h2 className="mb-1 font-semibold text-amber-400">Hint</h2>
                        <MathText>{hint}</MathText>
                    </aside>}
                </section>
                <section aria-label="Answer options" className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
                    <fieldset disabled={Boolean(attempt || pending || !ready)} className="space-y-2">
                        <legend className="sr-only">Answer options</legend>
                        {question.options.map(option => {
                            const picked = selected === option.id;
                            const correct = reveal?.correctOption === option.id || (picked && attempt?.is_correct);
                            const incorrect = picked && attempt && !attempt.is_correct;
                            const state = correct ? 'border-emerald-500/70 bg-emerald-500/10' : incorrect ? 'border-rose-500/70 bg-rose-500/10' : picked ? 'border-amber-500 bg-amber-500/10' : 'border-border hover:bg-muted';
                            return (
                                <label key={option.id} className={'relative flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 focus-within:ring-2 focus-within:ring-amber-500 ' + state}>
                                    <input type="radio" name="answer" value={option.id} checked={picked} onChange={() => select(option.id)} className="sr-only" />
                                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-muted text-sm font-semibold">{option.id}</span>
                                    <span className="min-w-0 overflow-x-auto text-sm sm:text-base">
                                        {option.text && <MathText>{option.text.replaceAll('[IMAGE]', '')}</MathText>}
                                        {option.image && <Image unoptimized src={option.image} width={480} height={320} alt={'Option ' + option.id + ' diagram'} className="mt-1 h-auto max-h-40 w-auto max-w-full rounded object-contain" />}
                                    </span>
                                    {correct && <CircleCheck className="ml-auto shrink-0 text-emerald-400" size={19} aria-label="Correct option" />}
                                    {incorrect && <CircleX className="ml-auto shrink-0 text-rose-400" size={19} aria-label="Selected incorrect option" />}
                                </label>
                            );
                        })}
                    </fieldset>
                    {restoreError && <p role="alert" className="mt-3 text-sm text-rose-400">{restoreError} <button type="button" onClick={() => setRestores(value => value + 1)} className="underline">Retry</button></p>}
                    {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}

                    <div className="sticky bottom-0 z-[5] -mx-2 mt-3 rounded-lg bg-card/95 px-2 pb-1 pt-2 backdrop-blur sm:static sm:mx-0 sm:px-0">
                        {attempt ? <>
                            <div role="status" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                                <strong className={attempt.is_correct ? 'text-emerald-400' : 'text-rose-400'}>{attempt.is_correct ? 'Correct' : 'Incorrect'}</strong>
                                {attempt.time_ms > 0 && <span className="inline-flex items-center gap-1 text-muted-foreground"><Clock size={14} /> {duration(attempt.time_ms)}</span>}
                                {attempt.is_assisted && <span className="text-muted-foreground">· Assisted</span>}
                                {attempt.is_retry && <span className="text-muted-foreground">· Retry</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <button type="button" disabled={Boolean(pending)} onClick={() => void revealSolution()} className={secondary}>{reveal ? 'Hide solution' : pending === 'solution' ? 'Loading…' : 'View solution'}</button>
                                <button type="button" disabled={Boolean(pending)} onClick={next} className={primary}>{navigation?.next ? 'Next question' : study ? 'Back to study library' : 'Back to questions'} <ArrowRight size={16} /></button>
                                {(!attempt.is_correct || attempt.is_assisted) && <button type="button" disabled={Boolean(pending)} onClick={tryAgain} className={secondary}><RotateCcw size={15} /> Retry</button>}
                            </div>
                        </> : <div className="flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => void submit()} disabled={!selected || !ready || Boolean(pending)} className={primary}>{pending === 'answer' ? 'Submitting…' : 'Submit answer'}</button>
                            <button type="button" onClick={next} disabled={Boolean(pending)} className={secondary}>Skip</button>
                            <button type="button" onClick={toggleTimer} aria-label={started == null ? 'Start stopwatch' : 'Pause stopwatch'} className={secondary + ' ml-auto tabular-nums'} disabled={!ready || Boolean(pending)}>
                                <Clock size={16} /> {timerVisible ? duration(time) : 'Stopwatch'}
                            </button>
                        </div>}
                    </div>
                    <p className="mt-4 hidden text-xs text-muted-foreground md:block">A–D to select · Enter to submit · ← / → to browse</p>
                </section>
            </div>

            {reveal && <section className="mt-4 rounded-xl border border-border bg-card p-4 sm:p-6" aria-label="Solution">
                <h2 className="text-lg font-bold">Correct answer · Option {reveal.correctOption}</h2>
                {reveal.solution && <SolutionContent solution={reveal.solution} />}
                {user && <AskAIClarification questionId={question.id} solutionToken={reveal.solutionToken} />}
            </section>}

            <dialog ref={drawer} onClose={() => setShowList(false)} className="m-0 mt-auto h-[65dvh] w-full max-w-none rounded-t-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:mr-auto sm:mt-0 sm:h-dvh sm:max-h-none sm:w-96 sm:rounded-none sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-lg font-bold">Question list</h2>
                    <button type="button" aria-label="Close question list" onClick={() => setShowList(false)} className={secondary}><X size={17} /></button>
                </div>
                {listError ? <p role="alert" className="text-sm text-rose-400">Could not load the question list.</p>
                    : !list ? <p className="text-sm text-muted-foreground">Loading questions…</p>
                    : list.data.map(item => {
                        const local = userId ? null : guestProgress(item.id);
                        const status = item.id === question.id && attempt ? attempt.is_correct ? 'Solved' : 'Incorrect'
                            : local === 'skipped' ? 'Skipped' : local ? local.is_correct ? 'Solved' : 'Incorrect'
                            : item.status === 'correct' ? 'Solved' : item.status === 'wrong' ? 'Incorrect' : 'Unattempted';
                        return <Link key={item.id} href={detailHref(item.slug)} aria-current={item.id === question.id ? 'page' : undefined} onClick={() => setShowList(false)}
                            className={'flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-sm hover:bg-muted ' + (item.id === question.id ? 'bg-amber-500/15 text-amber-400' : '')}>
                            <span className="truncate">{item.questionNumber && '#' + item.questionNumber + ' · '}{item.topic || getTopicName(item.pattern)}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">{status}</span>
                        </Link>;
                    })}
                {list && list.pagination.totalPages > 1 && <nav aria-label="Question list pages" className="mt-4 flex items-center justify-between gap-2 text-sm">
                    <button type="button" disabled={listPage === 1} onClick={() => setListPage(page => page - 1)} className={secondary}>Previous</button>
                    <span>{listPage} / {list.pagination.totalPages}</span>
                    <button type="button" disabled={listPage >= list.pagination.totalPages} onClick={() => setListPage(page => page + 1)} className={secondary}>Next</button>
                </nav>}
            </dialog>

            <dialog ref={zoomDialog} onClose={() => setZoom('')} className="max-h-[90dvh] w-[min(90vw,900px)] rounded-xl border border-border bg-card p-4 text-foreground backdrop:bg-black/80">
                <div className="mb-3 flex justify-end"><button type="button" className={secondary} aria-label="Close diagram" onClick={() => setZoom('')}><X size={18} /></button></div>
                {zoom && <Image unoptimized src={zoom} width={900} height={640} alt="Enlarged question diagram" className="mx-auto h-auto w-auto max-w-full rounded object-contain" />}
            </dialog>

            <ReportModal isOpen={reportOpen} onClose={() => setReportOpen(false)} questionId={question.id}
                questionDisplayId={question.number?.toString()} questionTitle={question.text} />
        </main>
    );
}
