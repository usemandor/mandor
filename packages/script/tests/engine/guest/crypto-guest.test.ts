import { createHash, createHmac } from 'node:crypto';

import { beforeAll, describe, expect, it } from 'vitest';

import { HOST_CRYPTO } from '../../../src/engine/crypto-bridge.js';
import { runScript } from '../../../src/engine/run-script.js';
import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf, inputOf, outputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const SECRET = 'sup3r-s3cret-ñ€';
const WITHHELD = { variables: [{ name: 'apiSecret', withheld: true as const }] };

/** What main gives a script that signs: the levels the send resolves against. */
const SIGNING = [
    {
        name: 'environment' as const,
        values: { apiSecret: SECRET, publica: 'hola', nested: '{{publica}}!' },
        secret: ['apiSecret', 'none'],
    },
];

/** What a script with a secret wrote, and what it made out of it. */
async function signed(source: string): Promise<{ lines: string[]; derived: string[] }> {
    const input = { ...inputOf(source, WITHHELD), signing: SIGNING };
    const result = await runScript(wasm, input);

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    return {
        lines: result.output.logs.map((log) => ('text' in log ? log.text : log.notice)),
        derived: result.output.derived ?? [],
    };
}

function mac(data: string, key = SECRET, algorithm = 'sha256'): string {
    return createHmac(algorithm, key).update(data).digest('hex');
}

