import type { ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    responseKeyed,
    withCopiedResponse,
    withNewResponse,
    withoutResponse,
    withRenamedResponse,
    withResponse,
    withResponseBack,
} from '../../../../../src/renderer/features/requests/lib/folder-responses.js';

const DENIED: ResponseExample = {
    body: '{}',
    contentType: 'application/json',
    name: 'Denied',
    status: '401',
};
const GONE: ResponseExample = { ...DENIED, name: 'Gone', status: '404' };

function names(list: readonly ResponseExample[] | undefined): string[] {
    return (list ?? []).map((response) => response.name);
}

describe('the answers a collection or a folder declares', () => {
    it('adds a refusal at the end, under a name no other one has', () => {
        const first = withNewResponse([], 'Response');
        const second = withNewResponse(first.responses, 'Response');

        expect(first.responses).toEqual([
            { body: '', contentType: 'application/json', name: 'Response', status: '401' },
        ]);
        expect(names(second.responses)).toEqual(['Response', 'Response (2)']);
        expect(responseKeyed(second.responses, second.key)?.name).toBe('Response (2)');
    });

    it('copies one right behind itself, and nothing for one that is not there', () => {
        const copied = withCopiedResponse([DENIED, GONE], 'Denied', 'copy');

        expect(names(copied?.responses)).toEqual(['Denied', 'Denied copy', 'Gone']);
        expect(copied?.key).toBe('Denied copy');
        expect(withCopiedResponse([DENIED], 'Other', 'copy')).toBeNull();
    });

    it('renames one, past a name another has, and leaves it under a blank one', () => {
        expect(names(withRenamedResponse([DENIED, GONE], 'Gone', ' Denied ')?.responses)).toEqual([
            'Denied',
            'Denied (2)',
        ]);
        expect(withRenamedResponse([DENIED], 'Denied', '  ')).toBeNull();
        expect(withRenamedResponse([DENIED], 'Other', 'New')).toBeNull();
    });

    it('takes one out and puts it back where it was', () => {
        const left = withoutResponse([DENIED, GONE], 'Denied');

        expect(names(left)).toEqual(['Gone']);
        expect(names(withResponseBack(left, DENIED, 0).responses)).toEqual(['Denied', 'Gone']);
        expect(names(withResponseBack([DENIED], DENIED, 4).responses)).toEqual([
            'Denied',
            'Denied (2)',
        ]);
    });

    it('writes one over itself and no other', () => {
        const next = { ...GONE, body: '[]' };

        expect(withResponse([DENIED, GONE], 'Gone', next)).toEqual([DENIED, next]);
    });
});
