import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { collectionDir } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(() => fixture.stop());

function send(args: readonly string[]): TestIo {
    return testIo(['send', ...args], { appData: fixture.appData });
}

/** The text of the requests of the collection "Orders" that the fixture did not seed. */
async function saved(): Promise<string[]> {
    const dir = join(collectionDir(fixture.root, WORKSPACE), 'orders');
    const seeded = new Set(['collection.yaml', 'create.yaml', 'list.yaml']);
    const names = (await readdir(dir)).filter((name) => !seeded.has(name));

    return Promise.all(names.map((name) => readFile(join(dir, name), 'utf8')));
}

describe('mandor send --save', () => {
    it('keeps the request as written, with no value put in its place', async () => {
        const run = send([
            '--workspace',
            'Payments',
            '--save',
            'Payments/Orders/Find orders',
            '{{baseUrl}}/orders?page=1',
            '-H',
            'X-Token: {{token}}',
        ]);

        await expect(runMandor(run.io)).resolves.toBe(0);

        const [file = ''] = await saved();

        expect(file).toContain('name: Find orders');
        expect(file).toContain('{{baseUrl}}/orders');
        expect(file).toContain('X-Token');
        expect(file).toContain('{{token}}');
        expect(file).not.toContain(fixture.origin);
        expect(run.err.text()).toContain('Saved as payments/orders/');
    });

    it('does not put in the saved request the text of a file the command names', async () => {
        await fixture.file('payload.txt', 'text of the file');

        const file = join(collectionDir(fixture.root, WORKSPACE), 'payload.txt');
        const run = send(['--save', 'Payments/Orders/Upload', fixture.origin, '-d', `@${file}`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(fixture.received[0]?.body).toBe('text of the file');
        expect((await saved()).join('')).not.toContain('text of the file');
    });

    it('saves a request the server never answered', async () => {
        const run = send(['--save', 'Payments/Orders/Down', 'http://127.0.0.1:1/']);

        await expect(runMandor(run.io)).resolves.toBe(1);
        expect(await saved()).toHaveLength(1);
    });

    it('sends nothing when where to save it is written wrong', async () => {
        for (const where of ['Down', 'Payments/Nope/x', 'Payments/Orders/', 'Chat/x']) {
            await expect(runMandor(send(['--save', where, fixture.origin]).io)).resolves.toBe(2);
        }

        expect(fixture.received).toEqual([]);
        expect(await saved()).toEqual([]);
    });
});

describe('mandor send --save of a command that names files', () => {
    async function file(name: string, text: string): Promise<string> {
        await fixture.file(name, text);

        return join(collectionDir(fixture.root, WORKSPACE), name);
    }

    it('says which file of the body the saved request does not keep', async () => {
        const data = await file('d.json', '{"a":1}');
        const run = send(['--save', 'Payments/Orders/Body', fixture.origin, '--json', `@${data}`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.err.text()).toContain('Not saved: the file d.json of the data.');
        expect(run.err.text()).not.toContain(data);
    });

    it('says which file of which field it does not keep', async () => {
        const text = await file('t.txt', 'text');
        const fields = ['-F', `t=<${text}`, '-F', `photo=@${text}`];
        const run = send(['--save', 'Payments/Orders/Form', fixture.origin, ...fields]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.err.text()).toContain('Not saved: the file t.txt of the field t.');
        expect(run.err.text()).toContain('Not saved: the file t.txt of the field photo.');
    });

    it('says nothing of them with no --save', async () => {
        const text = await file('n.txt', 'text');
        const run = send([fixture.origin, '-d', `@${text}`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.err.text()).toBe('');
    });
});
