import { itemTrail, nodeAt } from '@mandor/collections';
import type { CollectionNode, HistorySummary } from '@mandor/schema';

type FilterChoice = { label: string; value: string };

/**
 * The requests that sent something, each once, in the order the list meets them. A send of a
 * request saved nowhere names none, so there is nothing to pick it by.
 */
export function requestPathsOf(summaries: readonly HistorySummary[]): string[] {
    return [...new Set(summaries.flatMap((summary) => summary.itemPath ?? []))];
}

/**
 * The same requests as a person knows them: by their name on the tree, with that of its folder
 * where two are named alike. One the tree no longer holds goes by what it last sent: the list
 * comes newest first. The path stays the value, and is never read by anyone.
 */
export function filterChoicesOf(
    summaries: readonly HistorySummary[],
    nodes: readonly CollectionNode[],
): FilterChoice[] {
    const paths = requestPathsOf(summaries);
    const names = paths.map((path) => namesOf(nodes, path) ?? [lastSendOf(summaries, path)]);

    return paths.map((value, index) => ({ value, label: shortestOfItsOwn(names, index) }));
}

/** The names a request of the tree can go by, from its own to the whole way down to it. */
function namesOf(nodes: readonly CollectionNode[], path: string): string[] | null {
    const node = nodeAt(nodes, path);

    if (node === null) {
        return null;
    }

    const trail = itemTrail(nodes, path);
    const inFolder = [...trail.slice(-1), node.name].join(' / ');

    return [node.name, inFolder, [...trail, node.name].join(' / ')];
}

function lastSendOf(summaries: readonly HistorySummary[], path: string): string {
    const last = summaries.find((summary) => summary.itemPath === path);

    return last === undefined ? '' : `${last.method} ${last.url}`;
}

/** The shortest name of one request that no other goes by at that length. */
function shortestOfItsOwn(names: readonly string[][], index: number): string {
    const own = names[index] ?? [];
    const others = names.filter((_, each) => each !== index);
    const alone = own.find((name, length) =>
        others.every((other) => (other[length] ?? other.at(-1)) !== name),
    );

    return alone ?? own.at(-1) ?? '';
}
