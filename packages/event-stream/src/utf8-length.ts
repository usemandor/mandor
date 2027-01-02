const ENCODER = new TextEncoder();

/** Where a text is encoded a stretch at a time to be weighed, so none is ever copied whole. */
const STRETCH = new Uint8Array(65_536);

/** The bytes a decoded text takes in UTF-8. Natively, and with no Buffer, which the window lacks. */
export function utf8Length(text: string): number {
    let bytes = 0;

    for (let rest = text; rest !== '';) {
        const { read, written } = ENCODER.encodeInto(rest, STRETCH);

        bytes += written;
        rest = rest.slice(read);
    }

    return bytes;
}
