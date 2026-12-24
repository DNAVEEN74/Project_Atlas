export type SessionClock = { status: string; started_at: Date | string; config: { time_limit_ms: number } };
export function sessionExpired(session: SessionClock, now = Date.now()) {
    return session.config.time_limit_ms > 0 && now >= new Date(session.started_at).getTime() + session.config.time_limit_ms;
}

export function sprintScore(correct: number, incorrect: number, total: number, penalty = 0) {
    return { marks: Math.round((correct * 2 - incorrect * penalty) * 100) / 100, max_marks: total * 2, penalty };
}

export type SprintResultRow = {
    status: 'CORRECT' | 'INCORRECT' | 'SKIPPED' | 'NOT_ATTEMPTED';
    time_ms: number;
    pattern: string;
};

export function summarizeSprint(rows: SprintResultRow[], elapsed: number) {
    const average = (items: SprintResultRow[]) => items.length
        ? Math.round(items.reduce((sum, item) => sum + item.time_ms, 0) / items.length)
        : 0;
    const counts = (items: SprintResultRow[]) => {
        const correct = items.filter(row => row.status === 'CORRECT');
        const incorrect = items.filter(row => row.status === 'INCORRECT');
        const attempted = correct.length + incorrect.length;
        return {
            attempted, correct: correct.length, incorrect: incorrect.length,
            skipped: items.filter(row => row.status === 'SKIPPED').length,
            not_attempted: items.length - attempted - items.filter(row => row.status === 'SKIPPED').length,
            accuracy: attempted ? Math.round(correct.length / attempted * 100) : 0,
            avg_time_ms: average(items.filter(row => row.time_ms > 0)),
            avg_correct_ms: average(correct), avg_incorrect_ms: average(incorrect),
        };
    };
    return {
        stats: { ...counts(rows), total_questions: rows.length, total_time_ms: elapsed },
        topic_performance: [...new Set(rows.map(row => row.pattern))].map(topic => {
            const items = rows.filter(row => row.pattern === topic);
            return { ...counts(items), topic, total: items.length };
        }),
    };
}

export function retryStatuses(mode: 'all' | 'wrong' | 'skipped') {
    if (mode === 'wrong') return ['INCORRECT'];
    if (mode === 'skipped') return ['SKIPPED', 'NOT_ATTEMPTED'];
    return ['CORRECT', 'INCORRECT', 'SKIPPED', 'NOT_ATTEMPTED'];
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
