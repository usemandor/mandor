import { createHash, createHmac } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { EnvironmentScope } from '../../src/environment/environment-scope.js';
import { runChain } from '../../src/script/run-chain.js';
import { namesSigning, signingScopeOf } from '../../src/script/signing-scope.js';
import { forgetSessionSecrets, sessionSecrets } from '../../src/secret/session-secrets.js';
import { depsOf, runOf, script } from './fixtures/chain-runs.js';

const SECRET = 'sup3r-s3cret-value';

afterEach(() => {
    forgetSessionSecrets();
});

function scopeOf(overrides: Partial<EnvironmentScope> = {}): EnvironmentScope {
    return {
        environment: null,
        values: { host: 'a.test' },
        secrets: { apiSecret: SECRET },
        secretNames: ['apiSecret', 'unset'],
        globals: { values: {}, secrets: { shared: 'glob-{{host}}' } },
        chain: [],
        dynamic: {},
        ...overrides,
    };
}

describe('namesSigning', () => {
    it.each([
        "mandor.crypto.hash('md5', 'a')",
        "mandor['crypto']",
        'const { crypto: signer } = mandor;',
        "const m = mandor; m.crypto.hmac('sha256', '{{apiSecret}}', 'x');",
        "function sign(api) { return api.crypto.hash('md5', 'a'); } sign(mandor);",
        'crypto.randomUUID()',
    ])('gives the secrets to %s', (source) => {
        expect(namesSigning(source)).toBe(true);
    });

    it.each(['// cryptography', 'const { variables } = mandor;', 'const cryptoKey = 1;'])(
        'gives none to %s',
        (source) => {
            expect(namesSigning(source)).toBe(false);
        },
    );
});

describe('signingScopeOf', () => {
    it('gives the levels the send resolves against, without the built-in ones', () => {
        expect(signingScopeOf(scopeOf(), { set: 'now' })).toEqual([
            { name: 'script', values: { set: 'now' }, secret: ['apiSecret', 'unset'] },
            {
                name: 'environment',
                values: { host: 'a.test', apiSecret: SECRET },
                secret: ['apiSecret'],
            },
            { name: 'globals', values: { shared: 'glob-{{host}}' }, secret: ['shared'] },
        ]);
    });

    it('holds no value for a secret that is empty, which would sign with nothing', () => {
        const [, environment] = signingScopeOf(scopeOf({ secrets: { apiSecret: '' } }), {});

        expect(environment?.values).toEqual({ host: 'a.test' });
    });
});

describe('a chain that signs', () => {
    const signing = (set: Readonly<Record<string, string>>): ReturnType<typeof signingScopeOf> =>
        signingScopeOf(scopeOf(), set);

    it('asks for the secrets only for a script that names crypto', async () => {
        const asked = vi.fn(signing);

        await runChain(
            runOf([script("console.log(mandor.variables.get('host'))")], { signing: asked }),
            depsOf(),
        );

        expect(asked).not.toHaveBeenCalled();
    });

    it('signs with them, with what an earlier script set, and hides what a hash made', async () => {
        const digest = createHash('md5').update(SECRET).digest('hex');
        const asked = vi.fn(signing);
        const result = await runChain(
            runOf(
                [
                    script("mandor.variables.set('pin', '42')"),
                    script(`console.log(mandor.crypto.hmac('sha256', '{{apiSecret}}', 'x').hex);
                        const made = mandor.crypto.hash('md5', '{{apiSecret}}');
                        console.log(made.hex, made.base64);
                        mandor.variables.set('signature', made.hex);`),
                ],
                { signing: asked, secretNames: ['apiSecret'] },
            ),
            depsOf(),
        );
        // The effects are what is written: what is shown is the rest.
        const written = JSON.stringify({ ...result, effects: [] });

        expect(asked).toHaveBeenCalledWith(expect.objectContaining({ pin: '42' }));
        expect(written).toContain(createHmac('sha256', SECRET).update('x').digest('hex'));
        expect(written).not.toContain(digest);
        expect(written).not.toContain(SECRET);
        expect(sessionSecrets()).toContain(digest);
    });

    it('hides it too when the script fails right after', async () => {
        const digest = createHash('sha1').update(SECRET).digest('hex');
        const result = await runChain(
            runOf([script("throw new Error(mandor.crypto.hash('sha1', '{{apiSecret}}').hex)")], {
                signing,
                secretNames: ['apiSecret'],
            }),
            depsOf(),
        );

        expect(result.error).toBeDefined();
        expect(JSON.stringify(result)).not.toContain(digest);
    });
});
