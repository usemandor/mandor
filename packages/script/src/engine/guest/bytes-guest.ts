/** Bytes to and from hex, which is how they cross to the host. Needs `I`. */
export const BYTES_GUEST = String.raw`
const DIGITS = '0123456789abcdef';
const isView = ArrayBuffer.isView;

function hexOfBytes(bytes) {
    const units = [];

    for (let index = 0; index < bytes.length; index += 1) {
        I.push(units, I.charAt(DIGITS, bytes[index] >> 4) + I.charAt(DIGITS, bytes[index] & 15));
    }

    return I.join(units, '');
}

function bytesOfHex(hex) {
    const bytes = new I.Uint8Array(hex.length / 2);

    for (let index = 0; index < bytes.length; index += 1) {
        const high = I.indexOf(DIGITS, I.charAt(hex, index * 2));

        bytes[index] = high * 16 + I.indexOf(DIGITS, I.charAt(hex, index * 2 + 1));
    }

    return bytes;
}

// The bytes of an ArrayBuffer or of a view on one; nothing for what is neither.
function viewedBytes(value) {
    if (value === null || typeof value !== 'object') {
        return undefined;
    }

    if (I.tag(value) === '[object ArrayBuffer]') {
        return new I.Uint8Array(value);
    }

    return isView(value) ? new I.Uint8Array(value.buffer, value.byteOffset, value.byteLength) : undefined;
}
`;
