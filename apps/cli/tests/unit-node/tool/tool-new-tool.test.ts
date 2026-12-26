// A tool registered in the server and nowhere else must be a tool of the command line.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { EXIT_CODE } from '../../../src/cli/exit-code.js';
import type * as McpServerModule from '../../../src/mcp/mcp-server.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { runTool } from '../support/tool-run.js';

vi.mock('../../../src/mcp/mcp-server.js', async (original) => {
    const real = await original<typeof McpServerModule>();

    return {
        mandorMcpServer: (context: Parameters<typeof real.mandorMcpServer>[0]) => {
            const server = real.mandorMcpServer(context);

            server.registerTool(
                'brand_new',
                { title: 'Brand new', inputSchema: z.strictObject({ word: z.string() }) },
                ({ word }) => ({ content: [{ type: 'text', text: JSON.stringify({ word }) }] }),
            );

            return server;
        },
    };
});

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

describe('a tool the server gains', () => {
    it('is listed, explained and run by the command line with nothing else written', async () => {
        const list = await runTool(fixture.appData, []);
        const help = await runTool(fixture.appData, ['brand_new', '--help']);
        const run = await runTool(fixture.appData, ['brand_new', '{"word":"hi"}']);

        expect(list.out).toContain('brand_new');
        expect(help.out).toContain('word  string, required');
        expect(run).toEqual({ code: EXIT_CODE.passed, out: '{"word":"hi"}\n', err: '' });
    });
});
