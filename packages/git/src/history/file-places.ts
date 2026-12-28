import { blobNames, type NamedFile } from './blob-names.js';
import { blobsAt } from './blobs-at.js';
import type { ChangeUnit } from './change-units.js';
import type { HistoryEntry } from './history-entry.js';

/** The names of the workspace and the collection a file sits in; empty for one outside them. */
export type FilePlace = { workspace: string; collection: string };

type Holders = { workspace: string; collection: string; rev: string };

/** The file of the collection at `area/collection`; empty for what is in none. */
function collectionFile(base: string, area: string | undefined, collection: string): string {
    if (area !== 'collections' || collection === 'collections.yaml') {
        return '';
    }

    const id = collection.replace(/\.yaml$/u, '');

    return `${base}/collections/${id}/collection.yaml`;
}

/** The files that name the workspace and the collection of one path of the repo. */
function holdersOf(unit: ChangeUnit, entry: HistoryEntry): Holders {
    const [top, workspace = '', area, collection = ''] = unit.file.path.split('/');
    const base = `${String(top)}/${workspace}`;
    const inside = top === 'workspaces';

    return {
        workspace: inside ? `${base}/workspace.yaml` : '',
        collection: inside ? collectionFile(base, area, collection) : '',
        // What left is named as it was before the change.
        rev: unit.mark === 'deleted' && entry.parent !== null ? entry.parent : entry.id,
    };
}

/** What says where each of `units` sits, in the words a person knows those places by. */
export async function placesOf(
    root: string,
    entry: HistoryEntry,
    units: readonly ChangeUnit[],
): Promise<(unit: ChangeUnit) => FilePlace> {
    const holders = units.map((unit) => holdersOf(unit, entry));
    const found: NamedFile[] = [];
    const blobs = new Map<string, string>();

    for (const rev of new Set(holders.map((holder) => holder.rev))) {
        const paths = holders
            .filter((holder) => holder.rev === rev)
            .flatMap((holder) => [holder.workspace, holder.collection])
            .filter((path) => path !== '');

        for (const [path, blob] of await blobsAt(root, rev, paths)) {
            blobs.set(`${rev}:${path}`, blob);
            found.push({ path, blob });
        }
    }

    const names = await blobNames(root, found);
    const nameAt = (rev: string, path: string): string =>
        names.get(blobs.get(`${rev}:${path}`) ?? '') ?? '';

    return (unit) => {
        const { rev, workspace, collection } = holdersOf(unit, entry);

        return { workspace: nameAt(rev, workspace), collection: nameAt(rev, collection) };
    };
}
