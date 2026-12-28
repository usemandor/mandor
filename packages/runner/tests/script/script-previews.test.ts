import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment, type Variable } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeGlobals, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { previewsOf, workspaceScriptPreviews } from '../../src/script/script-previews.js';
import type { ScriptVariablesPlace } from '../../src/script/script-place-key.js';
import { createScriptVariables } from '../../src/script/script-variables.js';

const variables = createScriptVariables();

let root: string;

function set(environmentId: string | null, name: string, value: string): void {
    const place: ScriptVariablesPlace = { origin: 'local', workspaceId: 'pagos', environmentId };

    variables.apply(place, variables.generation(place), [{ name, value }]);
}

function secret(name: string): Variable {
    return { enabled: false, name, secret: true, value: '' };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-previews-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'pagos', name: 'Pagos', kind: 'sync' });
    await writeEnvironment(
        root,
        'pagos',
        createEnvironment({ id: 'dev', name: 'Dev', variables: [secret('token')] }),
    );
    await writeEnvironment(root, 'pagos', createEnvironment({ id: 'prod', name: 'Prod' }));
});

afterEach(async () => {
    variables.forget();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('previewsOf', () => {
    it('hides before it cuts, so half a secret never shows at the edge', () => {
        const value = `${'x'.repeat(250)}secret-value`;
        const hide = (text: string) => text.replace('secret-value', '***');

        expect(previewsOf({ a: value }, hide)).toEqual([
            { name: 'a', preview: `${'x'.repeat(250)}***` },
        ]);
        expect(previewsOf({ a: 'y'.repeat(300) }, hide)[0]?.preview).toHaveLength(256);
    });
});

describe('workspaceScriptPreviews', () => {
    const read = () => workspaceScriptPreviews({ root, repo: 'local' }, 'pagos', variables);

    it('tells each environment that holds something, and none under an empty name', async () => {
        set('dev', 'page', '2');
        set(null, 'user', 'ana');

        await expect(read()).resolves.toEqual({
            '': [{ name: 'user', preview: 'ana' }],
            dev: [{ name: 'page', preview: '2' }],
        });
    });

    it('hides what is set under a name marked secret, wherever its value appears', async () => {
        await writeGlobals(root, { variables: [secret('apiKey')] });
        set('dev', 'token', 'dev-token-1');
        set('prod', 'apiKey', 'global-key-1');
        set('prod', 'copy', 'Bearer dev-token-1');

        const said = JSON.stringify(await read());

        expect(said).toContain('"copy"');
        expect(said).not.toContain('dev-token-1');
        expect(said).not.toContain('global-key-1');
    });

    it('shows in clear a name that is secret only in another environment', async () => {
        set('prod', 'token', 'prod-public-1');

        await expect(read()).resolves.toEqual({
            prod: [{ name: 'token', preview: 'prod-public-1' }],
        });
    });
});
