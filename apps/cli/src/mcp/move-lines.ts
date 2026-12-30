import type { RepoChange } from '@mandor/git';
import { childPath, docPlace } from '@mandor/schema';
import { repoRelative } from '@mandor/store-fs';

import { levelOf, lineFolderOf } from './line-folder-of.js';
import { findLine, lineIdOf, type LinePlaceFound } from './line-id.js';
import type { McpContext } from './mcp-context.js';
import type { TreeLine } from './tree-lines.js';
import { type Committed, writtenInRepo } from './written-in-repo.js';

export type LineMoveAsk = { ids: string[]; parent: string; position?: number | undefined };

/** A leaf or a folder that moves: where it is and what it is. */
type Moving = { from: string; node: TreeLine };

/** Answered for each one: its new id, the name a person reads, what it is. */
type MovedLine = { id: string; name: string; kind: TreeLine['kind'] };

const APART = 'Several ids move together only when they share one parent.';

function movingOf({ node, id, found, lines }: LinePlaceFound, first: LinePlaceFound): Moving {
    if (node === null) {
        throw new Error(`"${id}" is the top of the ${lines.leaf}s, which stays where it is.`);
    }

    if (found.workspace.id !== first.found.workspace.id || lines !== first.lines) {
        throw new Error(APART);
    }

    return { from: node.path, node };
}

async function movingAll(context: McpContext, ids: readonly string[]) {
    const places = await Promise.all(ids.map((id) => findLine(context, id)));
    const [first] = places;

    if (first === undefined) {
        throw new Error('There is no id to move.');
    }

    const moving = places.map((place) => movingOf(place, first));
    const holders = new Set(moving.map(({ from }) => docPlace(from).parent));

    if (new Set(moving.map(({ from }) => from)).size !== moving.length) {
        throw new Error('An id is written twice: each one moves once.');
    }

    if (holders.size > 1) {
        throw new Error(APART);
    }

    return { first, moving, source: docPlace(moving[0]?.from ?? '').parent };
}

const MOVE_KINDS = {
    doc: 'move-doc',
    model: 'move-model',
    response: 'move-response',
    folder: 'move-folder',
} as const;

/** How the history tells it: a change of order alone is one of the folder that holds it. */
function changeOf(stays: boolean, into: string, moved: readonly MovedLine[]): RepoChange {
    if (stays) {
        return { kind: 'reorder-folder', name: into };
    }

    const kind = MOVE_KINDS[moved[0]?.kind ?? 'folder'];

    return { kind, name: moved.map(({ name }) => name).join(', '), to: into };
}

/** The name of the folder a move lands in: the top goes by its workspace. */
function holderName({ found, tree }: LinePlaceFound, folder: string): string {
    const holder = levelOf(tree, docPlace(folder).parent).find(({ path }) => path === folder);

    return holder?.title ?? found.workspace.name;
}

/**
 * Docs or models and their folders, of one parent, taken in the order written to where the first
 * was asked, with one commit. A file keeps its name, so nothing that calls it breaks.
 */
export async function movedLines(
    context: McpContext,
    ask: LineMoveAsk,
): Promise<Committed & { into: string; moved: MovedLine[] }> {
    const { first, moving, source } = await movingAll(context, ask.ids);
    const { lines } = first;
    const { repo, workspace } = first.found;
    const target = await lineFolderOf(context, lines, first.found, ask.parent);
    const into = holderName(first, target);
    const planned = moving.map(({ from, node }) => ({
        from,
        to: childPath(target, docPlace(from).key),
        name: node.title,
        kind: node.kind,
    }));
    const moved = planned.map(({ to, name, kind }) => ({
        id: lineIdOf(lines, workspace.id, to),
        name,
        kind,
    }));
    const paths = [
        ...lines.places(repo.root, workspace.id, ...planned.flatMap(({ from, to }) => [from, to])),
        ...[source, target].map((folder) =>
            repoRelative(repo.root, lines.levelFile(repo.root, workspace.id, folder)),
        ),
    ];

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: [...new Set(paths)],
        change: () => changeOf(source === target, into, moved),
        work: async () => {
            const tree = await lines.read(repo.root, workspace.id);
            const leaving = new Set(planned.map(({ from }) => from));
            const rest = levelOf(tree, target).filter(({ path }) => !leaving.has(path));
            const beside = ask.position === undefined ? undefined : rest[ask.position];
            const before = beside === undefined ? null : docPlace(beside.path).key;

            for (const { from } of planned) {
                await lines.move(repo.root, workspace.id, { from, parent: target, before });
            }

            return { into, moved };
        },
    });
}
