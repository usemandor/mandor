import { leavesOf, ROOT_GROUP_ID, success } from '@mandor/ipc';
import { REQUEST_ITEM_KIND } from '@mandor/schema';
import { followWrite, shellStore } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makePlace } from '../../../../src/renderer/features/requests/lib/make-place.js';
import { openLooseRequest } from '../../../../src/renderer/features/requests/lib/open-loose-request.js';
import { saveLooseRequest } from '../../../../src/renderer/features/requests/lib/save-loose-request.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';

const PLACE = 'pedidos/nueva';

/** A request saved nowhere, edited once: the draft a save puts on disk. */
function looseEdited(): string {
    openLooseRequest(ROOT_GROUP_ID, REQUEST_ITEM_KIND, 'New request', (blank) => ({
        ...blank,
        method: 'POST',
    }));

    return leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs)[0]?.resource ?? '';
}

/** The folder chosen is one main has not answered about. */
function onItsWay() {
    return followWrite({
        workspaceId: 'local',
        holdsUp: (path) => path === PLACE,
        pathAfter: (path, taken) => (taken ? path : null),
    });
}

const GOING_IN = [
    {
        what: 'the request saved',
        go: (resource: string) => saveLooseRequest({ name: 'Listar', parent: PLACE, resource }),
    },
    { what: 'the folder made', go: () => makePlace('local', PLACE, 'Crear') },
];

function creates() {
    vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(success({}));

    return vi.spyOn(window.mandor.collections, 'create').mockResolvedValue(success(`${PLACE}/a`));
}

beforeEach(() => {
    vi.restoreAllMocks();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success([]));
});

describe('going into a folder that is still on its way', () => {
    it.each(GOING_IN)('has $what once the folder is there', async ({ go }) => {
        const resource = looseEdited();
        const create = creates();
        const answered = onItsWay();
        const going = go(resource);

        expect(create).not.toHaveBeenCalled();
        answered(true);

        await expect(going).resolves.toEqual(success(`${PLACE}/a`));
        expect(create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ parent: PLACE }));
    });

    it.each(GOING_IN)('drops $what, and keeps the draft, without the folder', async ({ go }) => {
        const resource = looseEdited();
        const create = creates();
        const answered = onItsWay();
        const going = go(resource);

        answered(false);

        await expect(going).resolves.toBeNull();
        expect(create).not.toHaveBeenCalled();
        expect(requestsStore.getState().pendings[resource]).toBeDefined();
    });
});
