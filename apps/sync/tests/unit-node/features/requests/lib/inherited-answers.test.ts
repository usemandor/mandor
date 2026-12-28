import {
    exampleKey,
    exampleKeys,
    type FolderChainLevel,
    type ResponseExample,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { inheritedAnswers } from '../../../../../src/renderer/features/requests/lib/inherited-answers.js';

function answer(status: string, name: string): ResponseExample {
    return { body: '', contentType: 'application/json', name, status };
}

const LEVEL: FolderChainLevel = {
    level: 'collection',
    name: 'Pedidos',
    place: { kind: 'folder', path: 'pedidos' },
    settings: { responses: [answer('401', 'Denied'), answer('404', 'Gone')] },
};
const CHAIN: FolderChainLevel[] = [LEVEL];

describe('the responses above an answer of the request may stand for', () => {
    it('names each with the level it comes from', () => {
        expect(
            inheritedAnswers(CHAIN, { examples: [] }).map(({ key, level }) => [key, level]),
        ).toEqual([
            [`from:pedidos:${exampleKey('Denied')}`, 'Pedidos'],
            [`from:pedidos:${exampleKey('Gone')}`, 'Pedidos'],
        ]);
    });

    it('tells apart two written alike', () => {
        const alike = [answer('401', 'Denied'), answer('401', 'Denied')];
        const keys = inheritedAnswers([{ ...LEVEL, settings: { responses: alike } }], {
            examples: [],
        }).map(({ key }) => key);

        expect(keys).toEqual(exampleKeys(alike).map((key) => `from:pedidos:${key}`));
        expect(new Set(keys).size).toBe(2);
    });

    it('leaves out those the request answers itself or set aside', () => {
        const found = inheritedAnswers(CHAIN, {
            examples: [answer('401', 'Mine')],
            notInheritedResponses: ['404'],
        });

        expect(found).toEqual([]);
    });
});
