import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { updateConnection, writeActiveEnvironments, writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { idsOf, openBench, type ExportBench } from './export-bench.js';

let bench: ExportBench;

const ADDRESS = 'wss://{{host}}/{{token}}/{{gone}}';

function environment(id: string, host: string) {
    return {
        id,
        name: id,
        variables: [
            { name: 'host', value: host, enabled: true, secret: false },
            { name: 'token', value: 'never-written', enabled: true, secret: true },
        ],
    };
}

async function addressWritten(variables?: 'resolve'): Promise<string> {
    await bench.ipc.call(CHANNELS.exportWrite, {
        workspaceId: 'pasarela',
        format: 'fixture',
        scope: 'workspace',
        chosen: await idsOf(bench, 'connection'),
        ...(variables === undefined ? {} : { variables }),
    });

    return readFile(join(bench.dir, 'out.json'), 'utf8');
}

beforeEach(async () => {
    bench = await openBench();
    await updateConnection(bench.dir, 'pasarela', 'produccion', { url: ADDRESS });
    await writeEnvironment(bench.dir, 'pasarela', environment('local', 'localhost'));
    await writeEnvironment(bench.dir, 'pasarela', environment('prod', 'api.tienda.test'));
    await writeActiveEnvironments(bench.dir, { pasarela: 'prod' });
});

afterEach(async () => {
    await bench.stop();
});

describe('the variables of an export of the window', () => {
    it('leave as written unless their values are asked for', async () => {
        // A document writes each name in single braces.
        await expect(addressWritten()).resolves.toContain('"wss://{host}/{token}/{gone}"');
    });

    it('take the values of the environment that rules the window, and never a secret', async () => {
        const written = await addressWritten('resolve');

        expect(written).toContain('"wss://api.tienda.test/{token}/{gone}"');
        expect(written).not.toContain('never-written');
    });
});
