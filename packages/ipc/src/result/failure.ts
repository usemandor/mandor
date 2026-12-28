import type { ErrorCode } from './error-code.js';
import type { Err } from './result.js';

/**
 * Builds the refusal. `message` never reaches the screen; the UI translates the code. `answer`
 * is what a server said, which no code can translate.
 */
export function failure(code: ErrorCode, message: string, answer?: string): Err {
    return {
        ok: false,
        error: { code, message, ...(answer === undefined ? {} : { answer }) },
    };
}
