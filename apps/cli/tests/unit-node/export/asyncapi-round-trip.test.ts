import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { createWorkspace, deleteWorkspace, writeDefaultEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { REALTIME_SAMPLE } from '../support/realtime-sample.js';
import { testIo } from '../support/test-io.js';

let fixture: CliFixture;

async function run(...argv: string[]): Promise<number> {
    return runMandor(testIo(argv, { appData: fixture.appData }).io);
}

async function seed(): Promise<void> {
    const workspace = join(fixture.realtimeRoot, 'workspaces', 'chat');

    for (const [path, text] of Object.entries(REALTIME_SAMPLE)) {
        await mkdir(dirname(join(workspace, path)), { recursive: true });
        await writeFile(join(workspace, path), text);
    }

    await writeDefaultEnvironment(fixture.realtimeRoot, 'chat', 'prod');
}

async function emptied(): Promise<void> {
    await deleteWorkspace(fixture.realtimeRoot, 'chat');
    await createWorkspace(fixture.realtimeRoot, { id: 'chat', name: 'Chat', kind: 'async' });
}

async function exported(name: string, flags: readonly string[]): Promise<unknown> {
    const file = join(dirname(fixture.root), name);

    expect(await run('export', 'Chat', '--format', 'asyncapi', '--out', file, ...flags)).toBe(0);

    return JSON.parse(await readFile(file, 'utf8'));
}

const committed = committedFixtures('realtime');

beforeEach(async () => {
    fixture = await committed();
    await seed();
});

afterEach(async () => {
    await fixture.stop();
});

describe('a workspace of Realtime that leaves, comes into an empty one and leaves again', () => {
    it.each([
        ['its variables kept', []],
        ['its values written', ['--variables', 'resolve']],
    ])('writes the same document, %s', async (_, flags) => {
        const first = await exported('first.json', flags);

        await emptied();
        expect(
            await run('import', join(dirname(fixture.root), 'first.json'), '--workspace', 'Chat'),
        ).toBe(0);

        expect(await exported('second.json', flags)).toEqual(first);
    });
});
