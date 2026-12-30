import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { commitPaths } from '@mandor/git';
import {
    collectionFingerprint,
    environmentFingerprint,
    fingerprintOf,
    type ImportResource,
    type InteropFormat,
} from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { createWorkspace, PICK_LIMITS, writeRepoTree } from '@mandor/store-fs';
import { vi } from 'vitest';

import { arrivingDocuments } from '../../../src/import/arriving-documents.js';
import { openImports, type Imports } from '../../../src/import/open-imports.js';
import { answerDocument } from '../../../src/import/serve-document-reads.js';
import { fixtureFormat } from '../../interop/fixture-format.js';

export const SHOP_DOOR = { scope: 'collection', workspaceId: 'shop' } as const;

/** A repo with one workspace, all of it committed. */
export async function seedShop(root: string): Promise<void> {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    await commitPaths(root, ['.'], 'seed');
}

type Brought = Pick<ImportResource, 'place' | 'route' | 'name' | 'fields'>;

function resource(sourceId: string, brought: Brought, fingerprint: string): ImportResource {
    return {
        ...brought,
        itemKind: brought.place === 'item' ? 'request' : null,
        origin: { kind: 'postman', sourceId, key: brought.route, fingerprint },
        degradations: [],
    };
}

function collectionOf(name: string): ImportResource {
    const fields = { name };

    return resource(
        name,
        { place: 'collection', route: 'api', name, fields },
        collectionFingerprint(fields),
    );
}

/** A request of the collection of a document; `url` may be what no request holds. */
function request(sourceId: string, name: string, url: unknown): ImportResource {
    const fields = { method: 'GET', url };

    return resource(
        sourceId,
        { place: 'item', route: `api/${name}`, name, fields },
        fingerprintOf({ name, ...fields }),
    );
}

/** An environment a document brings besides its collection, with the values of its variables. */
export function environment(
    sourceId: string,
    name: string,
    values: Readonly<Record<string, string>> = {},
): ImportResource {
    const variables = Object.entries(values).map(([key, value]) => ({
        name: key,
        value,
        enabled: true,
        secret: false,
    }));

    return resource(
        sourceId,
        { place: 'environment', route: name.toLowerCase(), name, fields: { name, variables } },
        environmentFingerprint({ name, variables }),
    );
}

/** A model of a document and a request whose body is that model. */
export function calledModel(
    sourceId: string,
    name: string,
    schema: Record<string, unknown>,
): ImportResource[] {
    const said = { schema: JSON.stringify(schema) };
    const fields = { method: 'POST', url: '/pets', schema: JSON.stringify({ $ref: name }) };

    return [
        resource(
            sourceId,
            { place: 'model', route: name, name, fields: said },
            fingerprintOf({ name, ...said }),
        ),
        resource(
            sourceId,
            { place: 'item', route: 'api/create', name: 'create', fields },
            fingerprintOf({ name: 'create', ...fields }),
        ),
    ];
}

/** The text of a document that brings a collection of this name with these requests. */
export function documentText(
    name: string,
    urls: readonly unknown[] = ['https://example.test/one'],
    more: readonly ImportResource[] = [],
): string {
    const requests = urls.map((url, index) => request(name, `request-${String(index)}`, url));

    return JSON.stringify({
        document: { name },
        resources: [collectionOf(name), ...requests, ...more],
    });
}

/** The text of a document that brings one variable of the origin and nothing else. */
export function globalsText(name: string): string {
    const fields = { variables: [{ name, value: 'us', enabled: true, secret: false }] };
    const globals = resource(
        'globals',
        { place: 'globals', route: '.', name: 'Globals', fields },
        fingerprintOf(fields),
    );

    return JSON.stringify({ document: { name: 'Globals' }, resources: [globals] });
}

export type Desk = {
    imports: Imports;
    logged: string[];
    /** Writes the files under a folder of their own and adds them, answering once read. */
    add: (files: Readonly<Record<string, string>>, door?: ImportDoor) => Promise<ImportRow[]>;
    /** The folder the files of the last add are in. */
    folder: () => string;
    /** Starts every row that is ready and answers the rows once none waits or runs. */
    start: (way?: 'update' | 'replace' | 'copy') => Promise<ImportRow[]>;
    settled: () => Promise<ImportRow[]>;
};

const BUSY: readonly ImportRow['state'][] = ['reading', 'waiting', 'running'];

/** The whole of importing over the repo at `root`, its documents read in the thread of the test. */
export function deskOf(root: string, format: InteropFormat = fixtureFormat): Desk {
    const logged: string[] = [];
    const formats = [format];
    const imports = openImports({
        formats,
        stores: ['request'],
        folderSettings: [],
        importWorker: 'import-worker.js',
        kind: 'sync',
        userDataDir: join(root, '..', 'user-data'),
        language: () => 'en',
        logger: {
            log: (_level, message) => logged.push(message),
            flush: () => Promise.resolve(),
        },
        readers: {
            read: ({ source }, scope) =>
                answerDocument(formats, { source, scope, limits: PICK_LIMITS }),
            close: () => Promise.resolve(),
        },
    });
    let folder = '';

    async function settled(): Promise<ImportRow[]> {
        await vi.waitFor(
            () => {
                if (imports.tray.rows().some((row) => BUSY.includes(row.state))) {
                    throw new Error('still working');
                }
            },
            { timeout: 20_000, interval: 20 },
        );

        return imports.tray.rows();
    }

    return {
        imports,
        logged,
        folder: () => folder,
        settled,
        add: async (files, door = SHOP_DOOR) => {
            folder = join(await mkdtemp(join(tmpdir(), 'mandor-import-')), 'picked');

            for (const [name, text] of Object.entries(files)) {
                await mkdir(dirname(join(folder, name)), { recursive: true });
                await writeFile(join(folder, name), text, 'utf8');
            }

            const arrived = await arrivingDocuments(
                { paths: [folder], texts: [] },
                formats,
                new AbortController().signal,
            );

            imports.tray.add('over' in arrived ? [] : arrived.documents, door, {
                id: 'local',
                root,
            });

            return settled();
        },
        start: (way = 'update') => {
            const ready = imports.tray.rows().filter((row) => row.state === 'ready');

            imports.queue.start(ready.map(({ id }) => ({ id, way })));

            return settled();
        },
    };
}
