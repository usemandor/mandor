import type { EditorOptions } from '@mandor/ui';
import { selectTabs, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useModelReferences } from '../src/hooks/useModelReferences.js';
import { modelIndex } from '../src/lib/model-index.js';
import { modelsStore } from '../src/models-store.js';
import { folderNode, modelNode, openWorkspace, resourceOf } from './support/model-tree.js';

const TREE = [folderNode('shop', 'Shop', [modelNode('Money', 'shop')]), modelNode('Card')];

const OPTIONS: EditorOptions = { wordWrap: 'on' };

const SCHEMA = '{"anyOf": [{"$ref": "Money"}, {"$ref": "Card"}, {"$ref": "Gone"}]}';

beforeEach(() => {
    openWorkspace(TREE);
});

afterEach(cleanup);

describe('the models by name', () => {
    it('says the folder of each, and passes over a file repeating a name', () => {
        const repeated = { ...modelNode('Card', 'shop'), duplicate: true as const };
        const index = modelIndex([...TREE, repeated]);

        expect(index.get('Money')).toEqual({ name: 'Money', folder: 'Shop' });
        expect(index.get('Card')).toEqual({ name: 'Card' });
    });

    it('is built once for a tree', () => {
        expect(modelIndex(TREE)).toBe(modelIndex(TREE));
    });
});

describe('the models a schema editor marks', () => {
    it('notes the folder of each one called, and warns of the one nobody has', () => {
        const { result } = renderHook(() => useModelReferences(OPTIONS));
        const marked = result.current.references?.referencesOf(SCHEMA);

        expect(marked?.map(({ name, note, warning }) => [name, note, warning])).toEqual([
            ['Money', 'Shop', undefined],
            ['Card', undefined, undefined],
            ['Gone', 'does not exist', 'No model is called “Gone”'],
        ]);
        expect(result.current.wordWrap).toBe('on');
    });

    it('marks nothing until the models are listed, and follows the list', () => {
        modelsStore.getState().reset();

        const { result } = renderHook(() => useModelReferences(OPTIONS));

        expect(result.current.references).toBeUndefined();

        act(() => {
            modelsStore.getState().setTree([modelNode('Gone')]);
        });

        expect(result.current.references?.referencesOf(SCHEMA).at(-1)?.warning).toBeUndefined();
    });

    it('opens the model of a name pressed, in a tab of its own', () => {
        const { result } = renderHook(() => useModelReferences(OPTIONS));

        act(() => {
            result.current.references?.onOpen('Money', false);
        });

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('Money'),
        ]);
    });
});
