import { success } from '@mandor/ipc';
import { bridge, followWrite, settlePendingWrites } from '@mandor/shell';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { envStore } from '../src/env-store.js';
import { chainKey } from '../src/lib/chain-key.js';
import { loadFolderChain } from '../src/lib/folder-chains.js';
import { scheduleFolderSettingsWrite } from '../src/lib/pending-folder-settings-write.js';
import { scheduleFolderVariablesWrite } from '../src/lib/pending-folder-variables-write.js';

const KEY = chainKey('events', 'pedidos');
const BEARER = { type: 'bearer', token: 'uno' } as const;
const VARIABLE = { name: 'host', value: 'a', enabled: true, secret: false };

const TYPED = [
    {
        what: 'a setting',
        type: (refused: () => void) => {
            scheduleFolderSettingsWrite('events', 'pedidos', { auth: BEARER }, refused);
        },
        patch: { auth: BEARER },
    },
    {
        what: 'the variables',
        type: (refused: () => void) => {
            scheduleFolderVariablesWrite('events', 'pedidos', [VARIABLE], refused);
        },
        patch: { variables: [VARIABLE] },
    },
];

/** A folder main has not answered about: what is at `pedidos` waits for that answer. */
function onItsWay() {
    return followWrite({
        workspaceId: 'events',
        holdsUp: (path) => path === 'pedidos',
        pathAfter: (_path, taken) => (taken ? 'envios/pedidos' : null),
    });
}

function writes() {
    return vi.spyOn(bridge.collections, 'writeSettings').mockResolvedValue(success({}));
}

beforeEach(() => {
    vi.restoreAllMocks();
    envStore.getState().reset();
    vi.spyOn(bridge.collections, 'chain').mockResolvedValue(success([]));
});

describe('the folder of a chain or of a write that main has not answered about', () => {
    it('is asked for its chain where it ended up, once answered', async () => {
        const chain = vi.spyOn(bridge.collections, 'chain').mockResolvedValue(success([]));
        const answered = onItsWay();
        const asked = loadFolderChain('events', 'pedidos');

        expect(chain).not.toHaveBeenCalled();
        answered(true);
        await asked;

        expect(chain).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            parentPath: 'envios/pedidos',
        });
    });

    it.each(TYPED)('gets $what typed once it is there', async ({ type, patch }) => {
        const write = writes();
        const answered = onItsWay();

        type(vi.fn());

        const settled = settlePendingWrites();

        expect(write).not.toHaveBeenCalled();
        answered(true);
        await settled;

        expect(write).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            path: 'envios/pedidos',
            patch,
        });
    });

    it.each(TYPED)(
        'keeps $what typed, and says nothing more, when it never gets there',
        async ({ type, patch }) => {
            const write = writes();
            const refused = vi.fn();
            const answered = onItsWay();

            type(refused);

            const settled = settlePendingWrites();

            answered(false);
            await settled;

            expect(write).not.toHaveBeenCalled();
            expect(refused).not.toHaveBeenCalled();
            expect(envStore.getState().typedChains[KEY]).toEqual(patch);
        },
    );
});
