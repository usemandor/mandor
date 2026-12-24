import { describe, expect, it } from 'vitest';

import { runningOperation } from '../../src/request/running-operation.js';

const SEVERAL = 'query First { a } mutation Second { b }';

describe('the operation a send of the document runs (running-operation)', () => {
    it('is the chosen one', () => {
        expect(runningOperation(SEVERAL, 'Second')?.operation).toBe('mutation');
    });

    it('is the first named when none is chosen', () => {
        expect(runningOperation(SEVERAL, undefined)?.name?.value).toBe('First');
    });

    it('is none when the chosen one is gone, as a server would run none', () => {
        expect(runningOperation(SEVERAL, 'Third')).toBeUndefined();
    });

    it('is the only one of a document, named or not', () => {
        expect(runningOperation('subscription { a }', undefined)?.operation).toBe('subscription');
    });

    it('is none of a document that does not parse or holds no operation', () => {
        expect(runningOperation('query {', undefined)).toBeUndefined();
        expect(runningOperation('fragment F on T { a }', undefined)).toBeUndefined();
    });
});
