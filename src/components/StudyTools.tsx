'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, NotebookPen } from 'lucide-react';
import { practiceFetch } from '@/lib/practice-browser';
import type { StudyQuestionData } from '@/lib/study';

const buttonClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50';

export default function StudyTools({ questionId, canReview = false }: { questionId: string; canReview?: boolean }) {
    const [data, setData] = useState<StudyQuestionData>();
    const [note, setNote] = useState('');
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [reload, setReload] = useState(0);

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
        <button type="button" className={buttonClass} aria-pressed={Boolean(data?.bookmarked)} disabled={!data || pending}
            onClick={() => void save('bookmark', { add: !data?.bookmarked }, data?.bookmarked ? 'Bookmark removed.' : 'Bookmark saved.')}>
            <Bookmark size={16} className={data?.bookmarked ? 'fill-amber-500 text-amber-400' : ''} />
            {data?.bookmarked ? 'Bookmarked' : 'Bookmark'}
        </button>
        <details className="w-full" aria-busy={!data || pending}>
            <summary className={buttonClass + ' w-fit cursor-pointer list-none'}><NotebookPen size={16} /> Study tools</summary>
            {data && <div className="mt-3 grid gap-4 rounded-lg border border-border p-3">
                <form className="space-y-2" onSubmit={event => { event.preventDefault(); void save('note', { note }, note.trim() ? 'Note saved.' : 'Note cleared.'); }}>
                    <label htmlFor="study-note" className="block text-sm font-semibold">Personal note</label>
                    <textarea id="study-note" value={note} onChange={event => setNote(event.target.value)} maxLength={4000}
                        className="min-h-24 w-full rounded-lg border border-border bg-background p-3 text-sm" />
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
                    {data.reviewDue && <p className="text-sm text-muted-foreground">{new Date(data.reviewDue) <= new Date() ? 'Due now' : 'Due ' + new Date(data.reviewDue).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>}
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
        </details>
        {notice && <p role="status" className="w-full text-xs text-emerald-400">{notice}</p>}
        {error && <p role="alert" className="w-full text-sm text-rose-400">{error}</p>}
    </>;
}
