import { collectionPlace } from '@mandor/schema';

import { readOrder, writeOrder } from '../collection/collection-order.js';

/**
 * Lists what an import wrote in the order of whoever holds it, once per holder: what was
 * arranged stays, and what is new goes behind in the order it comes in. Answers the routes whose
 * holder could not be written, with why.
 */
export async function arrangeAdded(
    root: string,
    workspaceId: string,
    routes: readonly string[],
): Promise<Map<string, string>> {
    const failed = new Map<string, string>();
    const holders = Map.groupBy(routes, (route) => collectionPlace(route).parent);

    for (const [parent, held] of holders) {
        await arrange(root, workspaceId, parent, held).catch((error: unknown) => {
            for (const route of held) {
                failed.set(route, String(error));
            }
        });
    }

    return failed;
}

async function arrange(
    root: string,
    workspaceId: string,
    parent: string,
    routes: readonly string[],
): Promise<void> {
    const order = await readOrder(root, workspaceId, parent);
    const listed = new Set(order);
    const names = new Set(routes.map((route) => collectionPlace(route).name));
    const fresh = [...names].filter((name) => !listed.has(name));

    if (fresh.length > 0) {
        await writeOrder(root, workspaceId, parent, [...order, ...fresh]);
    }
}
