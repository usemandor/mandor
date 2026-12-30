import {
    type BesideKind,
    besideKindOf,
    type InteropFormat,
    type InteropScope,
    type OutlineNode,
    type WorkspaceData,
    workspaceOutline,
} from '@mandor/interop-core';

import { UsageError } from '../cli/usage-error.js';

/** What of the workspace a delivery names one by one, in the order it wants it; empty names none. */
export type NamedParts = Readonly<Record<BesideKind, readonly string[]>>;

const KINDS = ['connection', 'doc', 'environment'] as const satisfies readonly BesideKind[];

/** What a format needs of a thing it has a place for, when the thing may not have it. */
const NEEDS: Readonly<Record<BesideKind, string>> = {
    connection: '',
    doc: '',
    environment:
        ' A server is an environment with a value for what goes before the path of a request.',
};

function quoted(names: readonly string[]): string {
    return `"${names.join('", "')}"`;
}

/**
 * What goes along with the place of the workspace that is exported. A collection takes its
 * environments, which say where it is served, and of the rest only what is named: its docs and
 * connections are the workspace's, and nobody asked for them.
 */
export function besideNamed(format: InteropFormat, named: NamedParts): BesideKind[] {
    return (format.beside ?? []).filter((kind) => kind === 'environment' || named[kind].length > 0);
}

function noPlace(format: InteropFormat, kind: BesideKind, rest: string): UsageError {
    return new UsageError(`${format.id} has no place for the ${kind} ${rest}`);
}

/**
 * Refuses a kind the format has no place for, whatever the workspace holds. What a format takes
 * beside a collection is also all it takes of a workspace when the app only opens it on collections.
 */
export function refuseNoPlaceBeside(
    format: InteropFormat,
    scope: InteropScope,
    named: NamedParts,
): void {
    const beside = scope === 'collection' || !format.scopes.includes('workspace');
    const kind = KINDS.find(
        (each) => named[each].length > 0 && format.beside?.includes(each) !== true,
    );

    if (beside && kind !== undefined) {
        throw noPlace(format, kind, `${quoted(named[kind])} in the export of a ${scope}.`);
    }
}

/** The nodes a person names: a folder of docs is named by what it holds. */
function namedNodes(nodes: readonly OutlineNode[]): OutlineNode[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'docFolder') {
            return namedNodes(node.children);
        }

        return [node];
    });
}

/** Refuses what was named and the format would leave out without a word: the dialog of the app bars it. */
export function refuseNoPlace(format: InteropFormat, data: WorkspaceData, named: NamedParts): void {
    if (KINDS.every((kind) => named[kind].length === 0)) {
        return;
    }

    const outline = workspaceOutline(data, format.unwritten, format.unkept);
    const barred = namedNodes(outline).filter(({ reason }) => reason !== undefined);

    for (const kind of KINDS.filter((each) => named[each].length > 0)) {
        const labels = barred
            .filter((node) => besideKindOf(node.kind) === kind)
            .map(({ label }) => label);

        if (labels.length > 0) {
            throw noPlace(format, kind, `${quoted(labels)}.${NEEDS[kind]}`);
        }
    }
}

type Naming<Thing> = {
    kind: BesideKind;
    /** What the thing answers to, first the name the app shows. */
    namesOf: (thing: Thing) => readonly [string, ...string[]];
};

/** Only the things asked for, in the order they are asked; a name nobody has is an error that lists them. */
function picked<Thing>(
    things: readonly Thing[],
    asked: readonly string[],
    { kind, namesOf }: Naming<Thing>,
): readonly Thing[] {
    if (asked.length === 0) {
        return things;
    }

    const found = asked.map((name) => things.filter((thing) => namesOf(thing).includes(name)));
    const unknown = asked.filter((_name, index) => found[index]?.length === 0);

    if (unknown.length > 0) {
        const names = things.map((thing) => namesOf(thing)[0]).join(', ');

        throw new UsageError(
            `No ${kind} is named ${quoted(unknown)}. The workspace has: ${names === '' ? 'none' : names}.`,
        );
    }

    return [...new Set(found.flat())];
}

/** The workspace with only what is named of each kind, and whole in the kinds nobody names. */
export function withNamed(data: WorkspaceData, named: NamedParts): WorkspaceData {
    return {
        ...data,
        connections: picked(data.connections, named.connection, {
            kind: 'connection',
            namesOf: ({ name, id }) => [name, id],
        }),
        docs: picked(data.docs, named.doc, {
            kind: 'doc',
            namesOf: ({ title, name }) => [title, name, name.replace(/\.md$/iu, '')],
        }),
        environments: picked(data.environments, named.environment, {
            kind: 'environment',
            namesOf: ({ name, id }) => [name, id],
        }),
    };
}
