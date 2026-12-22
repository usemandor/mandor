import { createFakeBridge } from '@mandor/ipc/testing';
import { failure, type CoreBridge, type ScriptVariablePreview, success } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import { describe, expect, it, vi } from 'vitest';

import { createEnvStore, type EnvStoreApi } from '../src/env-store.js';

type ScriptsArea = CoreBridge['scripts'];

const HOST = { name: 'host', preview: 'script.test' };
const PAGE = { name: 'page', preview: '2' };
const PROD = { workspaceId: 'pagos', environmentId: 'prod' };

/** A store over what main holds, which a write by hand in the environment drops there. */
function storeOver(held: Record<string, ScriptVariablePreview[]>) {
    const scripts = {
        dropVariable: vi.fn<ScriptsArea['dropVariable']>(() => Promise.resolve(success({}))),
        readVariables: vi.fn<ScriptsArea['readVariables']>(() =>
            Promise.resolve(success({ environments: { ...held } })),
        ),
    };
    const written = createEnvironment({ id: 'prod', name: 'Prod' });
    const bridge = createFakeBridge({
        environment: {
            update: () => {
                held['prod'] = [];

                return Promise.resolve(success(written));
            },
            delete: () => {
                delete held['prod'];

                return Promise.resolve(success({}));
            },
        },
        scripts,
    });

    return { scripts, store: createEnvStore(bridge) };
}

function shown(store: EnvStoreApi): unknown {
    return store.getState().scriptVariables;
}

describe('what scripts set, in the window', () => {
    it('comes with the environments of a workspace, before any send', async () => {
        const { store } = storeOver({ prod: [HOST] });

        await store.getState().load('pagos');

        expect(shown(store)).toEqual({ pagos: { prod: [HOST] } });
    });

    it('is read again after a write by hand and after deleting an environment', async () => {
        const { store } = storeOver({ prod: [HOST], dev: [PAGE] });

        await store.getState().load('pagos');
        await store.getState().update('pagos', 'prod', { variables: [] });

        expect(shown(store)).toEqual({ pagos: { prod: [], dev: [PAGE] } });

        await store.getState().remove('pagos', 'prod');

        expect(shown(store)).toEqual({ pagos: { dev: [PAGE] } });
    });

    it('stays as it was when main refuses to tell it', async () => {
        const { scripts, store } = storeOver({});

        store.getState().showScriptVariables('pagos', 'prod', [HOST]);
        scripts.readVariables.mockResolvedValueOnce(failure('fs-read', 'none'));
        await store.getState().readScriptVariables('pagos');

        expect(shown(store)).toEqual({ pagos: { prod: [HOST] } });
    });

    it('takes the answer asked last, whatever order they come in', async () => {
        const { scripts, store } = storeOver({ prod: [PAGE] });
        let answerFirst: (held: ScriptVariablePreview[]) => void = () => undefined;

        scripts.readVariables.mockReturnValueOnce(
            new Promise((resolve) => {
                answerFirst = (prod) => {
                    resolve(success({ environments: { prod } }));
                };
            }),
        );

        const first = store.getState().readScriptVariables('pagos');

        await store.getState().readScriptVariables('pagos');
        answerFirst([HOST]);
        await first;

        expect(shown(store)).toEqual({ pagos: { prod: [PAGE] } });
    });

    it('lets go of one name in main and then here, and keeps it when main refuses', async () => {
        const { scripts, store } = storeOver({});

        store.getState().showScriptVariables('pagos', 'prod', [HOST, PAGE]);
        scripts.dropVariable.mockResolvedValueOnce(failure('not-found', 'none'));

        await expect(store.getState().dropScriptVariable(PROD, 'host')).resolves.toBe('not-found');
        expect(shown(store)).toEqual({ pagos: { prod: [HOST, PAGE] } });

        await expect(store.getState().dropScriptVariable(PROD, 'host')).resolves.toBeNull();
        expect(scripts.dropVariable).toHaveBeenLastCalledWith({ ...PROD, name: 'host' });
        expect(shown(store)).toEqual({ pagos: { prod: [PAGE] } });
    });
});
