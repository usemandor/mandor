import { describe, expect, it } from 'vitest';

import { BYTES_GUEST } from '../../src/engine/guest/bytes-guest.js';
import { CLONE_GUEST } from '../../src/engine/guest/clone-guest.js';
import { CRYPTO_GUEST } from '../../src/engine/guest/crypto-guest.js';
import { MICROTASK_GUEST } from '../../src/engine/guest/microtask-guest.js';
import { TEXT_CODEC_GUEST } from '../../src/engine/guest/text-codec-guest.js';
import { TIMERS_GUEST } from '../../src/engine/guest/timers-guest.js';
import { URL_GUEST } from '../../src/engine/guest/url-guest.js';
import { WEB_GUEST } from '../../src/engine/guest/web-guest.js';
import { WEBCRYPTO_GUEST } from '../../src/engine/guest/webcrypto-guest.js';
import { optionalGuestOf, optionalHostsOf } from '../../src/engine/optional-guest.js';
import { signingText } from '../../src/engine/signed-text.js';
import { newSigner } from '../../src/engine/signer.js';

/** The pieces a source gets, without the three lines that name the hosts. */
function piecesOf(source: string): readonly string[] {
    return optionalGuestOf(source).guests.slice(3);
}

describe('optionalGuestOf', () => {
    it('gives a script that names none of them nothing', () => {
        const source = `const url = mandor.request.url; console.log(url, 'cryptography');`;

        expect(piecesOf(source)).toEqual([]);
        expect(optionalGuestOf(source).names).toEqual({});
        expect(optionalHostsOf(source, newSigner(signingText([], [])))).toEqual([]);
    });

    it.each([
        ['mandor.crypto.hash', [BYTES_GUEST, CRYPTO_GUEST, WEBCRYPTO_GUEST]],
        ['new TextDecoder()', [BYTES_GUEST, WEB_GUEST, TEXT_CODEC_GUEST]],
        ['new URL(x)', [WEB_GUEST, URL_GUEST]],
        ['clearInterval(1)', [TIMERS_GUEST]],
        ['queueMicrotask(f)', [MICROTASK_GUEST]],
        ['structuredClone(o)', [CLONE_GUEST]],
    ])('gives %s its pieces', (source, pieces) => {
        expect(piecesOf(source)).toEqual(pieces);
    });

    it('puts each piece once, after what it needs, with a host for those that ask outside', () => {
        const source = 'new URL(x); new TextEncoder(); crypto.randomUUID()';

        expect(piecesOf(source)).toEqual([
            BYTES_GUEST,
            WEB_GUEST,
            CRYPTO_GUEST,
            WEBCRYPTO_GUEST,
            TEXT_CODEC_GUEST,
            URL_GUEST,
        ]);
        expect(optionalGuestOf(source).signs).toBe(true);
        expect(optionalHostsOf(source, newSigner(signingText([], [])))).toHaveLength(2);
    });
});
