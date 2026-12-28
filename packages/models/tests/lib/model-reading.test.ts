import { describe, expect, it } from 'vitest';

import { callersOf } from '../../src/lib/callers-of.js';
import { countUses } from '../../src/lib/count-uses.js';
import { modelFields } from '../../src/lib/model-fields.js';
import { modelUseGroups } from '../../src/lib/model-use-groups.js';
import { called } from '../../src/lib/schema-calls.js';
import { modelDocumentOf, schemaReader } from '../../src/lib/schema-reader.js';
import { isSchemaNode, schemaShape } from '../../src/lib/schema-shape.js';
import { schemaValue } from '../../src/lib/schema-value.js';
import { typeWords } from '../../src/lib/type-words.js';
import { whereOfUse } from '../../src/lib/where-of-use.js';

const LINE = {
    type: 'object',
    required: ['product'],
    properties: { product: { $ref: 'Product' }, next: { $ref: 'Order' } },
};
const ORDER = {
    allOf: [{ $ref: 'Base' }],
    required: ['lines'],
    properties: {
        lines: { type: 'array', items: { $ref: 'Line' } },
        money: { $ref: '#/$defs/Money' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Free words' },
        state: { enum: ['open', 'closed'] },
    },
    $defs: { Money: { type: 'object', properties: { amount: { type: 'number' } } } },
};
const BOOK: Record<string, unknown> = {
    Base: { required: ['id'], properties: { id: { type: 'string' } } },
    Line: LINE,
};
const TEXTS = new Map(Object.entries(BOOK).map(([name, each]) => [name, JSON.stringify(each)]));
const book = { named: schemaReader(TEXTS), complete: true };
const order = modelDocumentOf(JSON.stringify(ORDER)) ?? { root: {}, calls: new Set<string>() };

function written(node: unknown) {
    return { node, model: 'Order', document: order };
}

function rows(opened: string[] = []) {
    return modelFields('Order', order, book, new Set(opened));
}

describe('reading a schema', () => {
    it('reads blank as nothing declared, and broken text as unreadable', () => {
        expect(schemaValue('  ')).toEqual({ value: {} });
        expect(schemaValue('{"a": {{x}}, }')).not.toBeNull();
        expect(schemaValue('{"a":')).toBeNull();
    });

    it('says what a node takes in its own words', () => {
        expect(typeWords({ type: ['string', 'null'] })).toBe('string | null');
        expect(typeWords({ oneOf: [{ type: 'string' }, { $ref: 'Money' }] })).toBe(
            'string | Money',
        );
        expect(typeWords({ properties: {} })).toBe('object');
        expect(typeWords({ enum: [1, 2] })).toBe('1, 2');
        expect(typeWords(3)).toBe('');
    });

    it('reads each model once, and tells a broken one from one that is not there', () => {
        const read = schemaReader(
            new Map([
                ['Line', JSON.stringify(LINE)],
                ['Broken', '{'],
            ]),
        );

        expect(read('Line')).toBe(read('Line'));
        expect(read('Broken')).toEqual({ root: {}, calls: new Set() });
        expect(read('Ghost')).toBeUndefined();
    });

    it('takes the list and the «or null» off a node', () => {
        const line = { $ref: 'Line' };

        expect(isSchemaNode([])).toBe(false);
        expect(schemaShape({ type: ['array', 'null'], items: line })).toEqual({
            list: true,
            nullable: true,
            members: [line],
        });
        expect(schemaShape({ anyOf: [{ type: 'null' }] })).toMatchObject({
            nullable: true,
            members: [],
        });
    });

    it('follows a call by name and a pointer within, and no address', () => {
        expect(called(written({ $ref: 'Line' }), book)).toMatchObject({ byName: true });
        expect(called(written({ $ref: '#/$defs/Money' }), book)).toMatchObject({
            key: 'Order/$defs/Money',
            name: 'Money',
        });
        expect(called(written({ $ref: '#' }), book)).toMatchObject({ key: 'Order' });
        expect(called(written({ $ref: 'https://x.test/a.json' }), book)).toBeUndefined();
    });
});

describe('the structure of a model', () => {
    it('lists its own fields after those of what it is all of', () => {
        const read = rows().map((row) => [
            row.name,
            row.required,
            row.types.map((type) => type.text).join(' | '),
            row.list,
        ]);

        expect(read).toEqual([
            ['id', true, 'string', false],
            ['lines', true, 'Line', true],
            ['money', false, 'Money', false],
            ['tags', false, 'string', true],
            ['state', false, 'open, closed', false],
        ]);
        expect(rows()[3]?.description).toBe('Free words');
    });

    it('opens one level at a time and never unrolls a cycle', () => {
        const opened = rows(['/lines', '/money']);

        expect(opened.map((row) => [row.id, row.level])).toContainEqual(['/lines/product', 1]);
        expect(opened.map((row) => row.id)).toContain('/money/amount');
        expect(opened.find((row) => row.id === '/lines/next')?.open).toBeUndefined();
        expect(opened.find((row) => row.id === '/lines')?.open).toBe(true);
    });
});

describe('the uses of a model', () => {
    const tree = [
        {
            kind: 'folder' as const,
            path: 'sales',
            name: 'Sales',
            children: [
                {
                    kind: 'item' as const,
                    path: 'sales/create',
                    name: 'Create order',
                    itemKind: 'http',
                    mark: 'POST',
                },
            ],
        },
    ];
    const at = (area: string, more: object, name: string, places: string[]) => ({
        entity: { area, workspaceId: 'events', ...more },
        name,
        at: places,
    });
    const uses = [
        at('collections', { path: 'sales/create' }, 'create', ['/body', '/responseSchemas/201']),
        at('collections', { path: 'sales/create' }, 'create', ['/scripts/onResponse/source']),
        at('connection', { id: 'c1' }, 'Feed', ['/headers/x-a']),
        at('model', { name: 'Line' }, 'Line', ['/properties/next']),
        at('env', { name: 'dev' }, 'dev', ['/x']),
    ];

    it('says the part of the thing a pointer is in', () => {
        expect(whereOfUse('/responseSchemas/201')).toMatchObject({
            word: 'whereResponse',
            name: '201',
        });
        expect(whereOfUse('/query/page')).toMatchObject({
            word: 'whereParam',
            spot: { section: 'params' },
        });
        expect(whereOfUse('/pathParams/id')).toMatchObject({ word: 'wherePath', name: 'id' });
        expect(whereOfUse('/responses/Gone/schema')).toMatchObject({
            word: 'whereResponse',
            name: 'Gone',
        });
        expect(whereOfUse('/scripts/onBeforeRequest/source').word).toBe(
            'whereScript-onBeforeRequest',
        );
        expect(whereOfUse('/scripts/onResponse/source').word).toBe('whereScript-onResponse');
        expect(whereOfUse('/elsewhere')).toMatchObject({ word: undefined, spot: undefined });
    });

    it('names the fields of a model that call another', () => {
        expect(callersOf(LINE, 'Order')).toEqual(['next']);
        expect(callersOf({ anyOf: [{ properties: { a: { $ref: 'X' } } }] }, 'X')).toEqual(['a']);
    });

    it('groups them by collection, connections and models, one line each', () => {
        const groups = modelUseGroups(uses as never, {
            tree: tree as never,
            schemas: new Map([['Line', JSON.stringify(LINE)]]),
            model: 'Order',
        });

        expect(groups.map((group) => [group.kind, group.title])).toEqual([
            ['collection', 'Sales'],
            ['connections', ''],
            ['models', ''],
        ]);
        expect(groups[0]?.lines).toHaveLength(1);
        expect(groups[0]?.lines[0]).toMatchObject({ name: 'Create order', mark: 'POST' });
        expect(groups[0]?.lines[0]?.places).toHaveLength(3);
        expect(groups[2]?.lines[0]?.places).toEqual([
            { word: 'whereField', name: 'next', spot: { part: 'schema', after: 'next' } },
        ]);
        expect(countUses(groups)).toBe(3);
    });
});
