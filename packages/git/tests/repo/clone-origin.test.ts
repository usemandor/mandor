import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { cloneOrigin } from '../../src/repo/clone-origin.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { OriginForeignError } from '../../src/repo/origin-foreign-error.js';
import { withoutIdentity, withoutInheritedConfig } from '../support/git-environment.js';

let base: string;
let bare: string;
let url: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-clone-origin-'));
    bare = join(base, 'remote.git');
    url = pathToFileURL(bare).toString();
    withoutInheritedConfig(base);
    withoutIdentity();
    await run(['init', '--bare', '-b', 'main', 'remote.git'], base);
});

afterEach(async () => {
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

describe('bringing an origin down', () => {
    it('starts an empty repository as a Mandor one, and publishes it', async () => {
        const root = join(base, 'copy');

        await cloneOrigin({ name: 'Team', root }, { url });

        expect(await readdir(root)).toContain('mandor.yaml');
        await expect(run(['rev-list', '--count', 'main'], bare)).resolves.toBe('1');
    });

    it('brings nothing of a repository that is not Mandor’s, and leaves no folder', async () => {
        const stranger = join(base, 'stranger');

        await run(['clone', '--', url, 'stranger'], base);
        await writeFile(join(stranger, 'README.md'), 'not ours\n', 'utf8');
        await commitAll(stranger, 'readme');
        await run(['push', 'origin', 'HEAD:main'], stranger);

        const copy = cloneOrigin({ name: 'Team', root: join(base, 'copy') }, { url });

        await expect(copy).rejects.toThrow(OriginForeignError);
        await expect(readdir(base)).resolves.not.toContain('copy');
        await expect(readdir(base)).resolves.not.toContain('copy.partial');
    });
});
