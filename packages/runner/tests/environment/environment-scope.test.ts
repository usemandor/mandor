import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeRepoTree, writeEnvironment, writeGlobals } from '@mandor/store-fs';
import { globalsSecretKey, resolveTemplates } from '@mandor/vars';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    environmentScope,
    type EnvironmentPlace,
    rulingEnvironmentId,
    variableScopeOf,
} from '../../src/environment/environment-scope.js';
import { environmentSecretKey } from '../../src/environment/environment-secret-key.js';
import { sessionSecrets } from '../../src/secret/session-secrets.js';

let root: string;
let place: EnvironmentPlace;

function placeKeeping(kept: Record<string, string>): EnvironmentPlace {
    return { root, repo: 'repo-1', readSecret: (key) => Promise.resolve(kept[key] ?? null) };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-env-scope-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'staging',
            name: 'Staging',
            variables: [
                { name: 'host', value: 'api.test', enabled: true, secret: false },
                { name: 'token', value: '', enabled: true, secret: true },
                { name: 'off', value: 'x', enabled: false, secret: false },
            ],
        }),
    );
    place = placeKeeping({
        [environmentSecretKey(
            { repo: 'repo-1', workspaceId: 'payments', environmentId: 'staging' },
            'token',
        )]: 's3cret-value',
    });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('environmentScope', () => {
    it('holds no value when no environment was chosen, and still knows the secret names', async () => {
        await expect(environmentScope(place, 'payments', null, null)).resolves.toEqual({
            environment: null,
            values: {},
            secrets: {},
            secretNames: ['token'],
            globals: { values: {}, secrets: {} },
            chain: [expect.objectContaining({ level: 'workspace' })],
            dynamic: expect.any(Object) as unknown,
            declaredNames: [],
        });
    });

    it('gathers the plain values of the file and the secrets of the keychain apart', async () => {
        const scope = await environmentScope(place, 'payments', 'staging', null);

        expect(scope.environment?.name).toBe('Staging');
        expect(scope.values).toEqual({ host: 'api.test' });
        expect(scope.secrets).toEqual({ token: 's3cret-value' });
    });

    it('leaves out a secret this machine keeps no value for', async () => {
        const scope = await environmentScope(placeKeeping({}), 'payments', 'staging', null);

        expect(scope.secrets).toEqual({});
        expect(scope.values).not.toHaveProperty('token');
    });

    it('does not fail when the keyring throws: the variable stays empty', async () => {
        const broken: EnvironmentPlace = {
            ...place,
            readSecret: () => Promise.reject(new Error('locked')),
        };

        await expect(environmentScope(broken, 'payments', 'staging', null)).resolves.toMatchObject({
            secrets: {},
        });
    });

    it('gathers the enabled globals apart from the environment, the secret ones kept here', async () => {
        await writeGlobals(root, {
            variables: [
                { name: 'host', value: 'global.test', enabled: true, secret: false },
                { name: 'region', value: 'eu', enabled: true, secret: false },
                { name: 'off', value: 'x', enabled: false, secret: false },
                { name: 'key', value: '', enabled: true, secret: true },
            ],
        });

        const kept = placeKeeping({ [globalsSecretKey('repo-1', 'key')]: 'global-secret' });
        const scope = await environmentScope(kept, 'payments', 'staging', null);

        expect(scope.globals).toEqual({
            values: { host: 'global.test', region: 'eu' },
            secrets: { key: 'global-secret' },
        });
        expect(sessionSecrets()).toContain('global-secret');
    });

    it('reads no globals from an origin that never saved them', async () => {
        const scope = await environmentScope(place, 'payments', null, null);

        expect(scope.globals).toEqual({ values: {}, secrets: {} });
    });
});

describe('an origin whose files do not load', () => {
    /** A resolution has to go on with what it can read: a broken file is a level that says nothing. */
    it('reads no globals from a file that cannot be read, and goes on with the rest', async () => {
        await writeFile(join(root, 'globals.yaml'), 'variables: not-a-list\n', 'utf8');

        const scope = await environmentScope(place, 'payments', 'staging', null);

        expect(scope.globals).toEqual({ values: {}, secrets: {} });
        expect(scope.values).toEqual({ host: 'api.test' });
    });

    /** The file names a default, but it does not load: its word is not taken, and the chosen one is. */
    it('takes no default environment from a workspace file that does not load', async () => {
        await writeFile(
            join(root, 'workspaces', 'payments', 'workspace.yaml'),
            'id: payments\nname: Payments\nkind: nothing-known\ndefaultEnvironment: staging\n',
            'utf8',
        );

        const none = await environmentScope(place, 'payments', null, null);
        const chosen = await environmentScope(place, 'payments', 'staging', null);

        expect(none.environment).toBeNull();
        expect(chosen.values).toEqual({ host: 'api.test' });
    });
});

describe('the globals in a resolution', () => {
    /** A url resolves against the globals too: a kept value has to be there, not its blank. */
    it('answers with the kept values over their blanks', async () => {
        await writeGlobals(root, {
            variables: [
                { name: 'host', value: 'global.test', enabled: true, secret: false },
                { name: 'key', value: '', enabled: true, secret: true },
            ],
        });

        const kept = placeKeeping({ [globalsSecretKey('repo-1', 'key')]: 'global-secret' });
        const scope = await environmentScope(kept, 'payments', null, null);

        const { values } = resolveTemplates({ url: '{{host}}/{{key}}' }, variableScopeOf(scope));

        expect(values).toEqual({ url: 'global.test/global-secret' });
    });
});

