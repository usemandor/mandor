import { execFileSync } from 'node:child_process';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { cleared } from '../../../src/import/import-steps.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { SHOP_OPENAPI } from '../support/shop-openapi.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let spec: string;

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(argv, { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SHOP_OPENAPI);
});

afterEach(async () => {
    await fixture.stop();
});

describe('how an import is written', () => {
    /** A first import is put together apart, so the app only waits for it to land. */
    it('puts a first import together while another process holds the repo', async () => {
        const claim = join(fixture.root, '.mandor', 'write.lock');

        await mkdir(join(fixture.root, '.mandor'), { recursive: true });
        await writeFile(claim, '');

        const running = run('import', spec, '--workspace', 'Payments');

        await vi.waitFor(
            async () => {
                expect(await readdir(join(fixture.root, '.mandor', 'import'))).toHaveLength(1);
            },
            { timeout: 4000 },
        );
        expect((await run('ls', 'Payments')).out.text()).not.toMatch(/List orders/);
        await rm(claim);

        expect((await running).code).toBe(0);
        expect((await run('ls', 'Payments')).out.text()).toMatch(/GET +List orders/);
        expect(
            execFileSync('git', ['status', '--porcelain'], {
                cwd: fixture.root,
                encoding: 'utf8',
            }),
        ).toBe('');
        expect(await readdir(join(fixture.root, '.mandor', 'import'))).toEqual([]);
    });

    /** Put together apart, the second finds its collection taken and goes in the turn instead. */
    it('brings in once what two imports of one document put together at once', async () => {
        const claim = join(fixture.root, '.mandor', 'write.lock');

        await mkdir(join(fixture.root, '.mandor'), { recursive: true });
        await writeFile(claim, '');

        const running = [1, 2].map(() => run('import', spec, '--workspace', 'Payments'));

        await vi.waitFor(
            async () => {
                expect(await readdir(join(fixture.root, '.mandor', 'import'))).toHaveLength(2);
            },
            { timeout: 4000 },
        );
        await rm(claim);

        expect((await Promise.all(running)).map(({ code }) => code)).toEqual([0, 0]);
        expect((await run('ls', 'Payments')).out.text().match(/List orders/g)).toHaveLength(1);
    });
});

describe('a stage that cannot be thrown away', () => {
    it('is said, and is no failure of the import that is in', async () => {
        const { io, err } = testIo([]);
        const stage = { new: join('\0', 'new'), before: join('\0', 'before') };

        await expect(cleared(stage, io)).resolves.toBeUndefined();
        expect(err.text()).toContain('An import stage was left behind');
    });
});
