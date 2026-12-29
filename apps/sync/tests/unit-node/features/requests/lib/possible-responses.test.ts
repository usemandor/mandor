import type { FolderChainLevel, ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { possibleResponses } from '../../../../../src/renderer/features/requests/lib/possible-responses.js';

function answer(status: string, name: string): ResponseExample {
    return { body: '', contentType: 'application/json', name, status };
}

const CHAIN: FolderChainLevel[] = [
    {
        level: 'collection',
        name: 'Pedidos',
        place: { kind: 'folder', path: 'pedidos' },
        settings: { responses: [answer('401', 'Denied'), answer('404', 'Gone')] },
    },
    {
        level: 'workspace',
        name: 'Personal',
        place: { kind: 'workspace' },
        settings: { responses: [answer('500', 'Down')] },
    },
];

describe('everything a request may get', () => {
    it('puts its own first and names the level of the rest', () => {
        const found = possibleResponses(CHAIN, { examples: [answer('201', 'Created')] });

        expect(found.map(({ id, level }) => [id, level])).toEqual([
            ['own:Created', null],
            ['from:pedidos:Denied', { name: 'Pedidos', path: 'pedidos' }],
            ['from:pedidos:Gone', { name: 'Pedidos', path: 'pedidos' }],
            ['from::Down', { name: 'Personal', path: null }],
        ]);
    });

    it('leaves out a code the request has of its own and one it set aside', () => {
        const found = possibleResponses(CHAIN, {
            examples: [answer('401', 'Mine')],
            notInheritedResponses: ['404'],
        });

        expect(found.map(({ example }) => example.name)).toEqual(['Mine', 'Down']);
    });

    it('tells apart two written alike', () => {
        const found = possibleResponses([], {
            examples: [answer('404', 'Gone'), answer('404', 'Gone')],
        });

        expect(found.map(({ key }) => key)).toEqual(['Gone', 'Gone (2)']);
    });
});
