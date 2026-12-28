import { type CollectionNode, isSentOverHttp } from '@mandor/schema';

/**
 * A request of a run: where it lives in its collection, its name, the names above it, and the
 * method it wears in the tree; null when the tree shows it none.
 */
export type RunTarget = { id: string; name: string; trail: string[]; method: string | null };

/** The tags a run keeps by: a request with one of `include` (any, when empty) and none of `exclude`. */
export type TagFilter = { include: readonly string[]; exclude: readonly string[] };

/** What a run is pointed at: whether the tree holds it, and the requests under it, in order. */
type RunTargets = { found: boolean; targets: RunTarget[] };

/** A node of the tree as a run sees it: whatever its kind, whether it is a request, its tags. */
type Walked = RunTarget & { request: boolean; tags: readonly string[] };

const ANY_TAGS: TagFilter = { include: [], exclude: [] };

/** Every node of the tree in the order it is shown, each with the names above it. */
function walked(nodes: readonly CollectionNode[], above: readonly string[]): Walked[] {
    return nodes.flatMap((node) => {
        const trail = [...above, node.name];
        const base = { id: node.path, name: node.name, trail };

        if (node.kind === 'item') {
            return [
                {
                    ...base,
                    method: node.mark ?? null,
                    request: isSentOverHttp(node.itemKind),
                    tags: node.tags,
                },
            ];
        }

        return [
            { ...base, method: null, request: false, tags: [] },
            ...walked(node.children, trail),
        ];
    });
}

/** The target that is the whole workspace: every collection is under it. */
const WHOLE = '';

/** Whether a path is the target or below it; a sibling whose name starts the same is not. */
export function underTarget(path: string, target: string): boolean {
    return target === WHOLE || path === target || path.startsWith(`${target}/`);
}

/** Whether a request with `tags` is one the filter keeps. */
export function keptBy(filter: TagFilter, tags: readonly string[]): boolean {
    const asked = filter.include.length === 0 || filter.include.some((tag) => tags.includes(tag));

    return asked && !filter.exclude.some((tag) => tags.includes(tag));
}

/**
 * The requests a run sends when pointed at a workspace (`''`), a collection, a folder or one
 * request: those under it
 * that the tags keep, in the order the tree shows them. An item of another kind is not sent.
 */
export function runTargets(
    nodes: readonly CollectionNode[],
    target: string,
    tags: TagFilter = ANY_TAGS,
): RunTargets {
    const all = walked(nodes, []);

    return {
        found: target === WHOLE || all.some(({ id }) => id === target),
        targets: all
            .filter((node) => node.request && underTarget(node.id, target))
            .filter((node) => keptBy(tags, node.tags))
            .map(({ id, name, trail, method }) => ({ id, name, trail, method })),
    };
}
