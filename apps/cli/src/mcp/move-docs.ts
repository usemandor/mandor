import type { RepoChange } from '@mandor/git';
import { childPath, type DocNode, docPlace } from '@mandor/schema';
import { docLevelFile, docPlaces, moveDocNode, readDocTree, repoRelative } from '@mandor/store-fs';

import { docFolderOf, levelOf } from './doc-folder-of.js';
import { type DocPlaceFound, docIdOf, findDoc } from './doc-node-id.js';
import type { McpContext } from './mcp-context.js';
import { type Committed, writtenInRepo } from './written-in-repo.js';

export type DocMoveAsk = { ids: string[]; parent: string; position?: number | undefined };

/** A doc or a folder of docs that moves: where it is and what it is. */
type Moving = { from: string; node: DocNode };

/** Answered for each one: its new id, the name a person reads, what it is. */
type MovedDoc = { id: string; name: string; kind: DocNode['kind'] };

function movingOf({ node, id, found }: DocPlaceFound, first: DocPlaceFound): Moving {
    if (node === null) {
        throw new Error(`"${id}" is the top of the docs, which stays where it is.`);
    }

    if (found.workspace.id !== first.found.workspace.id) {
        throw new Error('Several ids move together only when they share one parent.');
    }

    return { from: node.path, node };
}

async function movingAll(context: McpContext, ids: readonly string[]) {
    const places = await Promise.all(ids.map((id) => findDoc(context, id)));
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
        throw new Error('Several ids move together only when they share one parent.');
    }

    return { first, moving, source: docPlace(moving[0]?.from ?? '').parent };
}

const MOVE_KINDS = { doc: 'move-doc', folder: 'move-folder' } as const;

/** How the history tells it: a change of order alone is one of the folder that holds it. */
function changeOf(stays: boolean, into: string, moved: readonly MovedDoc[]): RepoChange {
    if (stays) {
        return { kind: 'reorder-folder', name: into };
    }

    const kind = MOVE_KINDS[moved[0]?.kind ?? 'doc'];

    return { kind, name: moved.map(({ name }) => name).join(', '), to: into };
}

/** The name of the folder a move lands in: the top goes by its workspace. */
function holderName({ found, tree }: DocPlaceFound, folder: string): string {
    const holder = levelOf(tree, docPlace(folder).parent).find(({ path }) => path === folder);

    return holder?.title ?? found.workspace.name;
}

/**
 * Docs and folders of docs of one parent, taken in the order written to where the first was
 * asked, with one commit. A doc keeps its file name, so no link to it breaks.
 */
export async function movedDocs(
    context: McpContext,
    ask: DocMoveAsk,
): Promise<Committed & { into: string; moved: MovedDoc[] }> {
    const { first, moving, source } = await movingAll(context, ask.ids);
    const { repo, workspace } = first.found;
    const target = await docFolderOf(context, first.found, ask.parent);
    const into = holderName(first, target);
    const lines = moving.map(({ from, node }) => ({
        from,
        to: childPath(target, docPlace(from).key),
        name: node.title,
        kind: node.kind,
    }));
    const moved = lines.map(({ to, name, kind }) => ({
        id: docIdOf(workspace.id, to),
        name,
        kind,
    }));
    const paths = [
        ...docPlaces(repo.root, workspace.id, ...lines.flatMap(({ from, to }) => [from, to])),
        ...[source, target].map((folder) =>
            repoRelative(repo.root, docLevelFile(repo.root, workspace.id, folder)),
        ),
    ];

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: [...new Set(paths)],
        change: () => changeOf(source === target, into, moved),
        work: async () => {
            const tree = await readDocTree(repo.root, workspace.id);
            const leaving = new Set(lines.map(({ from }) => from));
            const rest = levelOf(tree, target).filter(({ path }) => !leaving.has(path));
            const beside = ask.position === undefined ? undefined : rest[ask.position];
            const before = beside === undefined ? null : docPlace(beside.path).key;

            for (const { from } of lines) {
                await moveDocNode(repo.root, workspace.id, { from, parent: target, before });
            }

            return { into, moved };
        },
    });
}
