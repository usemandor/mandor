import type { EditorOptions } from '@mandor/ui';
import { selectTabs, shellStore } from '@mandor/shell';
import { loadSchemaChecker } from '@mandor/validate';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useModelReferences } from '../src/hooks/useModelReferences.js';
import { modelIndex } from '../src/lib/model-index.js';
import { modelSuggestions } from '../src/lib/model-suggestions.js';
import { modelsStore } from '../src/models-store.js';
import { AppProviders } from './support/app-providers.js';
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
    it('notes the folder of each one called, and says what is wrong with the one nobody has', () => {
        const { result } = renderHook(() => useModelReferences(OPTIONS), { wrapper: AppProviders });
        const marked = result.current.references?.referencesOf(SCHEMA);

        expect(marked?.map(({ name, note, error }) => [name, note, error])).toEqual([
            ['Money', 'Shop', undefined],
            ['Card', undefined, undefined],
            ['Gone', 'does not exist', 'No model is called “Gone”'],
        ]);
        expect(result.current.wordWrap).toBe('on');
    });

    it('marks nothing until the models are listed, and follows the list', () => {
        modelsStore.getState().reset();

        const { result } = renderHook(() => useModelReferences(OPTIONS), { wrapper: AppProviders });

        expect(result.current.references).toBeUndefined();

        act(() => {
            modelsStore.getState().setTree([modelNode('Gone')]);
        });

        expect(result.current.references?.referencesOf(SCHEMA).at(-1)?.error).toBeUndefined();
    });

    it('says a model that cannot be used is so, and still opens it', async () => {
        await loadSchemaChecker();
        modelsStore.setState({
            schemas: { Card: '{"type": "nothing"}', Money: '{"type": "number"}' },
        });

        const { result } = renderHook(() => useModelReferences(OPTIONS), { wrapper: AppProviders });
        const marked = result.current.references?.referencesOf(SCHEMA);

        expect(marked?.map(({ error, missing, name }) => [name, error, missing])).toEqual([
            ['Money', undefined, undefined],
            [
                'Card',
                'The model “Card” cannot be used: its schema has an error or uses another draft',
                undefined,
            ],
            ['Gone', 'No model is called “Gone”', true],
        ]);
    });

    it('marks what keeps the schema from being read, beside what the options check', async () => {
        await loadSchemaChecker();

        const check = () => [{ from: 0, message: 'own', severity: 'warning' as const, to: 1 }];
        const options = { ...OPTIONS, check };
        const { result } = renderHook(() => useModelReferences(options), { wrapper: AppProviders });

        expect(result.current.check?.('{"pattern": "("}')).toEqual([
            { from: 0, message: 'own', severity: 'warning', to: 1 },
            { from: 12, message: 'Invalid regular expression', severity: 'error', to: 15 },
        ]);
    });

    it('opens the model of a name pressed, in a tab of its own', () => {
        const { result } = renderHook(() => useModelReferences(OPTIONS), { wrapper: AppProviders });

        act(() => {
            result.current.references?.onOpen('Money', false);
        });

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('Money'),
        ]);
    });
});

describe('the models offered while a name is written', () => {
    const DESCRIBED = {
        ...modelNode('Money', 'shop'),
        description: '# An amount\nWith its currency.',
    };
    const models = modelIndex([folderNode('shop', 'Shop', [DESCRIBED]), modelNode('Card')]);

    it('gives each with its folder and the first line of its description', () => {
        const [money, card] = modelSuggestions(models, '{"$ref": ""}', 10);

        expect(money).toEqual({
            filterText: '"Money Shop',
            from: 9,
            insertText: '"Money"',
            kind: 'type',
            label: 'Money',
            note: 'Shop',
            sortText: '!Money',
            summary: 'An amount',
            to: 11,
        });
        expect(card).toMatchObject({ filterText: '"Card', label: 'Card' });
        expect(card?.summary).toBeUndefined();
    });

    /** A name still open has no closing quote to replace: the one written closes it. */
    it('replaces a name still open up to where it stops', () => {
        const [money] = modelSuggestions(models, '{"$ref": "Mo', 12);

        expect(money).toMatchObject({ from: 9, to: 12 });
    });

    it('offers nothing outside the name of another schema', () => {
        expect(modelSuggestions(models, '{"type": ""}', 10)).toEqual([]);
    });

    it('comes with the options of the editor', () => {
        const { result } = renderHook(() => useModelReferences(OPTIONS), { wrapper: AppProviders });

        expect(result.current.suggest?.('{"$ref": ""}', 10).map(({ label }) => label)).toEqual([
            'Money',
            'Card',
        ]);
    });
});
