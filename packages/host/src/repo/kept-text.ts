import { deflateRawSync, inflateRawSync } from 'node:zlib';

/** Characters past which a text is kept compressed: under it there is little to gain. */
const PLAIN_LENGTH = 4096;

/** A text as main holds on to it: as it is, or its bytes compressed. `null` is a file not there. */
export type KeptText = string | Uint8Array | null;

/** The form to keep a text in. */
export function keptOf(text: string | null): KeptText {
    // Half a surrogate pair does not come back from bytes: such a text stays as it is.
    if (text === null || text.length <= PLAIN_LENGTH || !text.isWellFormed()) {
        return text;
    }

    // Copied: what zlib answers is a view on a larger buffer, which would be held with it.
    return new Uint8Array(deflateRawSync(text, { level: 1 }));
}

/** The text a kept form stands for. */
export function textOfKept(kept: KeptText): string | null {
    return kept instanceof Uint8Array ? inflateRawSync(kept).toString('utf8') : kept;
}
