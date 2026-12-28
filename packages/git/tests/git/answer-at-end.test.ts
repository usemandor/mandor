import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { run, runNetwork } from '../../src/git/run.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-git-'));
});

afterEach(async () => {
    vi.useRealTimers();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/**
 * With the clock stopped, a call that waits on it never answers: the test ends at its ceiling.
 * A git that printed nothing is answered once its streams ended.
 */
describe('a git that printed nothing', () => {
    it('is answered without waiting on a clock', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        expect(await run(['init', '-q'], root)).toBe('');
    }, 10_000);

    it('is answered so too when it goes to a host', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        expect(await runNetwork(['init', '-q'], root, { url: 'https://example.test/a' })).toBe('');
    }, 10_000);

    it('is still no error when git left with a failure and no word about it', async () => {
        await run(['init', '-q'], root);

        expect(await run(['config', '--get', 'mandor.nothing'], root)).toBe('');
    });
});
