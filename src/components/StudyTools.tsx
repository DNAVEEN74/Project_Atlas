'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { NotebookPen } from 'lucide-react';
import { BookmarkIcon, CloseIcon } from '@/components/icons';
import { practiceFetch } from '@/lib/practice-browser';
import type { StudyQuestionData } from '@/lib/study';

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500';
const toolbarButton = 'inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-neutral-800/50 text-neutral-400 transition-all duration-200 hover:scale-105 hover:bg-neutral-800 hover:text-white disabled:opacity-50 ' + focus;
const buttonClass = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800/50 px-3 py-2 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-800 disabled:opacity-50 ' + focus;

export default function StudyTools({ questionId, canReview = false }: { questionId: string; canReview?: boolean }) {
    const [data, setData] = useState<StudyQuestionData>();
    const [note, setNote] = useState('');
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [reload, setReload] = useState(0);
    const studyDialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<StudyQuestionData>('/api/study?questionId=' + questionId, { signal: controller.signal })
            .then(data => { setData(data); setNote(data.note); setError(''); })
            .catch(error => { if (!controller.signal.aborted) setError(error.message); });
        return () => controller.abort();
    }, [questionId, reload]);

    async function save(action: string, fields: Record<string, unknown>, message: string) {
        if (pending) return;
        setPending(true);
        setError('');
        setNotice('');
        try {
            const updated = await practiceFetch<StudyQuestionData>('/api/study', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questionId, action, ...fields }),
            });
            setData(updated);
            if (action === 'note') setNote(updated.note);
            setNotice(message);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save changes.');
        } finally {
            setPending(false);
        }
    }

    if (error && !data) return <button type="button" className={buttonClass} onClick={() => setReload(value => value + 1)}>Retry study tools</button>;

    return <>
        <button type="button" className={toolbarButton + (data?.bookmarked ? ' scale-110 bg-yellow-500/10 !text-yellow-500 shadow-lg shadow-yellow-500/20' : ' hover:text-yellow-500')}
            aria-label={data?.bookmarked ? 'Remove bookmark' : 'Bookmark question'} title={data?.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
            aria-pressed={Boolean(data?.bookmarked)} disabled={!data || pending}
            onClick={() => void save('bookmark', { add: !data?.bookmarked }, data?.bookmarked ? 'Bookmark removed.' : 'Bookmark saved.')}>
            <BookmarkIcon sx={{ fontSize: '1.25rem' }} className={data?.bookmarked ? 'fill-yellow-500' : ''} />
        </button>
        <button type="button" className={toolbarButton + ' hover:text-violet-400'} aria-label="Study tools" title="Study tools"
            onClick={() => studyDialog.current?.showModal()}><NotebookPen size={19} /></button>
        <dialog ref={studyDialog} aria-labelledby="study-tools-heading" aria-busy={!data || pending}
            className="max-h-[90dvh] w-[min(92vw,480px)] rounded-2xl border border-neutral-700 bg-[#1a1a1a] p-4 text-neutral-200 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:p-6">
            <div className="flex items-center justify-between gap-3">
                <h2 id="study-tools-heading" className="text-lg font-bold text-white">Study tools</h2>
                <button type="button" className={toolbarButton} aria-label="Close study tools" onClick={() => studyDialog.current?.close()}><CloseIcon sx={{ fontSize: '1.25rem' }} /></button>
            </div>
            {!data && <p className="mt-4 text-sm text-neutral-400">Loading study tools…</p>}
            {data && <div className="mt-4 grid gap-5">
                <form className="space-y-2" onSubmit={event => { event.preventDefault(); void save('note', { note }, note.trim() ? 'Note saved.' : 'Note cleared.'); }}>
                    <label htmlFor="study-note" className="block text-sm font-semibold">Personal note</label>
                    <textarea id="study-note" value={note} onChange={event => setNote(event.target.value)} maxLength={4000}
                        className="min-h-24 w-full rounded-xl border border-neutral-700 bg-[#151515] p-3 text-sm outline-none focus:ring-1 focus:ring-violet-500/50" />
                    <button className={buttonClass} disabled={pending || note === data.note}>Save note</button>
                </form>

                <section aria-label="Collections">
                    <div className="flex items-center justify-between gap-2 text-sm">
                        <h3 className="font-semibold">Collections</h3>
                        <Link href="/bookmarks" className="text-amber-400 hover:underline">Manage collections</Link>
                    </div>
                    {data.collections.map(collection => <label key={collection.id} className="mt-2 flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={collection.saved} disabled={pending} className="accent-amber-500"
                            onChange={event => void save('membership', { collectionId: collection.id, add: event.target.checked }, 'Collection updated.')} />
                        <span>{collection.name}</span>
                    </label>)}
                </section>

                <section aria-label="Revision" className="grid gap-2">
                    <h3 className="text-sm font-semibold">Revision</h3>
                    {data.reviewDue && <p className="text-sm text-neutral-400">{new Date(data.reviewDue) <= new Date() ? 'Due now' : 'Due ' + new Date(data.reviewDue).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>}
                    <div className="flex flex-wrap gap-2">
                        {data.reviewDue ? <>
                            {canReview && <>
                                <button type="button" className={buttonClass} disabled={pending} onClick={() => void save('review', { remembered: false }, 'Review scheduled for tomorrow.')}>Review tomorrow</button>
                                <button type="button" className={buttonClass} disabled={pending} onClick={() => void save('review', { remembered: true }, 'Next review scheduled.')}>Remembered it</button>
                            </>}
                            <button type="button" className={buttonClass} disabled={pending} onClick={() => void save('schedule', { add: false }, 'Removed from revision.')}>Remove from revision</button>
                        </> : <button type="button" className={buttonClass} disabled={pending} onClick={() => void save('schedule', { add: true }, 'Added to revision.')}>Add to revision</button>}
                    </div>
                </section>
            </div>}
            {notice && <p role="status" className="mt-3 text-xs text-emerald-400">{notice}</p>}
            {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
        </dialog>
        <span role="status" className="sr-only">{notice}</span>
        {error && <p role="alert" className="w-full text-sm text-rose-400">{error}</p>}
    </>;
}
