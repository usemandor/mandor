import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createScriptVariables } from '@mandor/runner';
import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { resolveText } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { socketScope } from '../../src/socket/socket-scope.js';

const LOCAL = { workspaceId: 'payments', environmentId: 'local', parentPath: null };

let root: string;

function place() {
    return { root, repo: 'demo', readSecret: () => Promise.resolve('kept') };
}

/** What scripts set in the environment `local`. */
function set(values: Record<string, string>) {
    const variables = createScriptVariables();
    const at = { origin: 'demo', workspaceId: 'payments', environmentId: 'local' };

    variables.apply(
        at,
        variables.generation(at),
        Object.entries(values).map(([name, value]) => ({ name, value })),
    );

    return variables;
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-socket-scope-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'ticket', value: 'old', enabled: true, secret: false },
                { name: 'token', value: '', enabled: true, secret: true },
            ],
        }),
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the levels what a socket carries resolves against', () => {
    it('puts what a script set above the environment, a marked name still a secret', async () => {
        const scope = await socketScope(place(), LOCAL, set({ ticket: 'tk-1', token: 'fresh' }));

        expect(resolveText('{{ticket}} {{token}}', scope)).toMatchObject({
            text: 'tk-1 fresh',
            used: [
                { name: 'ticket', level: 'script', secret: false },
                { name: 'token', level: 'script', secret: true },
            ],
        });
        expect(resolveText('{{token}}', scope, { secrets: 'off' }).text).toBe('{{token}}');
    });

    it('reads it in the default of the workspace for a socket that chose no environment', async () => {
        const file = join(root, 'workspaces', 'payments', 'workspace.yaml');

        await writeFile(file, `${await readFile(file, 'utf8')}defaultEnvironment: local\n`, 'utf8');

        const none = { ...LOCAL, environmentId: null };
        const scope = await socketScope(place(), none, set({ ticket: 'tk-1' }));

        expect(resolveText('{{ticket}}', scope).text).toBe('tk-1');
    });

    it('has the environment alone in an app that runs no script', async () => {
        const scope = await socketScope(place(), LOCAL, undefined);

        expect(resolveText('{{ticket}} {{token}}', scope).text).toBe('old kept');
    });
});
