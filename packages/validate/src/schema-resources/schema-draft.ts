/** A draft of the standard, as short as its address names it. */
const KNOWN = /draft-0\d|2019-09|2020-12/u;

/** The draft a schema says it is written for, when it says one. */
export function draftOf(schema: unknown): string | undefined {
    const written = (schema as { $schema?: unknown } | null | undefined)?.$schema;

    if (typeof written !== 'string') {
        return undefined;
    }

    return KNOWN.exec(written)?.[0] ?? written.replace(/#$/u, '');
}

/** The drafts that write the address of a schema under another key: draft 4 had no `$id` yet. */
const ID_KEYS: Partial<Record<string, 'id'>> = { 'draft-04': 'id' };

/** Where a schema of a draft writes its own address. */
export function idKeyOf(draft = ''): '$id' | 'id' {
    return ID_KEYS[draft] ?? '$id';
}

/** Before 2019-09 a `$ref` is read alone, and whatever is written beside it is not. */
export function readsRefAlone(draft: string | undefined): boolean {
    return draft?.startsWith('draft-') === true;
}

/**
 * The address a schema declares, read against the one above it. A fragment alone names a place
 * of the schema, not an address.
 */
export function addressOf(written: unknown, base: string): string | undefined {
    if (typeof written !== 'string' || written.startsWith('#')) {
        return undefined;
    }

    const uri = written.replace(/#$/u, '');

    return URL.canParse(uri, base || undefined) ? new URL(uri, base || undefined).href : uri;
}
