import type * as Fs from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';

import { createOrigin } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Origins from '../../src/origin/origins.js';
import { listOrigins, ORIGINS_FILE, rememberOrigin } from '../../src/origin/origins.js';
import type { StoredOrigin } from '../../src/origin/stored-origin.js';
import { watchOrigins, type OriginsWatcher } from '../../src/origin/watch-origins.js';

/** What the watcher of the disk hears: a loaded Windows runner takes over a second. */
const HEARD = { interval: 20, timeout: 5000 };

/** The watches the system granted, to take one back as it does when it fails later on. */
const granted = vi.hoisted(() => [] as Fs.FSWatcher[]);

vi.mock('node:fs', async () => {
    const actual = await vi.importActual<typeof Fs>('node:fs');

    return {
        ...actual,
        watch: (path: string, options: { encoding: 'utf8' }) => {
            const watcher = actual.watch(path, options);

            granted.push(watcher);

            return watcher;
        },
    };
});

// The real reading, watched: a test waits for the first one to fail before it mends the file.
vi.mock('../../src/origin/origins.js', async () => {
    const actual = await vi.importActual<typeof Origins>('../../src/origin/origins.js');

    return { ...actual, listOrigins: vi.fn(actual.listOrigins) };
});

const TEAM: StoredOrigin = {
    ...createOrigin({ id: 'team', name: 'Team', url: 'https://example.invalid/team.git' }),
    root: '/work/team',
};

let userData: string;
let watcher: OriginsWatcher | undefined;

function grantedWatch(): Fs.FSWatcher {
    const [first] = granted;

    if (first === undefined) {
        throw new Error('the system granted no watch');
    }

    return first;
}

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-origins-lost-'));
});

afterEach(async () => {
    watcher?.dispose();
    granted.length = 0;
    vi.mocked(listOrigins).mockClear();
    await rm(userData, { force: true, maxRetries: 5, recursive: true });
});

describe('a list of origins the watch loses sight of', () => {
    it('takes a list it cannot read for a moment as the one before it', async () => {
        const changed = vi.fn();

        await mkdir(join(userData, ORIGINS_FILE));
        watcher = watchOrigins(userData, changed);

        await expect(vi.mocked(listOrigins).mock.results[0]?.value).rejects.toThrow('EISDIR');

        await rm(join(userData, ORIGINS_FILE), { recursive: true, maxRetries: 10 });
        await rememberOrigin(userData, TEAM);

        await vi.waitFor(() => {
            expect(changed).toHaveBeenCalledTimes(1);
        }, HEARD);
    });

    it('takes the same list written again as no news', async () => {
        const changed = vi.fn();

        await rememberOrigin(userData, TEAM);
        watcher = watchOrigins(userData, changed);
        await rememberOrigin(userData, TEAM);

        await vi.waitFor(() => {
            expect(listOrigins).toHaveBeenCalledTimes(2);
        }, HEARD);
        await vi.mocked(listOrigins).mock.results[1]?.value;
        await setImmediate();

        expect(changed).not.toHaveBeenCalled();
    });

    it('lets go of the watch the system takes back, and says why', () => {
        const blind = vi.fn();
        const lost = new Error('EPERM');

        watcher = watchOrigins(userData, () => undefined, blind);

        const system = grantedWatch();
        const close = vi.spyOn(system, 'close');

        system.emit('error', lost);

        expect(blind).toHaveBeenCalledExactlyOnceWith(lost);
        expect(close).toHaveBeenCalledOnce();
    });

    it('is watched or not without an ear for why', () => {
        expect(() => {
            watcher = watchOrigins(join(userData, 'missing'), () => undefined);
        }).not.toThrow();
    });
});