async function defaultsToStaging(): Promise<void> {
    const file = join(root, 'workspaces', 'payments', 'workspace.yaml');

    await writeFile(file, `${await readFile(file, 'utf8')}defaultEnvironment: staging\n`, 'utf8');
}

describe('the environment that rules with none chosen', () => {
    it('is the default of the workspace, unless one is chosen', async () => {
        await defaultsToStaging();

        await writeEnvironment(
            root,
            'payments',
            createEnvironment({ id: 'prod', name: 'Prod', variables: [] }),
        );

        await expect(rulingEnvironmentId(root, 'payments', null)).resolves.toBe('staging');
        await expect(rulingEnvironmentId(root, 'payments', 'prod')).resolves.toBe('prod');
    });

    /** Deleted here or on another machine: a socket still opens and a request still goes out. */
    it('counts a chosen environment with no file as not chosen', async () => {
        await defaultsToStaging();

        await expect(rulingEnvironmentId(root, 'payments', 'gone')).resolves.toBe('staging');

        const scope = await environmentScope(place, 'payments', 'gone', null);

        expect(scope.values).toEqual({ host: 'api.test' });
        expect(scope.secrets).toEqual({ token: 's3cret-value' });
    });

    it('is none when the default has no file either', async () => {
        const file = join(root, 'workspaces', 'payments', 'workspace.yaml');

        await writeFile(file, `${await readFile(file, 'utf8')}defaultEnvironment: gone\n`, 'utf8');

        await expect(rulingEnvironmentId(root, 'payments', 'lost')).resolves.toBeNull();
        await expect(environmentScope(place, 'payments', null, null)).resolves.toMatchObject({
            environment: null,
            values: {},
        });
    });

    it('refuses over a file that exists and cannot be read', async () => {
        await writeFile(
            join(root, 'workspaces', 'payments', 'environments', 'staging.yaml'),
            'variables: not-a-list\n',
            'utf8',
        );

        await expect(environmentScope(place, 'payments', 'staging', null)).rejects.toThrow();
    });

    it('gives its values to what resolves', async () => {
        await defaultsToStaging();

        const scope = await environmentScope(place, 'payments', null, null);

        expect(scope.environment?.id).toBe('staging');
        expect(scope.values).toEqual({ host: 'api.test' });
        expect(scope.secrets).toEqual({ token: 's3cret-value' });
    });
});

describe('what the person handed the work', () => {
    it('resolves above the folders and the environment, under what scripts set', async () => {
        const handed = { ...place, handed: { host: 'handed.test', region: 'eu' } };
        const scope = await environmentScope(handed, 'payments', 'staging', null);
        const composed = variableScopeOf(scope, { region: 'from-script' });
        const resolved = resolveTemplates({ url: '{{host}}/{{region}}' }, composed);

        expect(resolved.values).toEqual({ url: 'handed.test/from-script' });
        expect(resolved.used).toContainEqual({ name: 'host', level: 'handed', secret: false });
    });
});

describe('variableScopeOf', () => {
    it('resolves the environment over the globals, a kept value as a secret', async () => {
        await writeGlobals(root, {
            variables: [
                { name: 'host', value: 'global.test', enabled: true, secret: false },
                { name: 'region', value: 'eu', enabled: true, secret: false },
            ],
        });

        const scope = variableScopeOf(await environmentScope(place, 'payments', 'staging', null));
        const resolved = resolveTemplates({ url: '{{host}}/{{region}}', auth: '{{token}}' }, scope);

        expect(resolved.values).toEqual({ url: 'api.test/eu', auth: 's3cret-value' });
        expect(resolved.used).toContainEqual({ name: 'token', level: 'environment', secret: true });
        expect(resolved.used).toContainEqual({ name: 'region', level: 'globals', secret: false });
    });
});

describe('a value a script set under a name marked secret', () => {
    beforeEach(async () => {
        await writeEnvironment(
            root,
            'payments',
            createEnvironment({
                id: 'staging',
                name: 'Staging',
                variables: [
                    { name: 'host', value: 'api.test', enabled: true, secret: false },
                    { name: 'token', value: '', enabled: true, secret: true },
                    { name: 'resting', value: '', enabled: false, secret: true },
                ],
            }),
        );
        await writeGlobals(root, {
            variables: [{ name: 'key', value: '', enabled: true, secret: true }],
        });
    });

    /** On or off, with a value here or without one: the mark is the person's, on the name. */
    it('is a secret, whatever of the name this machine keeps', async () => {
        const scope = await environmentScope(placeKeeping({}), 'payments', 'staging', null);
        const script = { token: 'set-1', resting: 'set-2', key: 'set-3', host: 'plain' };
        const { used } = resolveTemplates(
            { all: '{{token}} {{resting}} {{key}} {{host}}' },
            variableScopeOf(scope, script),
        );

        expect(scope.secretNames).toEqual(['token', 'resting', 'key']);
        expect(used).toEqual([
            { name: 'token', level: 'script', secret: true },
            { name: 'resting', level: 'script', secret: true },
            { name: 'key', level: 'script', secret: true },
            { name: 'host', level: 'script', secret: false },
        ]);
    });

    it('is hidden from then on in everything that leaves the process', async () => {
        const scope = await environmentScope(placeKeeping({}), 'payments', 'staging', null);

        variableScopeOf(scope, { token: 'learnt-from-a-script', host: 'plain-from-a-script' });

        expect(sessionSecrets()).toContain('learnt-from-a-script');
        expect(sessionSecrets()).not.toContain('plain-from-a-script');
    });
});
