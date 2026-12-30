import { describe, expect, it } from 'vitest';

import { competingExamples } from '../../src/request/competing-examples.js';
import type { RequestExample } from '../../src/request/request-example.js';
import type { RequestLine } from '../../src/request/request-line.js';

function answer(name: string, fields: Partial<RequestExample> = {}) {
    const example: RequestExample = {
        body: '{}',
        contentType: 'application/json',
        name,
        status: '400',
        ...fields,
    };

    return { example, key: name };
}

function names(
    answers: ReturnType<typeof answer>[],
    type: string | undefined = 'application/json',
    sent: RequestLine[] = [],
): string[] {
    return competingExamples(answers, { status: 400, sent, type }).map(({ key }) => key);
}

describe('the examples an answer is judged against (competingExamples)', () => {
    it('takes every one only the order of the file tells apart', () => {
        const paged = { query: [{ enabled: true, key: 'page', value: '2' }] };
        const answers = [
            answer('uno', { schema: '{}' }),
            answer('familia', { schema: '{}', status: '4XX' }),
            answer('dos', { schema: '{}' }),
            answer('paginado', { schema: '{}', request: paged }),
        ];

        expect(names(answers)).toEqual(['uno', 'dos']);
        expect(names(answers, undefined, paged.query)).toEqual(['paginado']);
    });

    it('keeps the ones that admit the type that came, all when none does', () => {
        const answers = [
            answer('json', { schema: '{}' }),
            answer('csv', { body: 'x,y', contentType: 'text/csv' }),
        ];

        expect(names(answers, 'text/csv')).toEqual(['csv']);
        expect(names(answers, 'text/html')).toEqual(['json']);
        expect(names(answers, undefined)).toEqual(['json']);
    });

    it('takes those with a shape before those without, all when none wrote one', () => {
        expect(names([answer('a'), answer('b', { schema: '{}' })])).toEqual(['b']);
        expect(names([answer('a'), answer('b')])).toEqual(['a', 'b']);
        expect(names([answer('a', { status: '201' })])).toEqual([]);
    });
});
