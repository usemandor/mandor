// `mandor init`: `init-command.ts`.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { captured, testIo } from '../support/test-io.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-init-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function init(args: readonly string[]) {
    const out = captured();
    const err = captured();
    const { io } = testIo(['init', ...args], { out, err });
    const code = await runMandor(io);

    return { code, out: out.text(), err: err.text() };
}

function read(...path: string[]): Promise<string> {
    return readFile(join(root, ...path), 'utf8');
}

describe('mandor init', () => {
    it('lays out a repo a tool can write in, and says how', async () => {
        const dir = join(root, 'api');
        const run = await init([dir, '--app', 'request', '--name', 'Payments API']);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(await read('api', 'mandor.yaml')).toContain('name: Payments API');
        expect(await read('api', '.gitignore')).toBe('.mandor/\n');
        expect(run.out).toContain('create_workspace');
        expect(run.out).toContain('"app":"request"');
    });

    it('takes the name of the folder when none is given', async () => {
        await init([join(root, 'api'), '--app', 'realtime']);

        expect(await read('api', 'mandor.yaml')).toContain(`name: ${basename(join(root, 'api'))}`);
    });

    it('keeps the ignored files of a folder that has its own', async () => {
        await writeFile(join(root, '.gitignore'), 'dist/');
        await writeFile(join(root, '.gitattributes'), '*.bin binary\n');
        await init([root, '--app', 'request']);

        expect(await read('.gitignore')).toBe('dist/\n.mandor/\n');
        expect(await read('.gitattributes')).toBe('*.bin binary\n');
    });

    it('writes nothing over a repo that is there', async () => {
        await writeFile(join(root, 'mandor.yaml'), 'name: Kept\n');
        const run = await init([root, '--app', 'request', '--name', 'Other']);

        expect(run.code).toBe(EXIT_CODE.failed);
        expect(run.err).toContain('nothing was written');
        expect(await read('mandor.yaml')).toBe('name: Kept\n');
    });

    it.each([
        ['no app', []],
        ['an app there is not', ['--app', 'web']],
        ['two folders', ['one', 'two', '--app', 'request']],
        ['an unknown option', ['--app', 'request', '--force']],
        ['an empty name', ['--app', 'request', '--name', ' ']],
    ])('refuses %s', async (_, args) => {
        const run = await init(args);

        expect(run.code).toBe(EXIT_CODE.usage);
    });

    it('says so when the folder cannot be written', async () => {
        await writeFile(join(root, 'file'), '');
        const run = await init([join(root, 'file'), '--app', 'request']);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain('cannot write');
    });

    it('tells its options', async () => {
        const run = await init(['--help']);

        expect(run.code).toBe(EXIT_CODE.passed);
        expect(run.out).toContain('--app');
    });
});
