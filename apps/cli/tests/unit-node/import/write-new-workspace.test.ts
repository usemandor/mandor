import { execFileSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type * as StoreFs from '@mandor/store-fs';
import { loadRepo } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

/** What happens once the collections of an import are written, before the import is over. */
const written = vi.hoisted(() => ({ then: (): void => undefined }));

vi.mock('@mandor/store-fs', async (original) => {
    const real = await original<typeof StoreFs>();

    return {
        ...real,
        applyImportPlan: async (...ask: Parameters<typeof real.applyImportPlan>) => {
            const applied = await real.applyImportPlan(...ask);

            written.then();

            return applied;
        },
        stageImportPlan: async (...ask: Parameters<typeof real.stageImportPlan>) => {
            const staged = await real.stageImportPlan(...ask);

            written.then();

            return staged;
        },
    };
});

const SPEC = `openapi: 3.0.3
info: { title: Shop, version: 1.0.0 }
servers:
  - url: https://api.shop.test
paths:
  /orders:
    get: { summary: List orders, responses: { '200': { description: ok } } }
`;

let fixture: CliFixture;
let spec: string;

async function run(signal?: AbortSignal): Promise<TestIo & { code: number }> {
    const ran = testIo(['import', spec, '--new-workspace'], {
        appData: fixture.appData,
        ...(signal !== undefined && { signal }),
    });

    return { ...ran, code: await runMandor(ran.io) };
}

/** The repo as it was before the import: its list, its folders and nothing left to save. */
async function expectUntouched(): Promise<void> {
    const { workspaces } = await loadRepo(fixture.root);

    expect(workspaces.map(({ name }) => name)).toEqual(['Payments']);
    expect(await readdir(join(fixture.root, 'workspaces'))).toEqual(['payments']);
    expect(
        execFileSync('git', ['status', '--porcelain'], { cwd: fixture.root, encoding: 'utf8' }),
    ).toBe('');
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    spec = join(dirname(fixture.root), 'shop.yaml');

    await writeFile(spec, SPEC);
});

afterEach(async () => {
    written.then = () => undefined;
    await fixture.stop();
});

describe('mandor import --new-workspace that does not get to the end', () => {
    it('leaves no workspace when the write fails half way', async () => {
        written.then = () => {
            throw new Error('The disk gave up.');
        };

        const { code, err } = await run();

        expect(code).not.toBe(0);
        expect(err.text()).toContain('The disk gave up.');
        await expectUntouched();
    });

    it('leaves no workspace when it is cut with Ctrl+C half way', async () => {
        const controller = new AbortController();

        written.then = () => {
            controller.abort();
        };

        const { code } = await run(controller.signal);

        expect(code).not.toBe(0);
        await expectUntouched();
    });
});
