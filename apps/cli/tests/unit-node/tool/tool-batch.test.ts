// `mandor tool --batch`: `tool-batch.ts`, with `tool-options.ts`, `exit-code-of.ts` and
// `cli/lines-of.ts`.
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';

import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import {
    type CliFixture,
    onResponse,
    seedOrders,
    startCliFixture,
    WORKSPACE,
} from '../support/cli-fixture.js';
import { lastCommit } from '../support/mcp-session.js';
import { captured } from '../support/test-io.js';
import { runTool, type ToolRun } from '../support/tool-run.js';

const ANSWER = z.strictObject({
    line: z.number(),
    ok: z.boolean(),
    value: z.unknown().optional(),
    error: z.string().optional(),
});

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await fixture.stop();
});

function call(tool: string, input?: Record<string, unknown>): string {
    return JSON.stringify({ tool, ...(input === undefined ? {} : { input }) });
}

function collection(name: string): string {
    return call('create_collection', { workspace: WORKSPACE, name });
}

function answers(out: string): z.infer<typeof ANSWER>[] {
    return out
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => ANSWER.parse(JSON.parse(line)));
}

/** A stdin that holds these chunks and ends. */
function piped(...chunks: (string | Buffer)[]): PassThrough {
    const input = new PassThrough();

    for (const chunk of chunks) {
        input.write(chunk);
    }

    input.end();

    return input;
}

async function batch(lines: readonly string[], ...flags: string[]): Promise<ToolRun> {
    const input = piped(`${lines.join('\n')}\n`);

    return runTool(fixture.appData, ['--batch', '-', ...flags], { stdinStream: () => input });
}

describe('a batch of calls', () => {
    it('says on stderr that a write of a line stayed out of the history', async () => {
        await writeFile(join(fixture.root, '.git', 'index.lock'), '');
        const run = await batch([collection('Locked')]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.err).toContain('written to disk but not saved to the history');
    });

    it('runs each line in order and answers one line of JSON for each', async () => {
        const run = await batch([
            collection('Carts'),
            call('create_request', { parent: 'payments/orders', name: 'Empty' }),
            call('list_workspaces'),
        ]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(answers(run.out).map(({ line, ok }) => [line, ok])).toEqual([
            [1, true],
            [2, true],
            [3, true],
        ]);
        expect(answers(run.out)[1]?.value).toMatchObject({ committed: true });
        expect(lastCommit(fixture.root)).toContain('Empty');
        expect(run.err).toBe('');
    });

    it('goes on after a line that fails, telling why, and leaves the code of the first', async () => {
        const run = await batch([
            '{ nope',
            '{"input":{}}',
            call('lst_items'),
            call('send_request', { id: 'payments/orders/list' }),
            call('create_request', {}),
            call('get_item', { id: 'payments/orders/none' }),
            collection('After'),
        ]);
        const told = answers(run.out);
        const reasons = [
            /not JSON/u,
            /"tool"/u,
            /Did you mean "list_items"/u,
            /send_request needs --allow-execute/u,
            /Input validation error/u,
            /payments\/orders\/none/u,
        ];

        expect(run.code, run.err).toBe(EXIT_CODE.usage);
        expect(told.map(({ ok }) => ok)).toEqual([false, false, false, false, false, false, true]);
        reasons.forEach((reason, at) => {
            expect(told[at]?.error).toMatch(reason);
        });
        expect(fixture.received).toEqual([]);
        expect(lastCommit(fixture.root)).toContain('After');
    });

    it('ends with 3 when the first line that fails is one the tool refused', async () => {
        const run = await batch([call('get_item', { id: 'payments/orders/none' }), '{ nope']);

        expect(run.code, run.err).toBe(EXIT_CODE.refused);
        expect(answers(run.out)).toHaveLength(2);
    });

    it('stops at the first line that fails with --stop-on-error', async () => {
        const run = await batch(
            [collection('One'), '{ nope', collection('Two')],
            '--stop-on-error',
        );

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(answers(run.out).map(({ line }) => line)).toEqual([1, 2]);
        expect(lastCommit(fixture.root)).toContain('One');
    });

    it('counts a run that did not pass as a failure, its answer told whole', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.test('fails', () => { throw new Error('no'); });"),
        });
        const run = await batch(
            [call('run_collection', { id: 'payments/orders' }), call('list_workspaces')],
            '--stop-on-error',
            '--allow-execute',
            '--allow-scripts',
        );

        expect(run.code, run.err).toBe(EXIT_CODE.failed);
        expect(answers(run.out).map(({ line, ok }) => [line, ok])).toEqual([[1, true]]);
        expect(answers(run.out)[0]?.value).toMatchObject({ passed: false });
    });

    it('reads a file, skipping blank lines and numbering each answer as its line', async () => {
        const file = join(dirname(fixture.appData), 'batch.jsonl');
        const line = call('list_workspaces');

        await writeFile(file, `\uFEFF${line}\r\n\r\n  \r\n${line}`);
        const run = await runTool(fixture.appData, ['--batch', file]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(answers(run.out).map(({ line: at }) => at)).toEqual([1, 4]);
    });

    it('joins a line that arrives in pieces, a letter cut in two among them', async () => {
        const bytes = Buffer.from(`${collection('Café')}\n`);
        const cut = bytes.indexOf(0xc3) + 1;
        const input = piped(bytes.subarray(0, cut), bytes.subarray(cut));
        const run = await runTool(fixture.appData, ['--batch', '-'], { stdinStream: () => input });

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(lastCommit(fixture.root)).toContain('Café');
    });
});

