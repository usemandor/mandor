import { success } from '@mandor/ipc';
import { bridge, followWrite } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { folderKey, loadFolderDescription } from '../src/lib/folder-description.js';
import {
    flushFolderDescriptionWrite,
    scheduleFolderDescriptionWrite,
} from '../src/lib/pending-folder-description-write.js';

/** A folder main has not answered about: what is at `pedidos` waits for that answer. */
function onItsWay() {
    return followWrite({
        workspaceId: 'events',
        holdsUp: (path) => path === 'pedidos',
        pathAfter: (_path, taken) => (taken ? 'envios/pedidos' : null),
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    docsStore.getState().reset();
});

describe('the words of a folder that main has not answered about', () => {
    it('are read where it ended up, once answered', async () => {
        const chain = vi.spyOn(bridge.collections, 'chain').mockResolvedValue(success([]));
        const answered = onItsWay();
        const asked = loadFolderDescription('events', 'pedidos');

        expect(chain).not.toHaveBeenCalled();
        answered(true);
        await asked;

        expect(chain).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            parentPath: 'envios/pedidos',
        });
    });

    it('are written once it is there', async () => {
        const write = vi.spyOn(bridge.collections, 'writeSettings').mockResolvedValue(success({}));
        const answered = onItsWay();

        scheduleFolderDescriptionWrite('events', 'pedidos', 'Altas');

        const flushed = flushFolderDescriptionWrite('events', 'pedidos');

        expect(write).not.toHaveBeenCalled();
        answered(true);

        await expect(flushed).resolves.toBe(true);
        expect(write).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            path: 'envios/pedidos',
            patch: { description: 'Altas' },
        });
    });

    it('stay typed, with nothing more said, when it never gets there', async () => {
        const write = vi.spyOn(bridge.collections, 'writeSettings').mockResolvedValue(success({}));
        const answered = onItsWay();

        scheduleFolderDescriptionWrite('events', 'pedidos', 'Altas');

        const flushed = flushFolderDescriptionWrite('events', 'pedidos');

        answered(false);

        // The file is not to be read over what was typed.
        await expect(flushed).resolves.toBe(false);
        expect(write).not.toHaveBeenCalled();
        expect(docsStore.getState().error).toBeNull();
        expect(docsStore.getState().folderDescriptions[folderKey('events', 'pedidos')]).toBe(
            'Altas',
        );
    });
});
