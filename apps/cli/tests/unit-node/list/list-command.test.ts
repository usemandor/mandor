import { createModel, createResponses } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CliIo } from '../../../src/cli/cli-io.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { LIST_USAGE } from '../../../src/cli/usage.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

function list(args: readonly string[], fields: Partial<CliIo> = {}): TestIo {
    return testIo(['ls', ...args], { appData: fixture.appData, ...fields });
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

describe('mandor ls', () => {
    it('lists the workspaces of both apps on this machine, with what each holds', async () => {
        const { io, out } = list([]);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toBe(
            'Local\n' +
                '├─ Payments (Request)  payments\n' +
                '│  └─ Orders  payments/orders\n' +
                '│     ├─ POST Create  payments/orders/create\n' +
                '│     └─ GET  List  payments/orders/list\n' +
                '└─ Chat (Realtime)  chat\n',
        );
    });

    /** with-components and model-names: a workspace listed whole names its models. */
    it('lists the models of a workspace, and none under an address within it', async () => {
        await createModel(fixture.root, WORKSPACE, { name: 'Order', schema: '{}', folder: '' });
        await createModel(fixture.root, WORKSPACE, { name: 'Line', schema: '{}', folder: '' });

        const whole = list(['Payments']);
        const narrowed = list(['Payments/Orders', '--json']);

        await expect(runMandor(whole.io)).resolves.toBe(0);
        await expect(runMandor(narrowed.io)).resolves.toBe(0);
        expect(whole.out.text()).toContain('└─ Models\n      ├─ Order\n      └─ Line\n');
        expect(narrowed.out.text()).not.toContain('models');
    });

    it('lists the shared responses after the models, and says none when there are none', async () => {
        const without = list(['Payments']);

        await expect(runMandor(without.io)).resolves.toBe(0);
        expect(without.out.text()).not.toContain('Shared responses');

        await createResponses(fixture.root, WORKSPACE, [
            { name: 'NotAllowed', status: '403', contentType: '', body: '' },
        ]);

        const whole = list(['Payments']);
        const narrowed = list(['Payments/Orders', '--json']);
        const json = list(['Payments', '--json']);

        await expect(runMandor(whole.io)).resolves.toBe(0);
        await expect(runMandor(narrowed.io)).resolves.toBe(0);
        await expect(runMandor(json.io)).resolves.toBe(0);
        expect(whole.out.text()).toContain('└─ Shared responses\n      └─ NotAllowed\n');
        expect(narrowed.out.text()).not.toContain('responses');
        expect(JSON.parse(json.out.text())).toMatchObject({
            origins: [{ workspaces: [{ responses: ['NotAllowed'] }] }],
        });
    });

    it('lists as JSON with --json', async () => {
        const { io, out } = list(['--json']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(JSON.parse(out.text())).toMatchObject({
            origins: [
                {
                    origin: 'Local',
                    workspaces: [
                        {
                            id: 'payments',
                            app: 'request',
                            collections: [{ id: 'payments/orders' }],
                        },
                        { id: 'chat', app: 'realtime', collections: [] },
                    ],
                },
            ],
        });
    });

    it('lists only what the address reaches', async () => {
        const { io, out } = list(['Payments/Orders/List']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toBe(
            'Local\n└─ Payments (Request)  payments\n   └─ GET List  payments/orders/list\n',
        );
    });

    it('exits 2 when the address reaches nothing', async () => {
        const { io, err } = list(['Payments/Refunds']);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain('Nothing matches "Payments/Refunds".');
    });

    it('reads the folder handed with --repo, by the name it was written with', async () => {
        const { io, out } = list(['--repo', fixture.root], { appData: fixture.root });

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text().startsWith(`${fixture.root}\n└─ Payments (Request)  payments\n`)).toBe(
            true,
        );
        expect(out.text()).not.toContain('Chat');
    });

    it('prints its help with --help', async () => {
        const { io, out } = list(['--help']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toBe(LIST_USAGE);
    });
});
