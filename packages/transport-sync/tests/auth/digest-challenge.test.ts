import { describe, expect, it } from 'vitest';

import { timeBudget } from '../../../../tools/workspace/coverage-clock.mjs';
import { digestChallengesOf } from '../../src/auth/digest-challenge.js';

describe('reading a Digest challenge', () => {
    it('reads the parameters of the challenge, quoted or bare, by lower-case name', () => {
        expect(
            digestChallengesOf([
                ['Content-Type', 'text/plain'],
                [
                    'WWW-Authenticate',
                    'Digest realm="a \\"b\\"", qop="auth,auth-int", Algorithm=SHA-256, nonce="n"',
                ],
            ]),
        ).toEqual([{ realm: 'a "b"', qop: 'auth,auth-int', algorithm: 'SHA-256', nonce: 'n' }]);
    });

    it('finds the Digest challenge among others, in its own header or after another scheme', () => {
        expect(
            digestChallengesOf([
                ['www-authenticate', 'Basic realm="x"'],
                ['www-authenticate', 'Bearer, digest realm="r", nonce="n", Basic realm="y"'],
            ]),
        ).toEqual([{ realm: 'r', nonce: 'n' }]);
    });

    it('reads every Digest challenge, in the order they come', () => {
        expect(
            digestChallengesOf([
                ['WWW-Authenticate', 'Digest realm="a, digest b", nonce="1", Digest nonce="2"'],
                ['WWW-Authenticate', 'Digest nonce="3"'],
            ]),
        ).toEqual([{ realm: 'a, digest b', nonce: '1' }, { nonce: '2' }, { nonce: '3' }]);
    });

    it('answers nothing when no challenge is a Digest one', () => {
        expect(digestChallengesOf([['WWW-Authenticate', 'Basic realm="x"']])).toEqual([]);
        expect(digestChallengesOf([])).toEqual([]);
    });

    /**
     * A server writes the header, and it may be long. In line with its length this one takes less
     * than a millisecond; with the square of it, many seconds.
     */
    it('reads a run of spaces in time that grows with its length, not with its square', () => {
        const long: [string, string][] = [
            ['WWW-Authenticate', `Digest realm="r"${' '.repeat(256 * 1024)}x`],
        ];
        const start = performance.now();

        expect(digestChallengesOf(long)).toEqual([{ realm: 'r' }]);
        expect(performance.now() - start).toBeLessThan(timeBudget(1000));
    });
});
