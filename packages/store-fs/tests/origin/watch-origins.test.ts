import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createOrigin } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rememberOrigin } from '../../src/origin/origins.js';
import type { StoredOrigin } from '../../src/origin/stored-origin.js';
import { originsShape, watchOrigins, type OriginsWatcher } from '../../src/origin/watch-origins.js';

/** What the watcher of the disk hears: a loaded Windows runner takes over a second. */
const HEARD = { interval: 20, timeout: 5000 };

function stored(id: string, name: string): StoredOrigin {
    const url = `https://example.invalid/${id}.git`;

    return { ...createOrigin({ id, name, url }), root: `/work/${id}` };
}

const TEAM = stored('team', 'Team');
const OPS = stored('ops', 'Ops');

let userData: string;
let watcher: OriginsWatcher | undefined;

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-origins-watch-'));
});

afterEach(async () => {
    watcher?.dispose();
    await rm(userData, { force: true, maxRetries: 5, recursive: true });
});

describe('the list of origins written by another process', () => {
    it('is told when an origin is added, and when one is renamed', async () => {
        const changed = vi.fn();

        await rememberOrigin(userData, TEAM);
        watcher = watchOrigins(userData, changed);
        await rememberOrigin(userData, OPS);

        await vi.waitFor(() => {
            expect(changed).toHaveBeenCalledTimes(1);
        }, HEARD);

        await rememberOrigin(userData, { ...OPS, name: 'Operations' });

        await vi.waitFor(() => {
            expect(changed).toHaveBeenCalledTimes(2);
        }, HEARD);
    });

    it('takes the same origins in another order as the same list', () => {
        expect(originsShape([TEAM, OPS])).toBe(originsShape([OPS, TEAM]));
        expect(originsShape([TEAM])).not.toBe(originsShape([{ ...TEAM, name: 'Other' }]));
    });

    it('takes a list that cannot be read as news of nothing, and reads the next one', async () => {
        const changed = vi.fn();

        watcher = watchOrigins(userData, changed);
        await writeFile(join(userData, 'other.json'), '[]');
        await rememberOrigin(userData, TEAM);

        await vi.waitFor(() => {
            expect(changed).toHaveBeenCalledTimes(1);
        }, HEARD);
    });

    it('says so, and throws nothing, when the folder cannot be watched', () => {
        const blind = vi.fn();

        watcher = watchOrigins(join(userData, 'missing'), () => undefined, blind);

        expect(blind).toHaveBeenCalledOnce();
    });
});
