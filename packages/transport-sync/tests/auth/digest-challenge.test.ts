import { describe, expect, it } from 'vitest';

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
     * A server writes the header, and it may be long. The same characters are read in few long
     * challenges and in many short ones: reading in line costs both alike, and reading that grows
     * with the square of the spaces costs the long ones sixteen times as much.
     */
    it('reads a run of spaces in time that grows with its length, not with its square', () => {
        const challenge = (spaces: number): [string, string][] => [
            ['WWW-Authenticate', `Digest realm="r"${' '.repeat(spaces)}x`],
        ];
        const short = challenge(1024);
        const long = challenge(16 * 1024);
        const timeOf = (headers: [string, string][], reads: number): number => {
            const start = performance.now();

            for (let read = 0; read < reads; read += 1) {
                digestChallengesOf(headers);
            }

            return performance.now() - start;
        };

        const best = (headers: [string, string][], reads: number): number =>
            Math.min(...Array.from({ length: 5 }, () => timeOf(headers, reads)));

        const few = best(long, 4);
        const many = best(short, 64);

        expect(digestChallengesOf(long)).toEqual([{ realm: 'r' }]);
        expect(few).toBeLessThan(many * 6);
    });
});
