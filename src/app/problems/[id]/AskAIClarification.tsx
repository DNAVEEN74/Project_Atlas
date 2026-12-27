'use client';

import { useState } from 'react';
import { CloseIcon, PsychologyOutlinedIcon } from '@/components/icons';
import { MathText } from '@/components/ui/MathText';
import { practiceFetch } from '@/lib/practice-browser';

export function AskAIClarification({ questionId, solutionToken }: { questionId: string; solutionToken: string }) {
    const [open, setOpen] = useState(false);
    const [prompt, setPrompt] = useState('');
    const [answer, setAnswer] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    async function ask(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!prompt.trim() || pending) return;
        setPending(true);
        setError('');
        try {
            const data = await practiceFetch<{ explanation: string }>('/api/ai/ask', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questionId, solutionToken, prompt }),
            });
            setAnswer(data.explanation);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'The AI tutor is temporarily unavailable.');
        } finally {
            setPending(false);
        }
    }

    if (!open) {
        return (
            <div className="mt-4 flex justify-center">
                <button type="button" onClick={() => setOpen(true)}
                    className="flex min-h-11 items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-5 py-2.5 font-bold text-violet-400 shadow-lg shadow-violet-500/5 transition-all hover:scale-105 hover:bg-violet-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
                    <PsychologyOutlinedIcon sx={{ fontSize: '1.2rem' }} /> Ask AI Tutor
                </button>
            </div>
        );
    }

    return (
        <section aria-label="AI Tutor" className="mt-6 overflow-hidden rounded-xl border border-violet-500/30 bg-[#1a1a1a] shadow-2xl shadow-violet-500/5">
            <header className="flex items-center justify-between gap-2 border-b border-violet-500/20 bg-violet-500/10 px-3 py-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-violet-400"><PsychologyOutlinedIcon /> AI Tutor</h3>
                <button type="button" aria-label="Close AI Tutor" title="Close AI Tutor" onClick={() => setOpen(false)}
                    className="grid h-9 w-9 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white">
                    <CloseIcon sx={{ fontSize: '1rem' }} />
                </button>
            </header>
            <div aria-live="polite" className="min-h-32 space-y-3 p-3 sm:p-6">
                {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
                {answer ? <div className="max-h-72 overflow-auto rounded-2xl rounded-tl-none border border-neutral-700 bg-neutral-800 p-4 text-sm leading-relaxed text-neutral-200">
                    {answer.split('\n').filter(line => line.trim()).map((line, index) => <p key={index} className="mb-2 last:mb-0"><MathText>{line}</MathText></p>)}
                </div> : <p className="flex min-h-24 items-center justify-center text-center text-sm text-neutral-400">
                    {pending ? 'Asking…' : 'Ask about one step or method in the solution.'}
                </p>}
            </div>
            <form onSubmit={ask} className="flex flex-wrap gap-2 border-t border-neutral-800 bg-neutral-900/50 p-3 sm:p-4">
                <input aria-label="Ask about this question" placeholder="Ask about the solution…" value={prompt}
                    onChange={event => setPrompt(event.target.value)} maxLength={1000} className="min-h-11 min-w-0 flex-1 rounded-xl border border-neutral-700/50 bg-[#151515] px-3 text-sm text-white outline-none transition-all placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500/50" />
                <button type="submit" disabled={pending || !prompt.trim()} className="min-h-11 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white shadow-lg shadow-violet-500/20 transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40">
                    {pending ? 'Asking…' : 'Send'}
                </button>
            </form>
        </section>
    );
}