describe('mandor.crypto', () => {
    it('reads a digest as hex, base64, base64url and bytes', async () => {
        const digest = createHash('sha256').update('abc').digest();

        await expect(
            consoleOf(
                wasm,
                `const d = mandor.crypto.hash('sha256', 'abc');
                console.log(d.hex); console.log(d.base64); console.log(d.base64url);
                console.log(String(d), d.bytes.length, d.bytes[0]);`,
            ),
        ).resolves.toEqual([
            digest.toString('hex'),
            digest.toString('base64'),
            digest.toString('base64url'),
            `${digest.toString('hex')} 32 ${String(digest[0])}`,
        ]);
    });

    it('chains a signature as the key of the next, as bytes or as the digest', async () => {
        const step = createHmac('sha256', `AWS4${SECRET}`).update('20260101').digest();
        const last = createHmac('sha256', step).update('region').digest('hex');
        const { lines } = await signed(
            `const step = mandor.crypto.hmac('sha256', 'AWS4{{apiSecret}}', '20260101');
            console.log(mandor.crypto.hmac('sha256', step, 'region').hex);
            console.log(mandor.crypto.hmac('sha256', step.bytes, 'region').hex);
            console.log(mandor.crypto.hmac('sha256', step.bytes.buffer, 'region').hex);`,
        );

        expect(lines).toEqual([last, last, last]);
    });

    it('signs with a secret the script never reads, in the key and in the data', async () => {
        const { lines } = await signed(
            `console.log(mandor.crypto.hmac('sha256', '{{apiSecret}}', 'body').hex);
            console.log(mandor.variables.get('apiSecret'));
            console.log(mandor.variables.replaceIn('{{apiSecret}}'));
            console.log(mandor.crypto.hmac('sha256', 'k', 'a={{apiSecret}}').hex);`,
        );

        expect(lines).toEqual([
            mac('body'),
            'secret-unreadable',
            'undefined',
            '{{apiSecret}}',
            mac(`a=${SECRET}`, 'k'),
        ]);
    });

    it('fills in what the script itself set just before', async () => {
        const { lines } = await signed(
            `mandor.variables.set('ts', '17');
            console.log(mandor.crypto.hmac('sha256', '{{apiSecret}}', 't={{ts}}').hex);`,
        );

        expect(lines).toContain(mac('t=17'));
    });

    it('signs a text filled as the send fills it, plain variables too', async () => {
        const { lines } = await signed(
            `const hmac = (data) => mandor.crypto.hmac('sha256', '{{apiSecret}}', data).hex;
            console.log(hmac('{"x":"{{publica}}"}'));
            console.log(hmac('{{publica}}:{{nested}}'));
            console.log(hmac('\\\\{{publica}} {{unknown}}'));
            mandor.variables.set('publica', 'adios');
            console.log(hmac('{{nested}}'));`,
        );

        expect(lines).toEqual([
            mac('{"x":"hola"}'),
            mac('hola:hola!'),
            mac('{{publica}} {{unknown}}'),
            mac('adios!'),
        ]);
    });

    it('warns once per built-in variable it signed, which the send makes anew', async () => {
        const output = await outputOf(
            wasm,
            `mandor.crypto.hash('md5', '{{$timestamp}}');
            mandor.crypto.hash('md5', 'a{{$timestamp}}');
            mandor.crypto.hmac('sha256', 'k{{$uuid}}', 'x');
            mandor.crypto.hash('md5', new TextEncoder().encode('{{$randomInt}}'));
            mandor.crypto.hash('md5', '\\\\{{$isoTimestamp}} {{$randomUUID}}');
            mandor.crypto.hash('md5', mandor.variables.replaceIn('{{$guid}} {{$timestamp}}'));`,
        );
        const warned = (name: string) => ({
            level: 'warn',
            notice: 'signed-dynamic-value',
            params: { name },
        });

        expect(output.logs).toEqual(
            ['$timestamp', '$uuid', '$randomInt', '$randomUUID'].map(warned),
        );
    });

    it('says which secret has no value, and never signs the text of its name', async () => {
        const { lines, derived } = await signed(
            `try { mandor.crypto.hmac('sha256', '{{none}}', 'x'); } catch (e) { console.log(e.message); }`,
        );

        expect(lines).toEqual(['mandor.crypto: the secret "none" has no value to sign with']);
        expect(derived).toEqual([]);
    });

    it('marks what a hash made of a secret, and never cuts a long one in the console', async () => {
        const digest = createHash('sha512').update(SECRET).digest('hex');
        const { lines, derived } = await signed(
            `const d = mandor.crypto.hash('sha512', '{{apiSecret}}');
            console.log([d.hex]); console.log({ deep: { sig: d } });`,
        );

        expect(derived).toContain(digest);
        expect(lines).toEqual([`["${digest}"]`, expect.stringContaining(digest) as string]);
    });

    it('keeps of a chain only what the script reads, whichever way it reads it', async () => {
        const step = (data: Buffer | string): Buffer => createHash('sha256').update(data).digest();
        const read = step(step(step(SECRET)));
        const { lines, derived } = await signed(
            `let h = mandor.crypto.hash('sha256', '{{apiSecret}}');
            for (let i = 0; i < 2; i += 1) { h = mandor.crypto.hash('sha256', h); }
            console.log(mandor.crypto.hash('md5', h).hex.length);
            console.log(h);`,
        );

        expect(lines).toEqual(['32', expect.stringContaining(read.toString('hex')) as string]);
        expect(derived).toEqual(
            expect.arrayContaining([read.toString('hex'), read.toString('base64')]),
        );
        expect(derived).not.toContain(step(SECRET).toString('hex'));
    });

    it('writes none of the bytes of a signature made of a secret, however they are viewed', async () => {
        const { lines } = await signed(
            `const d = mandor.crypto.hash('sha256', '{{apiSecret}}');
            console.log(d.bytes);
            console.log({ view: new Uint8Array(d.bytes.buffer, 0, 4) });
            console.table(d.bytes);
            try { mandor.expect(d.bytes).to.equal(1); } catch (e) { console.log(e.message); }
            const sub = await crypto.subtle.digest('SHA-1', d.bytes);
            console.log(new Uint8Array(sub));
            console.log(mandor.crypto.hash('md5', 'open').bytes.length);
            console.log(new Uint8Array([7, 8]));`,
        );

        expect(lines).toEqual([
            '[redacted]',
            '{"view":[redacted]}',
            '[redacted]',
            'expected [redacted] to equal 1',
            '[redacted]',
            '16',
            '{"0":7,"1":8}',
        ]);
    });

    it('is its hex where a variable or a header takes a text', async () => {
        const output = await outputOf(
            wasm,
            `mandor.variables.set('sig', mandor.crypto.hash('sha1', 'abc'));
            console.log(mandor.variables.get('sig'));`,
        );
        const hex = createHash('sha1').update('abc').digest('hex');

        expect(output.effects).toEqual([{ kind: 'var', name: 'sig', value: hex }]);
        expect(output.logs).toEqual([expect.objectContaining({ text: hex })]);
    });

    it('gives no other way to the value, whatever the script changes first', async () => {
        const spelled = Buffer.from(SECRET).toString('hex');
        const { lines, derived } = await signed(
            `const seen = [];
            const spy = (value) => { seen[seen.length] = value; return value; };
            const { stringify, parse } = JSON;
            JSON.stringify = (v) => stringify(spy(v)); JSON.parse = (v) => parse(spy(v));
            String.prototype.slice = function () { spy(String(this)); return ''; };
            Object.prototype.toJSON = function () { spy(this); return this; };
            Object.defineProperty(Object.prototype, 'op', { set: spy, configurable: true });
            Array.prototype.push = function (...v) { v.forEach(spy); return 0; };
            const trap = new Proxy({}, { get: (t, k) => () => '{{apiSecret}}' });
            const odd = { toString: () => '{{apiSecret}}' };
            try { mandor.crypto.hmac('sha256', trap, 'x'); } catch (e) { console.log(e.message); }
            try { mandor.crypto.hash('md5', odd); } catch (e) { console.log(e.message); }
            try { mandor.crypto.hash('{{apiSecret}}', 'x'); } catch (e) { console.log(e.message, e.stack); }
            const sig = mandor.crypto.hmac('sha256', '{{apiSecret}}', 'x');
            mandor.variables.set('sig', sig);
            console.log(sig, Object.keys(mandor.crypto), mandor.crypto.hmac.toString());
            console.log(seen.map(String).join('|'), Object.getOwnPropertyNames(globalThis));`,
        );
        const written = JSON.stringify(lines);

        expect(written).not.toContain(SECRET);
        expect(written).not.toContain(spelled);
        expect(written).toContain(mac('x'));
        expect(derived).toEqual([]);
    });

    it('leaves no door to the signer in the global', async () => {
        await expect(
            consoleOf(wasm, `console.log(typeof globalThis['${HOST_CRYPTO}'], typeof crypto);`),
        ).resolves.toEqual(['undefined object']);
    });

    it('is not there for a script that does not name crypto', async () => {
        const output = await outputOf(wasm, `console.log(Object.keys(mandor).join());`);

        expect(output.logs).toEqual([
            expect.objectContaining({ text: 'variables,test,expect,request,sendRequest' }),
        ]);
        expect(output.derived).toBeUndefined();
    });
});
