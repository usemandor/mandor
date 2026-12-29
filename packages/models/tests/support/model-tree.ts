import type { ModelNode } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { success } from '@mandor/ipc';
import { vi } from 'vitest';

import { modelsStore } from '../../src/models-store.js';

export function modelNode(name: string, folder = ''): ModelNode {
    const path = folder === '' ? `${name}.model.yaml` : `${folder}/${name}.model.yaml`;

    return { kind: 'model', path, name, title: name };
}

export function folderNode(path: string, title: string, children: ModelNode[] = []): ModelNode {
    return { kind: 'folder', path, title, children };
}

export function resourceOf(name: string): string {
    return `mandor://local-apis/events/model/${name}`;
}

/** An open workspace with nothing left of another test, whose disk lists these models. */
export function openWorkspace(tree: ModelNode[] = []): void {
    vi.restoreAllMocks();
    modelsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    vi.spyOn(bridge.model, 'list').mockResolvedValue(success(tree));
    modelsStore.getState().setTree(tree);
}

export function responseNode(name: string, status = '401', folder = ''): ModelNode {
    const path = folder === '' ? `${name}.response.yaml` : `${folder}/${name}.response.yaml`;

    return { kind: 'response', path, name, title: name, status };
}

export function responseResourceOf(name: string): string {
    return `mandor://local-apis/events/response/${name}`;
}
