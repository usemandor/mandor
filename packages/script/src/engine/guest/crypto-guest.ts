/**
 * `mandor.crypto`: `hash` and `hmac`, answered outside QuickJS. A `{{name}}` is filled there, as a
 * send fills it, so the script signs what goes out and with secrets it never reads. A digest holds
 * no more than its four spellings. Needs `I`, `written`, `digests`, `BYTES_GUEST`, `SHOWN_WHOLE`
 * and `CRYPTO_NAME`.
 */
export const CRYPTO_GUEST = String.raw`
const HOST_CRYPTO = globalThis[CRYPTO_NAME];

delete globalThis[CRYPTO_NAME];

// Each digest made here as the signer reads it, without reading it: a chain passes it on unseen.
const madeHere = new I.WeakMap();

// A text, bytes, or a digest made here, as the signer reads them.
function partOf(value) {
    if (typeof value === 'string') {
        return 't' + value;
    }

    const made = I.mapGet(madeHere, value);

    if (made !== undefined) {
        return made;
    }

    const bytes = viewedBytes(value);

    if (bytes === undefined) {
        throw new I.TypeError('mandor.crypto reads a text, bytes or a digest of its own');
    }

    return 'b' + hexOfBytes(bytes);
}

// What this very script set goes with each ask: the worker has the variables from before it ran.
function writtenNow() {
    const names = I.keys(written);
    const set = I.create(null);

    for (let index = 0; index < names.length; index += 1) {
        I.define(set, names[index], { enumerable: true, value: written[names[index]].value });
    }

    return set;
}

// A send makes the built-in variables anew, so a signature over one will not match: said once.
const toldDynamic = I.create(null);

function tellDynamic(names) {
    for (let index = 0; index < names.length; index += 1) {
        const name = names[index];

        if (toldDynamic[name] === undefined) {
            toldDynamic[name] = true;
            noticeLine('signed-dynamic-value', { name });
        }
    }
}

function ask(fields) {
    I.define(fields, 'set', { enumerable: true, value: writtenNow() });

    return I.parse(HOST_CRYPTO(I.stringify(I.setPrototypeOf(fields, null))));
}

// Reads a digest: the first time, one made of a secret tells the signer to hide it from here on.
function readerOf(made) {
    let told = !made.secret;

    return () => {
        if (!told) {
            ask({ op: 'shown', data: 'b' + made.hex });
            I.push(SHOWN_WHOLE, made.hex, I.toLower(made.base64), I.toLower(made.base64url));
            told = true;
        }

        return made;
    };
}

function digestOf(made) {
    tellDynamic(made.dynamic);

    const digest = {};
    const read = readerOf(made);
    const spelled = ['hex', 'base64', 'base64url'];

    for (let index = 0; index < spelled.length; index += 1) {
        const form = spelled[index];

        I.define(digest, form, { enumerable: true, get: () => read()[form] });
    }

    I.define(digest, 'bytes', {
        get() {
            const bytes = bytesOfHex(read().hex);

            if (made.secret) {
                I.mapSet(secretBuffers, bytes.buffer, true);
            }

            return bytes;
        },
    });
    I.define(digest, 'toString', { value: () => read().hex });
    I.mapSet(digests, digest, () => read().hex);
    I.mapSet(madeHere, digest, (made.secret ? 'd' : 'b') + made.hex);

    return digest;
}

const cryptoApi = {
    hash(algorithm, data) {
        return digestOf(ask({ op: 'hash', plain: false, algorithm: I.toText(algorithm), data: partOf(data) }));
    },
    hmac(algorithm, key, data) {
        const name = I.toText(algorithm);

        return digestOf(ask({ op: 'hmac', plain: false, algorithm: name, key: partOf(key), data: partOf(data) }));
    },
};
`;
