import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { deleteModelFolder, everyTurnOver, moveModelNode, readModelTree } from '@mandor/store-fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetTexts } from '../../src/repo/known-texts.js';
import { WORKSPACE } from './merge-fixtures.js';
import { merged, type Side } from './merge-moves-support.js';
import { machinesOf, removeMachines, type TwoMachines } from './two-machines.js';

vi.mock('../../src/origin/origin-runtime.js', () => ({
    announceImport: vi.fn(),
    requestSync: vi.fn(),
}));

const MODELS = 'workspaces/pagos/models';

function model(type: string): string {
    return `description: Pedido\nschema: |-\n  {\n    "type": "${type}"\n  }\n`;
}

const seeded = machinesOf({
    [WORKSPACE]: 'name: Pagos\n',
    [`${MODELS}/Order.model.yaml`]: model('object'),
    [`${MODELS}/sales/folder.yaml`]: 'name: Ventas\n',
    [`${MODELS}/sales/Line.model.yaml`]: model('object'),
});

let machines: TwoMachines;

afterEach(async () => {
    await everyTurnOver();
    forgetTexts(machines.mine.root);
    vi.unstubAllEnvs();
    await removeMachines(machines);
});

async function run(mine: Side, theirs: Side): Promise<number> {
    machines = await seeded();

    return merged(machines, mine, theirs);
}

function writes(path: string, text: string): Side {
    return (root) => writeFile(join(root, MODELS, path), text, 'utf8');
}

describe('two machines that arrange the same models', () => {
    it('take an edit to where the other one moved the model', async () => {
        const moved: Side = (root) =>
            moveModelNode(root, 'pagos', { from: 'Order.model.yaml', parent: 'sales' });
        const edited = model('array');

        await expect(run(moved, writes('Order.model.yaml', edited))).resolves.toBe(0);

        await expect(
            readFile(join(machines.mine.root, MODELS, 'sales/Order.model.yaml'), 'utf8'),
        ).resolves.toBe(edited);
    });

    it('keep the folder, and its name, of a model edited where the other one deleted it', async () => {
        const removed: Side = (root) => deleteModelFolder(root, 'pagos', 'sales');

        await run(removed, writes('sales/New.model.yaml', model('string')));

        const tree = await readModelTree(machines.mine.root, 'pagos');

        expect(tree.filter((node) => node.kind === 'folder')).toMatchObject([{ title: 'Ventas' }]);
    });
});
