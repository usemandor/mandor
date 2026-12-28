import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { ImportPlanEntry, ImportResource } from '@mandor/interop-core';
import { environmentSecretKey } from '@mandor/runner';
import { environmentFile, globalsFile, holdSecrets, type HeldSecrets } from '@mandor/store-fs';
import { globalsSecretKey } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importedSecretsKeeper } from '../../src/import/keep-imported-secrets.js';
import { clearSecret, heldSecretKeys, readSecret } from '../../src/origin/secret-store.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

let userDataDir: string;
let held: HeldSecrets;

function resource(place: ImportResource['place']): ImportResource {
    return {
        place,
        itemKind: null,
        route: 'prod',
        name: 'Prod',
        fields: { variables: [{ name: 'token', value: 'shh', enabled: true, secret: true }] },
        origin: { kind: 'postman', sourceId: 'doc' },
        degradations: [],
    };
}

function entryOf(resourceOfEntry: ImportResource | null): ImportPlanEntry {
    return {
        class: 'add',
        place: resourceOfEntry?.place ?? 'environment',
        route: 'prod',
        name: 'Prod',
        resource: resourceOfEntry,
        selected: true,
    };
}

beforeEach(async () => {
    userDataDir = await mkdtemp(join(tmpdir(), 'keep-imported-secrets-'));
    held = new Map();
});

afterEach(async () => {
    for (const key of heldSecretKeys(userDataDir)) {
        await clearSecret(userDataDir, key);
    }

    await rm(userDataDir, { recursive: true, maxRetries: 10, force: true });
});

describe('importedSecretsKeeper', () => {
    it('keeps nothing of an entry with no values held', async () => {
        const keep = importedSecretsKeeper(held, {
            userDataDir,
            root: userDataDir,
            repo: 'local',
            workspaceId: 'w',
        });

        await keep(entryOf(null));
        await keep(entryOf(resource('environment')));

        expect(heldSecretKeys(userDataDir)).toEqual([]);
    });

    it('keeps nothing of a place that holds no secrets of its own', async () => {
        const [connection] = holdSecrets([resource('connection')], held);
        const keep = importedSecretsKeeper(held, {
            userDataDir,
            root: userDataDir,
            repo: 'local',
            workspaceId: 'w',
        });

        await keep(entryOf(connection ?? null));

        expect(heldSecretKeys(userDataDir)).toEqual([]);
    });

    /** The rewrite that follows blanks it, and the file is the only place that has it. */
    it.each([
        [
            'environment',
            () => environmentFile(userDataDir, 'w', 'prod'),
            'id: prod\nname: Prod\n',
            environmentSecretKey(
                { repo: 'local', workspaceId: 'w', environmentId: 'prod' },
                'token',
            ),
        ],
        ['globals', () => globalsFile(userDataDir), '', globalsSecretKey('local', 'token')],
    ] as const)(
        'keeps what was typed by hand into the %s it writes over',
        async (place, file, head, key) => {
            await mkdir(dirname(file()), { recursive: true });
            await writeFile(
                file(),
                `${head}variables:\n  - name: token\n    value: typed-by-hand\n    enabled: true\n    secret: true\n`,
            );

            const keep = importedSecretsKeeper(held, {
                userDataDir,
                root: userDataDir,
                repo: 'local',
                workspaceId: 'w',
            });

            await keep({ ...entryOf(resource(place)), class: 'update' });

            await expect(readSecret(userDataDir, key)).resolves.toBe('typed-by-hand');
        },
    );
});
