import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { WORKSPACE_CONTRACT_REVISION } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { MAIN_USAGE, SCHEMA_USAGE } from '../../../src/cli/usage.js';
import { type TestIo, testIo } from '../support/test-io.js';
import { publishedSchemaText } from '../support/workspace-corpus.js';

let folder: string;

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-schema-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

async function run(argv: string[], fields: Parameters<typeof testIo>[1] = {}) {
    const ran: TestIo = testIo(argv, fields);

    return { ...ran, code: await runMandor(ran.io) };
}

describe('mandor schema', () => {
    it('prints the JSON Schema the format publishes, byte for byte, and nothing else', async () => {
        const { code, out, err } = await run(['schema']);

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toBe(publishedSchemaText());
        expect(err.text()).toBe('');
    });

    it('writes it to the file of --out, in a folder it makes, and says where', async () => {
        const path = join(folder, 'editor', 'workspace.schema.json');
        const { code, out } = await run(['schema', '--out', path]);

        expect(code).toBe(EXIT_CODE.passed);
        expect(await readFile(path, 'utf8')).toBe(publishedSchemaText());
        expect(out.text()).toBe(
            `Wrote the schema of the workspace file, contract ${WORKSPACE_CONTRACT_REVISION}, to ${path}.\n`,
        );
    });

    it('prints its help, and exits 0', async () => {
        const { code, out } = await run(['schema', '--help']);

        expect(code).toBe(EXIT_CODE.passed);
        expect(out.text()).toBe(SCHEMA_USAGE);
    });

    it('is listed in the help of the program, beside validate', () => {
        expect(MAIN_USAGE).toContain('schema [--out]');
        expect(MAIN_USAGE).toContain('validate <path>');
    });

    it.each([
        ['a file it does not take', ['a.yaml'], /^error: Unexpected argument 'a\.yaml'/mu],
        ['an option it lacks', ['--format', 'json'], /^error: Unknown option '--format'/mu],
        ['an --out with no file', ['--out'], /^error: Option '--out[^\n]*argument missing/mu],
    ])(
        'is a command written wrong with %s: it exits 2 and points at its help',
        async (_name, args, message) => {
            const { code, out, err } = await run(['schema', ...args]);

            expect(code).toBe(EXIT_CODE.usage);
            expect(out.text()).toBe('');
            expect(err.text()).toMatch(message);
            expect(err.text()).toMatch(/Run "mandor schema --help" for its options\.\n$/u);
        },
    );

    it('exits 2, and says which file, when --out cannot be written', async () => {
        const blocker = join(folder, 'blocker');

        await writeFile(blocker, 'not a folder');

        const path = join(blocker, 'workspace.schema.json');
        const { code, out, err } = await run(['schema', '--out', path]);

        expect(code).toBe(EXIT_CODE.usage);
        expect(out.text()).toBe('');
        expect(err.text()).toContain(`schema cannot write "${path}".`);
    });

    it('exits as cancelled, and writes nothing, when it was cut before it wrote', async () => {
        const path = join(folder, 'workspace.schema.json');
        const { code, out } = await run(['schema', '--out', path], {
            signal: AbortSignal.abort(),
        });

        expect(code).toBe(EXIT_CODE.cancelled);
        expect(out.text()).toBe('');
        expect(await readdir(folder)).toEqual([]);
    });

    it('replaces the file it finds, and leaves what is beside it', async () => {
        const path = join(folder, 'workspace.schema.json');
        const beside = join(folder, 'beside.txt');

        await writeFile(path, 'old');
        await writeFile(beside, 'mine');
        await run(['schema', '--out', path]);

        expect(await readFile(path, 'utf8')).toBe(publishedSchemaText());
        expect(await readFile(beside, 'utf8')).toBe('mine');
    });
});
