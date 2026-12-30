import { describe, expect, it } from 'vitest';

import { namedHeader, secretNamer } from '../../../../src/main/history/secret-namer.js';

describe('naming the secrets of a text', () => {
    it('names the longest value first, and nothing inside a name it wrote', () => {
        const named = secretNamer([
            ['short', 'to'],
            ['long', 'token-value'],
        ]);

        expect(named('token-value and to')).toBe('{{long}} and {{short}}');
    });

    it('finds a value as a query or a JSON writes it', () => {
        const named = secretNamer([['key', 'a "b"/c']]);

        expect(named('?k=a+%22b%22%2Fc')).toBe('?k={{key}}');
        expect(named('{"k":"a \\"b\\"/c"}')).toBe('{"k":"{{key}}"}');
    });

    it('leaves the text alone with no value to look for', () => {
        expect(secretNamer([['empty', '']])('plain')).toBe('plain');
    });

    it('reads a Basic pair that holds a value, and leaves one that does not', () => {
        const named = secretNamer([['pass', 'hunter22']]);
        const held = `Basic ${Buffer.from('ana:hunter22').toString('base64')}`;
        const other = `Basic ${Buffer.from('ana:open').toString('base64')}`;

        expect(namedHeader(['Authorization', held], named)).toEqual([
            'Authorization',
            'Basic ana:{{pass}}',
        ]);
        expect(namedHeader(['Authorization', other], named)).toEqual(['Authorization', other]);
    });
});
