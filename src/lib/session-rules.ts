export type SessionClock = { status: string; started_at: Date | string; config: { time_limit_ms: number } };
export function sessionExpired(session: SessionClock, now = Date.now()) {
    return session.config.time_limit_ms > 0 && now >= new Date(session.started_at).getTime() + session.config.time_limit_ms;
}
export function summarizeAttempts(total: number, attempts: { selected_option: string; is_correct: boolean; time_ms: number; pattern: string }[]) {
    const answered = attempts.filter(a => a.selected_option !== 'SKIPPED');
    const correct = answered.filter(a => a.is_correct).length;
    const time = attempts.reduce((sum, a) => sum + a.time_ms, 0);
    const topics = [...new Set(attempts.map(a => a.pattern))].map(topic => {
        const rows = attempts.filter(a => a.pattern === topic);
        const right = rows.filter(a => a.is_correct).length;
        const skipped = rows.filter(a => a.selected_option === 'SKIPPED').length;
        return { topic, total: rows.length, correct: right, incorrect: rows.length - skipped - right, skipped,
            accuracy: Math.round(right / rows.length * 100), avg_time_ms: Math.round(rows.reduce((sum, a) => sum + a.time_ms, 0) / rows.length) };
    });
    return { stats: { total_questions: total, attempted: answered.length, correct, incorrect: answered.length - correct,
        skipped: attempts.length - answered.length, not_attempted: Math.max(0, total - attempts.length),
        accuracy: attempts.length ? Math.round(correct / attempts.length * 100) : 0,
        avg_time_ms: attempts.length ? Math.round(time / attempts.length) : 0, total_time_ms: time }, topic_performance: topics };
}
