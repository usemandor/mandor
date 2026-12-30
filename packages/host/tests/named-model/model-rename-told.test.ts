import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { turnOver } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CHANNELS, modelsOnScreen } from './model-workspace.js';

const { announceImport } = vi.hoisted(() => ({ announceImport: vi.fn() }));

vi.mock('../../src/origin/origin-runtime.js', () => ({ announceImport }));

const screen = modelsOnScreen();
const workspaceId = 'api-de-pagos';

beforeEach(async () => {
    const at = join(screen.root, 'workspaces/api-de-pagos/collections/shop');

    await screen.call(CHANNELS.modelCreate, { name: 'Order', schema: '{"type": "object"}' });
    await turnOver(screen.root);
    await mkdir(at, { recursive: true });
    await writeFile(join(at, 'create.yaml'), `name: Create\nbodySchema: '{"$ref": "Order"}'\n`);
    announceImport.mockClear();
});

describe('a model renamed from the window', () => {
    it('tells it the request rewritten, the model that arrives and the one that leaves', async () => {
        await screen.call(CHANNELS.modelRename, { name: 'Order', to: 'Purchase' });

        expect(announceImport).toHaveBeenCalledWith(
            screen.root,
            expect.arrayContaining([
                { area: 'collections', workspaceId, path: 'shop/create' },
                { area: 'model', workspaceId, name: 'Purchase' },
                { area: 'model', workspaceId, name: 'Order' },
            ]),
        );
    });

    it('tells nothing when the name is refused', async () => {
        await screen.call(CHANNELS.modelRename, { name: 'Order', to: '../x' });

        expect(announceImport).not.toHaveBeenCalled();
    });
});
