'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MathText } from '@/components/ui/MathText';
import Header from '@/components/layout/Header';
import { practiceFetch } from '@/lib/practice-browser';
import type { StudyCollectionItem, StudyListItem, StudyView } from '@/lib/study';
import { getTopicName } from '@/lib/topicMapping';

type StudyList = { data: StudyListItem[]; total: number; page: number; pages: number; collections: StudyCollectionItem[] };
const views: { id: StudyView; name: string }[] = [
    { id: 'bookmarks', name: 'Bookmarks' }, { id: 'notes', name: 'Personal notes' },
    { id: 'due', name: 'Due now' }, { id: 'revision', name: 'Revision list' },
    { id: 'mistakes', name: 'Mistakes' },
];
const control = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50';

function StudyLibrary() {
    const params = useSearchParams();
    const router = useRouter();
    const view = params.get('view') || 'bookmarks';
    const collection = params.get('collection');
    const page = Number(params.get('page')) || 1;
    const query = params.toString();
    const [list, setList] = useState<StudyList>();
    const [loaded, setLoaded] = useState('');
    const [name, setName] = useState('');
    const [renaming, setRenaming] = useState(false);
    const [deletePending, setDeletePending] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [mutationError, setMutationError] = useState('');
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        practiceFetch<StudyList>('/api/study?' + query, { signal: controller.signal })
            .then(data => { setList(data); setError(''); setLoaded(query); })
            .catch(error => { if (!controller.signal.aborted) { setError(error.message); setLoaded(query); } });
        return () => controller.abort();
    }, [query, reload]);

    async function collectionAction(action: string) {
        if (saving) return;
        setSaving(true);
        setMutationError('');
        try {
            await practiceFetch('/api/study', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, name, collectionId: collection }),
            });
            setName('');
            setRenaming(false);
            setDeletePending(false);
            if (action === 'deleteCollection') router.replace('/bookmarks');
            setReload(value => value + 1);
        } catch (error) {
            setMutationError(error instanceof Error ? error.message : 'Could not update the collection.');
        } finally {
            setSaving(false);
        }
    }

    const currentCollection = list?.collections.find(item => item.id === collection);
    const heading = currentCollection?.name || views.find(item => item.id === view)?.name || 'Collection';
    const pending = loaded !== query || !list && !error;
    const pageLink = (destination: number) => {
        const next = new URLSearchParams(query);
        next.set('page', String(destination));
        return '/bookmarks?' + next.toString();
    };

    return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7">
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Study library</h1>
            <Link href="/submissions" className={control}>Attempt history</Link>
        </header>
        <nav aria-label="Study lists" className="mb-4 flex flex-wrap gap-2">
            {views.map(item => <Link key={item.id} href={item.id === 'bookmarks' ? '/bookmarks' : '/bookmarks?view=' + item.id}
                aria-current={view === item.id ? 'page' : undefined} className={control + (view === item.id ? ' border-amber-500/50 text-amber-400' : '')}>{item.name}</Link>)}
        </nav>
        <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-base font-bold">Collections</h2>
                <nav aria-label="Your collections" className="mb-4 grid gap-2">
                    {list?.collections.map(item => <Link key={item.id} href={'/bookmarks?view=collection&collection=' + item.id}
                        aria-current={item.id === collection ? 'page' : undefined} className={control + ' justify-between' + (item.id === collection ? ' border-amber-500/50 text-amber-400' : '')}>
                        <span className="truncate">{item.name}</span><span className="text-xs text-muted-foreground">{item.size}</span>
                    </Link>)}
                </nav>
                <form className="grid gap-2" onSubmit={event => { event.preventDefault(); void collectionAction(renaming ? 'renameCollection' : 'createCollection'); }}>
                    <label htmlFor="collection-name" className="text-sm font-medium">{renaming ? 'Rename collection' : 'New collection'}</label>
                    <input id="collection-name" maxLength={80} value={name} onChange={event => setName(event.target.value)} className={control + ' min-w-0'} />
                    <button disabled={saving || !name.trim()} className={control + ' justify-center'}>{renaming ? 'Save name' : 'Create collection'}</button>
                    {renaming && <button type="button" onClick={() => { setRenaming(false); setName(''); }} className={control + ' justify-center'}>Cancel</button>}
                </form>
                {view === 'collection' && currentCollection && <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={control} disabled={saving} onClick={() => { setRenaming(true); setDeletePending(false); setName(currentCollection.name); }}>Rename</button>
                    <button type="button" className={control} disabled={saving} onClick={() => { setDeletePending(true); setRenaming(false); setName(''); }}>Delete</button>
                    {deletePending && <div role="alert" className="w-full rounded-lg border border-rose-500/30 p-2 text-sm">
                        <p className="mb-2">Delete {currentCollection.name}?</p>
                        <div className="flex gap-2">
                            <button type="button" className={control + ' text-rose-400'} disabled={saving} onClick={() => void collectionAction('deleteCollection')}>Delete</button>
                            <button type="button" className={control} onClick={() => setDeletePending(false)}>Cancel</button>
                        </div>
                    </div>}
                </div>}
                {mutationError && <p role="alert" className="mt-3 text-sm text-rose-400">{mutationError}</p>}
            </aside>

            <section aria-label={heading} aria-busy={pending} className="min-w-0 rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 text-xl font-semibold">{heading}</h2>
                {pending ? <p className="text-sm text-muted-foreground">Loading list…</p>
                    : error ? <p role="alert" className="text-sm text-rose-400">{error} <button type="button" onClick={() => setReload(value => value + 1)} className="underline">Retry</button></p>
                    : !list?.data.length ? <p className="text-sm text-muted-foreground">{view === 'mistakes' ? 'No mistakes to revisit.' : view === 'due' ? 'No questions are due.' : 'There are no questions in this list.'}</p>
                    : <ul className="divide-y divide-border">
                        {list.data.map(item => {
                            const linkParams = new URLSearchParams({ section: item.subject, study: view });
                            if (collection) linkParams.set('collection', collection);
                            if (['due', 'revision', 'mistakes'].includes(view)) linkParams.set('review', '1');
                            return <li key={item.id}>
                                <Link href={'/problems/' + item.slug + '?' + linkParams} className="block rounded-lg px-2 py-3 hover:bg-muted">
                                    <p className="mb-1 text-xs text-muted-foreground">{item.number && <span className="font-semibold text-amber-400">#{item.number} · </span>}{getTopicName(item.pattern)} · <span className="capitalize">{item.difficulty.toLowerCase()}</span></p>
                                    <p className="line-clamp-2 text-sm"><MathText>{item.text.replaceAll('[IMAGE]', ' [Diagram] ').trim() || 'Diagram question'}</MathText></p>
                                    {view === 'notes' && item.note && <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.note}</p>}
                                    {item.reviewDue && (view === 'due' || view === 'revision') && <p className="mt-1 text-xs text-muted-foreground">Due {new Date(item.reviewDue).toLocaleDateString()}</p>}
                                </Link>
                            </li>;
                        })}
                    </ul>}
                {!pending && !error && list && list.pages > 1 && <nav aria-label="Study list pages" className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {page > 1 && <Link href={pageLink(page - 1)} className={control}>Previous</Link>}
                    <span>Page {page} of {list.pages} · {list.total} questions</span>
                    {page < list.pages && <Link href={pageLink(page + 1)} className={control}>Next</Link>}
                </nav>}
            </section>
        </div>
    </main>;
}

export default function BookmarksPage() {
    return <><Header activePage="bookmarks" /><Suspense fallback={<main className="mx-auto max-w-6xl p-6">Loading study library…</main>}><StudyLibrary /></Suspense></>;
}
