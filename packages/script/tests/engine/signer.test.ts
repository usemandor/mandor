import { createHash, createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { signingText } from '../../src/engine/signed-text.js';
import { newSigner } from '../../src/engine/signer.js';
import { SENT, textOf } from './signing-support.js';

type Answer = {
    hex: string;
    base64: string;
    base64url: string;
    secret: boolean;
    count: number;
    uuid: string;
};

function hex(text: string): string {
    return `b${Buffer.from(text, 'latin1').toString('hex')}`;
}

function asked(
    fields: Record<string, unknown>,
    keys: Record<string, string | null> = {},
    signer = newSigner(textOf(keys)),
): Answer {
    return JSON.parse(signer.ask(JSON.stringify({ plain: false, ...fields }))) as Answer;
}

/** RFC 1321 §A.5, FIPS 180-4 and its examples. */
const HASHES: readonly (readonly [string, string, string])[] = [
    ['md5', '', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['md5', 'a', '0cc175b9c0f1b6a831c399e269772661'],
    ['md5', 'abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['md5', 'message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
    ['md5', 'abcdefghijklmnopqrstuvwxyz', 'c3fcd3d76192e4007dfb496cca67e13b'],
    ['sha1', 'abc', 'a9993e364706816aba3e25717850c26c9cd0d89d'],
    [
        'sha1',
        'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
        '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
    ],
    ['sha256', 'abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
        'sha256',
        'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
        '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
    [
        'sha384',
        'abc',
        'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
    ],
    [
        'sha512',
        'abc',
        'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    ],
];

/** RFC 4231, cases 1, 2, 3 and 6: key and data as bytes, then SHA-256 and SHA-512. */
const HMACS: readonly (readonly [string, string, string, string])[] = [
    [
        '\x0b'.repeat(20),
        'Hi There',
        'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
        '87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854',
    ],
    [
        'Jefe',
        'what do ya want for nothing?',
        '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
        '164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737',
    ],
    [
        '\xaa'.repeat(20),
        '\xdd'.repeat(50),
        '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe',
        'fa73b0089d56a284efb0f0756c890be9b1b5dbdd8ee81a3655f83e33b2279d39bf3e848279a722c806b485a47e67c807b946a337bee8942674278859e13292fb',
    ],
    [
        '\xaa'.repeat(131),
        'Test Using Larger Than Block-Size Key - Hash Key First',
        '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
        '80b24263c7c1a3ebb71493c1dd7be8b49b46d1f41b4aeec1121b013783f8f3526b56d037e05f2598bd0fd2215d6a1e5295e64f73f63f0aec8b915a985d786598',
    ],
];

describe('newSigner', () => {
    it.each(HASHES)('gives the official %s of "%s"', (algorithm, text, digest) => {
        expect(asked({ op: 'hash', algorithm, data: `t${text}` }).hex).toBe(digest);
    });

    it.each(HMACS)('gives the HMAC of RFC 4231', (key, data, sha256, sha512) => {
        const fields = { op: 'hmac', key: hex(key), data: hex(data) };

        expect(asked({ ...fields, algorithm: 'sha256' }).hex).toBe(sha256);
        expect(asked({ ...fields, algorithm: 'SHA-512' }).hex).toBe(sha512);
    });

    it('gives the same bytes as node:crypto for any text and key', () => {
        const alphabet = ['a', 'Z', '0', ' ', '=', 'ñ', '€', '😀', '\u0000', '\n', '"', '{', '}'];
        const randomText = (length: number): string =>
            Array.from(
                { length },
                () => alphabet[Math.floor(Math.random() * alphabet.length)] ?? '',
            ).join('');

        for (let round = 0; round < 200; round += 1) {
            const algorithm = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'][round % 5] ?? 'md5';
            // A key that happens to hold a `{{name}}` is refused: keys go without braces.
            const [key, data] = [
                randomText(round % 40).replaceAll('{', '('),
                randomText((round * 7) % 300),
            ];
            const made = asked({ op: 'hmac', algorithm, key: `t${key}`, data: `t${data}` });
            const digest = createHmac(algorithm, key).update(data).digest();

            expect(made).toEqual({
                hex: digest.toString('hex'),
                base64: digest.toString('base64'),
                base64url: digest.toString('base64url'),
                secret: false,
                dynamic: [],
            });
            expect(asked({ op: 'hash', algorithm, data: `t${data}` }).hex).toBe(
                createHash(algorithm).update(data).digest('hex'),
            );
        }
    });

    it('signs with the value of a secret, which is no secret signature', () => {
        const made = asked(
            { op: 'hmac', algorithm: 'sha256', key: 't{{apiSecret}}', data: 'tbody' },
            { apiSecret: 's3cr3t' },
        );

        expect(made.hex).toBe(createHmac('sha256', 's3cr3t').update('body').digest('hex'));
        expect(made.secret).toBe(false);
    });

    it('keeps as secret what was made of one, and of its digest again', () => {
        const signer = newSigner(textOf({ pin: '1234' }));
        const first = asked({ op: 'hash', algorithm: 'md5', data: 't{{pin}}' }, {}, signer);

        asked({ op: 'shown', data: `b${first.hex}` }, {}, signer);

        const again = asked({ op: 'hash', algorithm: 'sha1', data: `t${first.hex}&x` }, {}, signer);

        asked({ op: 'shown', data: `b${again.hex}` }, {}, signer);

        expect([first.secret, again.secret]).toEqual([true, true]);
        expect(signer.derived()).toEqual(
            expect.arrayContaining([
                first.hex,
                first.hex.toUpperCase(),
                first.base64,
                first.base64url,
                again.hex,
            ]),
        );
    });

    it('fills the key and the data alike, what the script just set on top', () => {
        const signing = signingText(SENT, []);
        const made = asked(
            {
                op: 'hmac',
                algorithm: 'sha256',
                key: 't{{host}}',
                data: 't{{host}}|{{set}}',
                set: { set: 'now' },
            },
            {},
            newSigner(signing),
        );

        expect(made.hex).toBe(createHmac('sha256', 'a.test').update('a.test|now').digest('hex'));
    });

    it('keeps nothing of a secret digest nothing reads, and passes on that it is one', () => {
        const signer = newSigner(textOf({ pin: '1234' }));
        let made = asked({ op: 'hash', algorithm: 'sha256', data: 't{{pin}}' }, {}, signer);

        for (let round = 0; round < 20_000; round += 1) {
            made = asked({ op: 'hash', algorithm: 'sha256', data: `d${made.hex}` }, {}, signer);
        }

        expect(made.secret).toBe(true);
        expect(signer.derived()).toEqual([]);
    });

    it('hides no more than a run can, and then gives no other to be read', () => {
        const signer = newSigner(textOf({ pin: '1234' }));
        const show = (index: number): unknown =>
            asked({ op: 'shown', data: `b${index.toString(16).padStart(8, '0')}` }, {}, signer);

        for (let index = 0; index < 4096; index += 1) {
            show(index);
        }

        expect(() => show(4096)).toThrow('a run can hide no more than 4096 signatures');
        expect(() => show(7)).not.toThrow();
    });

    it.each([
        [{ op: 'hash', algorithm: 'sha3', data: 't' }, 'it has md5, sha1, sha256, sha384, sha512'],
        [{ op: 'hmac', algorithm: 'md5', key: 't{{none}}', data: 't' }, 'is no variable'],
        [{ op: 'hmac', algorithm: 'md5', key: 't{{gone}}', data: 't' }, '"gone" has no value'],
        [{ op: 'hash', algorithm: 'md5', data: 't{{a}}', plain: true }, 'fills in no secret'],
        [{ op: 'random', count: 65537 }, 'Too big'],
    ])('refuses %o', (fields, message) => {
        expect(() => asked(fields, { a: 'x', gone: null })).toThrow(message);
    });

    it('gives random bytes and ids', () => {
        expect(asked({ op: 'random', count: 16 }).hex).toMatch(/^[0-9a-f]{32}$/u);
        expect(asked({ op: 'uuid' }).uuid).toMatch(/^[0-9a-f-]{36}$/u);
    });
});
