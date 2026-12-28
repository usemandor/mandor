import { describe, expect, it } from 'vitest';

import { readHistoryEntry } from '../../src/history/read-history-entry.js';
import { planOrders, type OrderAsk } from '../../src/undo/planned-orders.js';
import { emptyPlan, type UndoPlan } from '../../src/undo/undo-plan.js';
import { blobOf, COL, origins, saved, SHOW, WS } from '../support/origin.js';

const origin = origins();

const LIST = `${COL}/collection.yaml`;
const WITHOUT = 'name: Pedidos\norder:\n  - create\n';
const WITH = 'name: Pedidos\norder:\n  - create\n  - show\n';

async function changeOf(root: string, id: string): Promise<OrderAsk['entry']> {
    const entry = await readHistoryEntry(root, id);

    if (entry === null) {
        throw new Error('the change just saved is not there');
    }

    return entry;
}

/** Deletes the second request and its line, then asks for it back. */
async function deleted(root: string): Promise<OrderAsk> {
    const entry = await changeOf(root, await saved(root, { [SHOW]: null, [LIST]: WITHOUT }));

    const now = new Map([[LIST, await blobOf(root, LIST)]]);

    return { entry, now, brought: [SHOW], dropped: [], whole: true };
}

async function ordered(root: string, ask: OrderAsk, plan = emptyPlan()): Promise<UndoPlan> {
    await planOrders(root, plan, ask);

    return plan;
}

describe('the lists of order of what comes and goes', () => {
    it('writes the list exactly as it was when nobody touched it since', async () => {
        const { root } = await origin();

        await saved(root, { [LIST]: `# mine\n${WITH}` });

        const ask = await deleted(root);

        expect((await ordered(root, ask)).writes.get(LIST)).toBe(`# mine\n${WITH}`);
    });

    it('puts only the key back when part of the change is asked for', async () => {
        const { root } = await origin();
        const ask = await deleted(root);

        expect((await ordered(root, { ...ask, whole: false })).writes.get(LIST)).toBe(WITH);
    });

    it('leaves a list the plan already settles', async () => {
        const { root } = await origin();
        const ask = await deleted(root);
        const plan = emptyPlan();

        plan.checkout.add(LIST);

        expect((await ordered(root, ask, plan)).writes.size).toBe(0);
    });

    it.each(['just words\n', '- create\n', 'order: [\n'])(
        'writes nothing over a list today that is no list: %j',
        async (today) => {
            const { root } = await origin();
            const ask = await deleted(root);

            await saved(root, { [LIST]: today });

            expect((await ordered(root, { ...ask, whole: false })).writes.size).toBe(0);
        },
    );

    it('writes the old list whole when today has none', async () => {
        const { root } = await origin();
        const ask = await deleted(root);

        await saved(root, { [LIST]: null });

        expect((await ordered(root, ask)).writes.get(LIST)).toBe(WITH);
    });

    it('gives a list today without an order the key that comes back', async () => {
        const { root } = await origin();
        const ask = await deleted(root);

        await saved(root, { [LIST]: 'name: Pedidos\n' });

        const plan = await ordered(root, { ...ask, whole: false });

        expect(plan.writes.get(LIST)).toBe('name: Pedidos\norder:\n  - show\n');
    });

    it('writes no list where the change found none', async () => {
        const { root } = await origin();
        const path = `${WS}/docs/loose/note.md`;

        await saved(root, { [path]: 'Hola\n' });

        const entry = await changeOf(root, await saved(root, { [path]: null }));
        const ask = { entry, now: new Map(), brought: [path], dropped: [], whole: true };

        expect((await ordered(root, ask)).writes.size).toBe(0);
    });

    it('keeps the workspaces of the manifest in their order too', async () => {
        const { root } = await origin();
        const id = await saved(root, {
            [`${WS}/`]: null,
            'mandor.yaml': 'workspaces: []\n',
        });
        const entry = await readHistoryEntry(root, id);
        const brought = [`${WS}/workspace.yaml`];
        const plan = emptyPlan();

        await planOrders(root, plan, {
            entry: entry ?? (await deleted(root)).entry,
            now: new Map(),
            brought,
            dropped: [],
            whole: false,
        });

        expect(plan.writes.get('mandor.yaml')).toBe('workspaces:\n  - shop\n');
    });
});
