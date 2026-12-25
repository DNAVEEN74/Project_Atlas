'use client';

import { useRef, useState } from 'react';

type Result = {
    mode: string;
    eligible: number;
    duplicateRows: number[];
    invalidRows: { row: number; path: string; message: string }[];
    created: number;
};

export default function ImportQuestions() {
    const source = useRef<unknown[]>([]);
    const [result, setResult] = useState<Result | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(mode: 'preview' | 'import', file?: File) {
        setBusy(true);
        setError('');
        setResult(null);
        try {
            if (file) {
                source.current = [];
                if (file.size > 8 * 1024 * 1024) throw new Error('Choose a file up to 8 MB.');
                const rows: unknown = JSON.parse(await file.text());
                if (!Array.isArray(rows)) throw new Error('Choose a JSON file containing an array of questions.');
                source.current = rows;
            }
            const response = await fetch('/api/admin/questions/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode, questions: source.current }),
            });
            const data = await response.json();
            if (!response.ok && response.status !== 422) throw new Error(data.error || 'Question import failed.');
            setResult(data);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Question import failed.');
        } finally {
            setBusy(false);
        }
    }

    return <main className="min-h-screen bg-[#0f0f0f] p-6 text-white sm:p-8">
        <div className="mx-auto max-w-3xl space-y-6">
            <h1 className="text-3xl font-bold">Import questions</h1>
            <div className="space-y-4 rounded-2xl border border-neutral-800 bg-[#191919] p-5">
                <p className="text-neutral-300">Choose a JSON array of up to 2,000 questions to preview. Eligible questions become drafts after import.</p>
                <label className="block">Question file
                    <input type="file" accept="application/json,.json" className="mt-2 block w-full" disabled={busy} onChange={event => {
                        const file = event.target.files?.[0];
                        if (file) void submit('preview', file);
                    }} />
                </label>
                {busy && <p role="status">Checking the question batch…</p>}
                {error && <p role="alert" className="text-rose-300">{error}</p>}
                {result && <div className="space-y-3" aria-live="polite">
                    <p>{result.eligible} eligible · {result.duplicateRows.length} duplicates · {new Set(result.invalidRows.map(item => item.row)).size} invalid</p>
                    {result.mode === 'import' && <p>Created {result.created} drafts.</p>}
                    {result.duplicateRows.length > 0 && <details>
                        <summary>Duplicate row numbers</summary>
                        <p className="mt-2 break-words text-sm text-neutral-300">{result.duplicateRows.join(', ')}</p>
                    </details>}
                    {result.invalidRows.length > 0 && <ul className="max-h-64 list-inside list-disc overflow-auto text-sm text-rose-200">
                        {result.invalidRows.map((issue, index) => <li key={index}>Row {issue.row} · {issue.path || 'question'} · {issue.message}</li>)}
                    </ul>}
                    {result.mode === 'preview' && result.eligible > 0 && !result.invalidRows.length && <button
                        className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400"
                        onClick={() => void submit('import')}>Import {result.eligible} as drafts</button>}
                </div>}
            </div>
        </div>
    </main>;
}
