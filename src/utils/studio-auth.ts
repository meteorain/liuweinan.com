import { ActionError } from 'astro:actions';
import { STUDIO_SECRET } from 'astro:env/server';

function timingSafeEqualString(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let out = 0;
    for (let i = 0; i < a.length; i++) {
        out |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return out === 0;
}

const expectedAuthorization = (): string => `Basic ${STUDIO_SECRET}`;

export const isStudioAuthorized = (request: Request): boolean => {
    const header = request.headers.get('authorization');
    if (!header || !STUDIO_SECRET) return false;
    return timingSafeEqualString(header, expectedAuthorization());
};

export const requireStudioAuth = (request: Request): void => {
    if (!isStudioAuthorized(request)) {
        throw new ActionError({
            code: 'UNAUTHORIZED',
            message: 'Studio authentication is required.',
        });
    }
};

export const actionErrorFrom = (error: unknown): ActionError => {
    if (error instanceof ActionError) return error;

    const status = typeof error === 'object' && error !== null && 'status' in error
        ? (error as { status?: unknown }).status
        : undefined;
    const code = status === 404
        ? 'NOT_FOUND'
        : typeof status === 'number' && status >= 400 && status < 500
          ? 'BAD_REQUEST'
          : 'INTERNAL_SERVER_ERROR';

    return new ActionError({
        code,
        message: error instanceof Error ? error.message : 'Upstream request failed.',
    });
};
