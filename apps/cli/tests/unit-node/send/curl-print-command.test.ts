import { createEnvironment } from '@mandor/schema';
import { writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CURL_USAGE } from '../../../src/cli/curl-usage.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { leftOutNotes } from '../../../src/send/item-curl.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(() => fixture.stop());

function curl(args: readonly string[]): TestIo {
    const env = { MANDOR_VAR_TOKEN: 'tok_secret_of_curl' };

    return testIo(['curl', ...args], { appData: fixture.appData, env });
}

describe('mandor curl', () => {
    it('prints a saved request with the variables of its environment, sending nothing', async () => {
        const run = curl(['Payments/Orders/Create']);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toContain('curl');
        expect(run.out.text()).toContain(`${fixture.origin}/echo?step=create`);
        expect(fixture.received).toEqual([]);
    });

    it('prints a saved gRPC request as grpcurl', async () => {
        await fixture.file(
            'orders/greet.yaml',
            'kind: grpc\nname: Greet\nurl: localhost:50051\ngrpc:\n  method: a.B/C\n',
        );

        const run = curl(['--id', `${WORKSPACE}/orders/greet`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toContain('grpcurl');
        expect(run.out.text()).toContain("'localhost:50051' 'a.B/C'");
    });

    it('never prints the value of a secret, even one the environment of the shell has', async () => {
        await fixture.request('orders/authed', {
            name: 'Authed',
            url: '{{baseUrl}}/me',
            auth: { type: 'bearer', token: '{{token}}' },
        });

        const run = curl(['--id', `${WORKSPACE}/orders/authed`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toContain('Authorization: Bearer {{token}}');
        expect(run.out.text()).not.toContain('tok_secret_of_curl');
    });

    /** Too short to be searched for in a text: hidden all the same, where it went. */
    it('never prints a short secret it is handed, wherever it goes', async () => {
        await fixture.request('orders/keyed', {
            name: 'Keyed',
            url: '{{baseUrl}}/me',
            query: [{ key: 'q', value: '{{token}}', enabled: true }],
            headers: [{ key: 'X-Key', value: '{{token}}', enabled: true }],
        });

        const run = curl(['--var', 'token=pin42', '--id', `${WORKSPACE}/orders/keyed`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toContain('X-Key: [redacted]');
        expect(run.out.text()).not.toContain('pin42');
    });

    it('takes the environment and the variables it is told', async () => {
        await writeEnvironment(
            fixture.root,
            WORKSPACE,
            createEnvironment({
                id: 'qa',
                name: 'QA',
                variables: [
                    {
                        name: 'baseUrl',
                        value: 'https://qa.example.com',
                        enabled: true,
                        secret: false,
                    },
                ],
            }),
        );

        const named = curl(['--env', 'QA', 'Payments/Orders/List']);
        const handed = curl(['--var', 'baseUrl=https://var.example.com', 'Payments/Orders/List']);

        await runMandor(named.io);
        await runMandor(handed.io);

        expect(named.out.text()).toContain('https://qa.example.com/echo');
        expect(handed.out.text()).toContain('https://var.example.com/echo');
    });

    it('says which body or field waits for a file', async () => {
        await fixture.request('orders/upload', {
            method: 'POST',
            url: '{{baseUrl}}/upload',
            body: { type: 'binary', file: '' },
        });
        await fixture.request('orders/form', {
            method: 'POST',
            url: '{{baseUrl}}/form',
            body: {
                type: 'form',
                fields: [{ key: 'photo', value: '', enabled: true, kind: 'file' }],
            },
        });

        const upload = curl(['--id', `${WORKSPACE}/orders/upload`]);
        const form = curl(['--id', `${WORKSPACE}/orders/form`]);

        await expect(runMandor(upload.io)).resolves.toBe(0);
        await expect(runMandor(form.io)).resolves.toBe(0);
        expect(upload.err.text()).toContain('The body waits for a file: the command names none.');
        expect(form.err.text()).toContain(
            'The field photo waits for a file: the command names none.',
        );
    });

    it('ends 1 on a request that cannot be written', async () => {
        await fixture.request('orders/broken', { name: 'Broken', url: 'not a url' });

        const run = curl(['Payments/Orders/Broken']);

        await expect(runMandor(run.io)).resolves.toBe(1);
        expect(run.out.text()).toBe('');
    });

    it('prints its help, and ends 2 on anything that names no one request', async () => {
        const help = curl(['-h']);

        await expect(runMandor(help.io)).resolves.toBe(0);
        expect(help.out.text()).toBe(CURL_USAGE);

        for (const args of [[], ['Payments'], ['Chat'], ['a', 'b'], ['Payments/Nope']]) {
            await expect(runMandor(curl(args).io)).resolves.toBe(2);
        }
    });

    it('says what the command does not carry', () => {
        const notes = leftOutNotes({
            curl: '',
            leftOutFile: 'a.bin',
            leftOutAuth: 'digest',
            waiting: [],
        });

        expect(notes).toHaveLength(2);
        expect(notes[0]).toContain('a.bin');
        expect(notes[1]).toContain('digest');
    });
});
