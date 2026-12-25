'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Cookie } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
    analyticsEnabled,
    getAnalyticsConsent,
    setAnalyticsConsent,
    subscribeToAnalyticsConsent,
    type AnalyticsConsent,
} from '@/lib/product-analytics';

export function useAnalyticsConsent() {
    return useSyncExternalStore(subscribeToAnalyticsConsent, getAnalyticsConsent, () => undefined);
}

export function CookieConsent() {
    const consent = useAnalyticsConsent();
    const reduceMotion = useReducedMotion();
    const [dismissed, setDismissed] = useState(false);

    function chooseConsent(choice: AnalyticsConsent) {
        setAnalyticsConsent(choice);
        setDismissed(true);
    }

    return (
        <AnimatePresence>
            {analyticsEnabled && consent === null && !dismissed && (
                <motion.div
                    initial={reduceMotion ? false : { y: 32, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={reduceMotion ? undefined : { y: 32, opacity: 0 }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    role="region"
                    aria-label="Cookie consent"
                    className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2.5rem)] max-w-2xl"
                >
                    <div className="bg-[#1a1a1a]/95 backdrop-blur-md border border-neutral-800 rounded-2xl px-5 py-4 shadow-[0_8px_40px_rgba(0,0,0,0.6)] flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <Cookie className="shrink-0 w-5 h-5 text-amber-500" aria-hidden="true" />
                        <p className="flex-1 text-sm text-neutral-400 leading-relaxed">
                            Allow optional analytics to help us improve PrepLeague. Essential cookies keep the site working.{' '}
                            <Link
                                href="/privacy#cookies"
                                className="text-neutral-300 underline underline-offset-2 hover:text-amber-500 transition-colors"
                            >
                                Read our policy
                            </Link>
                            .
                        </p>
                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                            <button
                                type="button"
                                onClick={() => chooseConsent('declined')}
                                className="flex-1 sm:flex-none px-4 py-2 text-sm font-semibold text-neutral-300 transition-colors rounded-xl hover:bg-neutral-800"
                            >
                                Decline
                            </button>
                            <button
                                type="button"
                                onClick={() => chooseConsent('accepted')}
                                id="cookie-accept-btn"
                                className="flex-1 sm:flex-none px-5 py-2 text-sm font-bold bg-amber-500 text-black rounded-xl hover:bg-amber-400 transition-colors active:scale-[0.98]"
                            >
                                Accept
                            </button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

export function AnalyticsPreferences() {
    const consent = useAnalyticsConsent();
    if (!analyticsEnabled) return null;

    return (
        <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
                type="button"
                aria-pressed={consent === 'accepted'}
                onClick={() => setAnalyticsConsent('accepted')}
                className="rounded-xl border border-neutral-700 px-4 py-2 text-sm text-white hover:border-amber-500 aria-pressed:border-amber-500"
            >
                Allow analytics
            </button>
            <button
                type="button"
                aria-pressed={consent === 'declined'}
                onClick={() => setAnalyticsConsent('declined')}
                className="rounded-xl border border-neutral-700 px-4 py-2 text-sm text-white hover:border-amber-500 aria-pressed:border-amber-500"
            >
                Decline analytics
            </button>
            <p role="status" className="text-sm text-neutral-400">
                {consent === 'accepted' ? 'Analytics allowed' : 'Analytics off'}
            </p>
        </div>
    );
}
