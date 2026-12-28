import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CliIo } from '../../../src/cli/cli-io.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { SEND_USAGE } from '../../../src/cli/send-usage.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(() => fixture.stop());

function send(args: readonly string[], fields: Partial<CliIo> = {}): TestIo {
    return testIo(['send', ...args], { appData: fixture.appData, ...fields });
}

type Told = {
    status: number | null;
    body: { text?: string; omitted?: string; writtenTo?: string } | null;
    error: { code: string; message: string } | null;
    warnings: string[];
    undefinedVariables?: string[];
    secretsWithheld?: string[];
    outError?: string;
};

async function told(args: readonly string[], fields: Partial<CliIo> = {}) {
    const run = send(['--json', ...args], fields);
    const code = await runMandor(run.io);

    return { code, told: JSON.parse(run.out.text()) as Told };
}

describe('mandor send: what goes out and what is told', () => {
    it('sends a url and prints status, time, headers and body', async () => {
        const run = send([`${fixture.origin}/health`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toMatch(/^200 OK {2}\d+ ms/u);
        expect(run.out.text()).toContain('content-type: application/json');
        expect(run.out.text()).toContain('"url":"/health"');
        expect(run.err.text()).toBe('');
    });

    it('sends the method, headers and body of a curl, naming what it does not follow', async () => {
        const run = send([
            'curl',
            '-X',
            'PUT',
            `${fixture.origin}/o`,
            '-H',
            'X-A: 1',
            '-d',
            'sku=tea',
            '--bogus',
        ]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(fixture.received).toMatchObject([
            { method: 'PUT', url: '/o', body: 'sku=tea', headers: { 'x-a': '1' } },
        ]);
        expect(run.err.text()).toContain('--bogus');
    });

    it('ends 0 on any status, and 1 when no whole answer came', async () => {
        const failing = await told([`${fixture.origin}/boom`]);
        const cut = await told([`${fixture.origin}/cut`]);
        const refused = await told(['http://127.0.0.1:1/']);

        expect([failing.code, failing.told.status]).toEqual([0, 500]);
        expect(cut.code).toBe(1);
        expect(refused.code).toBe(1);
        expect(refused.told.error?.code).toBe('request-unreachable');
    });

    it('takes variables from a workspace and its environment, secrets from MANDOR_VAR_*', async () => {
        const env = { MANDOR_VAR_TOKEN: 'tok_secret_of_send' };
        const run = send(['--workspace', 'Payments', '{{baseUrl}}/a', '-H', 'X-Token: {{token}}'], {
            env,
        });

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(fixture.received[0]?.headers['x-token']).toBe(env.MANDOR_VAR_TOKEN);
        expect(run.out.text()).not.toContain(env.MANDOR_VAR_TOKEN);
    });

    it('says what nothing defines, and takes --var with no workspace', async () => {
        const bare = await told(['{{base}}/x']);
        const given = await told(['--var', `base=${fixture.origin}`, '{{base}}/x/{{id}}']);

        expect(bare.code).toBe(1);
        expect(bare.told.undefinedVariables).toEqual(['base']);
        expect(bare.told.error?.message).toContain('pass --workspace');
        expect(given.code).toBe(0);
        expect(given.told.warnings.join(' ')).toContain('{{id}}');
    });

    it('writes the body as it arrived with --out, the only way out of one that is not text', async () => {
        const target = join(fixture.root, 'body.bin');
        const run = await told(['--out', target, `${fixture.origin}/x`]);

        expect(run.told.body).toMatchObject({ writtenTo: target });
        await expect(readFile(target, 'utf8')).resolves.toContain('"url":"/x"');
    });

    it('tells an --out that could not be written and ends 1, the send having been made', async () => {
        const run = await told(['--out', fixture.root, `${fixture.origin}/x`]);

        expect(run.code).toBe(1);
        expect(run.told.status).toBe(200);
        expect(run.told.outError).toContain('could not be written');
    });

    it('ends 130 when it is cut', async () => {
        const cut = new AbortController();
        const run = send([`${fixture.origin}/slow`], { signal: cut.signal });
        const code = runMandor(run.io);

        await fixture.arrived('/slow');
        cut.abort();

        await expect(code).resolves.toBe(130);
    });

    it('prints its help, and ends 2 on a command written wrong', async () => {
        const help = send(['--help']);
        const wrong = [
            [],
            ['--env', 'Local', fixture.origin],
            ['--workspace', 'Nope', fixture.origin],
            ['-X'],
        ];

        await expect(runMandor(help.io)).resolves.toBe(0);
        expect(help.out.text()).toBe(SEND_USAGE);

        for (const args of wrong) {
            await expect(runMandor(send(args).io)).resolves.toBe(2);
        }

        expect(fixture.received).toEqual([]);
    });
});
