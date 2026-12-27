import { GitError } from '@mandor/git';
import type { OriginSyncStateName } from '@mandor/schema';

import type { Logger } from '../log/create-logger.js';

/** A name and password written inside an address: a log is read and shared, and keeps neither. */
const CREDENTIALS = /\/\/[^\s/@]+@/g;

/** Why a step failed, in the words of whoever refused it. */
function causeOf(error: unknown): string {
    const text = error instanceof GitError ? `${error.code}: ${error.detail}` : String(error);

    return text.replace(CREDENTIALS, '//');
}

/**
 * A step of the synchronization that says in the log why it failed: the interface only shows that
 * it did. The same cause is written once, not at every retry; a step that works starts over.
 */
export function tracedStep(
    step: () => Promise<OriginSyncStateName>,
    logger: Logger,
): () => Promise<OriginSyncStateName> {
    let told: string | null = null;

    return async () => {
        try {
            const state = await step();

            told = null;

            return state;
        } catch (error) {
            const cause = causeOf(error);

            if (cause !== told) {
                logger.log('warn', `the synchronization failed: ${cause}`);
                told = cause;
            }

            throw error;
        }
    };
}
