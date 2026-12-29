import { execFileSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { globalsFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';
import { SHOP_OPENAPI } from '../support/shop-openapi.js';

let fixture: CliFixture;
let session: McpSession;
let spec: string;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SHOP_OPENAPI);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const REPORT = z.object({ document: z.string(), dryRun: z.boolean(), committed: z.boolean() });

describe('importing a document from an agent', () => {
    /** The same import as `mandor import` and the window: one plan, one commit, one report. */
    it('imports into a workspace and answers the report mandor import prints with --json', async () => {
        const report = await session.json(
            'import_document',
            { paths: [spec], workspace: 'Payments' },
            REPORT,
        );

        expect(report).toEqual(
            expect.objectContaining({ document: 'Shop', dryRun: false, committed: true }),
        );
        expect((await session.call('list_items', { workspace: 'Payments' })).text).toContain(
            'List orders',
        );
        expect(lastCommit(fixture.root)).toBe('import document Shop');
    });

    it('tells what it would do and writes nothing on a dry run', async () => {
        const report = await session.json(
            'import_document',
            { paths: [spec], workspace: 'Payments', dryRun: true },
            REPORT,
        );

        expect(report).toEqual(expect.objectContaining({ dryRun: true, committed: false }));
        expect((await session.call('list_items', { workspace: 'Payments' })).text).not.toContain(
            'List orders',
        );
    });

    it('refuses a document the app of the workspace does not import, saying what it takes', async () => {
        const answer = await session.call('import_document', { paths: [spec], workspace: 'Chat' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('It imports AsyncAPI.');
    });

    it('refuses a call with no document', async () => {
        const answer = await session.call('import_document', { paths: [], workspace: 'Payments' });

        expect(answer.isError).toBe(true);
    });
});

/** A file of Postman with variables and no values: `token` is a secret. */
function postmanVariables(scope: 'environment' | 'globals', ...keys: string[]): string {
    const values = keys.map((key) => ({
        key,
        value: '',
        enabled: true,
        type: key === 'token' ? 'secret' : 'default',
    }));

    return JSON.stringify({
        id: scope,
        name: 'Prod',
        values,
        _postman_variable_scope: scope,
    });
}

/** Writes by hand a value into the secret of a file, as a person with an editor would. */
async function typeSecret(file: string): Promise<string> {
    const text = await readFile(file, 'utf8');
    const typed = text.replace(/(- name: token\n\s+value: )[^\n]*/, '$1typed-by-hand');

    expect(typed).toContain('typed-by-hand');
    await writeFile(file, typed);

    return typed;
}

async function environmentFiles(): Promise<string[]> {
    const listed = await readdir(join(fixture.root, 'workspaces'), { recursive: true });

    return listed
        .filter((path) => path.includes('environments') && path.endsWith('.yaml'))
        .map((path) => join(fixture.root, 'workspaces', path));
}

function history(): string {
    return execFileSync('git', ['log', '-p', '--all'], { cwd: fixture.root, encoding: 'utf8' });
}

async function refused(path: string): Promise<string> {
    const answer = await session.call('import_document', {
        paths: [path],
        workspace: 'Payments',
    });

    expect(answer.isError).toBe(true);
    expect(answer.text).not.toContain('typed-by-hand');
    expect(history()).not.toContain('typed-by-hand');

    return answer.text;
}

/** An import writes over files and saves them: a value only the file has is at stake. */
describe('importing where a secret was typed by hand', () => {
    async function imports(text: string): Promise<string> {
        const path = join(dirname(fixture.root), 'variables.json');

        await writeFile(path, text);
        await session.json('import_document', { paths: [path], workspace: 'Payments' }, REPORT);

        return path;
    }

    async function typedEnvironment(): Promise<{ path: string; file: string; typed: string }> {
        const path = await imports(postmanVariables('environment', 'token'));
        const file = (await environmentFiles()).find((name) => !name.endsWith('local.yaml')) ?? '';

        return { path, file, typed: await typeSecret(file) };
    }

    it('writes nothing over the environment it would rewrite', async () => {
        const { path, file, typed } = await typedEnvironment();

        await writeFile(path, postmanVariables('environment', 'token', 'base'));

        expect(await refused(path)).toContain('typed by hand');
        expect(await readFile(file, 'utf8')).toBe(typed);
    });

    it('leaves an environment it does not write as it is, and out of the history', async () => {
        const { file, typed } = await typedEnvironment();

        await session.json('import_document', { paths: [spec], workspace: 'Payments' }, REPORT);

        expect(lastCommit(fixture.root)).toBe('import document Shop');
        expect(history()).not.toContain('typed-by-hand');
        expect(await readFile(file, 'utf8')).toBe(typed);
    });

    it('writes nothing over the globals', async () => {
        const path = await imports(postmanVariables('globals', 'token'));
        const typed = await typeSecret(globalsFile(fixture.root));

        await writeFile(path, postmanVariables('globals', 'token', 'base'));

        expect(await refused(path)).toContain('typed by hand');
        expect(await readFile(globalsFile(fixture.root), 'utf8')).toBe(typed);
    });
});
