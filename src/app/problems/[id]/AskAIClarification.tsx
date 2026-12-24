'use client';

import { useState } from 'react';
import { MathText } from '@/components/ui/MathText';
import { practiceFetch } from '@/lib/practice-browser';

export function AskAIClarification({ questionId, solutionToken }: { questionId: string; solutionToken: string }) {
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

    return (
        <details className="mt-4 rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold text-amber-400">Ask the AI tutor</summary>
            <form onSubmit={ask} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input aria-label="Ask about this question" placeholder="Ask about one step or method" value={prompt}
                    onChange={event => setPrompt(event.target.value)} maxLength={1000} className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
                <button type="submit" disabled={pending || !prompt.trim()} className="min-h-11 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-neutral-950 disabled:opacity-50">
                    {pending ? 'Asking…' : 'Ask tutor'}
                </button>
            </form>
            {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
            {answer && <div aria-live="polite" className="mt-3 space-y-2 overflow-x-auto text-sm leading-relaxed">
                {answer.split('\n').filter(line => line.trim()).map((line, index) => <p key={index}><MathText>{line}</MathText></p>)}
            </div>}
        </details>
    );
}
