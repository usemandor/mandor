import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(() => fixture.stop());

function send(args: readonly string[], fields: { stdin?: () => Promise<string> } = {}): TestIo {
    return testIo(['send', ...args], { appData: fixture.appData, ...fields });
}

describe('the options of curl that mandor send does not follow', () => {
    it('names the ones that change the send or its output, and no other', async () => {
        const run = send(['curl', '-sS', '--retry', '3', '-i', `${fixture.origin}/a`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.err.text()).toContain('--retry');
        expect(run.err.text()).toContain('-i');
        expect(run.err.text()).not.toMatch(/-s\b|-S\b/u);
    });

    it('writes the body where -o says, as --out does', async () => {
        const target = join(fixture.root, 'answer.json');
        const run = send(['curl', '-o', target, `${fixture.origin}/o`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        await expect(readFile(target, 'utf8')).resolves.toContain('"url":"/o"');
        expect(run.out.text()).toContain('Body written to');
        expect(run.err.text()).toBe('');
    });

    it('prints the body with -o -', async () => {
        const run = send(['curl', '-o', '-', `${fixture.origin}/dash`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        expect(run.out.text()).toContain('"url":"/dash"');
    });

    it('takes --out over -o, and says so', async () => {
        const mine = join(fixture.root, 'mine.json');
        const theirs = join(fixture.root, 'theirs.json');

        await writeFile(theirs, 'as it was');

        const run = send(['--out', mine, 'curl', `${fixture.origin}/two`, `--output=${theirs}`]);

        await expect(runMandor(run.io)).resolves.toBe(0);
        await expect(readFile(mine, 'utf8')).resolves.toContain('"url":"/two"');
        await expect(readFile(theirs, 'utf8')).resolves.toBe('as it was');
        expect(run.err.text()).toContain('--out');
    });
});

describe('an option of Mandor written after the url', () => {
    it.each([
        [['URL', '--env', 'Local'], '--env'],
        [['URL', '--var=a=1'], '--var'],
        [['curl', 'URL', '--workspace', 'Payments'], '--workspace'],
        [['URL', '--save', 'Payments/Orders/X'], '--save'],
        [['URL', '--repo', 'a=b'], '--repo'],
        [['URL', '--origin', 'Local'], '--origin'],
        [['-X', 'GET', 'URL', '--out', 'x'], '--out'],
        [['curl URL --env Local'], '--env'],
    ])('sends nothing: %j', async (args, option) => {
        const run = send(args.map((word) => word.replace('URL', fixture.origin)));

        await expect(runMandor(run.io)).resolves.toBe(2);
        expect(run.err.text()).toContain(`${option} is an option of Mandor`);
        expect(run.err.text()).toContain('before the url');
        expect(fixture.received).toEqual([]);
    });

    it('sends nothing when the curl came from stdin', async () => {
        const run = send(['-'], {
            stdin: () => Promise.resolve(`curl ${fixture.origin} --env Local`),
        });

        await expect(runMandor(run.io)).resolves.toBe(2);
        expect(fixture.received).toEqual([]);
    });

    it('is of curl after a --, and as the value of an option of curl', async () => {
        const after = send(['--', `${fixture.origin}/after`, '--env', 'Local']);
        const within = send([`${fixture.origin}/within`, '--', '--env']);
        const value = send([`${fixture.origin}/value`, '-H', '--env: 1']);

        for (const run of [after, within, value]) {
            await expect(runMandor(run.io)).resolves.toBe(0);
        }

        expect(fixture.received.map(({ url }) => url)).toEqual(['/after', '/within', '/value']);
    });
});
