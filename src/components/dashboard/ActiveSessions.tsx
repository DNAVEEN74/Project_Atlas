'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
type Active = { _id: string; type: string; current_index: number; config: { subject: string; question_count: number } };
export default function ActiveSessions() {
    const [sessions, setSessions] = useState<Active[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/sessions?status=IN_PROGRESS&limit=50', { cache: 'no-store' });
            if (res.status === 401) return;
            if (!res.ok) throw new Error('Could not load unfinished sessions');
            const data = await res.json();
            setSessions(data.data); setError('');
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not load sessions'); }
    }, []);
    useEffect(() => { void load(); }, [load]);
    async function abandon(id: string) {
        setBusy(id);
        try {
            const res = await fetch(`/api/sprint/${id}/abandon`, { method: 'PUT' });
            if (!res.ok) throw new Error('Could not end session');
            await load();
        } catch { setError('Could not end session. Please try again.'); }
        finally { setBusy(''); }
    }
    if (!sessions.length && !error) return null;
    return <section className="rounded-2xl border border-amber-500/30 bg-[#141414] p-5 my-4 text-white" aria-label="Unfinished sessions">
        <h2 className="text-lg font-semibold">Continue where you left off</h2>
        {error && <p role="alert" className="text-rose-400">{error} <button onClick={load} className="underline">Retry</button></p>}
        {sessions.map(session => <div key={session._id} className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 mt-3 pt-3">
            <p>{session.config.subject === 'QUANT' ? 'Quant' : 'Reasoning'} {session.type === 'SPRINT' ? 'sprint' : 'practice'} · {session.current_index}/{session.config.question_count} completed</p>
            <div className="flex gap-4"><Link className="text-amber-400 font-semibold" href={`/sprint/${session._id}`}>Resume</Link>
                <button className="text-neutral-400" disabled={busy === session._id} onClick={() => abandon(session._id)}>{busy === session._id ? 'Ending…' : 'End session'}</button></div>
        </div>)}
    </section>;
}
