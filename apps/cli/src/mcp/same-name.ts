import { stat } from 'node:fs/promises';

import {
    childPath,
    type CollectionItem,
    effectiveItemMark,
    parseCollectionItem,
} from '@mandor/schema';
import {
    collectionDir,
    collectionEntries,
    folderDir,
    itemFile,
    listConnections,
    orderFile,
    readDocTree,
    readFolderSettings,
    readHashed,
} from '@mandor/store-fs';

import { levelOf } from './line-folder-of.js';
import { lineIdOf } from './line-id.js';
import { nodeIdOf, type NodePlace } from './node-place.js';
import { DOC_LINES } from './tree-lines.js';

/** Where siblings are looked for: a folder of a workspace, `''` being its top. */
type Level = { root: string; workspaceId: string; parent: string };

type Read = { stamp: string; says: string | undefined };

/**
 * What each file said, kept while it is not written again: a batch that makes hundreds of
 * requests in one folder reads each of its files once, not once per request.
 */
const said = new Map<string, Read>();

/** The items of a folder by what they say, good while nothing is made, renamed or saved in it. */
const indexed = new Map<string, { stamp: string | undefined; items: Map<string, string[]> }>();

/** What the system notes of a file or a folder: another one means it was written. */
async function stampOf(path: string): Promise<string | undefined> {
    const found = await stat(path, { bigint: true }).catch(() => undefined);

    return found && `${String(found.mtimeNs)} ${String(found.size)} ${String(found.ino)}`;
}

/** What `read` makes of a file, or nothing for one that is not there or cannot be read. */
async function saidBy(file: string, read: () => Promise<string>): Promise<string | undefined> {
    const stamp = await stampOf(file);

    if (stamp === undefined) {
        return undefined;
    }

    const kept = said.get(file);

    if (kept?.stamp === stamp) {
        return kept.says;
    }

    const says = await read().catch(() => undefined);

    said.set(file, { stamp, says });

    return says;
}

/** What tells two requests apart: the name and the method; the rest go by their name. */
function identityOf(item: CollectionItem): string {
    return JSON.stringify([item.name, effectiveItemMark(item)]);
}

function dirOf({ root, workspaceId, parent }: Level): string {
    return parent === '' ? collectionDir(root, workspaceId) : folderDir(root, workspaceId, parent);
}

/** The paths of the items of a folder, by what each file says. */
async function itemsIn(level: Level): Promise<Map<string, string[]>> {
    const { root, workspaceId, parent } = level;
    const { items } = await collectionEntries(dirOf(level));
    const paths = items.map((name) => childPath(parent, name));
    const read = await Promise.all(
        paths.map(async (path) => {
            const file = itemFile(root, workspaceId, path);
            const says = await saidBy(file, async () =>
                identityOf((await readHashed(file, parseCollectionItem)).value),
            );

            return { path, says: says ?? '' };
        }),
    );
    const bySaying = Map.groupBy(read, ({ says }) => says);

    return new Map([...bySaying].map(([says, each]) => [says, each.map(({ path }) => path)]));
}

/** What an answer says of the twins found: nothing when the name is its own. */
export function sameNameAs(ids: readonly string[]): { sameNameAs?: readonly string[] } {
    return ids.length === 0 ? {} : { sameNameAs: ids };
}

/** The note to take of a new item once it is written, which answers what it repeats. */
export type Twins = { made: (path: string) => Promise<{ sameNameAs?: readonly string[] }> };

/**
 * The items of a folder called as this one, and of its method when it is a request. The folder is
 * listed again only when its stamp says something else wrote in it: hundreds of requests made in
 * one folder would otherwise look at every file of it each time.
 */
export async function twinsOf({ found, path }: NodePlace, item: CollectionItem): Promise<Twins> {
    const { repo, workspace } = found;
    const level = { root: repo.root, workspaceId: workspace.id, parent: path };
    const dir = dirOf(level);
    const stamp = await stampOf(dir);
    const kept = indexed.get(dir);
    const items = kept !== undefined && kept.stamp === stamp ? kept.items : await itemsIn(level);
    const identity = identityOf(item);
    const twins = [...(items.get(identity) ?? [])];

    return {
        made: async (made) => {
            items.set(identity, [...twins, made]);
            indexed.set(dir, { stamp: await stampOf(dir), items });

            return sameNameAs(twins.map((twin) => nodeIdOf(workspace.id, twin)));
        },
    };
}

/** The collections of the top, or the folders of a folder, called `name`. */
export async function foldersCalled(level: Level, name: string): Promise<string[]> {
    const { root, workspaceId, parent } = level;
    const { folders } = await collectionEntries(dirOf(level));
    const paths = folders.map((folder) => childPath(parent, folder));
    const names = await Promise.all(
        paths.map((path) =>
            saidBy(
                orderFile(root, workspaceId, path),
                async () => (await readFolderSettings(root, workspaceId, path)).name,
            ),
        ),
    );

    return paths.filter((_, at) => names[at] === name);
}

/** The ids of those called `name` among `held`. */
export function idsCalled(held: readonly { id: string; name: string }[], name: string): string[] {
    return held.filter((each) => each.name === name).map(({ id }) => id);
}

/** The ids of the docs of a folder titled `title`. */
export async function docsTitled(
    root: string,
    workspaceId: string,
    { folder, title }: { folder: string; title: string },
): Promise<string[]> {
    const beside = levelOf(await readDocTree(root, workspaceId), folder)
        .filter((line) => line.kind === 'doc')
        .map((line) => ({ id: lineIdOf(DOC_LINES, workspaceId, line.path), name: line.title }));

    return idsCalled(beside, title);
}

/** The ids of the connections of a workspace called `name`. */
export async function connectionsNamed(
    root: string,
    workspaceId: string,
    name: string,
): Promise<string[]> {
    const { connections } = await listConnections(root, workspaceId);

    return idsCalled(connections, name);
}
