import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cloneRepo } from '../../src/repo/clone-repo.js';
import { fetchRemote } from '../../src/repo/fetch-remote.js';
import { pushBranch } from '../../src/repo/push-branch.js';

/** Every call to git, as the arguments it was given. */
const calls: string[][] = [];

/**
 * A git that answers at once and keeps what it was asked. The watchdog of a network call counts
 * silence, and git says nothing while it moves a pack unless it is told to report its progress:
 * what these tests read is whether it was told.
 */
vi.mock('simple-git', () => {
    const git = {
        env: () => git,
        outputHandler: () => git,
        raw: (args: string[]) => {
            calls.push(args);

            return Promise.resolve(args.includes('rev-parse') ? 'main' : '');
        },
    };

    return { simpleGit: () => git };
});

const ACCESS = { url: 'https://example.test/origin.git' };

beforeEach(() => {
    calls.length = 0;
});

describe('a call that moves a pack across the network', () => {
    it('reports its progress when it clones, so a long transfer is not taken for a hang', async () => {
        await cloneRepo(ACCESS, '/repos/new');

        expect(calls.at(-1)).toContain('--progress');
    });

    it('reports its progress when it fetches', async () => {
        await fetchRemote('/repos/here', ACCESS);

        expect(calls.at(-1)).toContain('--progress');
    });

    it('reports its progress when it pushes', async () => {
        await pushBranch('/repos/here', ACCESS);

        expect(calls.at(-1)).toContain('--progress');
    });
});
