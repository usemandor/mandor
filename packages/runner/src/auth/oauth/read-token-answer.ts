import { z } from 'zod';

import { AuthTokenError } from '../auth-token-error.js';
import { bodyOf, tokenAnswerOf } from './provider-answer.js';
import { refusalText } from './refusal-text.js';
import { serverWordsOf } from './server-words.js';

const refusalSchema = z.object({
    error: z.string().min(1),
    error_description: z.string().min(1).optional().catch(undefined),
});

function reasonOf({ error, error_description: description }: z.infer<typeof refusalSchema>) {
    return description === undefined ? error : `${error}, ${description}`;
}

/** What the server said instead of a token, or nothing when its answer says no such thing. */
async function refusalOf(response: Response): Promise<AuthTokenError | undefined> {
    const said = refusalSchema.safeParse(await bodyOf(response));

    if (!said.success && response.ok) {
        return undefined;
    }

    const status = `HTTP ${String(response.status)}`;
    const reason = said.success ? reasonOf(said.data) : await serverWordsOf(response);

    return new AuthTokenError(
        'auth-token-failed',
        reason === undefined ? status : refusalText(`${status}: ${reason}`),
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
