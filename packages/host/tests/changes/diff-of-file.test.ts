import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { commitAll, listChanges } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { diffOfFile } from '../../src/changes/diff-of-file.js';
import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';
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
    setLimitsInForce(null);
    await teardownOriginHandlers(fixture);
});

/** Saves these files of the first workspace as one change, and answers its id. */
async function saved(files: Record<string, string>): Promise<string> {
    const [workspaceId = ''] = await readdir(join(fixture.localRoot, 'workspaces'));

    for (const [path, text] of Object.entries(files)) {
        const file = join(fixture.localRoot, 'workspaces', workspaceId, path);

        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, text, 'utf8');
    }

    await commitAll(fixture.localRoot, 'update files');

    const page = await listChanges(fixture.localRoot, { show: 'all', query: '', limit: 1 });

    return page.changes[0]?.id ?? '';
}

async function renamed(): Promise<string> {
    const [workspaceId = ''] = await readdir(join(fixture.localRoot, 'workspaces'));
    const file = join(fixture.localRoot, 'workspaces', workspaceId, 'workspace.yaml');

    await writeFile(file, 'name: Tienda\n', 'utf8');
    await commitAll(fixture.localRoot, 'rename');

    const page = await listChanges(fixture.localRoot, { show: 'all', query: '', limit: 1 });

    return page.changes[0]?.id ?? '';
}

describe('one thing of a change compared line by line (diff-of-file)', () => {
    it('compares it by parts or as written, and answers nothing for no such file', async () => {
        const change = await renamed();
        const asked = { id: 'local', change, file: 0 };
        const parts = await diffOfFile(fixture.localRoot, { ...asked, view: 'parts' });
        const text = await diffOfFile(fixture.localRoot, { ...asked, view: 'text' });

        expect(parts?.parts?.map((part) => part.name)).toContain('name');
        expect(text?.parts?.map((part) => part.name)).toEqual(['']);
        await expect(
            diffOfFile(fixture.localRoot, { ...asked, file: 99, view: 'text' }),
        ).resolves.toBeNull();
    });

    it('says an order by the names of what it orders, read from the history', async () => {
        const orders = 'collections/orders/collection.yaml';

        await saved({
            [orders]: 'name: Pedidos\norder:\n  - create\n  - show\n',
            'collections/orders/create.yaml': 'name: Crear pedido\nurl: /a\n',
            'collections/orders/show.yaml': 'name: Ver pedido\nurl: /b\n',
        });
        const change = await saved({
            [orders]: 'name: Pedidos\norder:\n  - show\n  - create\n',
        });
        const diff = await diffOfFile(fixture.localRoot, {
            id: 'local',
            change,
            file: 0,
            view: 'parts',
        });
        const order = diff?.parts?.find((part) => part.name === 'order');

        expect(new Set(order?.rows.map((row) => row.line.text))).toEqual(
            new Set(['Crear pedido', 'Ver pedido']),
        );
    });

    it('compares nothing of a file over the limit, and says the limit', async () => {
        setLimitsInForce({ ...limitsInForce(), compareMb: 1 });
        const long = `name: Tienda\ndescription: ${'a'.repeat(1_100_000)}\n`;
        const change = await saved({ 'workspace.yaml': long });
        const asked = { id: 'local', change, file: 0 };

        for (const view of ['parts', 'text'] as const) {
            await expect(diffOfFile(fixture.localRoot, { ...asked, view })).resolves.toEqual({
                parts: null,
                overMb: 1,
            });
        }
    });
});
