import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { rememberOrigin, writeActiveOrigin } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { rememberedOrigin } from '../../src/origin/remembered-origin.js';

let userData: string;

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-user-'));
});

afterEach(async () => {
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

describe('the origin a start goes back to', () => {
    it('is none, and nothing was lost, when none was ever chosen', async () => {
        await expect(rememberedOrigin(userData)).resolves.toEqual({ origin: null, lost: false });
    });

    it('is the chosen one as it is listed, with no network asked for', async () => {
        const origin = {
            id: 'team',
            name: 'Team',
            kind: 'remote' as const,
            url: 'https://127.0.0.1:9/org/team.git',
            root: join(userData, 'team'),
        };

        await mkdir(origin.root);
        await rememberOrigin(userData, origin);
        await writeActiveOrigin(userData, 'team');

        await expect(rememberedOrigin(userData)).resolves.toEqual({ origin, lost: false });
    });

    it('is lost when the list of origins cannot be read', async () => {
        await mkdir(join(userData, 'origins.json'));
        await writeActiveOrigin(userData, 'team');

        await expect(rememberedOrigin(userData)).resolves.toEqual({ origin: null, lost: true });
    });
});
