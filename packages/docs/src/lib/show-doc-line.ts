import { docsStore } from '../docs-store.js';

/** Opens the folders that hide a line and takes it alone, so the tree can go to it. */
export function showDocLine(workspaceId: string, path: string): void {
    const store = docsStore.getState();
    const names = path.split('/');

    for (let depth = 1; depth < names.length; depth += 1) {
        store.fold(workspaceId, names.slice(0, depth).join('/'), false);
    }

    store.setSelected([path]);
}
