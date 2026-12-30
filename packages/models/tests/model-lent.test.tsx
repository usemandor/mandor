// @vitest-environment jsdom
import { success } from '@mandor/ipc';
import { bridge, selectTabs, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useModelReferences } from '../src/hooks/useModelReferences.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
import { folderNode, modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const TREE = [folderNode('shop', 'Shop', [modelNode('Money', 'shop')])];
const SCHEMA = '{ "$ref": "Money" }';

function lentOfTheHook() {
    const { result } = renderHook(() => useModelReferences({ wordWrap: 'on' }), {
        wrapper: AppProviders,
    });
    const { lent } = result.current;

    if (lent === undefined) {
        throw new Error('nothing to lend');
    }

    return lent;
}

beforeEach(() => {
    openWorkspace(TREE);
    vi.spyOn(bridge.model, 'schemas').mockResolvedValue(
        success([{ name: 'Money', schema: '{"type": "number"}' }]),
    );
});

afterEach(() => {
    cleanup();
});

describe('the models a schema calls, lent to its editor', () => {
    it('finds the calls as the links do', () => {
        expect(lentOfTheHook().callsOf(SCHEMA)).toEqual([
            { error: undefined, from: 10, name: 'Money', note: 'Shop', to: 17 },
        ]);
    });

    it('asks for the schemas of the workspace the first time one is shown, and then gives it', async () => {
        const lent = lentOfTheHook();
        const changed = vi.fn();
        const stop = lent.watch(changed);

        expect(lent.textOf('Money')).toBeUndefined();

        await waitFor(() => {
            expect(lent.textOf('Money')).toBe('{"type": "number"}');
        });

        expect(changed).toHaveBeenCalled();
        stop();
    });

    it('tells of a model that changes and of nothing else', () => {
        const lent = lentOfTheHook();
        const changed = vi.fn();
        const stop = lent.watch(changed);

        act(() => {
            modelsStore.getState().reset();
        });
        changed.mockClear();
        act(() => {
            modelsStore.setState({ listed: true });
        });

        expect(changed).not.toHaveBeenCalled();

        act(() => {
            modelsStore.getState().setTree(TREE);
        });

        expect(changed).toHaveBeenCalledOnce();
        stop();
    });

    it('has nothing to give with no workspace open', () => {
        const lent = lentOfTheHook();

        shellStore.setState({ activeWorkspaceId: null });

        expect(lent.textOf('Money')).toBeUndefined();
        expect(bridge.model.schemas).not.toHaveBeenCalled();
    });

    it('names its arrows and its button, and opens the model a link names', () => {
        const lent = lentOfTheHook();

        act(() => {
            lent.onOpen('Money', false);
        });

        expect(lent.labels.show('Money')).toBe('View Money here');
        expect(lent.labels.hide('Money')).toBe('Close Money');
        expect(lent.labels.more(2)).toBe('Show 2 more lines');
        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('Money'),
        ]);
    });
});
