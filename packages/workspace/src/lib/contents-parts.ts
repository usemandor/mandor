import type { ListedWorkspace } from '@mandor/ipc';

type Contents = NonNullable<ListedWorkspace['contents']>;

/** What a workspace can hold, each with its words, in the order the line says them. */
const KINDS = [
    { kind: 'connections', key: 'contentsConnections' },
    { kind: 'collections', key: 'contentsCollections' },
    { kind: 'models', key: 'contentsModels' },
    { kind: 'environments', key: 'contentsEnvironments' },
    { kind: 'docs', key: 'contentsDocs' },
] as const satisfies readonly { kind: keyof Contents; key: string }[];

export type ContentsPart = {
    key: (typeof KINDS)[number]['key'];
    count: number;
};

/** What there is something of: a kind with nothing in it is not named. */
export function contentsParts(contents: Contents): ContentsPart[] {
    return KINDS.map(({ kind, key }) => ({ key, count: contents[kind] })).filter(
        ({ count }) => count > 0,
    );
}
