// What `mandor tool` tells of the tools: `tool-catalog.ts`, `tool-list.ts`, `tool-help.ts` and
// `tool-usage.ts`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import { MAIN_USAGE } from '../../../src/cli/usage.js';
import { TOOL_USAGE } from '../../../src/tool/tool-usage.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { startMcpSession } from '../support/mcp-session.js';
import { runTool } from '../support/tool-run.js';

const LISTED = z.array(
    z.object({
        name: z.string(),
        title: z.string(),
        description: z.string(),
        inputSchema: z.record(z.string(), z.unknown()),
        requires: z.string().nullable(),
    }),
);

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

async function listed(...flags: string[]): Promise<z.infer<typeof LISTED>> {
    const run = await runTool(fixture.appData, ['--json', ...flags]);

    expect(run.code, run.err).toBe(EXIT_CODE.passed);

    return LISTED.parse(JSON.parse(run.out));
}

/** What an agent connected over MCP is offered, started with the same permission. */
async function offered(execute: boolean) {
    const session = await startMcpSession(fixture.appData, { allow: { execute } });
    const { tools } = await session.client.listTools();

    await session.close();

    return tools;
}

describe('the list of tools', () => {
    it.each([
        [[], false],
        [['--allow-execute'], true],
        [['--permission', 'send'], true],
    ])('is the one of the MCP server, with %j', async (flags, execute) => {
        const runnable = (await listed(...flags)).filter(({ requires }) => requires === null);
        const tools = await offered(execute);

        expect(runnable.map(({ name, inputSchema }) => ({ name, inputSchema }))).toEqual(
            tools.map(({ name, inputSchema }) => ({ name, inputSchema })),
        );
    });

    it('tells which tools need a flag that was not written', async () => {
        const gated = (await listed()).filter(({ requires }) => requires !== null);

        expect(gated.map(({ name, requires }) => [name, requires])).toEqual([
            ['send_request', '--allow-execute'],
            ['run_collection', '--allow-execute'],
            ['test_connection', '--allow-execute'],
        ]);
    });

    /** The one flag the message of a gated tool names is the one that gates: no other adds tools. */
    it('gains no tool from the flags of secrets and scripts', async () => {
        const all = await listed('--allow-execute', '--allow-scripts', '--allow-secrets-env');
        const executing = await listed('--allow-execute');

        expect(all.map(({ name }) => name)).toEqual(executing.map(({ name }) => name));
    });

    it('reads for a person, one tool a line, the gated ones marked', async () => {
        const run = await runTool(fixture.appData, []);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.out).toMatch(/\n {2}list_workspaces +List workspaces\n/u);
        expect(run.out).toMatch(/\n {2}send_request +Send a request \(needs --allow-execute\)\n/u);
        expect(run.out).toContain('mandor tool <name> --help');
    });
});

describe('the help of a tool', () => {
    it('tells its description and each field of its input, readably', async () => {
        const run = await runTool(fixture.appData, ['create_request', '--help']);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.out).toContain('create_request - Create a request');
        expect(run.out).toMatch(/\n {2}parent {2}string, required\n/u);
        expect(run.out).toMatch(/\n {2}name {2}string, required\n/u);
        expect(run.out).toMatch(/\n {2}url {2}string\n {6}May hold variables/u);
        expect(run.out).not.toContain('additionalProperties');
        expect(run.out).not.toContain('Needs');
    });

    it('tells the flag a gated tool needs', async () => {
        const run = await runTool(fixture.appData, ['send_request', '-h']);

        expect(run.code, run.err).toBe(EXIT_CODE.passed);
        expect(run.out).toContain('Needs: --allow-execute');
    });

    it('hands a program the schema as it is, with --json', async () => {
        const run = await runTool(fixture.appData, ['get_item', '--help', '--json']);
        const [item] = (await offered(false)).filter(({ name }) => name === 'get_item');

        expect(JSON.parse(run.out)).toMatchObject({
            name: 'get_item',
            inputSchema: item?.inputSchema,
            requires: null,
        });
    });

    /** A schema the help cannot read shows only for its own tool: each is asked for. */
    it('is there for every tool of the catalog, readably and as JSON', async () => {
        const names = (await listed()).map(({ name }) => name);
        const told = await Promise.all(
            names.flatMap((name) =>
                [[], ['--json']].map(async (flags) => {
                    const run = await runTool(fixture.appData, [name, '--help', ...flags]);

                    return { name, flags, code: run.code, out: run.out, err: run.err };
                }),
            ),
        );

        expect(names).toContain('save_example');
        expect(told.filter(({ name, code, out }) => code !== 0 || !out.includes(name))).toEqual([]);
    });

    it('is the help of the command when no tool is named', async () => {
        const run = await runTool(fixture.appData, ['--help']);

        expect(run).toEqual({ code: EXIT_CODE.passed, out: TOOL_USAGE, err: '' });
        expect(MAIN_USAGE).toContain('tool [name]');
    });
});

describe('a name that is no tool to run', () => {
    it.each([['lst_items'], ['list_items_']])('suggests the one %s resembles', async (name) => {
        const run = await runTool(fixture.appData, [name]);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain(`No tool is named "${name}". Did you mean "list_items"?`);
    });

    it('suggests none when the name resembles no tool', async () => {
        const run = await runTool(fixture.appData, ['zzzzzzzz', '--help']);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain('No tool is named "zzzzzzzz". "mandor tool" lists them.');
    });

    it('names the flag of a tool that is there but not allowed, and sends nothing', async () => {
        const run = await runTool(fixture.appData, ['send_request', '{"id":"payments/a"}']);

        expect(run.code).toBe(EXIT_CODE.usage);
        expect(run.err).toContain('send_request needs --allow-execute');
        expect(fixture.received).toEqual([]);
    });
});
