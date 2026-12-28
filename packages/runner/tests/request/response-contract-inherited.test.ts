// The judgement of an answer against the responses written above its request, `response-contract.ts`.
import type { FolderChainLevel, RequestExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { documentsAShape, responseContract } from '../../src/request/response-contract.js';
import { answered, example, item } from './support/contract-fixture.js';

const FAILURE = JSON.stringify({ type: 'object', required: ['code'] });

function level(name: string, responses: RequestExample[]): FolderChainLevel {
    return {
        level: 'collection',
        place: { kind: 'folder', path: name },
        name,
        settings: { responses },
    };
}

const UNAUTHORIZED = example({ name: 'Unauthorized', status: '401', schema: FAILURE });

const CHAIN = [level('Payments', [UNAUTHORIZED])];

function judged(own: RequestExample[], status: number, body: string) {
    return responseContract(item(own), answered(body, { status }), undefined, { chain: CHAIN });
}

describe('a response written above the request', () => {
    it('judges the answer of its status and says whose it is', async () => {
        await expect(judged([example()], 401, '{}')).resolves.toMatchObject({
            result: 'differs',
            example: 'Unauthorized',
            from: 'Payments',
        });
    });

    it('gives way to the one the request wrote of that status, and names no origin', async () => {
        const own = example({ name: 'Mine', status: '401', schema: '{"type":"object"}' });

        const contract = await judged([own], 401, '{}');

        expect(contract).toEqual({ result: 'matches', example: 'Mine' });
    });

    it('wins over a broader status of the request, being the more exact', async () => {
        const own = example({ name: 'Any refusal', status: '4XX' });

        await expect(judged([own], 401, '{"code":1}')).resolves.toMatchObject({
            example: 'Unauthorized',
            from: 'Payments',
        });
    });

    it('is left out of a request that sets its status aside', async () => {
        const asked = { ...item([example()]), notInheritedResponses: ['401'] };

        const contract = await responseContract(asked, answered('{}', { status: 401 }), undefined, {
            chain: CHAIN,
        });

        expect(contract).toEqual({ result: 'undocumented' });
    });

    it('counts as a shape the request documents', () => {
        expect(documentsAShape(item([]), CHAIN)).toBe(true);
        expect(documentsAShape(item([]))).toBe(false);
    });
});
