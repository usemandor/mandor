import type { BinaryEncoding } from './binary-encoding.js';

/** Pairs of hexadecimal digits and nothing else. */
const HEX_PAIRS = /^(?:[\da-f]{2})*$/i;

function bytesOfText(text: string): Uint8Array {
    return new TextEncoder().encode(text);
}

/** Spaces and line breaks are how people read long hexadecimal: they say no byte. */
function bytesOfHex(text: string): Uint8Array | null {
    const digits = text.replace(/\s+/g, '');

    if (!HEX_PAIRS.test(digits)) {
        return null;
    }

    return Uint8Array.from({ length: digits.length / 2 }, (_, at) =>
        Number.parseInt(digits.slice(at * 2, at * 2 + 2), 16),
    );
}

/** Both alphabets, the plain one and the one of urls, with its padding or without it. */
function bytesOfBase64(text: string): Uint8Array | null {
    try {
        const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));

        return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    } catch {
        return null;
    }
}

const BYTES_OF: Readonly<Record<BinaryEncoding, (text: string) => Uint8Array | null>> = {
    base64: bytesOfBase64,
    hex: bytesOfHex,
    text: bytesOfText,
};

/** The bytes a binary payload says, or null when it cannot be read as it says it is written. */
export function binaryBytesOf(text: string, encoding: BinaryEncoding): Uint8Array | null {
    return BYTES_OF[encoding](text);
}
