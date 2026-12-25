
"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { SprintSessionLayout } from '../../problems/[id]/SprintSessionLayout';
import { useToast } from '@/contexts/ToastContext';

export interface QuickPracticeQuestion {
    id: string;
    text: string;
    image?: string;
    options: { id: string; text: string; image?: string }[];
    subject: 'QUANT' | 'REASONING';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    pattern: string;
}

interface SprintClientProps {
    session: {
        _id: string;
        current_index: number;
        started_at: string;
        expired: boolean;
        config: { time_limit_ms: number };
    };
    questions: QuickPracticeQuestion[];
}

export default function SprintClient({ session, questions }: SprintClientProps) {
    const router = useRouter();
    const { error: showError } = useToast();

    // State
    const [currentIndex, setCurrentIndex] = useState<number>(session.current_index || 0);
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const requestInFlight = useRef(false);
    const [finishError, setFinishError] = useState(false);
    const timed = session.config.time_limit_ms > 0;

    // Timer State
    // Calculate remaining time based on started_at and time_limit_ms
    const calculateTimeState = useCallback(() => {
        const now = Date.now();
        const startTime = new Date(session.started_at).getTime();
        const elapsed = Math.floor((now - startTime) / 1000); // seconds
        const totalAllowed = Math.floor(session.config.time_limit_ms / 1000); // seconds
        const remaining = Math.max(0, totalAllowed - elapsed);
        return { elapsed, totalAllowed, remaining };
    }, [session.started_at, session.config.time_limit_ms]);

    const [timer, setTimer] = useState(calculateTimeState());
    const [questionElapsed, setQuestionElapsed] = useState(0);

    // Zoom State
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);
    const [zoomLevel, setZoomLevel] = useState(1);

    // Per-question timer
    const questionStartTime = useRef<number>(Date.now());

    // Reset start time on index change
    useEffect(() => {
        questionStartTime.current = Date.now();
        setQuestionElapsed(0); // Reset visual timer immediately
        setSelectedOption(null);
    }, [currentIndex]);

    const currentQuestion = questions[currentIndex];

    // Handlers
    const handleSelectOption = (optionId: string) => {
        if (isSubmitting) return;
        setSelectedOption(optionId);
    };

    const handleAttempt = async () => {
        if (!selectedOption || requestInFlight.current) return;
        requestInFlight.current = true;
        setIsSubmitting(true);

        const timeSpent = Date.now() - questionStartTime.current;

        try {
            const res = await fetch(`/api/sprint/${session._id}/attempt`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question_id: currentQuestion.id,
                    question_order: currentIndex + 1,
                    selected_option: selectedOption,
                    time_ms: timeSpent
                })
            });

            if (res.status === 410) { await handleTimeout(); return; }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to submit answer');

            // Move next
            if (currentIndex < questions.length - 1) {
                setCurrentIndex((prev: number) => prev + 1);
            } else {
                setCurrentIndex(questions.length);
                await handleComplete();
            }

        } catch (error) {
            console.error(error);
            showError('Failed to submit answer. Please try again.');
        } finally {
            requestInFlight.current = false;
            setIsSubmitting(false);
        }
    };

    const handleSkip = async () => {
        if (requestInFlight.current) return;
        requestInFlight.current = true;
        setIsSubmitting(true);

        const timeSpent = Date.now() - questionStartTime.current;

        try {
            const res = await fetch(`/api/sprint/${session._id}/skip`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question_id: currentQuestion.id,
                    question_order: currentIndex + 1,
                    time_ms: timeSpent
                })
            });

            if (res.status === 410) { await handleTimeout(); return; }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to skip');

            if (currentIndex < questions.length - 1) {
                setCurrentIndex((prev: number) => prev + 1);
            } else {
                setCurrentIndex(questions.length);
                await handleComplete();
            }

        } catch (error) {
            console.error(error);
            showError('Failed to skip question.');
        } finally {
            requestInFlight.current = false;
            setIsSubmitting(false);
        }
    };

    const finish = useCallback(async (action: 'complete' | 'timeout' | 'abandon') => {
        setFinishError(false);
        try {
            const res = await fetch(`/api/sprint/${session._id}/${action}`, { method: 'PUT' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Could not finish session');
            router.replace(`/sprint/${session._id}/summary`);
        } catch (error) {
            setFinishError(true);
            showError(error instanceof Error ? error.message : 'Could not finish session. Please retry.');
        }
    }, [router, session._id, showError]);
    const handleComplete = () => finish('complete');
    const handleAbandon = () => finish('abandon');
    const handleTimeout = () => finish('timeout');

    useEffect(() => {
        const interval = setInterval(() => {
            const nextTimer = calculateTimeState();
            setTimer(nextTimer);
            setQuestionElapsed(Math.floor((Date.now() - questionStartTime.current) / 1000));
            if (timed && nextTimer.remaining <= 0 && !session.expired) {
                clearInterval(interval);
                void finish('timeout');
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [calculateTimeState, finish, timed, session.expired]);

    if (!currentQuestion || (timed && timer.remaining <= 0)) return (
        <main className="min-h-screen bg-[#0f0f0f] text-white grid place-content-center gap-4 text-center p-6">
            <h1 className="text-2xl font-bold">{timed && timer.remaining <= 0 ? 'Time is up' : 'Session complete'}</h1>
            <p>{finishError ? 'Your progress is saved. Retry opening your results.' : 'Preparing your results…'}</p>
            <button className="rounded-xl bg-amber-500 text-black p-3" onClick={timed && timer.remaining <= 0 ? handleTimeout : handleComplete}>Open results</button>
        </main>
    );

    // Transform question for Layout
    const formattedQuestion = {
        id: currentQuestion.id,
        text: currentQuestion.text,
        image: currentQuestion.image,
        options: currentQuestion.options || [],
        correct_option: '',
        subject: currentQuestion.subject,
        difficulty: currentQuestion.difficulty,
        pattern: currentQuestion.pattern,
        question_number: currentIndex + 1
    };

    return (
        <SprintSessionLayout
            question={formattedQuestion}
            session={session}
            busy={isSubmitting}
            timer={timer}
            questionElapsed={questionElapsed}
            selectedOption={selectedOption}
            onSelectOption={handleSelectOption}
            onSubmit={handleAttempt}
            onSkip={handleSkip}
            onEndSprint={handleAbandon}
            currentQuestionIndex={currentIndex}
            totalQuestions={questions.length}
            zoomedImage={zoomedImage}
            setZoomedImage={setZoomedImage}
            setZoomLevel={setZoomLevel}
            zoomLevel={zoomLevel}
        />
    );
}
