import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';

type PracticeAction = 'answer' | 'hint' | 'solution';
const audience = 'prepleague-practice';

function secret() {
    const value = process.env.JWT_SECRET;
    if (!value || value.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
    return createHmac('sha256', value).update(audience).digest();
}

export function issuePracticeToken(action: PracticeAction, questionId: string, userId?: string) {
    return jwt.sign({ action, questionId }, secret(), {
        algorithm: 'HS256',
        audience,
        subject: userId || 'guest',
        expiresIn: '1d',
    });
}

export function verifyPracticeToken(token: unknown, action: PracticeAction, questionId: string, userId?: string) {
    if (typeof token !== 'string' || token.length > 2048) return false;
    try {
        const data = jwt.verify(token, secret(), { algorithms: ['HS256'], audience, subject: userId || 'guest' });
        return typeof data === 'object' && data.action === action && data.questionId === questionId;
    } catch {
        return false;
    }
}
