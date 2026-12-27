import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as storeFs from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addOrigin } from '../../../src/repos/add-origin.js';
import { NoOriginError } from '../../../src/repos/no-origin-error.js';

vi.mock('@mandor/store-fs', async (original) => ({
    ...(await original()),
    rememberOrigin: vi.fn(),
}));

let base: string;
let bare: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-add-origin-'));
    bare = join(base, 'remote.git');
    await mkdir(bare);
    execFileSync('git', ['init', '--bare', '-b', 'main'], { cwd: bare, stdio: 'pipe' });
});

afterEach(async () => {
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

/** The list of Request as the app leaves it the first time it opens. */
async function opened(): Promise<string> {
    const { rememberOrigin: remember } = await vi.importActual<typeof storeFs>('@mandor/store-fs');
    const userData = join(base, 'app-data', '@mandor', 'sync');
    const origins = join(base, 'Mandor', 'request');

    await mkdir(userData, { recursive: true });
    await remember(userData, {
        id: 'local',
        name: 'Local',
        kind: 'local',
        root: join(origins, 'local'),
    });

    return origins;
}

function add(): ReturnType<typeof addOrigin> {
    return addOrigin({
        appData: join(base, 'app-data'),
        app: 'request',
        name: 'Team',
        url: bare,
    });
}

describe('adding an origin to the list of an app', () => {
    it('asks for the app to have been opened before it brings anything', async () => {
        await expect(add()).rejects.toThrow(NoOriginError);
        await expect(readdir(base)).resolves.toEqual(['remote.git']);
    });

    /** The copy is made before the list names it: a list that cannot be written takes it away. */
    it('leaves no folder when the list cannot be written', async () => {
        const origins = await opened();

        vi.mocked(storeFs.rememberOrigin).mockRejectedValueOnce(new Error('disk full'));

        await expect(add()).rejects.toThrow('disk full');
        await expect(readdir(origins)).resolves.toEqual([]);
    });
});
