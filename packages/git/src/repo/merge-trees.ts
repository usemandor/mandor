import { run } from '../git/run.js';

/** The files a commit holds: each path, relative to the root, with the id of its content. */
export type TreeBlobs = ReadonlyMap<string, string>;

/** The three sides of an open merge: what both came from, what this copy did and what arrived. */
export type MergeTrees = { base: TreeBlobs; ours: TreeBlobs; theirs: TreeBlobs };

/** `<mode> <type> <id>\t<path>`, one entry for each null-terminated record. */
async function treeOf(root: string, commit: string): Promise<TreeBlobs> {
    const listing = await run(['ls-tree', '-r', '-z', '--full-tree', commit], root);
    const entries = listing.split('\0').filter((entry) => entry !== '');

    return new Map(
        entries.map((entry) => {
            const tab = entry.indexOf('\t');
            const id = entry.slice(entry.lastIndexOf(' ', tab) + 1, tab);

            return [entry.slice(tab + 1), id] as const;
        }),
    );
}

/**
 * Reads what the three sides of the open merge hold, so the caller says what a path is on each
 * one: git only gives the texts, and which file moved where is not its guess to make.
 */
export async function mergeTrees(root: string): Promise<MergeTrees> {
    const fork = await run(['merge-base', 'HEAD', 'MERGE_HEAD'], root);

    return {
        base: await treeOf(root, fork),
        ours: await treeOf(root, 'HEAD'),
        theirs: await treeOf(root, 'MERGE_HEAD'),
    };
}
