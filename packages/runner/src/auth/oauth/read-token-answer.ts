import { z } from 'zod';

import { AuthTokenError } from '../auth-token-error.js';
import { bodyOf, tokenAnswerOf } from './provider-answer.js';
import { refusalText } from './refusal-text.js';

const refusalSchema = z.object({
    error: z.string().min(1),
    error_description: z.string().min(1).optional().catch(undefined),
});

/** What the server said instead of a token, or nothing when its answer says no such thing. */
async function refusalOf(response: Response): Promise<AuthTokenError | undefined> {
    const said = refusalSchema.safeParse(await bodyOf(response));
    const status = `HTTP ${String(response.status)}`;

    if (!said.success) {
        return response.ok
            ? undefined
            : new AuthTokenError('auth-token-failed', status, response.status);
    }

    const { error, error_description: description } = said.data;
    const reason = description === undefined ? error : `${error}, ${description}`;

    return new AuthTokenError(
        'auth-token-failed',
        refusalText(`${status}: ${reason}`),
        response.status,
    );
}

/**
 * Reads a token answer with the check of the library that asked for it. When it gives no token,
 * the refusal carries what the server said, and not what the library concluded from it.
 */
export async function readTokenAnswer<Token>(
    response: Response,
    check: (answer: Response) => Promise<Token>,
): Promise<Token> {
    const kept = response.clone();

    try {
        return await check(await tokenAnswerOf(response));
    } catch (error) {
        throw (await refusalOf(kept)) ?? error;
    }
}
