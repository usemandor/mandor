import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { loadRepo, readEnvironment, rememberOrigin, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { userDataOf } from '../../../src/repos/known-repos.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const SPEC = `openapi: 3.0.3
info: { title: Shop, version: 1.0.0 }
servers:
  - url: https://api.shop.test
    description: Production
security: [{ token: [] }]
components:
  securitySchemes:
    token: { type: http, scheme: bearer }
paths:
  /orders:
    get: { summary: List orders, responses: { '200': { description: ok } } }
`;

/** A collection of Postman with one script that reads the API of that app. */
const POSTMAN = JSON.stringify({
    info: {
        name: 'Legacy',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: [
        {
            name: 'Get order',
            request: { method: 'GET', url: 'https://a.test/o' },
            event: [{ listen: 'test', script: { exec: ["pm.test('ok', () => {});"] } }],
        },
    ],
});

const REPORT = z.object({
    dryRun: z.boolean(),
    workspace: z.object({ id: z.string(), name: z.string(), origin: z.string() }),
    scripts: z.looseObject({}).optional(),
});

let fixture: CliFixture;
let session: McpSession;
let spec: string;

async function workspaceNames(root: string = fixture.root): Promise<string[]> {
    const { workspaces } = await loadRepo(root);

    return workspaces.map(({ name }) => name);
}

async function writtenText(): Promise<string> {
    const folder = join(fixture.root, 'workspaces');
    const listed = await readdir(folder, { recursive: true });
    const texts = await Promise.all(
        listed
            .filter((path) => path.endsWith('.yaml'))
            .map((path) => readFile(join(folder, path), 'utf8')),
    );

    return texts.join('');
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SPEC);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('importing a whole contract into a new workspace from an agent', () => {
    it('makes it under the name of the document, with an environment per server', async () => {
        const report = await session.json(
            'import_document',
            { paths: [spec], newWorkspace: '' },
            REPORT,
        );

        expect(report.workspace.name).toBe('Shop');

        const environment = await readEnvironment(fixture.root, report.workspace.id, 'production');

        expect(environment.variables).toContainEqual(
            expect.objectContaining({ name: 'baseUrl', value: 'https://api.shop.test' }),
        );
        expect(await writtenText()).toContain('{{baseUrl}}/orders');
    });

    it('takes the name written', async () => {
        const report = await session.json(
            'import_document',
            { paths: [spec], newWorkspace: 'Storefront' },
            REPORT,
        );

        expect(report.workspace.name).toBe('Storefront');
    });

    it('takes a workspace or a new one, never both and never neither', async () => {
        const both = await session.refusal('import_document', {
            paths: [spec],
            workspace: 'Payments',
            newWorkspace: '',
        });
        const neither = await session.refusal('import_document', { paths: [spec] });

        expect(both).toContain('Pass "workspace" or "newWorkspace", one of the two');
        expect(neither).toContain('Pass "workspace" or "newWorkspace", one of the two');
        expect(await workspaceNames()).not.toContain('Shop');
    });

    it('takes the origin when more than one would take it', async () => {
        const other = join(dirname(fixture.root), 'work');

        await writeRepoTree(other, 'Work');
        await rememberOrigin(userDataOf(fixture.appData, 'request'), {
            id: 'work',
            name: 'Work',
            kind: 'local',
            root: other,
        });

        const refused = await session.refusal('import_document', {
            paths: [spec],
            newWorkspace: '',
        });

        expect(refused).toContain('More than one origin takes it');
        expect(refused).toContain('origin from an agent');

        await session.json(
            'import_document',
            { paths: [spec], newWorkspace: '', origin: 'Work' },
            REPORT,
        );

        expect(await workspaceNames(other)).toContain('Shop');

        await session.json(
            'import_document',
            { paths: [spec], newWorkspace: '', origin: 'Local' },
            REPORT,
        );

        const two = await session.refusal('import_document', { paths: [spec], workspace: 'Shop' });

        expect(two).toContain('origin from an agent');
    });

    it('stays in the origin the server was started for', async () => {
        const bound = await startMcpSession(fixture.appData, { origin: 'Local' });
        const refused = await bound.refusal('import_document', {
            paths: [spec],
            newWorkspace: '',
            origin: 'Work',
        });

        await bound.close();

        expect(refused).toContain('serves only the origin "Local"');
    });

    it('converts the scripts of another app when asked', async () => {
        const collection = join(dirname(fixture.root), 'legacy.json');

        await writeFile(collection, POSTMAN);

        const report = await session.json(
            'import_document',
            { paths: [collection], newWorkspace: '', convertScripts: true },
            REPORT,
        );

        expect(report.scripts).toBeDefined();
        expect(await writtenText()).toContain("mandor.test('ok'");
    });

    it('takes a workspace file of Mandor, which no standing workspace takes', async () => {
        const path = join(dirname(fixture.root), 'payments.mandor.yaml');

        await session.json(
            'export_document',
            { workspace: 'Payments', format: 'mandor', path },
            z.looseObject({}),
        );

        const refused = await session.refusal('import_document', {
            paths: [path],
            workspace: 'Payments',
        });

        expect(refused).toContain('newWorkspace');

        const report = await session.json(
            'import_document',
            { paths: [path], newWorkspace: '' },
            REPORT,
        );

        expect(report.workspace.name).toBe('Payments (2)');
    });
});
