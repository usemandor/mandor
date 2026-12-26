import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { listOrigins, rememberOrigin } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as adding from '../../../src/repos/add-origin.js';

let base: string;
let userData: string;
let origins: string;

async function bare(name: string): Promise<string> {
    const path = join(base, `${name}.git`);

    await mkdir(path);
    execFileSync('git', ['init', '--bare', '-b', 'main'], { cwd: path, stdio: 'pipe' });

    return path;
}

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-add-at-once-'));
    userData = join(base, 'app-data', '@mandor', 'sync');
    origins = join(base, 'Mandor', 'request');
    await mkdir(userData, { recursive: true });
    await rememberOrigin(userData, {
        id: 'local',
        name: 'Local',
        kind: 'local',
        root: join(origins, 'local'),
    });
});

afterEach(async () => {
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

/** The program as another process loads it: its own turns, over the same disk. */
async function otherProcess(): Promise<typeof adding> {
    vi.resetModules();

    return import('../../../src/repos/add-origin.js');
}

async function addAtOnce(
    first: Partial<adding.OriginAsk>,
    second: Partial<adding.OriginAsk>,
): Promise<string[]> {
    const ask = { appData: join(base, 'app-data'), app: 'request', name: '', url: '' } as const;
    const one = await otherProcess();
    const two = await otherProcess();
    const ended = await Promise.allSettled([
        one.addOrigin({ ...ask, ...first }),
        two.addOrigin({ ...ask, ...second }),
    ]);

    return ended.flatMap((each) => (each.status === 'rejected' ? [String(each.reason)] : []));
}

async function names(): Promise<string[]> {
    return (await listOrigins(userData)).map(({ name }) => name);
}

describe('two processes adding an origin at once', () => {
    /** An empty repository is the hard case: both would start it, and one push would be refused. */
    it('keeps one row and one folder of the same url, and tells the second', async () => {
        const url = await bare('team');

        const refusals = await addAtOnce({ name: 'Team', url }, { name: 'Again', url });

        expect(refusals).toEqual([expect.stringContaining('That url is already the origin')]);
        await expect(names()).resolves.toHaveLength(2);
        await expect(readdir(origins)).resolves.toHaveLength(1);
    });

    it('keeps one row and one folder of the same name, and tells the second', async () => {
        const refusals = await addAtOnce(
            { name: 'Team', url: await bare('one') },
            { name: 'Team', url: await bare('two') },
        );

        expect(refusals).toEqual([expect.stringContaining('is already named "Team"')]);
        await expect(names()).resolves.toEqual(['Local', 'Team']);
        await expect(readdir(origins)).resolves.toHaveLength(1);
    });
});
