import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { keptSecretValues, storeSecret } from '../../src/origin/secret-store.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { idsOf, openBench, writeOf, type ExportBench } from './export-bench.js';

const keychain = vi.hoisted(() => ({ available: true }));

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble({
        available: () => keychain.available,
    }),
}));

const VALUE = 'tok_9f4c2ae7';

let bench: ExportBench;
let userData: string;

beforeEach(async () => {
    keychain.available = true;
    userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
    bench = await openBench([fixtureFormat], () => keptSecretValues(userData));
    await writeItem(bench.dir, 'pasarela', 'pedidosentrantes/registrarpedido', {
        kind: 'message',
        name: 'registrarPedido',
        tags: [],
        body: {
            channel: 'pedidos/entrantes',
            payload: `Send ${VALUE} as the token.`,
            payloadType: 'text',
        },
    });
});

afterEach(async () => {
    await bench.stop();
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

async function written(): Promise<string> {
    await writeOf(bench, await idsOf(bench, 'message'));

    return readFile(join(bench.dir, 'out.json'), 'utf8');
}

/**
 * The session learns a secret when a send resolves the environment that declares it. A document
 * exported before that send holds the same copy of the value, so it is hidden from what this
 * machine keeps, never from what happened to be used today.
 */
describe('exporting a copy of a secret no send has used yet', () => {
    it('hides the value the keychain keeps', async () => {
        await storeSecret(userData, 'local/pasarela/produccion/token', VALUE);

        const document = await written();

        expect(document).toContain('Send [redacted] as the token.');
        expect(document).not.toContain(VALUE);
    });

    it('hides the value held in memory on a system without keychain', async () => {
        keychain.available = false;
        await storeSecret(userData, 'local/pasarela/produccion/token', VALUE);

        const document = await written();

        expect(document).toContain('Send [redacted] as the token.');
        expect(document).not.toContain(VALUE);
    });

    it('leaves the text as it was written when no value of it is kept', async () => {
        await expect(written()).resolves.toContain(`Send ${VALUE} as the token.`);
    });
});
