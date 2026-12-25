import { getPatternCode, getTopicName } from './topicMapping';

export type Subject = 'QUANT' | 'REASONING';
export type DashboardSection = 'ALL' | Subject;
export type AttemptKind = 'first' | 'retry' | 'assisted';
export type Metrics = { total: number; correct: number; timed: number; time_ms: number };
export type AttemptMetrics = Record<AttemptKind, Metrics>;
export type TopicMetrics = {
    pattern: string;
    subject: Subject;
    display_name: string;
    available: number;
    attempts: AttemptMetrics;
};
export type TopicMetricRow = Metrics & { _id: { pattern: string | null; subject: Subject; kind: AttemptKind } };
export type CatalogTopic = { _id: { pattern: string | null; subject: Subject }; count: number };
export type HeatmapDay = { date: string; questions_solved: number; quant_solved: number; reasoning_solved: number };
export type TrendDay = Metrics & { _id: { day: string; subject: Subject } };

const dayMs = 86_400_000;
export const subjects = ['QUANT', 'REASONING'] as const;
export const subjectLabels = { QUANT: 'Quantitative Aptitude', REASONING: 'Reasoning' };
export const attemptKinds = ['first', 'retry', 'assisted'] as const;
export const attemptLabels = { first: 'First attempts', retry: 'Retries', assisted: 'Assisted' };

export function normalizeSection(value: string | null): DashboardSection {
    return value === 'QUANT' || value === 'REASONING' ? value : 'ALL';
}

export function utcDay(timestamp: number) {
    return new Date(timestamp).toISOString().slice(0, 10);
}

export function emptyMetrics(): Metrics {
    return { total: 0, correct: 0, timed: 0, time_ms: 0 };
}

export function combineMetrics(rows: Metrics[]): Metrics {
    return rows.reduce((result, row) => ({
        total: result.total + row.total, correct: result.correct + row.correct,
        timed: result.timed + row.timed, time_ms: result.time_ms + row.time_ms,
    }), emptyMetrics());
}

export function accuracy(row: Metrics) {
    return row.total > 0 ? Math.round(row.correct / row.total * 100) : null;
}

export function pace(row: Metrics) {
    return row.timed > 0 ? row.time_ms / row.timed : null;
}

export function dashboardTopicName(pattern: string | null | undefined, topic?: string) {
    const code = getPatternCode(pattern ?? '');
    return code ? getTopicName(code) : topic?.trim() || 'Uncategorized questions';
}

export function topicMetrics(topics: CatalogTopic[], history: TopicMetricRow[]): TopicMetrics[] {
    const byTopic = new Map<string, TopicMetrics>();
    function get(subject: Subject, rawPattern: string | null) {
        const pattern = getPatternCode(rawPattern ?? '');
        const key = `${subject}:${pattern}`;
        const current = byTopic.get(key) ?? {
            pattern, subject, display_name: dashboardTopicName(pattern), available: 0,
            attempts: { first: emptyMetrics(), retry: emptyMetrics(), assisted: emptyMetrics() },
        };
        byTopic.set(key, current);
        return current;
    }
    for (const row of topics) get(row._id.subject, row._id.pattern).available += row.count;
    for (const row of history) {
        const current = get(row._id.subject, row._id.pattern);
        current.attempts[row._id.kind] = combineMetrics([current.attempts[row._id.kind], row]);
    }
    return [...byTopic.values()].sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export function weakTopics(topics: TopicMetrics[], subject: DashboardSection = 'ALL') {
    return topics.filter(topic => (subject === 'ALL' || topic.subject === subject) && topic.pattern && topic.available > 0
        && topic.attempts.first.total >= 3 && (accuracy(topic.attempts.first) ?? 100) < 60)
        .sort((a, b) => (accuracy(a.attempts.first) ?? 0) - (accuracy(b.attempts.first) ?? 0)
            || b.attempts.first.total - a.attempts.first.total);
}

export function activeCount(day: HeatmapDay, section: DashboardSection) {
    return section === 'QUANT' ? day.quant_solved : section === 'REASONING' ? day.reasoning_solved : day.questions_solved;
}

export function activityStreak(days: HeatmapDay[], today: string, section: DashboardSection) {
    const daysWithPractice = new Set(days.filter(day => activeCount(day, section) > 0).map(day => day.date));
    let date = Date.parse(today);
    if (!daysWithPractice.has(today)) date -= dayMs;
    let streak = 0;
    while (daysWithPractice.has(utcDay(date))) {
        streak++;
        date -= dayMs;
    }
    return streak;
}

export function bestActivityStreak(days: HeatmapDay[], section: DashboardSection) {
    const dates = [...new Set(days.filter(day => activeCount(day, section) > 0).map(day => day.date))].sort();
    let previous = Number.NEGATIVE_INFINITY;
    let streak = 0;
    let best = 0;
    for (const date of dates) {
        const current = Date.parse(date);
        streak = current - previous === dayMs ? streak + 1 : 1;
        best = Math.max(best, streak);
        previous = current;
    }
    return best;
}

export function weeklyTrends(trend: TrendDay[], days: HeatmapDay[], today: string, subject: DashboardSection) {
    const current = Date.parse(today);
    return [3, 2, 1, 0].map(week => {
        const end = utcDay(current - week * 7 * dayMs);
        const start = utcDay(current - (week * 7 + 6) * dayMs);
        const stats = combineMetrics(trend.filter(row => row._id.day >= start && row._id.day <= end
            && (subject === 'ALL' || row._id.subject === subject)));
        return {
            start, end, accuracy: accuracy(stats), avgTimeMs: pace(stats), attempts: stats.total,
            activeDays: days.filter(day => day.date >= start && day.date <= end && activeCount(day, subject) > 0).length,
        };
    });
}

export type DashboardData = {
    user: { name: string; maxStreak: number };
    today: string;
    goals: Record<Subject, number>;
    heatmap: HeatmapDay[];
    topics: TopicMetrics[];
    trend: TrendDay[];
    sprintDiscipline?: number;
    problem: { id: string; subject: Subject; topic: string; difficulty: string } | null;
    recent: { id: string; questionId?: string; questionText?: string; subject: Subject; topic: string; correct: boolean; kind: AttemptKind; timeMs: number; date: string }[];
};
