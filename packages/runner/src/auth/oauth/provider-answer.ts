/**
 * What of a provider's answers reaches the library, for the three flows alike. The app knows the
 * endpoints the person wrote and nothing of the issuer behind them, and reads no identity: the
 * issuer of an answer has nothing to be compared with, so it does not get there to be judged.
 */
import { z } from 'zod';

const answerSchema = z.record(z.string(), z.unknown());

/** A token endpoint answer without the identity it may carry. Refusals pass as they came. */
export async function tokenAnswerOf(response: Response): Promise<Response> {
    if (response.status !== 200) {
        return response;
    }

    const answer = answerSchema.safeParse(await jsonOf(response));

    if (!answer.success) {
        return response;
    }

    const { id_token: _identity, ...rest } = answer.data;

    return Response.json(rest);
}

/** The redirect of a code flow without the issuer it names; `state` and `code` stay. */
export function redirectAnswerOf(parameters: URLSearchParams): URLSearchParams {
    const answer = new URLSearchParams(parameters);

    answer.delete('iss');

    return answer;
}

/** The body as JSON, leaving it unread for whoever judges an answer that is not one. */
async function jsonOf(response: Response): Promise<unknown> {
    try {
        return await response.clone().json();
    } catch {
        return null;
    }
}
