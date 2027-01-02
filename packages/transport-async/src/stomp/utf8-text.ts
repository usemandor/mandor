const DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** The bytes as text, every one of them, or nothing when they are no UTF-8. */
export function utf8Of(bytes: Uint8Array): string | undefined {
    try {
        return DECODER.decode(bytes);
    } catch {
        return undefined;
    }
}
