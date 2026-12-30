import type { ResponseBody } from '@mandor/schema';

/** What a GraphQL send asked: its query, and its variables when it carried some. */
export type SentGraphql = { query: string; variables: string | null };

/**
 * The query and variables of a GraphQL send, read off the body that left. Null when the window
 * does not hold that body as the JSON a GraphQL request sends: it is then shown as it went.
 */
export function sentGraphqlOf(body: ResponseBody | null): SentGraphql | null {
    if (body?.kind !== 'inline' || body.encoding !== 'utf8') {
        return null;
    }

    const sent = parsedOf(body.text);

    if (sent === null || typeof sent !== 'object' || !('query' in sent)) {
        return null;
    }

    if (typeof sent.query !== 'string') {
        return null;
    }

    return { query: sent.query, variables: variablesOf(sent) };
}

function parsedOf(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function variablesOf(sent: object): string | null {
    if (!('variables' in sent) || sent.variables === null || sent.variables === undefined) {
        return null;
    }

    return JSON.stringify(sent.variables, null, 4);
}
