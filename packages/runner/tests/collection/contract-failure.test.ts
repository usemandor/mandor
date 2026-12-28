import { describe, expect, it } from 'vitest';

import { contractFailureOf } from '../../src/collection/contract-failure.js';
import type { ResponseContract } from '../../src/request/response-contract.js';
import { example, item } from '../request/support/contract-fixture.js';

const DOCUMENTED = item([example()]);

const BROKEN_BODY = { differences: [{ field: '/a', expected: 'must be integer', got: '"x"' }] };

function failureOf(
    contract: ResponseContract,
    { status = 200, asked = DOCUMENTED } = {},
): string | null {
    return contractFailureOf({ item: asked, status, contract });
}

describe('what a strict run holds against an answer', () => {
    it.each<[string, ResponseContract, number, string | null]>([
        ['nothing against one that matches', { result: 'matches' }, 200, null],
        ['nothing against an example with no shape', { result: 'no-schema' }, 200, null],
        ['one that differs', { result: 'differs' }, 200, 'contract'],
        ['one nobody judged', { result: 'unchecked' }, 200, 'contract-unchecked'],
        ['a status nobody documented', { result: 'undocumented' }, 201, 'contract-undocumented'],
        [
            'a broken body the server accepted',
            { result: 'matches', sentBody: BROKEN_BODY },
            201,
            'contract-sent-body',
        ],
        [
            'nothing against a broken body the server refused',
            { result: 'matches', sentBody: BROKEN_BODY },
            422,
            null,
        ],
        [
            'nothing against the undocumented refusal of a broken body',
            { result: 'undocumented', sentBody: BROKEN_BODY },
            400,
            null,
        ],
        [
            'a server that failed on a broken body without saying so in its documents',
            { result: 'undocumented', sentBody: BROKEN_BODY },
            500,
            'contract-undocumented',
        ],
        [
            'nothing against a body nobody could check',
            { result: 'matches', sentBody: { differences: [], note: 'Not read.' } },
            200,
            null,
        ],
    ])('names %s', (_name, contract, status, failure) => {
        expect(failureOf(contract, { status })).toBe(failure);
    });

    it('asks nothing of the status of a request that documents no shape', () => {
        const undocumented = { result: 'undocumented' as const };

        expect(failureOf(undocumented, { asked: item([]) })).toBeNull();
        expect(failureOf(undocumented, { asked: item([example({ schema: ' ' })]) })).toBeNull();
    });

    const ABOVE = {
        level: 'collection' as const,
        place: { kind: 'folder' as const, path: 'payments' },
        name: 'Payments',
        settings: { responses: [example({ status: '401' })] },
    };

    /** A response written once on a collection does not turn on the check of its requests. */
    it('asks nothing of the status of a request with no example of its own', () => {
        const failure = contractFailureOf({
            item: item([]),
            status: 200,
            contract: { result: 'undocumented' },
            chain: [ABOVE],
        });

        expect(failure).toBeNull();
    });

    it('counts a shape written above for a request with examples of its own', () => {
        const failure = contractFailureOf({
            item: item([example({ schema: '' })]),
            status: 500,
            contract: { result: 'undocumented' },
            chain: [ABOVE],
        });

        expect(failure).toBe('contract-undocumented');
    });

    it('does not fail a HEAD for the body it never carries', () => {
        const asked = item([example()], 'HEAD');

        expect(failureOf({ result: 'unchecked' }, { asked })).toBeNull();
    });
});
