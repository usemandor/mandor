import { webcrypto } from 'node:crypto';

import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('crypto', () => {
    it('digests and signs as the crypto of Node does', async () => {
        const bytes = new TextEncoder().encode('héllo');
        const key = await webcrypto.subtle.importKey(
            'raw',
            new TextEncoder().encode('key'),
            { name: 'HMAC', hash: 'SHA-384' },
            false,
            ['sign'],
        );
        const signature = Buffer.from(await webcrypto.subtle.sign('HMAC', key, bytes));
        const digest = Buffer.from(await webcrypto.subtle.digest('SHA-1', bytes));

        await expect(
            consoleOf(
                wasm,
                `const enc = new TextEncoder();
                const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
                const data = enc.encode('héllo');
                const key = await crypto.subtle.importKey('raw', enc.encode('key'), { name: 'hmac', hash: { name: 'sha-384' } }, false, ['sign', 'verify']);
                const sig = await crypto.subtle.sign({ name: 'HMAC' }, key, data);
                console.log(hex(sig)); console.log(hex(await crypto.subtle.digest('SHA-1', data.buffer)));
                console.log(await crypto.subtle.verify('HMAC', key, sig, data), await crypto.subtle.verify('HMAC', key, data, data));`,
            ),
        ).resolves.toEqual([signature.toString('hex'), digest.toString('hex'), 'true false']);
    });

    it.each([
        [`await crypto.subtle.digest('MD5', new Uint8Array(1))`, 'NotSupportedError'],
        [`await crypto.subtle.encrypt({}, {}, new Uint8Array(1))`, 'NotSupportedError'],
        [`await crypto.subtle.importKey('jwk', {}, 'HMAC', false, ['sign'])`, 'NotSupportedError'],
        [
            `await crypto.subtle.importKey('raw', new Uint8Array(1), { name: 'PBKDF2' }, false, ['deriveBits'])`,
            'NotSupportedError',
        ],
        [
            `await crypto.subtle.importKey('raw', new Uint8Array(0), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])`,
            'DataError',
        ],
        [
            `await crypto.subtle.importKey('raw', new Uint8Array(1), { name: 'HMAC', hash: 'SHA-256' }, false, [])`,
            'SyntaxError',
        ],
        [`crypto.getRandomValues(new Float32Array(1))`, 'TypeMismatchError'],
        [`crypto.getRandomValues(new Uint8Array(65537))`, 'QuotaExceededError'],
        [`await crypto.subtle.digest('SHA-256', 'text')`, 'TypeError'],
    ])('rejects %s as Node does', async (statement, name) => {
        await expect(
            consoleOf(
                wasm,
                `try { ${statement}; console.log('no'); } catch (e) { console.log(e.name); }`,
            ),
        ).resolves.toEqual([name]);
    });

    it('fills arrays and names ids at random', async () => {
        await expect(
            consoleOf(
                wasm,
                `const a = crypto.getRandomValues(new Uint32Array(8));
                console.log(new Set(a).size > 1, /^[0-9a-f]{8}-[0-9a-f]{4}-4/.test(crypto.randomUUID()));`,
            ),
        ).resolves.toEqual(['true true']);
    });
});
