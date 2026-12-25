/**
 * What of a provider's answers reaches the library, for the three flows alike. The app knows the
 * endpoints the person wrote and nothing of the issuer behind them, and reads no identity: the
 * issuer of an answer has nothing to be compared with, so it does not get there to be judged.
 */
import { z } from 'zod';

/** Seconds, written as a number or as text; anything else is a lifetime nobody said. */
const lifetimeSchema = z
    .union([z.number(), z.string().transform((text) => Number.parseFloat(text))])
    .pipe(z.number().nonnegative())
    .optional()
    .catch(undefined);

/** What keeps a token. How a provider writes the rest of its answer is its own business. */
const grantedSchema = z.object({
    access_token: z.string().min(1),
    refresh_token: z.string().min(1).optional().catch(undefined),
    expires_in: lifetimeSchema,
});

/**
 * A token endpoint answer as the standard writes it: the token, its life and its renewal, always
 * sent as a bearer. Refusals, and an answer with no token to keep, pass as they came.
 */
export async function tokenAnswerOf(response: Response): Promise<Response> {
    if (response.status !== 200) {
        return response;
    }

    const granted = grantedSchema.safeParse(await bodyOf(response));

    if (!granted.success) {
        return response;
    }

    return Response.json({ ...granted.data, token_type: 'bearer' });
}

/** The redirect of a code flow without the issuer it names; `state` and `code` stay. */
export function redirectAnswerOf(parameters: URLSearchParams): URLSearchParams {
    const answer = new URLSearchParams(parameters);

    answer.delete('iss');

    return answer;
}

/** The body as JSON, leaving it unread for whoever judges an answer that is not one. */
export async function bodyOf(response: Response): Promise<unknown> {
    try {
        return await response.clone().json();
    } catch {
        return null;
    }
}
