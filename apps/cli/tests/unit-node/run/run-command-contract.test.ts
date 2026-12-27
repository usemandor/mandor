// What `report/contract-lines.ts` tells of a run: the terminal, `--json` and JUnit.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { runReportSchema } from '../../../src/report/json-report.js';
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

describe('mandor run against the contract of a request', () => {
    const schema = JSON.stringify({ type: 'object', required: ['status'] });

    beforeEach(async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            examples: [
                { name: 'ok', status: '200', contentType: 'application/json', body: '', schema },
            ],
        });
    });

    it('tells what differs and still exits 0 without --strict', async () => {
        const { io, out } = run(['Payments/Orders']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toContain("contract /status: must have required property 'status'");
    });

    it('fails with --strict and tells the same in the terminal, the JSON and the JUnit', async () => {
        const reports = join(fixture.root, 'reports');
        const { io, out } = run(['Payments/Orders', '--strict', '--out', reports]);

        await expect(runMandor(io)).resolves.toBe(1);
        expect(out.text()).toContain('The answer differs from what the request documents');
        expect(out.text()).toContain('contract /status:');

        const json = runReportSchema.parse(
            JSON.parse(await readFile(join(reports, 'mandor-results.json'), 'utf8')),
        );

        expect(json.totals).toMatchObject({ differs: 1, failed: 1 });
        expect(json.steps[1]?.contract?.differences?.[0]?.field).toBe('/status');
        expect(await readFile(join(reports, 'mandor-junit.xml'), 'utf8')).toContain(
            'contract /status:',
        );
    });
});
