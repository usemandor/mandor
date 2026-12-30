import type { RequestExample } from '@mandor/schema';
import { loadSchemaChecker } from '@mandor/validate';
import { renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useChosenAnswer } from '../../../../../src/renderer/features/requests/hooks/useChosenAnswer.js';
import type { SendEntry } from '../../../../../src/renderer/features/requests/responses.slice.js';
import { AppProviders } from '../../../support/app-providers.js';
import { httpResponseWith, textBody } from '../../../support/http-response.js';

/** An example of a 200 whose schema asks for one key. */
function asking(name: string, key: string): { key: string; example: RequestExample } {
    const example = {
        body: '{}',
        contentType: 'application/json',
        name,
        schema: `{"type":"object","required":["${key}"]}`,
        status: '200',
    };

    return { key: name, example };
}

const ANSWERS = [asking('A', 'a'), asking('B', 'b')];

function answered(body: string): SendEntry {
    return {
        query: [],
        response: httpResponseWith({ body: textBody(body), status: 200 }),
        state: 'done',
    };
}

function chosen(entry: SendEntry, picked = '', answers = ANSWERS): string | undefined {
    const { result } = renderHook(() => useChosenAnswer(answers, entry, picked), {
        wrapper: ({ children }: PropsWithChildren) => <AppProviders>{children}</AppProviders>,
    });

    return result.current?.key;
}

describe('the example an answer stands for (useChosenAnswer)', () => {
    beforeEach(async () => {
        await loadSchemaChecker();
    });

    it('is the one the answer keeps, wherever it is written', () => {
        expect(chosen(answered('{"a":1}'))).toBe('A');
        expect(chosen(answered('{"b":1}'))).toBe('B');
    });

    it('is the first when the answer keeps none, or all of them', () => {
        expect(chosen(answered('{}'))).toBe('A');
        expect(chosen(answered('{"a":1,"b":1}'))).toBe('A');
    });

    it('is the one the person picked, whatever the answer keeps', () => {
        expect(chosen(answered('{"b":1}'), 'A')).toBe('A');
    });

    it('goes back to judging when the one picked is not there any more', () => {
        expect(chosen(answered('{"b":1}'), 'Gone')).toBe('B');
    });

    it('is none when no example covers the status', () => {
        expect(chosen(answered('{"b":1}'), '', [])).toBeUndefined();
    });
});
