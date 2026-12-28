import { graphqlDiagnostics, MAX_SCHEMA_BYTES, schemaFromText } from '@mandor/graphql';
import { readSavedGraphqlSchema } from '@mandor/store-fs';

/** Where the saved schemas of the workspace a write went to are read. */
export type WrittenPlace = { root: string; workspaceId: string };

/** One thing the saved schema of a request refuses in its query, and where. */
export type QueryError = { line: number; column: number; error: string };

/** How many are told: past them the rest say the same about a query that has to be rewritten. */
const TOLD = 20;

/** The schema as the editor's check takes it: `graphql` itself is no dependency of this package. */
type Checked = Parameters<typeof graphqlDiagnostics>[0];

/** The schema a request names, as saved; nothing when it names none that reads. */
async function savedSchema(place: WrittenPlace, id: unknown): Promise<Checked | undefined> {
    if (typeof id !== 'string' || id === '') {
        return undefined;
    }

    const saved = await readSavedGraphqlSchema(
        place.root,
        place.workspaceId,
        id,
        MAX_SCHEMA_BYTES,
    ).catch(() => undefined);
    const read = saved === undefined ? undefined : schemaFromText(saved.sdl);

    return read?.ok === true ? read.schema : undefined;
}

/** The query of a request of GraphQL, when it holds one no variable has yet to fill. */
function writtenQuery(body: Record<string, unknown>): string | undefined {
    const block = body['graphql'] as { query?: unknown } | undefined;
    const query = block?.query;

    return typeof query === 'string' && !query.includes('{{') ? query : undefined;
}

function placedAt(query: string, offset: number): { line: number; column: number } {
    const before = query.slice(0, offset);

    return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}

/**
 * What the saved schema of a request refuses in its query, with the check the editor of the app
 * marks it with. Nothing without a saved schema: the server's own is not asked for a write.
 */
export async function writtenQueryErrors(
    body: Record<string, unknown>,
    place: WrittenPlace,
): Promise<QueryError[]> {
    const query = writtenQuery(body);

    if (query === undefined) {
        return [];
    }

    const schema = await savedSchema(place, body['schema']);

    if (schema === undefined) {
        return [];
    }

    return graphqlDiagnostics(schema)(query)
        .filter(({ severity }) => severity === 'error')
        .slice(0, TOLD)
        .map(({ from, message }) => ({ ...placedAt(query, from), error: message }));
}