describe('a batch cut by Ctrl+C', () => {
    it('answers each line as it comes, and runs none after the cut', async () => {
        const controller = new AbortController();
        const input = new PassThrough();
        const out = captured();
        const { promise: first, resolve: heard } = Promise.withResolvers<undefined>();
        const running = runTool(fixture.appData, ['--batch', '-'], {
            stdinStream: () => input,
            signal: controller.signal,
            out: {
                ...out,
                write: (text) => {
                    out.write(text);
                    heard(undefined);
                },
            },
        });

        input.write(`${collection('Kept')}\n`);
        await first;
        controller.abort();
        input.end(`${collection('Never')}\n`);
        const run = await running;

        expect(run.code).toBe(EXIT_CODE.cancelled);
        expect(answers(out.text()).map(({ line }) => line)).toEqual([1]);
        expect(run.err).toContain('Cancelled');
        expect(lastCommit(fixture.root)).toContain('Kept');
    });

    it('cuts the call in flight and runs none after it', async () => {
        await fixture.request('orders/slow', { name: 'Slow', url: '{{baseUrl}}/slow' });
        const controller = new AbortController();
        const lines = [call('send_request', { id: 'payments/orders/slow' }), collection('Never')];
        const input = piped(`${lines.join('\n')}\n`);
        const running = runTool(fixture.appData, ['--batch', '-', '--allow-execute'], {
            stdinStream: () => input,
            signal: controller.signal,
        });

        await fixture.arrived('/slow');
        controller.abort();
        const run = await running;

        expect(run.code, run.err).toBe(EXIT_CODE.cancelled);
        expect(answers(run.out).length).toBeLessThan(2);
        expect(run.err).toContain('Cancelled at line 1');
        expect(lastCommit(fixture.root)).not.toContain('Never');
    });
});

describe('a batch written wrong', () => {
    it.each([
        [['list_workspaces', '--batch', '-'], 'in each line'],
        [['--batch', '-', '--input', 'x.json'], 'in each line'],
        [['--stop-on-error'], 'only with --batch'],
        [['--batch', 'no-such-file.jsonl'], 'cannot read'],
        [['--batch', '.'], 'takes a file'],
    ])('refuses %j and runs nothing', async (args, reason) => {
        const run = await runTool(fixture.appData, args);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain(reason);
        expect(run.out).toBe('');
    });
});
