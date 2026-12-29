// `mandor tool`: `tool-command.ts`, with `tool-options.ts`, `tool-input.ts` and `tool-session.ts`.
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
import { runTool } from '../support/tool-run.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await fixture.stop();
});

/** The input of a tool that writes: a collection of this name in the workspace of the fixture. */
function collection(name: string): string {
    return JSON.stringify({ workspace: WORKSPACE, name });
}

describe('running a tool from the command line', () => {
    it('takes its JSON as an argument and writes the answer alone on stdout', async () => {
        const run = await runTool(fixture.appData, ['create_collection', collection('Carts')]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out)).toMatchObject({ committed: true });
        expect(lastCommit(fixture.root)).toContain('Carts');
        expect(run.out).toBe(`${JSON.stringify(JSON.parse(run.out))}\n`);
        expect(run.err).toBe('');
    });

    it('says on stderr that a write stayed out of the history, and still passes', async () => {
        await writeFile(join(fixture.root, '.git', 'index.lock'), '');
        const run = await runTool(fixture.appData, ['create_collection', collection('Locked')]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out)).toMatchObject({ committed: false });
        expect(run.err).toContain('written to disk but not saved to the history');
        expect(run.err).toContain('index.lock');
    });

    it('takes its JSON from a file', async () => {
        const file = join(dirname(fixture.appData), 'input.json');

        await writeFile(file, `\uFEFF${collection('Filed')}`);
        const run = await runTool(fixture.appData, ['create_collection', '--input', file]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(lastCommit(fixture.root)).toContain('Filed');
    });

    it.each([[['-']], [['--input', '-']]])('takes its JSON from stdin with %j', async (args) => {
        const run = await runTool(fixture.appData, ['create_collection', ...args], {
            stdin: () => Promise.resolve(`${collection('Piped')}\r\n`),
        });

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(lastCommit(fixture.root)).toContain('Piped');
    });

    it('runs a tool that needs no input with none', async () => {
        const run = await runTool(fixture.appData, ['list_workspaces']);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.out).toContain('Payments');
    });

    it('indents the answer for a person at a terminal, and not with --json', async () => {
        const out = captured({ live: true });
        const told = await runTool(fixture.appData, ['list_workspaces'], { out });
        const machine = captured({ live: true });

        await runTool(fixture.appData, ['list_workspaces', '--json'], { out: machine });

        expect(told.code, told.err).toBe(EXIT_CODE.passed);
        expect(out.text()).toContain('\n  "workspaces"');
        expect(machine.text().trim().split('\n')).toHaveLength(1);
    });
});

describe('what a tool is handed and cannot take', () => {
    it.each([
        ['{ nope', 'is not JSON'],
        ['[1]', 'a JSON object'],
        ['"text"', 'a JSON object'],
    ])('refuses %s as a command written wrong', async (input, reason) => {
        const run = await runTool(fixture.appData, ['create_collection', input]);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain(reason);
        expect(run.err).toContain('Run "mandor tool --help"');
        expect(run.out).toBe('');
    });

    it('says where to put a JSON that lost its quotes on the way, as Windows PowerShell does', async () => {
        const stripped = await runTool(fixture.appData, ['create_collection', '{name:Carts}']);
        const broken = await runTool(fixture.appData, ['create_collection', '{"name" 1}']);

        expect(stripped.code).toBe(EXIT_CODE.usage);
        expect(stripped.err).toContain('PowerShell');
        expect(stripped.err).toContain('--input <file>');
        expect(broken.err).not.toContain('PowerShell');
    });

    it('names the field a JSON does not meet, and exits 2', async () => {
        const run = await runTool(fixture.appData, [
            'create_collection',
            JSON.stringify({ workspace: WORKSPACE, name: 7, colour: 'red' }),
        ]);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain('name');
        expect(run.err).toContain('colour');
        expect(run.out).toBe('');
    });

    it('says how to hand the JSON when none was and the tool needs one', async () => {
        const run = await runTool(fixture.appData, ['create_collection']);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain('workspace');
        expect(run.err).toContain('--input <file>');
    });

    it.each([
        [['list_workspaces', '{}', '{}'], 'one JSON'],
        [['list_workspaces', '{}', '--input', 'x.json'], 'not both'],
        [['list_workspaces', '--input', 'no-such-file.json'], 'cannot read'],
        [['--input', '-'], 'Name the tool'],
    ])('refuses %j', async (args, reason) => {
        const run = await runTool(fixture.appData, args);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain(reason);
    });
});

describe('the code a tool leaves', () => {
    it('is 3 when the tool refuses, with its reason on stderr and nothing on stdout', async () => {
        const run = await runTool(fixture.appData, ['get_item', '{"id":"payments/orders/none"}']);

        expect(run.code).toBe(EXIT_CODE.refused);
        expect(run.err).toContain('payments/orders/none');
        expect(run.out).toBe('');
    });

    it('is 1 when what was sent did not pass, with the answer on stdout', async () => {
        await fixture.request('orders/list', {
            name: 'List',
            url: '{{baseUrl}}/echo',
            ...onResponse("mandor.test('fails', () => { throw new Error('no'); });"),
        });
        const run = await runTool(fixture.appData, [
            'send_request',
            '{"id":"payments/orders/list"}',
            '--allow-execute',
            '--allow-scripts',
        ]);

        expect(run.code, run.err).toBe(EXIT_CODE.failed);
        expect(JSON.parse(run.out)).toMatchObject({ passed: false });
    });

    it('is 0 when what was sent passed', async () => {
        const run = await runTool(fixture.appData, [
            'run_collection',
            '{"id":"payments/orders"}',
            '--allow-execute',
        ]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out)).toMatchObject({ passed: true });
    });
});

describe('the reach of the command', () => {
    it('serves only the folder handed with --repo, committing nothing', async () => {
        const run = await runTool(fixture.appData, [
            'create_collection',
            collection('Handed'),
            '--repo',
            fixture.root,
        ]);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(JSON.parse(run.out)).toMatchObject({ committed: false });
    });

    it.each([
        [['--repo', 'no-such-folder'], 'No repo in'],
        [['--origin', 'Nobody'], 'No origin is named'],
        [['--allow-scripts'], 'add --allow-execute'],
    ])('refuses %j as mandor mcp does', async (args, reason) => {
        const run = await runTool(fixture.appData, ['list_workspaces', ...args]);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain(reason);
    });
});
