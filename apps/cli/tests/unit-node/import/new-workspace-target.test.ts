import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import { loadRepo, readEnvironment, rememberOrigin, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { userDataOf } from '../../../src/repos/known-repos.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

const SPEC = `openapi: 3.0.3
info: { title: Shop, version: 1.0.0 }
servers:
  - url: https://api.shop.test
    description: Production
  - url: https://staging.shop.test
    description: Staging
security: [{ token: [] }]
components:
  securitySchemes:
    token: { type: http, scheme: bearer }
paths:
  /orders:
    get: { summary: List orders, responses: { '200': { description: ok } } }
`;

const EVENTS = `asyncapi: 3.0.0
info: { title: Events, version: 1.0.0 }
servers:
  live: { host: live.test, protocol: wss }
channels:
  orders: { address: orders, messages: { made: { payload: { type: object } } } }
operations:
  send: { action: send, channel: { $ref: '#/channels/orders' } }
`;

let fixture: CliFixture;
let spec: string;

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(['import', ...argv], { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

async function workspaceNames(root: string): Promise<string[]> {
    const { workspaces } = await loadRepo(root);

    return workspaces.map(({ name }) => name);
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SPEC);
});

afterEach(async () => {
    await fixture.stop();
});

describe('mandor import --new-workspace', () => {
    it('makes a workspace with an environment per server, saved as one change', async () => {
        const { code, out } = await run(spec, '--new-workspace');
        const { workspaces } = await loadRepo(fixture.root);
        const made = workspaces.find(({ name }) => name === 'Shop');

        expect(code).toBe(0);
        expect(out.text()).toContain('into Shop (Request) · Local');
        expect(made?.kind).toBe('sync');

        const folder = join(fixture.root, 'workspaces', made?.id ?? '', 'collections');
        const listed = await readdir(folder, { recursive: true });
        const texts = await Promise.all(
            listed
                .filter((path) => path.endsWith('.yaml'))
                .map((path) => readFile(join(folder, path), 'utf8')),
        );

        expect(texts.join('')).toContain('{{baseUrl}}/orders');

        const environment = await readEnvironment(fixture.root, made?.id ?? '', 'production');

        expect(environment.variables).toContainEqual(
            expect.objectContaining({ name: 'baseUrl', value: 'https://api.shop.test' }),
        );
        expect(
            execFileSync('git', ['status', '--porcelain'], { cwd: fixture.root, encoding: 'utf8' }),
        ).toBe('');
    });

    it('takes the name written, and never one that is taken', async () => {
        await run(spec, '--new-workspace', 'Payments');

        expect(await workspaceNames(fixture.root)).toContain('Payments (2)');
    });

    it('names it after the folder its file sits in, as the window does', async () => {
        const picked = join(dirname(fixture.root), 'picked');

        await mkdir(join(picked, 'contracts'), { recursive: true });
        await writeFile(join(picked, 'contracts', 'shop.yaml'), SPEC);
        await run(picked, '--new-workspace');

        expect(await workspaceNames(fixture.root)).toContain('contracts');
    });

    it('makes it in the app that reads the document', async () => {
        await initRepo(fixture.realtimeRoot);
        await writeFile(spec, EVENTS);

        const { code, out } = await run(spec, '--new-workspace');

        expect(code).toBe(0);
        expect(out.text()).toContain('into Events (Realtime)');
        expect(await workspaceNames(fixture.realtimeRoot)).toContain('Events');
        expect(await workspaceNames(fixture.root)).not.toContain('Events');
    });

    it('writes nothing on a dry run, not even the workspace', async () => {
        const { code, out } = await run(spec, '--new-workspace', '--dry-run');

        expect(code).toBe(0);
        expect(out.text()).toContain('Shop (Request)');
        expect(await workspaceNames(fixture.root)).not.toContain('Shop');
    });

    it('does not guess between two origins that would take it', async () => {
        const other = join(dirname(fixture.root), 'work');

        await writeRepoTree(other, 'Work');
        await rememberOrigin(userDataOf(fixture.appData, 'request'), {
            id: 'work',
            name: 'Work',
            kind: 'local',
            root: other,
        });

        const two = await run(spec, '--new-workspace');

        expect(two.code).not.toBe(0);
        expect(two.err.text()).toContain('--origin');

        const named = await run(spec, '--new-workspace', '--origin', 'Work');

        expect(named.code).toBe(0);
        expect(await workspaceNames(other)).toContain('Shop');
    });

    it('passes over a folder handed with --repo that holds the other app', async () => {
        const { code, err } = await run(spec, '--new-workspace', '--repo', fixture.realtimeRoot);

        expect(code).not.toBe(0);
        expect(err.text()).toContain('workspaces of the other app');
    });
});
