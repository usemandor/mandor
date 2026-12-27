import { writeFile } from 'node:fs/promises';

import { createEnvironment } from '@mandor/schema';
import { environmentFile, writeDefaultEnvironment, writeEnvironment } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { repoWorkspaces, type FoundWorkspace } from '../../../src/repos/repo-workspaces.js';
import { runEnvironment } from '../../../src/run/run-environment.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { captured } from '../support/test-io.js';

let fixture: CliFixture;

async function payments(): Promise<FoundWorkspace> {
    const [found] = await repoWorkspaces(
        [{ origin: 'Local', id: 'local', root: fixture.root, commits: true }],
        captured(),
    );

    if (found === undefined) {
        throw new Error('the fixture holds the workspace Payments');
    }

    return found;
}

beforeEach(async () => {
    fixture = await startCliFixture();

    for (const [id, name] of [
        ['staging', 'Staging'],
        ['twin-a', 'Twin'],
        ['twin-b', 'Twin'],
    ] as const) {
        await writeEnvironment(
            fixture.root,
            WORKSPACE,
            createEnvironment({ id, name, variables: [] }),
        );
    }
});

afterEach(async () => {
    await fixture.stop();
});

describe('the environment of a run', () => {
    it('is the one written with --env, by its name', async () => {
        await expect(runEnvironment(await payments(), 'Staging')).resolves.toMatchObject({
            chosen: 'staging',
            environment: { id: 'staging', name: 'Staging' },
        });
    });

    it('is the one written with --env, by its id when no environment has it for a name', async () => {
        await expect(runEnvironment(await payments(), 'twin-b')).resolves.toMatchObject({
            chosen: 'twin-b',
        });
    });

    it('is never guessed between two of the same name', async () => {
        await expect(runEnvironment(await payments(), 'Twin')).rejects.toThrow(
            'Two environments are named "Twin". Pass one by its id: twin-a, twin-b.',
        );
    });

    it('is refused when none is named so, telling the ones there are', async () => {
        await expect(runEnvironment(await payments(), 'Prod')).rejects.toThrow(
            'No environment is named "Prod". The workspace has: Local, Staging, Twin, Twin.',
        );
    });

    /** A file broken by hand or by a bad merge is not "no such environment": the person is told why. */
    it('tells an environment whose file cannot be read apart from one that is not there', async () => {
        await writeFile(environmentFile(fixture.root, WORKSPACE, 'prod'), 'name: [Prod\n');

        await expect(runEnvironment(await payments(), 'Prod')).rejects.toThrow(
            /^No environment is named "Prod"\. The workspace has: Local, Staging, Twin, Twin\. prod\.yaml cannot be read: YAMLParseError: .+\.$/u,
        );
    });

    /** With none written, the run itself takes the default: the CLI only reads it to learn its secrets. */
    it('is the default of the workspace when none is written, left unchosen', async () => {
        await expect(runEnvironment(await payments(), null)).resolves.toMatchObject({
            chosen: null,
            environment: { id: 'local' },
        });
    });

    it('is none when none is written and the workspace has no default', async () => {
        await writeDefaultEnvironment(fixture.root, WORKSPACE, null);

        await expect(runEnvironment(await payments(), null)).resolves.toMatchObject({
            chosen: null,
            environment: null,
        });
    });
});
