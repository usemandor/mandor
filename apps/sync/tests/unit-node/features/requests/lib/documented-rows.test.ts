import type { FolderChainLevel, ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    inheritedGroups,
    ownRows,
} from '../../../../../src/renderer/features/requests/lib/documented-rows.js';

function answer(status: string, name: string, schema?: string): ResponseExample {
    return {
        body: '{"a":1}',
        contentType: 'application/json',
        name,
        status,
        ...(schema !== undefined && { schema }),
    };
}

const DENIED = answer('401', 'Denied', '{"$ref": "Error"}');
const GONE = answer('404', 'Gone');
const DOWN = answer('500', 'Down');

const CHAIN: FolderChainLevel[] = [
    {
        level: 'collection',
        name: 'Pedidos',
        place: { kind: 'folder', path: 'pedidos' },
        settings: { responses: [DENIED, GONE] },
    },
    {
        level: 'workspace',
        name: 'Personal',
        place: { kind: 'workspace' },
        settings: { responses: [DOWN] },
    },
];

describe('the responses a request takes from above, ready to be listed', () => {
    it('groups them by level, with the model and the colour of each', () => {
        const groups = inheritedGroups(CHAIN, { examples: [] });

        expect(groups.map(({ name, path }) => [name, path])).toEqual([
            ['Pedidos', 'pedidos'],
            ['Personal', null],
        ]);
        expect(groups[0]?.rows[0]).toMatchObject({
            body: '{\n    "a": 1\n}',
            key: 'pedidos:Denied',
            language: 'jsonc',
            model: 'Error',
            off: false,
        });
        expect(groups[0]?.rows[0]?.tone).not.toBe('');
    });

    it('keeps the ones the request set aside, marked off', () => {
        const groups = inheritedGroups(CHAIN, { examples: [], notInheritedResponses: ['404'] });

        expect(groups[0]?.rows.map(({ off }) => off)).toEqual([false, true]);
    });

    it('leaves out a code the request has one of its own, and a level left with none', () => {
        const groups = inheritedGroups(CHAIN, {
            examples: [answer('401', 'Mine'), answer('500', 'Mine too')],
        });

        expect(groups.map(({ rows }) => rows.map(({ example }) => example.name))).toEqual([
            ['Gone'],
        ]);
    });

    it('lists those written on the request by the keys of the tree', () => {
        expect(ownRows([GONE, answer('404', 'Gone')]).map(({ key, off }) => [key, off])).toEqual([
            ['Gone', false],
            ['Gone (2)', false],
        ]);
    });
});
