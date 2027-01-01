const TWO_BYTES = 0x80;
const THREE_BYTES = 0x8_00;
const SURROGATES = 0xd8_00;
const AFTER_SURROGATES = 0xe0_00;

/** How many bytes one unit of a text takes on the wire; each half of a pair carries two of four. */
function bytesOf(unit: number): number {
    if (unit < TWO_BYTES) {
        return 1;
    }

    return unit < THREE_BYTES || (unit >= SURROGATES && unit < AFTER_SURROGATES) ? 2 : 3;
}

/** The bytes a decoded text takes in UTF-8, counted without encoding it: the window has no Buffer. */
export function utf8Length(text: string): number {
    let bytes = 0;

    for (let index = 0; index < text.length; index++) {
        bytes += bytesOf(text.charCodeAt(index));
    }

    return bytes;
}
