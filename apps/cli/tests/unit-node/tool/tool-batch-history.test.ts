// What a `mandor tool --batch` leaves in the history of an origin: `repos/write-batch.ts`,
// `repos/save-batch.ts` and the batch side of `repos/saved-write.ts` and `repos/owed-commits.ts`.
import { execFileSync } from 'node:child_process';
import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { type CliFixture, seedOrders, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit } from '../support/mcp-session.js';
import { captured } from '../support/test-io.js';
import { runTool, type ToolRun } from '../support/tool-run.js';

let fixture: CliFixture;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
});

afterEach(async () => {
    await fixture.stop();
});

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: fixture.root, encoding: 'utf8' }).trim();
}

function commits(): number {
    return Number(git('rev-list', '--count', 'HEAD'));
}

function collection(name: string): string {
    return JSON.stringify({ tool: 'create_collection', input: { workspace: WORKSPACE, name } });
}

function owed(): Promise<string> {
    return readFile(join(fixture.root, '.mandor', 'owed-commits.json'), 'utf8');
}

/** The claims of batches the repo holds: one while a batch writes in it, none after. */
async function claims(): Promise<string[]> {
    const names = await readdir(join(fixture.root, '.mandor'));

    return names.filter((name) => name.startsWith('batch-'));
}

async function batch(...lines: readonly string[]): Promise<ToolRun> {
    const input = new PassThrough();

    input.end(`${lines.join('\n')}\n`);

    return runTool(fixture.appData, ['--batch', '-'], { stdinStream: () => input });
}

describe('the history of a batch', () => {
    it('saves what its lines write once, when it ends', async () => {
        const before = commits();
        const run = await batch(collection('One'), collection('Two'), collection('Three'));

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(commits()).toBe(before + 1);
        expect(lastCommit(fixture.root)).toMatch(/^update \d+ files in one batch$/u);
        expect(git('status', '--porcelain')).toBe('');
        await expect(access(join(fixture.root, '.mandor', 'owed-commits.json'))).rejects.toThrow(
            'ENOENT',
        );
    });

    it('owes each write as it lands, so a process that dies loses none', async () => {
        const before = commits();
        const input = new PassThrough();
        const out = captured();
        const { promise: first, resolve: heard } = Promise.withResolvers<undefined>();
        const running = runTool(fixture.appData, ['--batch', '-'], {
            stdinStream: () => input,
            out: {
                ...out,
                write: (text) => {
                    out.write(text);
                    heard(undefined);
                },
            },
        });

        input.write(`${collection('Held')}\n`);
        await first;

        expect(commits()).toBe(before);
        expect(await owed()).toContain('Held');
        await expect(claims()).resolves.toHaveLength(1);

        input.end();
        await running;

        await expect(claims()).resolves.toEqual([]);
        expect(commits()).toBe(before + 1);
        expect(lastCommit(fixture.root)).toContain('Held');
    });

    it('keeps owed what git refuses at the end, and says so', async () => {
        await writeFile(join(fixture.root, '.git', 'index.lock'), '');
        const run = await batch(collection('Locked'));

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.err).toContain('written to disk but not saved to the history');
        expect(await owed()).toContain('Locked');
    });
});
