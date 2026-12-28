import { describe, expect, it } from 'vitest';

import { HASH_CALLS, HMAC_CALLS, kindOf } from '../../../src/dialects/crypto/library-calls.js';
import { nodeIn } from './support.js';

describe('the calls of CryptoJS', () => {
    it('knows the five algorithms, hashed and signed', () => {
        expect([...HASH_CALLS.values()]).toEqual(['md5', 'sha1', 'sha256', 'sha384', 'sha512']);
        expect(HMAC_CALLS.get('HmacSHA384')).toBe('sha384');
    });

    it('tells what a value is, straight or through a name', () => {
        const source = 'const d = CryptoJS.SHA1("a"); use(d, CryptoJS.enc.Utf8.parse("b"), 3);';
        const named = nodeIn(source, 'd');
        const parsed = nodeIn(source, 'CryptoJS.enc.Utf8.parse("b")');
        const other = nodeIn(source, '3');

        expect(kindOf(named.script, named.node)).toBe('digest');
        expect(kindOf(parsed.script, parsed.node)).toBe('utf8');
        expect(kindOf(other.script, other.node)).toBe('other');
    });
});
