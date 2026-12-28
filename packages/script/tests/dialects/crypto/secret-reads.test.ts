import { describe, expect, it } from 'vitest';

import { holdsSecret, secretsIn } from '../../../src/dialects/crypto/secret-reads.js';
import { translateScript } from '../../../src/dialects/translate-script.js';
import { nodeIn } from './support.js';

/** The names of the secrets the argument of `sign(…)` is made of, or that it cannot be. */
function namesSigned(before: string, argument: string): string[] | undefined {
    const source = `${before}sign(${argument});`;
    const { node, script } = nodeIn(source, argument, ['k', 'bad name']);

    return secretsIn(script, node)?.map(({ name }) => name);
}

describe('secretsIn', () => {
    it('finds a secret whole, glued to text, as bytes or through a name', () => {
        expect(namesSigned('', 'pm.environment.get("k")')).toEqual(['k']);
        expect(namesSigned('', '"a" + insomnia.baseEnvironment.get("k")')).toEqual(['k']);
        expect(namesSigned('', '`a${bru.getEnvVar("k")}`')).toEqual(['k']);
        expect(namesSigned('', 'CryptoJS.enc.Utf8.parse(environment.k)')).toEqual(['k']);
        expect(namesSigned('const s = globals["k"]; const t = s + 1; ', 't')).toEqual(['k']);
    });

    it('finds a secret read off a reader named between brackets', () => {
        expect(namesSigned('', 'pm["environment"].get("k")')).toEqual(['k']);
        expect(namesSigned('', 'insomnia["baseEnvironment"]["get"]("k")')).toEqual(['k']);
        expect(
            translateScript(
                'CryptoJS.SHA256(pm["environment"].get("k"));',
                undefined,
                new Set(['k']),
            ).text,
        ).toBe("mandor.crypto.hash('sha256', '{{k}}');");
    });

    it('takes a variable that is no secret, or whose name no placeholder writes, as any value', () => {
        expect(namesSigned('', 'pm.environment.get("other")')).toEqual([]);
        expect(namesSigned('', 'pm.environment.get("bad name")')).toEqual([]);
        expect(namesSigned('const s = 1; ', 's')).toEqual([]);
    });

    it('leaves the secrets of a signature to the signature', () => {
        expect(namesSigned('', 'CryptoJS.SHA1(pm.environment.get("k"))')).toEqual([]);
        expect(
            namesSigned('const d = CryptoJS.SHA1(pm.environment.get("k")); d.toString(); ', 'd'),
        ).toEqual([]);
    });

    it('cannot tell a secret that goes through anything that changes its text', () => {
        expect(namesSigned('', 'pm.environment.get("k").trim()')).toBeUndefined();
        expect(namesSigned('', 'encodeURIComponent(pm.environment.get("k"))')).toBeUndefined();
        expect(namesSigned('const s = pm.environment.get("k"); s.length; ', 's')).toBeUndefined();
        expect(namesSigned('let s = pm.environment.get("k"); s = s.trim(); ', 's')).toBeUndefined();
        expect(namesSigned('', 'pm.environment.get("k") - 1')).toBeUndefined();
        expect(namesSigned('', '"a" + pm.environment.get("k").trim()')).toBeUndefined();
        expect(namesSigned('', '`a${pm.environment.get("k").trim()}`')).toBeUndefined();
        expect(
            namesSigned('', 'CryptoJS.enc.Utf8.parse(pm.environment.get("k").trim())'),
        ).toBeUndefined();
    });

    it('looks for a secret through names that are written from one another', () => {
        const { node, script } = nodeIn('let a = b; let b = a; use(a);', 'a', ['k']);

        expect(holdsSecret(script, node)).toBe(false);
    });
});
