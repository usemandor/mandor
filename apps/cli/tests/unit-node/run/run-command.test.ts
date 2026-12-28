import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { globalsFile, writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CliIo } from '../../../src/cli/cli-io.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { RUN_USAGE } from '../../../src/cli/run-usage.js';
import { runReportSchema } from '../../../src/report/json-report.js';
import {
    type CliFixture,
    onResponse,
    seedOrders,
    startCliFixture,
    WORKSPACE,
} from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

const FAILING = onResponse("mandor.test('is empty', () => { throw new Error('got two'); });");

let fixture: CliFixture;

function run(args: readonly string[], fields: Partial<CliIo> = {}): TestIo {
    return testIo(['run', ...args], { appData: fixture.appData, ...fields });
}

function urls(): string[] {
    return fixture.received.map(({ url }) => url);
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

describe('mandor run', () => {
    it('sends the requests under the address in order and exits 0 when none failed, telling no test checked them', async () => {
        const { io, out } = run(['Payments/Orders']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(urls()).toEqual(['/echo?step=create', '/echo?step=list']);
        expect(out.text()).toMatch(
            /^Payments {2}environment Local · 2 requests\n\n○ POST {4}Orders › Create {2}200 OK {2}\d+ ms, server \d+ ms\n/u,
        );
        expect(out.text()).toMatch(/\n○ GET {5}Orders › List {2}200 OK/u);
        expect(out.text()).toContain('  Requests  2 passed  0 failed  2 total\n');
        expect(out.text()).toContain('○ 2 not verified: no test checked them.\n');
        expect(out.text()).toMatch(/\n✓ Passed\n$/u);
    });

    it('exits 1 when a test fails, telling which and why', async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo', ...FAILING });

        const { io, out } = run(['Payments/Orders']);

        await expect(runMandor(io)).resolves.toBe(1);
        expect(out.text()).toContain('✗ GET     Orders › List  200 OK  ');
        expect(out.text()).toContain('    ✗ is empty\n      Error: got two\n');
        expect(out.text()).toContain('Failures\n\n✗ GET     Orders › List\n    ✗ is empty\n');
        expect(out.text()).toContain('     Tests  0 passed  1 failed  1 total\n');
        expect(out.text()).toMatch(/\n✗ Failed\n$/u);
    });

    it('stops at the first request that does not pass with --bail', async () => {
        await fixture.request('orders/create', {
            name: 'Create',
            url: '{{baseUrl}}/echo',
            ...FAILING,
        });

        const { io, out } = run(['Payments/Orders', '--bail']);

        await expect(runMandor(io)).resolves.toBe(1);
        expect(urls()).toEqual(['/echo']);
        expect(out.text()).toContain('Stopped at the first request that did not pass (--bail).');
    });

    it('sends without running a script with --no-scripts', async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo', ...FAILING });

        await expect(runMandor(run(['Payments/Orders', '--no-scripts']).io)).resolves.toBe(0);
    });

    it('prints in its help what --strict fails and what --no-scripts turns off', async () => {
        const { io, out } = run(['-h']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toContain('--strict');
        expect(out.text()).toContain('no test runs');
    });

    it('tells every request was not verified, and why, when it sends with --no-scripts', async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo', ...FAILING });

        const reports = join(fixture.root, 'reports');
        const { io, out } = run(['Payments/Orders', '--no-scripts', '--out', reports]);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toContain('○ 2 not verified: no test checked them.\n');
        expect(out.text()).toContain('Scripts were skipped: no test ran.\n');
        await expect(readFile(join(reports, 'mandor-junit.xml'), 'utf8')).resolves.toContain(
            '<property name="scriptsSkipped" value="true"/>',
        );
    });

    it('runs one request by its id, against the environment written with --env', async () => {
        const variables = [
            { name: 'baseUrl', value: `${fixture.origin}/staging`, enabled: true, secret: false },
        ];

        await writeEnvironment(
            fixture.root,
            WORKSPACE,
            createEnvironment({ id: 'staging', name: 'Staging', variables }),
        );

        await expect(
            runMandor(run(['--id', 'payments/orders/list', '--env', 'Staging']).io),
        ).resolves.toBe(0);
        expect(urls()).toEqual(['/staging/echo?step=list']);
    });

    /** A program reads stdout whole: nothing but the document is written there. */
    it('writes the run as one JSON document on stdout with --json, and no terminal report', async () => {
        const { io, out, err } = run(['Payments/Orders', '--json']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(runReportSchema.parse(JSON.parse(out.text()))).toMatchObject({
            passed: true,
            steps: [
                { name: 'Create', method: 'POST', status: 200 },
                { name: 'List', method: 'GET', status: 200 },
            ],
        });
        expect(err.text()).toBe('');
    });

    it('names each step by the id the other commands and the tools take', async () => {
        const { io, out } = run(['Payments/Orders', '--json']);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(runReportSchema.parse(JSON.parse(out.text())).steps.map(({ id }) => id)).toEqual([
            `${WORKSPACE}/orders/create`,
            `${WORKSPACE}/orders/list`,
        ]);
    });

    it('writes the json and junit reports into the folder named with --out, the terminal kept', async () => {
        const reports = join(fixture.root, 'reports');
        const { io, out } = run(['Payments/Orders', '--out', reports]);

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toContain('  Requests  2 passed  0 failed  2 total\n');
        await expect(readFile(join(reports, 'mandor-results.json'), 'utf8')).resolves.toContain(
            '"passed": true',
        );
        await expect(readFile(join(reports, 'mandor-junit.xml'), 'utf8')).resolves.toContain(
            '<testsuites name="mandor"',
        );
    });

    /** A run cannot be taken back: a folder that cannot take its reports is told before it sends. */
    it('refuses an --out that cannot hold the reports before it sends a request', async () => {
        const taken = join(fixture.root, 'taken');

        await writeFile(taken, 'a file, not a folder\n');

        const { io, err } = run(['Payments/Orders', '--out', taken]);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain(`--out cannot hold the reports: ${taken}`);
        expect(urls()).toEqual([]);
    });

    it('writes only the reports --reporter names, and refuses it without --out', async () => {
        const reports = join(fixture.root, 'reports');
        const refused = run(['Payments/Orders', '--reporter', 'junit']);

        await expect(
            runMandor(run(['Payments/Orders', '--reporter', 'junit', '--out', reports]).io),
        ).resolves.toBe(0);
        await expect(readFile(join(reports, 'mandor-junit.xml'), 'utf8')).resolves.toContain(
            '<testsuites name="mandor"',
        );
        await expect(readFile(join(reports, 'mandor-results.json'), 'utf8')).rejects.toThrow();
        await expect(runMandor(refused.io)).resolves.toBe(2);
        expect(refused.err.text()).toContain('pass --out <dir>');
        expect(urls()).toEqual(['/echo?step=create', '/echo?step=list']);
    });

    it('runs only the requests that wear a tag of --tags, and none of --exclude-tags', async () => {
        await fixture.request(
            'orders/create',
            { name: 'Create', method: 'POST', url: '{{baseUrl}}/echo?step=create' },
            ['smoke', 'write'],
        );
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo?step=list' }, [
            'smoke',
        ]);

        await expect(runMandor(run(['Payments/Orders', '--tags', 'write']).io)).resolves.toBe(0);
        await expect(
            runMandor(run(['Payments/Orders', '--tags', 'smoke', '--exclude-tags', 'write']).io),
        ).resolves.toBe(0);
        expect(urls()).toEqual(['/echo?step=create', '/echo?step=list']);
    });

    it('exits 130 when it was cut, telling what ran', async () => {
        const { io, out } = run(['Payments/Orders'], { signal: AbortSignal.abort() });

        await expect(runMandor(io)).resolves.toBe(130);
        expect(out.text()).toContain('Cancelled: what ran is above, and the rest did not run.');
    });

    it('exits 2 when the address matches nothing', async () => {
        const { io, err } = run(['Payments/Refunds']);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain('Nothing matches "Payments/Refunds".');
    });

    /** A folder with nothing to send must not leave a CI green having run nothing. */
    it('exits 2 when the address holds no request to send', async () => {
        await fixture.file('drafts/collection.yaml', 'name: Drafts\norder: []\n');

        const { io, err } = run(['Payments/Drafts']);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain('Payments/Drafts holds no request to send.');
    });

    it('names what the person wrote when the tags leave nothing', async () => {
        const { io, err } = run(['Payments/Orders', '--tags', 'absent']);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain('No request at Payments/Orders matches the tags.');
    });

    it('exits 1 when a file the run needs cannot be read', async () => {
        await writeFile(globalsFile(fixture.root), 'variables: [unclosed\n');

        const { io, err } = run(['Payments/Orders']);

        await expect(runMandor(io)).resolves.toBe(1);
        expect(err.text()).toMatch(/^error: /u);
        expect(urls()).toEqual([]);
    });

    it('prints its help with -h, before reading anything', async () => {
        const { io, out } = run(['-h'], { appData: join(fixture.root, 'nowhere') });

        await expect(runMandor(io)).resolves.toBe(0);
        expect(out.text()).toBe(RUN_USAGE);
    });
});

