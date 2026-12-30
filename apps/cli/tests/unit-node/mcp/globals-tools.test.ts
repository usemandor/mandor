import { readFile, writeFile } from 'node:fs/promises';

import { globalsFile, readGlobals } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const WHERE = { origin: 'Local', app: 'request' };
const GLOBALS = z.object({
    hash: z.string(),
    variables: z.array(z.record(z.string(), z.unknown())),
});
const WRITTEN = z.object({ hash: z.string(), committed: z.boolean() });

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function read(): Promise<z.infer<typeof GLOBALS>> {
    return session.json('get_globals', WHERE, GLOBALS);
}

describe('the globals an agent writes', () => {
    it('writes some by name, a secret without a value, and commits them', async () => {
        const { hash } = await read();
        const set = [
            { name: 'apiUrl', value: 'https://api.test' },
            { name: 'apiKey', secret: true },
        ];
        const written = await session.json(
            'update_globals',
            { ...WHERE, expectedHash: hash, set },
            WRITTEN,
        );
        const removed = await session.json(
            'update_globals',
            { ...WHERE, expectedHash: written.hash, set: [{ name: 'region', value: 'eu' }] },
            WRITTEN,
        );

        await session.json(
            'update_globals',
            { ...WHERE, expectedHash: removed.hash, remove: ['region'] },
            WRITTEN,
        );

        expect((await readGlobals(fixture.root)).variables).toEqual([
            { name: 'apiUrl', value: 'https://api.test', enabled: true, secret: false },
            { name: 'apiKey', value: '', enabled: true, secret: true },
        ]);
        expect((await read()).variables[1]).toEqual({
            name: 'apiKey',
            secret: true,
            enabled: true,
        });
        expect(lastCommit(fixture.root)).toBe('update globals');
    });

    it('writes nothing over a file saved since, nor the value of a secret', async () => {
        const { hash } = await read();

        await writeFile(globalsFile(fixture.root), 'variables: []\n');

        const stale = await session.refusal('update_globals', {
            ...WHERE,
            expectedHash: hash,
            set: [{ name: 'a', value: 'b' }],
        });
        const secret = await session.refusal('update_globals', {
            ...WHERE,
            expectedHash: (await read()).hash,
            set: [{ name: 'token', value: 'sk-live', secret: true }],
        });

        expect(stale).toContain('changed since');
        expect(secret).toContain('without a value');
        expect(await readFile(globalsFile(fixture.root), 'utf8')).toBe('variables: []\n');
    });

    it('writes nothing over a secret typed by hand, and never says it', async () => {
        const typed =
            'variables:\n  - name: token\n    value: typed-by-hand\n    enabled: true\n    secret: true\n';

        await writeFile(globalsFile(fixture.root), typed);

        const listed = await session.call('get_globals', WHERE);
        const answer = await session.refusal('update_globals', {
            ...WHERE,
            expectedHash: (await read()).hash,
            set: [{ name: 'region', value: 'eu' }],
        });

        expect(answer).toContain('"token"');
        expect(answer).toContain('open Mandor');
        expect(`${answer}${listed.text}`).not.toContain('typed-by-hand');
        expect(await readFile(globalsFile(fixture.root), 'utf8')).toBe(typed);
    });
});
