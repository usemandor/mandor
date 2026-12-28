import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { runReportSchema } from '../../../src/report/json-report.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

/** The self-signed pair of the tests: the server shows it, and no bundled authority signed it. */
const CERT = fileURLToPath(new URL('../support/tls/cert.pem', import.meta.url));
const KEY = fileURLToPath(new URL('../support/tls/key.pem', import.meta.url));

let fixture: CliFixture;
let server: Server;
let secure: string;
let answered: number;
let paths: string[];

beforeEach(async () => {
    fixture = await startCliFixture();
    answered = 0;
    paths = [];
    server = createServer(
        { cert: readFileSync(CERT), key: readFileSync(KEY) },
        (request, response) => {
            answered += 1;
            paths.push(request.url ?? '');

            if (request.url === '/token') {
                response.writeHead(200, { 'content-type': 'application/json' });
                response.end(
                    JSON.stringify({
                        access_token: 'issued',
                        token_type: 'Bearer',
                        expires_in: 60,
                    }),
                );

                return;
            }

            response.writeHead(200, { 'content-type': 'text/plain' });
            response.end('secure');
        },
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    secure = `https://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    await fixture.file('secure/collection.yaml', 'name: Secure\norder: [ping]\n');
    await fixture.request('secure/ping', { name: 'Ping', url: '{{baseUrl}}/ping' });
});

afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fixture.stop();
});

function run(args: readonly string[]): TestIo {
    return testIo(['run', '--id', 'payments/secure/ping', '--var', `baseUrl=${secure}`, ...args], {
        appData: fixture.appData,
    });
}

function stepOf({ out }: TestIo) {
    return runReportSchema.parse(JSON.parse(out.text())).steps[0];
}

describe('mandor run against a server whose certificate no bundled authority signed', () => {
    it('fails the request, telling the certificate was refused', async () => {
        const ran = run(['--json']);

        await expect(runMandor(ran.io)).resolves.toBe(1);
        expect(stepOf(ran)).toMatchObject({
            status: null,
            error: { code: 'network-tls-authority' },
        });
    });

    it('sends without verifying the certificate with --insecure', async () => {
        const ran = run(['--json', '--insecure']);

        await expect(runMandor(ran.io)).resolves.toBe(0);
        expect(stepOf(ran)).toMatchObject({ status: 200, error: null });
    });

    it('asks the token of an OAuth level without verifying it either with --insecure', async () => {
        await fixture.request('secure/ping', {
            name: 'Ping',
            url: '{{baseUrl}}/ping',
            auth: {
                type: 'oauth2-client-credentials',
                tokenUrl: '{{baseUrl}}/token',
                clientId: 'client',
                clientSecret: 'shh',
                clientAuth: 'basic',
            },
        });

        const ran = run(['--json', '--insecure']);

        await expect(runMandor(ran.io)).resolves.toBe(0);
        expect(stepOf(ran)).toMatchObject({ status: 200, error: null });
        expect(paths).toEqual(['/token', '/ping']);
    });

    it('lets the scripts of the run send without verifying with --insecure', async () => {
        await fixture.request('secure/ping', {
            name: 'Ping',
            url: '{{baseUrl}}/ping',
            scripts: {
                onResponse: {
                    source: `const side = await mandor.sendRequest({ url: '${secure}/side' });
                     mandor.test('side', () => { if (side.status !== 200) throw new Error(String(side.status)); });`,
                },
            },
        });

        const ran = run(['--json', '--insecure']);

        await expect(runMandor(ran.io)).resolves.toBe(0);
        expect(stepOf(ran)).toMatchObject({ tests: [{ name: 'side', passed: true }] });
        expect(paths).toEqual(['/ping', '/side']);
    });

    it('trusts the authority of --cacert beside the bundled ones', async () => {
        const ran = run(['--json', '--cacert', CERT]);

        await expect(runMandor(ran.io)).resolves.toBe(0);
        expect(stepOf(ran)).toMatchObject({ status: 200, error: null });
    });

    it('exits 2 before sending when a file of --cacert cannot serve', async () => {
        const missing = run(['--cacert', join(fixture.root, 'missing.pem')]);
        const key = run(['--cacert', KEY]);

        await expect(runMandor(missing.io)).resolves.toBe(2);
        expect(missing.err.text()).toContain('--cacert cannot read');
        await expect(runMandor(key.io)).resolves.toBe(2);
        expect(key.err.text()).toContain('holds no certificate');
        expect(answered).toBe(0);
    });
});