describe('mandor run --strict', () => {
    const PASSING = onResponse("mandor.test('is answered', () => {});");

    beforeEach(async () => {
        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/boom' });
    });

    /** What no test checked is not told wrong by default: the same run keeps the same exit code. */
    it('exits 0 for a 500 no test checked, and 1 with --strict', async () => {
        await expect(runMandor(run(['Payments/Orders']).io)).resolves.toBe(0);
        await expect(runMandor(run(['Payments/Orders', '--strict']).io)).resolves.toBe(1);
    });

    /** What the terminal prints, a program reads and CI shows is one verdict of the one run. */
    it('tells the terminal, the JSON and the JUnit the same verdict', async () => {
        const reports = join(fixture.root, 'reports');
        const { io, out } = run(['Payments/Orders', '--strict', '--out', reports]);

        await expect(runMandor(io)).resolves.toBe(1);
        expect(out.text()).toContain('○ POST    Orders › Create  200 OK');
        expect(out.text()).toContain('✗ GET     Orders › List  500 Internal Server Error');
        expect(out.text()).toContain('    HTTP 500, no test checked it\n');
        expect(out.text()).toContain('  Requests  1 passed  1 failed  2 total\n');
        expect(out.text()).toContain('○ 2 not verified: no test checked them.\n');

        const json = runReportSchema.parse(
            JSON.parse(await readFile(join(reports, 'mandor-results.json'), 'utf8')),
        );

        expect(json.totals).toMatchObject({ requests: 2, failed: 1, unverified: 2 });
        expect(json.steps.map(({ failure }) => failure)).toEqual([null, 'status']);

        const junit = await readFile(join(reports, 'mandor-junit.xml'), 'utf8');

        expect(junit).toContain('<testsuites name="mandor" tests="2" failures="1" errors="0"');
        expect(junit).toContain('<failure type="status" message="HTTP 500, no test checked it"');
        expect(junit.split('<property name="verified" value="false"/>')).toHaveLength(3);
    });

    it('exits 0 with --strict when a test checked the 500, the tests deciding', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/boom',
            ...PASSING,
        });

        await expect(runMandor(run(['Payments/Orders', '--strict']).io)).resolves.toBe(0);
    });

    it('exits 2 for --strict with --no-scripts, and sends nothing', async () => {
        const { io, err } = run(['Payments/Orders', '--strict', '--no-scripts']);

        await expect(runMandor(io)).resolves.toBe(2);
        expect(err.text()).toContain('--strict checks requests no test verifies');
        expect(urls()).toEqual([]);
    });
});
