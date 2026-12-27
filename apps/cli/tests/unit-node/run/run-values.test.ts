import { writeFile } from 'node:fs/promises';

import {
    environmentScope,
    environmentSecretKey,
    redactedText,
    variableScopeOf,
} from '@mandor/runner';
import { globalsFile, writeGlobals } from '@mandor/store-fs';
import { globalsSecretKey, resolveText } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { repoWorkspaces } from '../../../src/repos/repo-workspaces.js';
import { runEnvironment } from '../../../src/run/run-environment.js';
import { runValues, type ValuesAsk } from '../../../src/run/run-values.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { SECRET } from '../support/runs.js';
import { captured } from '../support/test-io.js';

const TOKEN_KEY = environmentSecretKey(
    { repo: 'local', workspaceId: WORKSPACE, environmentId: 'local' },
    'token',
);

let fixture: CliFixture;

async function ask(fields: Partial<ValuesAsk>): Promise<ValuesAsk> {
    const [found] = await repoWorkspaces(
        [{ origin: 'Local', id: 'local', root: fixture.root, commits: true }],
        captured(),
    );

    if (found === undefined) {
        throw new Error('the fixture holds the workspace Payments');
    }

    const { environment } = await runEnvironment(found, null);

    return { found, environment, vars: [], env: {}, ...fields };
}

/** What `{{name}}` resolves to for an item of `parentPath`, in a run started with these values. */
async function resolvedIn(
    fields: Partial<ValuesAsk>,
    name: string,
    parentPath: string | null = null,
): Promise<{ text: string; secret: boolean | undefined }> {
    const values = await runValues(await ask(fields));
    const { readSecret, handed } = values;
    const place = { root: fixture.root, repo: 'local', readSecret, handed };
    const scope = await environmentScope(place, WORKSPACE, 'local', parentPath);
    const { text, used } = resolveText(`{{${name}}}`, variableScopeOf(scope, values.variables));

    return { text, secret: used[0]?.secret };
}

async function declareGlobal(name: string, value: string, secret: boolean): Promise<void> {
    await writeGlobals(fixture.root, { variables: [{ name, value, enabled: true, secret }] });
}

/** A folder `orders/own` whose variables name what the environment names too. */
async function declareFolder(name: string): Promise<void> {
    await fixture.file('orders/collection.yaml', 'name: Orders\n');
    await fixture.file(
        'orders/own/folder.yaml',
        `name: Own\nvariables:\n  - name: ${name}\n    value: from-folder\n    enabled: true\n    secret: false\n`,
    );
}

beforeEach(async () => {
    fixture = await startCliFixture();
});

afterEach(async () => {
    await fixture.stop();
});

describe('the values a run starts with', () => {
    it('are what --var and MANDOR_VAR_<NAME> hand it, for the names its environment declares', async () => {
        const env = { MANDOR_VAR_BASEURL: 'http://other.test', MANDOR_VAR_SHELL: 'bash' };
        const values = await runValues(await ask({ vars: ['region=eu'], env }));

        expect(values.handed).toEqual({ baseUrl: 'http://other.test', region: 'eu' });
        expect(values.variables).toEqual({});
    });

    /** An agent is no person: what it sets resolves as a script's, but a secret stays marked. */
    it('keep what an agent asks for apart, above what the person handed', async () => {
        const values = await runValues(
            await ask({
                vars: ['region=eu', 'tier=gold'],
                agent: { region: 'us', token: SECRET },
            }),
        );

        expect(values.handed).toEqual({ region: 'eu', tier: 'gold' });
        expect(values.variables).toEqual({ region: 'us', token: SECRET });
        await expect(values.readSecret(TOKEN_KEY)).resolves.toBe(SECRET);
    });

    /** A secret has no value on disk: the one handed answers for the key the app keeps it under. */
    it('answer a secret handed under its key, and hide it from then on', async () => {
        const values = await runValues(await ask({ vars: [`token=${SECRET}`] }));

        await expect(values.readSecret(TOKEN_KEY)).resolves.toBe(SECRET);
        expect(redactedText(`Bearer ${SECRET}`)).toBe('Bearer [redacted]');
    });

    /** The mark is of the name: a global secret does not take back what overrides a plain one. */
    it.each<['handed' | 'agent', Partial<ValuesAsk>]>([
        ['handed', { vars: ['baseUrl=http://mio.test'] }],
        ['agent', { agent: { baseUrl: 'http://mio.test' } }],
    ])('resolve a %s name plain here and secret in the globals', async (_who, fields) => {
        await declareGlobal('baseUrl', '', true);

        await expect(resolvedIn(fields, 'baseUrl')).resolves.toEqual({
            text: 'http://mio.test',
            secret: true,
        });
    });

    it.each<['handed' | 'agent', Partial<ValuesAsk>]>([
        ['handed', { vars: [`token=${SECRET}`] }],
        ['agent', { agent: { token: SECRET } }],
    ])('keep a %s secret secret above a folder that names it plain', async (_who, fields) => {
        await declareFolder('token');

        await expect(resolvedIn(fields, 'token', 'orders/own')).resolves.toEqual({
            text: SECRET,
            secret: true,
        });
    });

    it('keep a secret of the environment secret when the globals declare it plain', async () => {
        await declareGlobal('token', 'from-globals', false);

        await expect(resolvedIn({ vars: [`token=${SECRET}`] }, 'token')).resolves.toEqual({
            text: SECRET,
            secret: true,
        });
    });

    it('read no value for a secret the run was not handed', async () => {
        const values = await runValues(await ask({}));

        await expect(values.readSecret(TOKEN_KEY)).resolves.toBeNull();
        expect(redactedText(SECRET)).toBe(SECRET);
    });

    it('learn a secret of the globals the same way, from the process', async () => {
        const secret = { name: 'apiKey', value: '', enabled: true, secret: true };

        await writeGlobals(fixture.root, { variables: [secret] });

        const values = await runValues(await ask({ env: { MANDOR_VAR_APIKEY: SECRET } }));

        await expect(values.readSecret(globalsSecretKey('local', 'apiKey'))).resolves.toBe(SECRET);
        expect(redactedText(SECRET)).toBe('[redacted]');
    });

    it('learn only the secrets of the globals when the run has no environment', async () => {
        const values = await runValues(await ask({ environment: null, vars: [`token=${SECRET}`] }));

        await expect(values.readSecret(TOKEN_KEY)).resolves.toBeNull();
        expect(values.handed).toEqual({ token: SECRET });
    });

    it('fail when the globals are there and cannot be read', async () => {
        await writeFile(globalsFile(fixture.root), 'variables: [unclosed\n');

        await expect(runValues(await ask({}))).rejects.toThrow();
    });
});
