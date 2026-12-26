import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { fingerprintOf, type ImportResource } from '@mandor/interop-core';
import type { ImportRow } from '@mandor/ipc';
import { environmentSecretKey } from '@mandor/runner';
import { globalsSecretKey } from '@mandor/vars';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readSecret } from '../../src/origin/secret-store.js';
import { tempRepo } from '../repo/support/temp-repo.js';
import { deskOf, documentText, seedShop, type Desk } from './support/landing.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();
const DOOR = { scope: 'workspace' } as const;

let desk: Desk;

beforeEach(async () => {
    await seedShop(repo.root());
    // The app's folder of user data is there before anything is imported.
    await mkdir(join(repo.root(), '..', 'user-data'), { recursive: true });
    desk = deskOf(repo.root());
});

function variable(name: string, value: string, secret = true) {
    return { name, value, enabled: true, secret };
}

function brought(
    place: 'environment' | 'globals',
    variables: readonly ReturnType<typeof variable>[],
): ImportResource {
    const fields = { name: 'Prod', variables };

    return {
        place,
        itemKind: null,
        route: place === 'globals' ? '.' : 'prod',
        name: 'Prod',
        fields,
        origin: {
            kind: 'postman',
            sourceId: place,
            key: place,
            fingerprint: fingerprintOf(fields),
        },
        degradations: [],
    };
}

function document(resource: ImportResource): Record<string, string> {
    return { 'pasarela.json': documentText('Pasarela', ['https://example.test/one'], [resource]) };
}

async function imported(resource: ImportResource): Promise<ImportRow> {
    await desk.add(document(resource), DOOR);
    const rows = await desk.start();
    const row = rows.at(-1);

    if (row?.landed === undefined || row.landed === null) {
        throw new Error(`the document should land: ${JSON.stringify(row)}`);
    }

    return row;
}

function kept(row: ImportRow, name: string): Promise<string | null> {
    const place = {
        repo: 'local',
        workspaceId: row.landed?.workspaceId ?? '',
        environmentId: 'prod',
    };

    return readSecret(join(repo.root(), '..', 'user-data'), environmentSecretKey(place, name));
}

function environmentFileText(row: ImportRow): Promise<string> {
    const workspace = join(repo.root(), 'workspaces', row.landed?.workspaceId ?? '');

    return readFile(join(workspace, 'environments', 'prod.yaml'), 'utf8');
}

describe('a secret variable of an imported document', () => {
    it('does not cross to the window in the rows of the list', async () => {
        const rows = await desk.add(
            document(brought('environment', [variable('token', 'shh-value')])),
            DOOR,
        );

        expect(rows).toMatchObject([{ state: 'ready' }]);
        expect(JSON.stringify(rows)).not.toContain('shh-value');
        expect(JSON.stringify(await desk.start())).not.toContain('shh-value');
    });

    it('keeps its value in the store and writes the file without it', async () => {
        const row = await imported(
            brought('environment', [
                variable('token', 'shh-value'),
                variable('base', 'plain', false),
            ]),
        );

        await expect(kept(row, 'token')).resolves.toBe('shh-value');
        await expect(environmentFileText(row)).resolves.not.toContain('shh-value');
        await expect(environmentFileText(row)).resolves.toContain('plain');
    });

    it('keeps nothing of a document that was never started', async () => {
        await desk.add(document(brought('globals', [variable('token', 'shh-value')])), DOOR);

        await expect(
            readSecret(join(repo.root(), '..', 'user-data'), globalsSecretKey('local', 'token')),
        ).resolves.toBeNull();
    });

    it('keeps a value of the globals, under the key of the globals', async () => {
        await desk.add(document(brought('globals', [variable('token', 'shh-value')])), DOOR);
        await desk.start();

        await expect(
            readSecret(join(repo.root(), '..', 'user-data'), globalsSecretKey('local', 'token')),
        ).resolves.toBe('shh-value');
    });
});
