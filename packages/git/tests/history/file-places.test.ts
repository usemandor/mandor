import { describe, expect, it } from 'vitest';

import { changeUnits } from '../../src/history/change-units.js';
import { placesOf } from '../../src/history/file-places.js';
import { readHistoryEntry } from '../../src/history/read-history-entry.js';
import { unitsInOrder } from '../../src/history/units-in-order.js';
import { COL, CREATE, origins, QA, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

async function places(root: string, id: string) {
    const entry = await readHistoryEntry(root, id);

    if (entry === null) {
        throw new Error('the change just saved is not there');
    }

    const units = unitsInOrder(changeUnits(entry.files));
    const placeOf = await placesOf(root, entry, units);

    return units.map(placeOf);
}

describe('where the things of a change sit', () => {
    it('names what left as it was before and what stayed as it is after', async () => {
        const { root } = await origin();
        const id = await saved(root, {
            [`${WS}/workspace.yaml`]: 'name: Bazar\n',
            [`${COL}/collection.yaml`]: 'name: Compras\n',
            [CREATE]: 'name: Crear pedido\n',
            [SHOW]: null,
        });

        expect(await places(root, id)).toEqual([
            { workspace: 'Bazar', collection: 'Compras' },
            { workspace: 'Tienda', collection: 'Pedidos' },
            { workspace: 'Bazar', collection: '' },
        ]);
    });

    it('names no collection for what sits in none, and nothing outside a workspace', async () => {
        const { root } = await origin();
        const id = await saved(root, { 'globals.yaml': 'variables: []\n', [QA]: 'name: QA\n' });
        const order = await saved(root, {
            [`${WS}/collections/collections.yaml`]: 'order: []\n',
        });

        expect(await places(root, id)).toEqual([
            { workspace: '', collection: '' },
            { workspace: 'Tienda', collection: '' },
        ]);
        expect(await places(root, order)).toEqual([{ workspace: 'Tienda', collection: '' }]);
    });
});
