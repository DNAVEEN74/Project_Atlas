'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
type Report = { _id: string; reason: string; description?: string; status: string; admin_notes?: string; question_id?: { _id: string; text: string }; user_id?: { profile?: { name: string } } };
const statuses = ['PENDING','REVIEWED','RESOLVED','DISMISSED'];
export default function ReportsPage() {
    const [filter, setFilter] = useState('PENDING');
    const [reports, setReports] = useState<Report[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState('');
    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const res = await fetch(`/api/reports?admin=true&status=${filter}`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Could not load reports');
            setReports(data.data);
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not load reports'); }
        finally { setLoading(false); }
    }, [filter]);
    useEffect(() => { void load(); }, [load]);
    async function save(event: React.FormEvent<HTMLFormElement>, report: Report) {
        event.preventDefault(); setBusy(report._id); setError('');
        const form = new FormData(event.currentTarget);
        try {
            const res = await fetch(`/api/reports/${report._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: form.get('status'), admin_notes: form.get('notes'), previousStatus: report.status }) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Could not save report');
            await load();
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not save report'); }
        finally { setBusy(''); }
    }
    return <main className="min-h-screen bg-[#0f0f0f] text-white p-6"><div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold">Reported questions</h1>
        <label>Status <select className="bg-neutral-900 rounded-lg p-2 ml-3" value={filter} onChange={e => setFilter(e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        {error && <p role="alert" className="text-rose-400">{error} <button className="underline" onClick={load}>Refresh</button></p>}
        {loading ? <p>Loading reports…</p> : !reports.length ? <p>No reports in this queue.</p> : reports.map(report => <form key={report._id} onSubmit={e => save(e, report)} className="bg-[#191919] border border-neutral-800 rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold">{report.reason} · {report.user_id?.profile?.name || 'User'}</h2>
            <p className="whitespace-pre-wrap">{report.question_id?.text || 'Question unavailable'}</p><p className="text-neutral-400">{report.description}</p>
            {report.question_id && <Link href={`/admin/review?question=${report.question_id._id}`} className="text-amber-400">Review question</Link>}
            <label className="block">Resolution<select name="status" defaultValue={report.status} className="block bg-neutral-900 p-3 rounded-lg mt-2">{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
            <label className="block">Admin notes<textarea name="notes" maxLength={2000} defaultValue={report.admin_notes || ''} className="block w-full bg-neutral-900 p-3 rounded-lg mt-2" /></label>
            <button disabled={busy === report._id} className="bg-amber-500 text-black px-5 py-2 rounded-lg disabled:opacity-50">{busy === report._id ? 'Saving…' : 'Save resolution'}</button>
        </form>)}
        <p className="text-neutral-500 text-sm">Shows up to 100 reports, oldest first. Resolved reports move to their selected queue.</p>
    </div></main>;
}
