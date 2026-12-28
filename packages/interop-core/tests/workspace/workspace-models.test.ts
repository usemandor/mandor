// `workspace-models.ts` and `schema-texts.ts`: which models a part of a workspace takes, and how a
// format with no place for them gets each schema whole.
import { describe, expect, it } from 'vitest';

import {
    mapSchemaTexts,
    schemaTextsIn,
    selectWorkspaceData,
    withModelsInlined,
    withReachedModels,
    workspaceToIr,
    type WorkspaceData,
} from '../../src/index.js';

const MODELS = [
    { name: 'Order', schema: '{"items":{"$ref":"Line"}}', folder: ['Sales'] },
    { name: 'Line', schema: '{"type":"object"}' },
    { name: 'Spare', schema: '{"type":"string"}' },
];

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [],
    globals: [],
    docs: [{ name: 'read.md', title: 'Read', text: 'Read', body: 'Read' }],
    models: MODELS,
    collections: [
        {
            name: 'Orders',
            settings: { variables: [], headers: [] },
            folders: [],
            items: [
                {
                    kind: 'http',
                    name: 'create',
                    tags: [],
                    body: { method: 'POST', url: '/orders', bodySchema: '{"$ref":"Order"}' },
                },
            ],
        },
    ],
};

function names(data: WorkspaceData): string[] {
    return (data.models ?? []).map(({ name }) => name);
}

describe('the schema texts of a workspace', () => {
    it('are found wherever they sit, and replaced without touching the rest', () => {
        const data = {
            body: '{"schema": "not one"}',
            rows: [{ schema: 'a' }, { name: 'b' }],
            responseSchemas: { 200: 'c' },
        };

        expect(schemaTextsIn(data)).toEqual(['a', 'c']);

        const mapped = mapSchemaTexts(data, (text) => text.toUpperCase());

        expect(mapped.rows).toEqual([{ schema: 'A' }, { name: 'b' }]);
        expect(mapped.responseSchemas).toEqual({ 200: 'C' });
        expect(mapSchemaTexts(data, (text) => text)).toBe(data);
    });
});

describe('the models of a part of a workspace', () => {
    it('are the ones it calls, through other models too, in the order they are kept', () => {
        expect(names(withReachedModels(DATA))).toEqual(['Order', 'Line']);
    });

    it('are all of them when the whole workspace is chosen', () => {
        const chosen = new Set(['doc/read.md', 'collection/0/item/0']);

        expect(names(selectWorkspaceData(DATA, chosen, 'workspace', []))).toEqual([
            'Order',
            'Line',
            'Spare',
        ]);
    });

    it('are only the reached ones when something is left out', () => {
        expect(names(selectWorkspaceData(DATA, new Set(), 'workspace', []))).toEqual([]);
    });

    it('are none to add where the workspace keeps none', () => {
        const without = { ...DATA, models: undefined };

        expect(withReachedModels(without)).toBe(without);
    });
});

describe('a workspace for a format with no models', () => {
    it('writes each schema that calls one with it inside, and keeps no model', () => {
        const inlined = withModelsInlined(DATA);
        const [text = ''] = schemaTextsIn(inlined);
        const schema = JSON.parse(text) as Record<string, unknown>;

        expect(inlined.models).toBeUndefined();
        expect(Object.keys(schema['$defs'] as object)).toEqual(['Order', 'Line']);
    });

    it('is left as it is when it keeps none', () => {
        const without = { ...DATA, models: undefined };

        expect(withModelsInlined(without)).toEqual(without);
    });
});

describe('the document of a workspace with models', () => {
    it('carries them by name, without their folders', () => {
        expect(workspaceToIr(DATA).models?.[0]).toEqual({
            name: 'Order',
            schema: '{"items":{"$ref":"Line"}}',
        });
    });
});
