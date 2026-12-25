import { success } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { vi } from 'vitest';

/** What main reads from now on, whole or a part of it: the tree as it stands on disk. */
export function treeOnDisk(nodes: CollectionNode[]): void {
    vi.spyOn(bridge.collections, 'tree').mockResolvedValue(success(nodes));
    vi.spyOn(bridge.collections, 'part').mockImplementation(({ collections }) =>
        Promise.resolve(
            success({
                standing: nodes.map(({ path }) => path),
                nodes: nodes.filter(({ path }) => collections.includes(path)),
            }),
        ),
    );
}
