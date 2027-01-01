import { tooShortToHide } from './too-short-to-hide.js';

/** How many bytes go into one call: a call takes its arguments off the stack. */
const BYTES_PER_CALL = 32_768;

const BITS_PER_BYTE = 8;
const BITS_PER_DIGIT = 6;

/** How many bytes may stand before a value, past which the digits repeat themselves. */
const OFFSETS = [0, 1, 2];

function base64Of(bytes: Uint8Array): string {
    let binary = '';

    for (let at = 0; at < bytes.length; at += BYTES_PER_CALL) {
        binary += String.fromCharCode(...bytes.subarray(at, at + BYTES_PER_CALL));
    }

    return btoa(binary);
}

/** The digits that depend on the value alone when `offset` bytes stand before it. */
function digitsAt(bytes: Uint8Array, offset: number): string {
    const shifted = new Uint8Array(offset + bytes.length);

    shifted.set(bytes, offset);

    return base64Of(shifted).slice(
        Math.ceil((offset * BITS_PER_BYTE) / BITS_PER_DIGIT),
        Math.floor((shifted.length * BITS_PER_BYTE) / BITS_PER_DIGIT),
    );
}

function inBothAlphabets(digits: string): string[] {
    return [digits, digits.replaceAll('+', '-').replaceAll('/', '_')];
}

/**
 * How base64 writes a value, in its two alphabets: alone, with its padding or without, and inside
 * longer bytes, where the digits depend on what stands before it. The bytes of a protobuf field,
 * a binary metadata and the credentials of a Basic header carry it that way. A value too short is
 * only looked for alone: its few digits inside others would be found in any text.
 */
export function base64SpellingsOf(secret: string): string[] {
    const bytes = new TextEncoder().encode(secret);
    const alone = base64Of(bytes);
    const inside = tooShortToHide(secret) ? [] : OFFSETS.map((offset) => digitsAt(bytes, offset));

    return [alone, alone.replace(/=+$/u, ''), ...inside].flatMap(inBothAlphabets);
}
