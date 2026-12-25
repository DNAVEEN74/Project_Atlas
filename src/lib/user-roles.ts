export const userRoles = ['USER', 'ADMIN', 'CONTENT_REVIEWER'] as const;

export type UserRole = typeof userRoles[number];
export type ContentRole = Exclude<UserRole, 'USER'>;

export function isContentRole(role: unknown): role is ContentRole {
    return role === 'ADMIN' || role === 'CONTENT_REVIEWER';
}
