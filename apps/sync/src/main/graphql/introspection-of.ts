import { schemaOfAnswer, type GraphqlAnswer } from '@mandor/graphql';
import { schemaBytesInForce } from '@mandor/host';
import { graphqlSchemaCacheSchema, type GraphqlSchemaCache, sizeNameOf } from '@mandor/schema';
import type { SyncResponse } from '@mandor/transport-sync';

export type IntrospectionResult =
    | { ok: true; introspection: GraphqlSchemaCache['introspection'] }
    | { ok: false; message: string };

/** The introspection as the cache keeps it: loose, so what the server sent is written back whole. */
const INTROSPECTION = graphqlSchemaCacheSchema.shape.introspection;

function parse(bytes: Uint8Array): GraphqlAnswer | undefined {
    try {
        const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));

        return typeof parsed === 'object' && parsed !== null ? parsed : undefined;
    } catch {
        return undefined;
    }
}

/**
 * What the server answered to the introspection query, as the introspection itself or as the
 * reason there is none. A server answers errors with a 200, or with a 400 that carries the same
 * body, so the body is read before the status is blamed.
 */
export function introspectionOf(response: SyncResponse): IntrospectionResult {
    if (response.body.kind !== 'inline') {
        return {
            ok: false,
            message: `The schema is bigger than ${sizeNameOf(schemaBytesInForce())}`,
        };
    }

    const answer = parse(response.body.bytes);

    if (answer === undefined) {
        return { ok: false, message: `The answer is not JSON (HTTP ${String(response.status)})` };
    }

    const found = schemaOfAnswer(answer, `HTTP ${String(response.status)}`);

    if (!found.ok) {
        return found;
    }

    // A schema was built from it, so it holds the `__schema` object the cache asks for.
    return { ok: true, introspection: INTROSPECTION.parse(found.data) };
}
