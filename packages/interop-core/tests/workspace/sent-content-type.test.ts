import { parseHttpSend } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { sentContentType } from '../../src/workspace/sent-content-type.js';

function sentWith(type: string, value: string): string {
    const request = parseHttpSend({
        kind: 'request',
        name: 'a',
        tags: [],
        body: { body: { type }, headers: [{ key: 'content-type', value }] },
    });

    return sentContentType(request, 'own/type');
}

describe('the content type a request sends', () => {
    it('is the one of its header, without the boundary', () => {
        expect(sentWith('json', ' application/merge-patch+json ')).toBe(
            'application/merge-patch+json',
        );
        expect(sentWith('text', 'multipart/mixed; boundary=a; charset=utf-8')).toBe(
            'multipart/mixed; charset=utf-8',
        );
    });

    it('is that of its body under a variable, or a form', () => {
        expect(sentWith('json', '{{type}}')).toBe('own/type');
        expect(sentWith('urlencoded', 'text/csv')).toBe('own/type');
    });
});
