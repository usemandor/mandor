import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { createScriptVariables, type ScriptVariables } from '@mandor/runner';
import { createEnvironment, type Variable } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeGlobals, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { registerScriptVariablesHandlers } from '../../src/script/script-variables.handlers.js';
import { spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';

const DEV = { origin: 'local', workspaceId: 'ws-1', environmentId: 'dev' };
const NONE = { ...DEV, environmentId: null };

let root: string;
let ipc: IpcSpy;
let dispose: () => void;
let variables: ScriptVariables;
let open: () => void;

function set(place: typeof DEV | typeof NONE, values: Record<string, string>): void {
    const effects = Object.entries(values).map(([name, value]) => ({ name, value }));

    variables.apply(place, variables.generation(place), effects);
}

function secret(name: string): Variable {
    return { enabled: true, name, secret: true, value: '' };
}

/** The channels as they are while the file of the last run is still being read. */
function reopenLater(): void {
    dispose();

    const opened = new Promise<void>((resolve) => {
        open = resolve;
    });

    dispose = registerScriptVariablesHandlers(ipc, { ...variables, opened });
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-script-variables-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'ws-1', name: 'Pagos', kind: 'async' });
    await writeEnvironment(
        root,
        'ws-1',
        createEnvironment({ id: 'dev', name: 'Dev', variables: [secret('token')] }),
    );
    ipc = spyIpc();
    variables = createScriptVariables();

    const opened = new Promise<void>((resolve) => {
        open = resolve;
    });

    open();
    dispose = registerScriptVariablesHandlers(ipc, { ...variables, opened });
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
});

afterEach(async () => {
    dispose();
    setActiveOrigin(null);
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('clearing what scripts set', () => {
    it('clears the workspace asked, in the origin open, and leaves the others', async () => {
        const here = { origin: 'local', workspaceId: 'ws-1', environmentId: 'env' };
        const other = { ...here, workspaceId: 'ws-2' };
        const elsewhere = { ...here, origin: 'other' };

        for (const place of [here, other, elsewhere]) {
            variables.apply(place, variables.generation(place), [{ name: 'a', value: '1' }]);
        }

        await expect(
            ipc.call(CHANNELS.scriptsClearVariables, { workspaceId: 'ws-1' }),
        ).resolves.toEqual({ ok: true, value: {} });
        expect(variables.values(here)).toEqual({});
        expect(variables.values(other)).toEqual({ a: '1' });
        expect(variables.values(elsewhere)).toEqual({ a: '1' });
    });

    it('refuses a request without a workspace, and answers a refusal with no origin open', async () => {
        await expect(ipc.call(CHANNELS.scriptsClearVariables, {})).resolves.toMatchObject({
            ok: false,
        });
        setActiveOrigin(null);
        await expect(
            ipc.call(CHANNELS.scriptsClearVariables, { workspaceId: 'ws-1' }),
        ).resolves.toMatchObject({ ok: false });
    });
});

describe('what scripts set, as a window sees it', () => {
    const read = () => ipc.call(CHANNELS.scriptsReadVariables, { workspaceId: 'ws-1' });

    it('answers by environment, with none under an empty name, and leaves out one with nothing', async () => {
        set(DEV, { host: 'api.test' });
        set({ ...DEV, workspaceId: 'ws-2' }, { host: 'other.test' });

        await expect(read()).resolves.toEqual({
            ok: true,
            value: { environments: { dev: [{ name: 'host', preview: 'api.test' }] } },
        });

        set(NONE, { user: 'ana' });

        await expect(read()).resolves.toMatchObject({
            value: { environments: { '': [{ name: 'user', preview: 'ana' }] } },
        });
    });

    it('never shows a value set under a name marked secret, not in another value either', async () => {
        await writeGlobals(root, { variables: [secret('apiKey')] });
        set(DEV, { token: 'tok-from-script', apiKey: 'key-from-script', note: 'tok-from-script!' });

        const answer = JSON.stringify(await read());

        expect(answer).toContain('"note"');
        expect(answer).not.toContain('tok-from-script');
        expect(answer).not.toContain('key-from-script');
    });

    it('waits for what the last run kept before it answers', async () => {
        reopenLater();

        const answer = read();

        // Two whole reads by a door that waits for nothing: the first one would be long done.
        const other = spyIpc();
        const close = registerScriptVariablesHandlers(other, {
            ...variables,
            opened: Promise.resolve(),
        });

        await other.call(CHANNELS.scriptsReadVariables, { workspaceId: 'ws-1' });
        await other.call(CHANNELS.scriptsReadVariables, { workspaceId: 'ws-1' });
        close();
        set(DEV, { host: 'back.test' });
        open();

        await expect(answer).resolves.toMatchObject({
            value: { environments: { dev: [{ name: 'host', preview: 'back.test' }] } },
        });
    });

    it('answers a refusal when the environments cannot be read, or no origin is open', async () => {
        const environments = join(root, 'workspaces', 'ws-1', 'environments');

        await rm(environments, { recursive: true, maxRetries: 10, force: true });
        await writeFile(environments, 'not a folder');
        await expect(read()).resolves.toMatchObject({ ok: false });
        setActiveOrigin(null);
        await expect(read()).resolves.toMatchObject({ ok: false });
        await expect(ipc.call(CHANNELS.scriptsReadVariables, {})).resolves.toMatchObject({
            ok: false,
        });
    });
});

describe('letting go of one value a script set', () => {
    const drop = (environmentId: string | null, name: string) =>
        ipc.call(CHANNELS.scriptsDropVariable, { workspaceId: 'ws-1', environmentId, name });

    it('drops what the last run kept too, when it is asked before that came back', async () => {
        reopenLater();

        const dropped = drop('dev', 'host');

        set(DEV, { host: 'back.test' });
        open();
        await dropped;

        expect(variables.values(DEV)).toEqual({});
    });

    it('drops that name in that environment, and nothing else', async () => {
        set(DEV, { host: 'api.test', user: 'ana' });
        set(NONE, { host: 'none.test' });

        await expect(drop('dev', 'host')).resolves.toEqual({ ok: true, value: {} });
        expect(variables.values(DEV)).toEqual({ user: 'ana' });
        expect(variables.values(NONE)).toEqual({ host: 'none.test' });

        await drop(null, 'host');

        expect(variables.values(NONE)).toEqual({});
    });

    it('refuses a request without a name, and answers a refusal with no origin open', async () => {
        await expect(drop('dev', '')).resolves.toMatchObject({ ok: false });
        setActiveOrigin(null);
        await expect(drop('dev', 'host')).resolves.toMatchObject({ ok: false });
    });
});

describe('the registration', () => {
    it('answers its three channels and releases them all', () => {
        expect(ipc.registered()).toEqual([
            CHANNELS.scriptsClearVariables,
            CHANNELS.scriptsReadVariables,
            CHANNELS.scriptsDropVariable,
        ]);
        dispose();
        expect(ipc.registered()).toEqual([]);
    });
});
