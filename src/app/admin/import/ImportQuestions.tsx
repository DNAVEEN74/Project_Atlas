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

    return <main className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 text-white">
        <header className="border-b border-gray-700 bg-gray-800/50 backdrop-blur-sm">
            <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
                <h1 className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-2xl font-bold text-transparent">Import Questions</h1>
            </div>
        </header>
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <div className="max-w-3xl space-y-4 rounded-2xl border border-gray-700 bg-gray-800/80 p-4 sm:p-6">
                <p className="text-gray-300">Choose a JSON array of up to 2,000 questions to preview. Eligible questions become drafts after import.</p>
                <label className="block text-sm font-medium text-gray-200">Question file
                    <input type="file" accept="application/json,.json" className="mt-2 block w-full rounded-lg border border-gray-600 bg-gray-900 file:mr-3 file:cursor-pointer file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-semibold file:text-white disabled:opacity-40" disabled={busy} onChange={event => {
                        const file = event.target.files?.[0];
                        if (file) void submit('preview', file);
                    }} />
                </label>
                {busy && <p role="status" className="text-sm text-gray-300">Checking the question batch…</p>}
                {error && <p role="alert" className="text-rose-300">{error}</p>}
                {result && <div className="space-y-3" aria-live="polite">
                    <dl className="grid grid-cols-3 gap-2 sm:gap-4">
                        <div className="flex flex-col-reverse rounded-xl border border-green-800/50 bg-gradient-to-br from-green-900/50 to-gray-900 p-3"><dt className="text-sm text-gray-400">Eligible</dt><dd className="text-2xl font-bold text-green-400">{result.eligible}</dd></div>
                        <div className="flex flex-col-reverse rounded-xl border border-yellow-800/50 bg-gradient-to-br from-yellow-900/50 to-gray-900 p-3"><dt className="text-sm text-gray-400">Duplicates</dt><dd className="text-2xl font-bold text-yellow-400">{result.duplicateRows.length}</dd></div>
                        <div className="flex flex-col-reverse rounded-xl border border-orange-800/50 bg-gradient-to-br from-orange-900/50 to-gray-900 p-3"><dt className="text-sm text-gray-400">Invalid</dt><dd className="text-2xl font-bold text-orange-400">{new Set(result.invalidRows.map(item => item.row)).size}</dd></div>
                    </dl>
                    {result.mode === 'import' && <p>Created {result.created} drafts.</p>}
                    {result.duplicateRows.length > 0 && <details>
                        <summary>Duplicate row numbers</summary>
                        <p className="mt-2 break-words text-sm text-gray-300">{result.duplicateRows.join(', ')}</p>
                    </details>}
                    {result.invalidRows.length > 0 && <ul className="max-h-64 list-inside list-disc overflow-auto text-sm text-rose-200">
                        {result.invalidRows.map((issue, index) => <li key={index}>Row {issue.row} · {issue.path || 'question'} · {issue.message}</li>)}
                    </ul>}
                    {result.mode === 'preview' && result.eligible > 0 && !result.invalidRows.length && <button
                        className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-500"
                        onClick={() => void submit('import')}>Import {result.eligible} as drafts</button>}
                </div>}
            </div>
        </div>
    </main>;
}
