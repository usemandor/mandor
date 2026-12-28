import type { FolderChainLevel, ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { inheritedAnswers } from '../../../../../src/renderer/features/requests/lib/inherited-answers.js';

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
];

describe('the responses above an answer of the request may stand for', () => {
    it('names each with the level it comes from', () => {
        expect(
            inheritedAnswers(CHAIN, { examples: [] }).map(({ key, level }) => [key, level]),
        ).toEqual([
            ['from:pedidos:401:Denied', 'Pedidos'],
            ['from:pedidos:404:Gone', 'Pedidos'],
        ]);
    });

    it('leaves out those the request answers itself or set aside', () => {
        const found = inheritedAnswers(CHAIN, {
            examples: [answer('401', 'Mine')],
            notInheritedResponses: ['404'],
        });

        expect(found).toEqual([]);
    });
});
