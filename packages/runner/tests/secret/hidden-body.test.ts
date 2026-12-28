import { REDACTED } from '@mandor/vars';
import { describe, expect, it } from 'vitest';

import { hiddenBody } from '../../src/secret/hidden-body.js';

function hide(text: string): string {
    return text.replaceAll('s3cret', REDACTED);
}

function answer(data: string, charset: string) {
    return {
        body: { kind: 'inline' as const, encoding: 'base64' as const, data: btoa(data) },
        headers: [['content-type', `text/plain; charset=${charset}`]] as [string, string][],
    };
}

describe('the secrets of a body that is read in its charset (hiddenBody)', () => {
    it('hides one the bytes only spell once decoded, and keeps the body as that text', () => {
        expect(hiddenBody(answer('año s3cret', 'iso-8859-1'), hide)).toEqual({
            body: { kind: 'inline', encoding: 'utf8', text: `año ${REDACTED}` },
            headers: [['content-type', 'text/plain; charset=utf-8']],
        });
    });

    it('hands back the bytes and the headers that came when there is nothing to hide', () => {
        const clean = answer('año', 'iso-8859-1');
        const binary = answer('año s3cret', 'utf-8');

        expect(hiddenBody(clean, hide)).toEqual(clean);
        expect(hiddenBody(binary, hide)).toEqual(binary);
    });
});
