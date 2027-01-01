import type { MetadataEntry } from './metadata-entry.js';

/**
 * The headers as they arrived, repeated keys apart: Node's header object joins them. Pseudo headers
 * and the keys asked to skip are left out.
 */
export function fromRawHeaders(
    raw: readonly string[],
    skip: ReadonlySet<string> = new Set(),
): MetadataEntry[] {
    const entries: MetadataEntry[] = [];

    for (let index = 0; index + 1 < raw.length; index += 2) {
        const key = String(raw[index]).toLowerCase();

        if (!key.startsWith(':') && !skip.has(key)) {
            entries.push(...entriesOf(key, String(raw[index + 1])));
        }
    }

    return entries;
}

/** A `-bin` header may carry several values split by commas, padded or not. */
function entriesOf(key: string, value: string): MetadataEntry[] {
    if (!key.endsWith('-bin')) {
        return [{ key, value }];
    }

    return value
        .split(',')
        .map((part) => ({ key, value: Buffer.from(part.trim(), 'base64').toString('base64') }));
}
