import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { afterAll, beforeAll } from 'vitest';

import { type CliFixture, startCliFixture, writeLocalEnvironment } from './cli-fixture.js';

/** Which repos of a fixture are under git, by the app they belong to. */
type Committed = 'request' | 'realtime' | 'both';

const ROOTS: Record<Committed, (fixture: CliFixture) => string[]> = {
    request: (fixture) => [fixture.root],
    realtime: (fixture) => [fixture.realtimeRoot],
    both: (fixture) => [fixture.root, fixture.realtimeRoot],
};

/**
 * The address of the server is each fixture's own, so the copy of the environment that names it
 * goes into the one commit the copy came with, and nothing is left pending.
 */
function commitAddress(root: string): void {
    if (existsSync(join(root, '.git'))) {
        const unhooked = ['-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null'];

        execFileSync('git', [...unhooked, 'commit', '-q', '-a', '--amend', '--no-edit'], {
            cwd: root,
        });
    }
}

/** A fixture of its own whose repos are those of `built`, their history and all. */
function copyOf(built: CliFixture): Promise<CliFixture> {
    return startCliFixture(async ({ root, realtimeRoot }, origin) => {
        await cp(built.root, root, { recursive: true });
        await cp(built.realtimeRoot, realtimeRoot, { recursive: true });
        await writeLocalEnvironment(root, origin);
        commitAddress(root);
    });
}

/**
 * Fixtures with their repos as `initRepo` leaves them, one for each test of a file: built and
 * committed once, before the first test, and copied for each. `seed` is what every test of the
 * file would write before the first commit. Called at the top of the file, where hooks register.
 */
export function committedFixtures(
    committed: Committed,
    seed: (fixture: CliFixture) => Promise<void> = () => Promise.resolve(),
): () => Promise<CliFixture> {
    let built: CliFixture | null = null;

    beforeAll(async () => {
        const fixture = await startCliFixture();

        await seed(fixture);

        for (const root of ROOTS[committed](fixture)) {
            await initRepo(root);
        }

        built = fixture;
    });

    afterAll(async () => {
        await built?.stop();
    });

    return () => {
        if (built === null) {
            throw new Error('committedFixtures hands out copies only once its fixture is built');
        }

        return copyOf(built);
    };
}
