import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { walkCollections, type WalkMakers } from '../../src/collection/walk-collections.js';
import { readFileText } from '../../src/disk/read-file-text.js';
import { workspaceDataOf } from '../../src/export/workspace-data-of.js';
import { existingResourcesOf } from '../../src/import/import-existing.js';
import { createWorkspace, writeRepoTree } from '../../src/index.js';
import { WHOLE } from '../export/support/ask.js';
import { mountCollection, TWO_FOLDERS } from './support/mounted-collection.js';

vi.mock('../../src/disk/read-file-text.js', { spy: true });

const WORKSPACE = 'eventos-de-pagos';

/** Each thing as one line: its path, and between brackets what hangs from it. */
const LINES: WalkMakers<string> = {
    item: (path) => path,
    level: ({ hasFile, path }, held) => `${path}${hasFile ? '' : '?'}[${held.join(' ')}]`,
};

let root: string;

/** The files of the collections that were read, once for each time. */
function filesRead(): string[] {
    return vi
        .mocked(readFileText)
        .mock.calls.map(([path]) => path)
        .filter((path) => path.includes(join(WORKSPACE, 'collections')))
        .map((path) => basename(path))
        .sort();
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-walk-'));

    await writeRepoTree(root, 'Mi repo');
    await createWorkspace(root, { id: WORKSPACE, name: 'Eventos de pagos', kind: 'async' });
    await mountCollection(root, WORKSPACE, TWO_FOLDERS);
    vi.mocked(readFileText).mockClear();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('going over the collections of a workspace', () => {
    it('makes each level after what it holds, in the order their files state', async () => {
        await mountCollection(root, WORKSPACE, {
            'envios/devueltos/parcial.yaml': 'kind: message\nname: Parcial\n',
        });

        expect(await walkCollections(root, WORKSPACE, LINES)).toEqual({
            made: [
                'pedidos[pedidos/pedido-pagado pedidos/pedido-creado]',
                'envios[envios/envio-creado envios/devueltos?[envios/devueltos/parcial] envios/envio-entregado]',
            ],
            standing: ['pedidos', 'envios'],
            warnings: [],
        });
    });

    it('holds nothing of what a maker makes nothing of, whether an item or a level', async () => {
        const { made } = await walkCollections(root, WORKSPACE, {
            item: (path) => (path.endsWith('creado') ? path : null),
            level: ({ path }, held: string[]) => (path === 'envios' ? null : held.join(' ')),
        });

        expect(made).toEqual(['pedidos/pedido-creado']);
    });
});

describe('an item the disk does not give', () => {
    it('is left out when its file went between the listing and its read', async () => {
        vi.mocked(readFileText).mockImplementation(async (path) => {
            if (path.endsWith('pedido-creado.yaml')) {
                throw Object.assign(new Error('gone'), { code: 'ENOENT' });
            }

            return readFile(path, 'utf8');
        });

        const { made, warnings } = await walkCollections(root, WORKSPACE, LINES);

        vi.mocked(readFileText).mockReset();

        expect(made[0]).toBe('pedidos[pedidos/pedido-pagado]');
        expect(warnings).toEqual([]);
    });
});

describe('the files a walk opens', () => {
    const EVERY_FILE = [
        'collection.yaml',
        'collection.yaml',
        'collections.yaml',
        'envio-creado.yaml',
        'envio-entregado.yaml',
        'pedido-creado.yaml',
        'pedido-pagado.yaml',
    ];

    it('are read once each to export a workspace', async () => {
        await workspaceDataOf(root, WORKSPACE, WHOLE);

        expect(filesRead()).toEqual(EVERY_FILE);
    });

    it('are read once each to compare a workspace with a document that arrives', async () => {
        await existingResourcesOf(root, WORKSPACE);

        expect(filesRead()).toEqual(EVERY_FILE);
    });

    it('are none of the other collections to export one', async () => {
        await workspaceDataOf(root, WORKSPACE, { ...WHOLE, collection: 'envios' });

        expect(filesRead()).toEqual([
            'collection.yaml',
            'collections.yaml',
            'envio-creado.yaml',
            'envio-entregado.yaml',
        ]);
    });
});
