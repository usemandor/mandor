import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { givenFiles } from '../../../src/run/given-files.js';

let folder: string;
let tea: string;

beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-given-'));
    tea = join(folder, 'tea=green.png');
    await writeFile(tea, 'tea');
});

afterAll(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

describe('the files mandor run is given', () => {
    it('are those of each field, several of one in order, as paths from anywhere', async () => {
        const supply = await givenFiles({
            files: [`photo=${tea}`, `photo=${relative(process.cwd(), tea)}`, `scan=${tea}`],
            bodyFile: tea,
        });

        expect(supply.given).toEqual({
            body: tea,
            fields: new Map([
                ['photo', [tea, tea]],
                ['scan', [tea]],
            ]),
        });
        expect(supply.advice).toContain('--file <field>=<path>');
    });

    it('are none when the command names none', async () => {
        const supply = await givenFiles({ files: [], bodyFile: null });

        expect(supply.given).toEqual({ fields: new Map() });
    });

    it.each(['photo', '=a.png', 'photo='])(
        'refuses "%s", which names no field or no path',
        async (written) => {
            await expect(givenFiles({ files: [written], bodyFile: null })).rejects.toThrow(
                new UsageError(`--file takes <field>=<path>, not "${written}".`),
            );
        },
    );

    it('refuses a path that is no file', async () => {
        await expect(givenFiles({ files: [], bodyFile: folder })).rejects.toThrow(UsageError);
        await expect(
            givenFiles({ files: [`photo=${join(folder, 'gone')}`], bodyFile: null }),
        ).rejects.toThrow(UsageError);
    });
});
