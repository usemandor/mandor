import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { savePending } from '../../../src/repos/save-pending.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';

let fixture: CliFixture;

function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: fixture.root, encoding: 'utf8' }).trim();
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
});

afterEach(async () => {
    await fixture.stop();
});

describe('saving what waits before it is written over', () => {
    it('commits the edit of a person, and nothing when there is none', async () => {
        const repo = { origin: 'Local', id: 'local', root: fixture.root, commits: true };

        const seed = git('rev-parse', 'HEAD');

        await savePending(repo, ['mandor.yaml']);
        const untouched = git('rev-parse', 'HEAD');

        await writeFile(join(fixture.root, 'mandor.yaml'), 'schema: 1\n# mine\n');
        await savePending(repo, ['mandor.yaml']);

        expect(untouched).toBe(seed);
        expect(git('rev-parse', 'HEAD')).not.toBe(seed);
        expect(git('status', '--porcelain', '--', 'mandor.yaml')).toBe('');
    });
});
