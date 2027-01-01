import { describe, expect, it } from 'vitest';

import { hostOf } from '../../src/client/tcp-dial.js';
import { decodedUrlPart } from '../../src/url/decoded-url-part.js';

describe('a part of an address', () => {
    it('loses its escapes', () => {
        expect(decodedUrlPart('p%40ss')).toBe('p@ss');
    });

    it('keeps a percent sign that escapes nothing', () => {
        expect(decodedUrlPart('50%')).toBe('50%');
    });

    it('names a host nobody can reach instead of throwing', () => {
        expect(hostOf(new URL('stomp://bro%ker'))).toBe('bro%ker');
    });
});
