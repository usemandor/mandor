import { execFileSync } from 'node:child_process';

import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { expect } from 'vitest';
import type { z } from 'zod';

import type { McpAllow } from '../../../src/mcp/mcp-options.js';
import { mandorMcpServer } from '../../../src/mcp/mcp-server.js';
import { testIo, type TestIo } from './test-io.js';

/** What a tool answered: whether it refused, and its one text. */
type Answer = { isError: boolean; text: string };

/** An agent connected to the server in this process, as a client of the SDK speaks to it. */
export type McpSession = {
    call: (name: string, args?: Record<string, unknown>) => Promise<Answer>;
    /** Calls a tool that must answer, and reads its JSON with `schema`. */
    json: <T>(name: string, args: Record<string, unknown>, schema: z.ZodType<T>) => Promise<T>;
    /** Calls a tool that must refuse, and answers the reason it told the agent. */
    refusal: (name: string, args: Record<string, unknown>) => Promise<string>;
    client: Client;
    test: TestIo;
    close: () => Promise<void>;
};

function textOf(content: readonly { type: string }[]): string {
    return content.map((block) => ('text' in block ? String(block.text) : '')).join('');
}

/** A server started with no `--allow-*`: it reads and writes files, and sends nothing. */
export const NOTHING: McpAllow = { execute: false, secretsEnv: false, scripts: false };

type SessionAsk = {
    repos?: string[];
    origin?: string | null;
    allow?: Partial<McpAllow>;
    /** The environment of the process the server runs in. */
    env?: Record<string, string>;
    /** Whether the program was installed again since the server started. */
    updated?: () => boolean;
    /** The only app whose tools are offered; null offers both. */
    app?: 'request' | 'realtime' | null;
};

/** Serves the origins remembered under `appData`, or the folders in `repos`, to one client. */
export async function startMcpSession(
    appData: string,
    {
        repos = [],
        origin = null,
        allow = {},
        env = {},
        updated = () => false,
        app = null,
    }: SessionAsk = {},
): Promise<McpSession> {
    const test = testIo(['mcp'], { appData, env, updated });
    const server = mandorMcpServer({
        io: test.io,
        app,
        repos,
        origin,
        allow: { ...NOTHING, ...allow },
        ended: new AbortController().signal,
    });
    const client = new Client({ name: 'test-agent', version: '1.0.0' });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();

    await server.connect(serverSide);
    await client.connect(clientSide);

    async function call(name: string, args: Record<string, unknown> = {}): Promise<Answer> {
        const result = await client.callTool({ name, arguments: args });

        return { isError: result.isError === true, text: textOf(result.content) };
    }

    return {
        call,
        json: async (name, args, schema) => {
            const answer = await call(name, args);

            expect(answer.isError, answer.text).toBe(false);

            return schema.parse(JSON.parse(answer.text));
        },
        refusal: async (name, args) => {
            const answer = await call(name, args);

            expect(answer.isError, answer.text).toBe(true);

            return answer.text;
        },
        client,
        test,
        close: async () => {
            await client.close();
            await server.close();
        },
    };
}

/** The subject of the last commit of the repo at `root`. */
export function lastCommit(root: string): string {
    return execFileSync('git', ['log', '-1', '--format=%s'], {
        cwd: root,
        encoding: 'utf8',
    }).trim();
}
