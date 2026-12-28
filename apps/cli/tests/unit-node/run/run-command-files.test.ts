import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

function run(args: readonly string[]): TestIo {
    return testIo(['run', ...args], { appData: fixture.appData });
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

describe('the files of mandor run', () => {
    it('are the ones the command names, and a field nobody chose a file for fails', async () => {
        const tea = join(fixture.root, '..', 'tea.txt');
        const fields = [{ enabled: true, key: 'photo', kind: 'file' as const, value: '' }];

        await writeFile(tea, 'green tea');
        await fixture.request('orders/create', {
            name: 'Create',
            method: 'POST',
            url: '{{baseUrl}}/echo?step=form',
            body: { type: 'form', fields },
        });
        await fixture.request('orders/list', {
            name: 'List',
            method: 'POST',
            url: '{{baseUrl}}/echo?step=binary',
            body: { type: 'binary', file: '' },
        });

        const unchosen = run(['Payments/Orders']);

        await expect(runMandor(unchosen.io)).resolves.toBe(1);
        expect(unchosen.out.text()).toContain('no file is chosen for the field "photo"');
        expect(unchosen.out.text()).toContain('--file <field>=<path>');
        expect(fixture.received).toEqual([]);

        const misnamed = run(['Payments/Orders', '--file', `otro=${tea}`]);

        await expect(runMandor(misnamed.io)).resolves.toBe(2);
        expect(misnamed.err.text()).toContain('"otro"');
        expect(misnamed.err.text()).toContain('"photo"');
        expect(fixture.received).toEqual([]);

        const named = run(['Payments/Orders', '--file', `photo=${tea}`, '--body-file', tea]);

        await expect(runMandor(named.io)).resolves.toBe(0);
        expect(fixture.received.map(({ body }) => body.includes('green tea'))).toEqual([
            true,
            true,
        ]);
    });
});
