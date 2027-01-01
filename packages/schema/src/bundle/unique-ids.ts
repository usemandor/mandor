import type { z } from 'zod';

/**
 * The lists of a workspace file whose entries are told apart by one field, each with the value of
 * that field an entry holds. A list the file leaves out is not there to look at.
 */
type UniqueIdsDocument = {
    environments?: readonly { id: string }[] | undefined;
    connections?: readonly { id: string }[] | undefined;
    graphqlSchemas?: readonly { id: string }[] | undefined;
    grpcDefinitions?: readonly { id: string }[] | undefined;
    docs?: readonly { name: string }[] | undefined;
    models?: readonly { name: string }[] | undefined;
    responses?: readonly { name: string }[] | undefined;
};

type UniqueList = {
    list: keyof UniqueIdsDocument;
    /** The field the entries of the list are told apart by: the one that names their file. */
    field: 'id' | 'name';
    values: (document: UniqueIdsDocument) => readonly string[];
};

/**
 * What names a file on disk: the id of an environment, a connection, a GraphQL schema or a gRPC definition, and the
 * name of a doc, a model or a shared response. Two entries with one value are one file, and the second would fall on the first.
 */
const UNIQUE_LISTS: readonly UniqueList[] = [
    {
        list: 'environments',
        field: 'id',
        values: ({ environments = [] }) => environments.map(({ id }) => id),
    },
    {
        list: 'connections',
        field: 'id',
        values: ({ connections = [] }) => connections.map(({ id }) => id),
    },
    {
        list: 'graphqlSchemas',
        field: 'id',
        values: ({ graphqlSchemas = [] }) => graphqlSchemas.map(({ id }) => id),
    },
    {
        list: 'grpcDefinitions',
        field: 'id',
        values: ({ grpcDefinitions = [] }) => grpcDefinitions.map(({ id }) => id),
    },
    { list: 'docs', field: 'name', values: ({ docs = [] }) => docs.map(({ name }) => name) },
    { list: 'models', field: 'name', values: ({ models = [] }) => models.map(({ name }) => name) },
    {
        list: 'responses',
        field: 'name',
        values: ({ responses = [] }) => responses.map(({ name }) => name),
    },
];

/** One issue for each entry after the first that a value names, at the field of that entry. */
function repeatedIn(
    { list, field, values }: UniqueList,
    document: UniqueIdsDocument,
    context: z.RefinementCtx,
): void {
    const seen = new Set<string>();

    values(document).forEach((value, index) => {
        // The id is a file name: `Notes.md` and `notes.md` are one file on Windows and macOS.
        const folded = value.toLowerCase();

        if (seen.has(folded)) {
            context.addIssue({
                code: 'custom',
                path: [list, index, field],
                message: `"${value}" is used by two ${list}`,
            });
        }

        seen.add(folded);
    });
}

/**
 * Refuses a workspace file in which two entries of a list share the value that names their file,
 * without telling upper from lower case. Accepting it would lose data: the second entry is
 * written over the file of the first. Each entry past the first of a value is an issue, so three
 * of one value are two.
 */
export function refuseRepeatedIds(document: UniqueIdsDocument, context: z.RefinementCtx): void {
    for (const unique of UNIQUE_LISTS) {
        repeatedIn(unique, document, context);
    }
}
