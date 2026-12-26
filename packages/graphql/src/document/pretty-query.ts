/**
 * The query laid out the way GraphiQL's prettify lays it out: by Prettier, which keeps every
 * comment beside what it comments. The formatter is loaded on the first ask, not with the window.
 * A query that does not parse is left as its author wrote it: `null`.
 */
export async function prettyQuery(query: string): Promise<string | null> {
    if (query.trim() === '') {
        return null;
    }

    try {
        const [{ format }, graphqlPlugin] = await Promise.all([
            import('prettier/standalone'),
            import('prettier/plugins/graphql'),
        ]);
        const pretty = await format(query, { parser: 'graphql', plugins: [graphqlPlugin] });

        return pretty.trimEnd();
    } catch {
        return null;
    }
}
