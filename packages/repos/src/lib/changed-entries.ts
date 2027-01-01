import type { ChangeFile } from '@mandor/ipc';

/** The kind of thing a group of files is, when it has no name of its own. */
export type ChangedArea =
    | 'collections'
    | 'connections'
    | 'docs'
    | 'environments'
    | 'globals'
    | 'models'
    | 'schemas'
    | 'definitions'
    | 'workspace';

/** One line of what changed: the place of some files, or a file by its place in the change. */
export type ChangedEntry =
    | { kind: 'place'; key: string; workspace: string; collection: string; area: ChangedArea }
    | { kind: 'file'; key: string; file: ChangeFile; at: number };

const AREAS: Readonly<Record<ChangeFile['kind'], ChangedArea>> = {
    workspace: 'workspace',
    collection: 'collections',
    folder: 'collections',
    docFolder: 'docs',
    model: 'models',
    modelFolder: 'models',
    response: 'models',
    request: 'collections',
    connection: 'connections',
    environment: 'environments',
    doc: 'docs',
    globals: 'globals',
    schema: 'schemas',
    definition: 'definitions',
    order: 'collections',
    file: 'workspace',
};

/** The areas told apart by a name of their own; the rest are called by what they hold. */
const NAMED: ReadonlySet<ChangedArea> = new Set(['collections']);

type Group = { place: Extract<ChangedEntry, { kind: 'place' }>; files: ChangedEntry[] };

/** The files under the place each sits in, in the order the places first show up. */
export function changedEntries(files: readonly ChangeFile[]): ChangedEntry[] {
    const groups = new Map<string, Group>();

    files.forEach((file, at) => {
        const area = AREAS[file.kind];
        const collection = NAMED.has(area) ? file.collection : '';
        const key = `place:${JSON.stringify([file.workspace, area, collection])}`;
        const group = groups.get(key) ?? {
            place: { kind: 'place', key, workspace: file.workspace, collection, area },
            files: [],
        };

        group.files.push({ kind: 'file', key: `file:${String(at)}`, file, at });
        groups.set(key, group);
    });

    return [...groups.values()].flatMap(({ place, files: inside }) => [place, ...inside]);
}
