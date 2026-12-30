import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createModel, createResponses } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { EXPORT_USAGE } from '../../../src/export/export-usage.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { seedExportable } from '../support/export-seed.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let dir: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    dir = await mkdtemp(join(tmpdir(), 'mandor-export-models-'));
    await seedExportable(fixture);
});

afterEach(async () => {
    await fixture.stop();
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(['export', ...argv], { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

describe('mandor export of a schema that calls a model', () => {
    const CALLS_ZETA = '{"type":"object","properties":{"zeta":{"$ref":"Zeta"}}}';

    async function calling(): Promise<void> {
        await fixture.request('orders/size', {
            name: 'Size',
            method: 'POST',
            url: '{{baseUrl}}/size',
            body: { type: 'json', content: '{}' },
            bodySchema: CALLS_ZETA,
        });
        await createModel(fixture.root, WORKSPACE, { name: 'Alfa', schema: CALLS_ZETA });
    }

    it('writes the file, names each missing model with its callers and exits with 1', async () => {
        await calling();

        const out = join(dir, 'openapi.yaml');
        const { code, err } = await run('Payments', '--format', 'openapi', '--out', out);
        const orders = await run('Payments/Orders', '--format', 'openapi', '--out', out);
        const checked = await run(
            'Payments/Orders',
            '--format',
            'openapi',
            '--check',
            '--out',
            out,
        );

        expect([code, orders.code, checked.code]).toEqual([1, 1, 1]);
        expect(await readFile(out, 'utf8')).toMatch(/^openapi: /u);
        expect(orders.err.text()).toContain('Missing model: Zeta, called by Orders/POST Size. ');
        expect(err.text()).toContain('Missing model: Zeta, called by');
        expect(EXPORT_USAGE).toContain('calls a model the workspace does not have');
    });

    it('says nothing and passes once every model is there', async () => {
        await calling();
        await createModel(fixture.root, WORKSPACE, { name: 'Zeta', schema: '{"type":"string"}' });

        const { code, err } = await run('Payments/Orders', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(err.text()).not.toContain('Missing model');
    });
});

describe('mandor export of a request that calls a shared response', () => {
    function calling(name: string) {
        return { $ref: name, name, status: '', contentType: '', body: '' };
    }

    it.each(['openapi', 'postman'])(
        'writes the %s file, names each missing response and exits with 1',
        async (format) => {
            await fixture.request('orders/size', {
                name: 'Size',
                method: 'GET',
                url: '{{baseUrl}}/size',
                examples: [calling('Gone')],
            });

            const out = join(dir, `${format}.json`);
            const { code, err } = await run('Payments/Orders', '--format', format, '--out', out);

            expect(code).toBe(EXIT_CODE.failed);
            expect(JSON.parse(await readFile(out, 'utf8'))).toBeTypeOf('object');
            expect(err.text()).toContain('Missing response: Gone, called by Orders/GET Size. ');
            expect(EXPORT_USAGE).toContain('lacks a shared response');
        },
    );

    it('passes once the response is there', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            method: 'GET',
            url: '{{baseUrl}}/size',
            examples: [calling('Here')],
        });
        await createResponses(fixture.root, WORKSPACE, [
            { name: 'Here', status: '401', contentType: 'application/json', body: '{}' },
        ]);

        const { code, err } = await run('Payments/Orders', '--format', 'openapi');

        expect(code).toBe(EXIT_CODE.passed);
        expect(err.text()).not.toContain('Missing response');
    });
});
