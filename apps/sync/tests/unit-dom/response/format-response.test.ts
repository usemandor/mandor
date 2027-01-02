import { describe, expect, it } from 'vitest';

import {
    formatPreciseDuration,
    formatSocketEnd,
    httpVersionLabel,
    statusFamilyOf,
    statusRefused,
} from '../../../src/renderer/response/lib/format-response.js';

describe('a phase of a send', () => {
    it('keeps up to two decimals under a second, none trailing, in the language of the window', () => {
        expect(formatPreciseDuration(0.25, 'es')).toBe('0,25 ms');
        expect(formatPreciseDuration(12, 'en')).toBe('12 ms');
        expect(formatPreciseDuration(12_340, 'en')).toBe('12.3 s');
    });
});

describe('the protocol and the family of a response', () => {
    it('names the protocol the way the wire does', () => {
        expect(httpVersionLabel('1.1')).toBe('HTTP/1.1');
        expect(httpVersionLabel('2')).toBe('HTTP/2');
    });

    it('groups a status by its hundreds', () => {
        expect(statusFamilyOf(101)).toBe('informational');
        expect(statusFamilyOf(204)).toBe('success');
        expect(statusFamilyOf(302)).toBe('redirect');
        expect(statusFamilyOf(404)).toBe('client-error');
        expect(statusFamilyOf(503)).toBe('server-error');
    });

    it('reads a code of gRPC, where zero alone went through', () => {
        expect(statusFamilyOf(0)).toBe('success');
        expect(statusFamilyOf(5)).toBe('client-error');
        expect([0, 16, 200, 302, 404, 500].map(statusRefused)).toEqual([
            false,
            true,
            false,
            false,
            true,
            true,
        ]);
    });

    it('writes an end of the socket the way a URL does, an IPv6 address in brackets', () => {
        expect(formatSocketEnd('127.0.0.1', 8080)).toBe('127.0.0.1:8080');
        expect(formatSocketEnd('::1', 443)).toBe('[::1]:443');
    });
});
