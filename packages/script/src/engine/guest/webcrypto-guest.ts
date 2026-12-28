/**
 * The `crypto` of the web: `randomUUID`, `getRandomValues` and, of `subtle`, `digest` and HMAC
 * with a raw key. The rest rejects and names itself. It fills in no secret. Needs `I`, `fail`,
 * `BYTES_GUEST`, `ask` of `CRYPTO_GUEST` and `SHOWN_WHOLE`.
 */
export const WEBCRYPTO_GUEST = String.raw`
const INTEGER_VIEWS = [
    '[object Int8Array]', '[object Uint8Array]', '[object Uint8ClampedArray]', '[object Int16Array]',
    '[object Uint16Array]', '[object Int32Array]', '[object Uint32Array]', '[object BigInt64Array]',
    '[object BigUint64Array]',
];
const SUBTLE_HASHES = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
const USAGES = ['sign', 'verify'];
const cryptoKeys = new I.WeakMap();

function inList(list, value) {
    for (let index = 0; index < list.length; index += 1) {
        if (list[index] === value) {
            return true;
        }
    }

    return false;
}

function sourceHex(value) {
    const bytes = viewedBytes(value);

    if (bytes === undefined) {
        throw new I.TypeError('The data must be an ArrayBuffer or a view on one');
    }

    return hexOfBytes(bytes);
}

function nameOfAlgorithm(algorithm) {
    const name = typeof algorithm === 'string' ? algorithm : algorithm && algorithm.name;

    return I.toText(name).toUpperCase();
}

function subtleHash(algorithm) {
    const name = nameOfAlgorithm(algorithm);

    if (!inList(SUBTLE_HASHES, name)) {
        throw fail('NotSupportedError', 'Unrecognized algorithm name');
    }

    return name;
}

function assertHmac(algorithm) {
    if (nameOfAlgorithm(algorithm) !== 'HMAC') {
        throw fail('NotSupportedError', 'crypto.subtle signs with HMAC only');
    }
}

function assertUsages(usages) {
    for (let index = 0; index < usages.length; index += 1) {
        if (!inList(USAGES, usages[index])) {
            throw fail('SyntaxError', 'Unsupported key usage for an HMAC key');
        }
    }

    if (usages.length === 0) {
        throw fail('SyntaxError', 'Usages cannot be empty when importing a secret key.');
    }
}

function bufferOf(answer) {
    const { buffer } = bytesOfHex(answer.hex);

    if (answer.secret) {
        I.push(SHOWN_WHOLE, answer.hex, I.toLower(answer.base64), I.toLower(answer.base64url));
        I.mapSet(secretBuffers, buffer, true);
    }

    return buffer;
}

function hmacOf(key, data, usage) {
    const held = I.mapGet(cryptoKeys, key);

    if (held === undefined) {
        throw new I.TypeError('The key is no CryptoKey of crypto.subtle.importKey');
    }

    if (!inList(key.usages, usage)) {
        throw fail('InvalidAccessError', 'Unable to use this key to ' + usage);
    }

    return ask({ op: 'hmac', plain: true, algorithm: held.hash, key: held.bytes, data: 'b' + sourceHex(data) });
}

const subtle = {
    async digest(algorithm, data) {
        const name = subtleHash(algorithm);

        return bufferOf(ask({ op: 'hash', plain: true, algorithm: name, data: 'b' + sourceHex(data) }));
    },
    async importKey(format, keyData, algorithm, ...[extractable, usages]) {
        if (format !== 'raw') {
            throw fail('NotSupportedError', 'crypto.subtle imports raw HMAC keys only');
        }

        assertHmac(algorithm);

        const hash = subtleHash(algorithm.hash);
        const hex = sourceHex(keyData);

        assertUsages(usages);

        if (hex === '') {
            throw fail('DataError', 'Zero-length key is not supported');
        }

        const key = {
            type: 'secret',
            extractable: Boolean(extractable),
            algorithm: { name: 'HMAC', hash: { name: hash }, length: hex.length * 4 },
            usages: [...usages],
        };

        I.mapSet(cryptoKeys, key, { hash, bytes: 'b' + hex });

        return key;
    },
    async sign(algorithm, key, data) {
        assertHmac(algorithm);

        return bufferOf(hmacOf(key, data, 'sign'));
    },
    async verify(algorithm, key, signature, data) {
        assertHmac(algorithm);

        const given = sourceHex(signature);

        return hmacOf(key, data, 'verify').hex === given;
    },
};

const UNSUPPORTED = ['encrypt', 'decrypt', 'generateKey', 'deriveKey', 'deriveBits', 'exportKey', 'wrapKey', 'unwrapKey'];

for (let index = 0; index < UNSUPPORTED.length; index += 1) {
    const name = UNSUPPORTED[index];

    const refuse = async () => {
        throw fail('NotSupportedError', 'crypto.subtle.' + name + ' is not available here');
    };

    // Not listed by the keys of subtle: it is there to say what it cannot do.
    I.define(subtle, name, { value: refuse });
}

const webCrypto = {
    subtle,
    randomUUID() {
        return ask({ op: 'uuid' }).uuid;
    },
    getRandomValues(view) {
        if (!inList(INTEGER_VIEWS, I.tag(view))) {
            throw fail('TypeMismatchError', 'The data argument must be an integer-type TypedArray');
        }

        if (view.byteLength > 65536) {
            throw fail('QuotaExceededError', 'The requested length exceeds 65,536 bytes');
        }

        const made = bytesOfHex(ask({ op: 'random', count: view.byteLength }).hex);
        const into = new I.Uint8Array(view.buffer, view.byteOffset, view.byteLength);

        for (let index = 0; index < made.length; index += 1) {
            into[index] = made[index];
        }

        return view;
    },
};
`;
