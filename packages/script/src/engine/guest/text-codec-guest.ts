/**
 * `TextEncoder`, with the UTF-8 of `UTF8_GUEST`, and `TextDecoder` of utf-8, answered by the one
 * of the runtime. Needs `I`, `utf8Bytes`, `pushCharAt`, `BYTES_GUEST` and `webAsk`.
 */
export const TEXT_CODEC_GUEST = String.raw`
class TextEncoder {
    get encoding() {
        return 'utf-8';
    }

    encode(input = '') {
        return new I.Uint8Array(utf8Bytes(I.toText(input)));
    }

    encodeInto(source, destination) {
        const text = I.toText(source);
        let read = 0;
        let filled = 0;

        while (read < text.length) {
            const bytes = [];
            const width = pushCharAt(bytes, text, read);

            if (filled + bytes.length > destination.length) {
                break;
            }

            for (let index = 0; index < bytes.length; index += 1) {
                destination[filled + index] = bytes[index];
            }

            read += width;
            filled += bytes.length;
        }

        return { read, written: filled };
    }
}

class TextDecoder {
    #id;
    #fatal;
    #ignoreBOM;

    constructor(label = 'utf-8', options = {}) {
        this.#fatal = Boolean(options.fatal);
        this.#ignoreBOM = Boolean(options.ignoreBOM);

        const made = webAsk({ op: 'decoder', label: I.toText(label), fatal: this.#fatal, ignoreBOM: this.#ignoreBOM });

        if (made.error !== undefined) {
            throw new RangeError('The "' + label + '" encoding is not supported');
        }

        this.#id = made.id;
    }

    get encoding() {
        return 'utf-8';
    }

    get fatal() {
        return this.#fatal;
    }

    get ignoreBOM() {
        return this.#ignoreBOM;
    }

    decode(input, options = {}) {
        const made = webAsk({ op: 'decode', id: this.#id, hex: hexOfSource(input), stream: Boolean(options.stream) });

        if (made.error !== undefined) {
            throw new I.TypeError('The encoded data was not valid for encoding utf-8');
        }

        return made.text;
    }
}

function hexOfSource(input) {
    if (input === undefined) {
        return '';
    }

    const bytes = viewedBytes(input);

    if (bytes === undefined) {
        throw new I.TypeError('The data must be an ArrayBuffer or a view on one');
    }

    return hexOfBytes(bytes);
}
`;
