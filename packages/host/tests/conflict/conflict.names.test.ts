import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { commitAll } from '@mandor/git';
import { CHANNELS, type ConflictDetail, type Result } from '@mandor/ipc';
import { listConflicts, writeConflict } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerConflictHandlers } from '../../src/conflict/conflict.handlers.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { spyIpc } from '../../src/testing/handler-harness.js';
import {
    localOriginRepo,
    setupOriginHandlers,
    teardownOriginHandlers,
    type OriginHandlersFixture,
} from '../origin/origin-handlers-fixture.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const localRepo = localOriginRepo();

let fixture: OriginHandlersFixture;

beforeEach(async () => {
    fixture = await setupOriginHandlers(localRepo);
});

afterEach(async () => {
    setActiveOrigin(null);
    await teardownOriginHandlers(fixture);
});

function collection(name: string): string {
    return `id: a1\nname: ${name}\norder:\n  - create\n`;
}

describe('a clash of an order as a person reads it', () => {
    it('names what is ordered and leaves the identifier out', async () => {
        const [workspaceId = ''] = await readdir(join(fixture.localRoot, 'workspaces'));
        const folder = `workspaces/${workspaceId}/collections/orders`;
        const path = `${folder}/collection.yaml`;
        const file = join(fixture.localRoot, path);

        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, collection('Compras'), 'utf8');
        await writeFile(join(dirname(file), 'create.yaml'), 'name: Crear pedido\n', 'utf8');
        await commitAll(fixture.localRoot, 'update files');
        await writeConflict(fixture.localRoot, {
            path,
            source: 'merge',
            base: collection('Pedidos'),
            theirs: collection('Ventas'),
            at: '2026-10-07T10:00:00.000Z',
        });
        setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root: fixture.localRoot });

        const ipc = spyIpc();
        const dispose = registerConflictHandlers(ipc);
        const { conflicts } = await listConflicts(fixture.localRoot);
        const read = (await ipc.call(CHANNELS.conflictRead, {
            id: conflicts[0]?.id,
        })) as Result<ConflictDetail>;

        dispose();

        const detail = read.ok ? read.value : undefined;
        const order = detail?.parts.find((part) => part.name === 'order');

        expect(detail?.parts.map((part) => part.name)).not.toContain('id');
        expect(order?.rows).toEqual([{ line: { text: 'Crear pedido' } }]);
        expect(detail?.result.find((part) => part.name === 'order')?.lines).toEqual([
            { text: 'Crear pedido' },
        ]);
    });
});
