import { laidOutJson, nestsTooDeep } from '@mandor/validate';

/** The indent an import writes its schemas with. */
const INDENT = { size: 2, withTabs: false };

/** The fields of an item or an example that hold a JSON Schema as text. */
const SCHEMA_FIELDS = ['bodySchema', 'schema'] as const;

function reads(text: string): boolean {
    try {
        JSON.parse(text);

        return true;
    } catch {
        return false;
    }
}

/** A text of one line laid out; one with lines of its own, or that is no JSON, stays as it is. */
export function laidOut(text: string): string {
    const isOneLine = !text.trim().includes('\n');

    return isOneLine && !nestsTooDeep(text) && reads(text) ? laidOutJson(text, INDENT) : text;
}

/**
 * What an agent sends with its schemas laid out. An agent writes a schema in one line, and a
 * person opens it in an editor and reads its changes line by line.
 */
export function withSchemasLaidOut<T extends Record<string, unknown>>(sent: T): T {
    const written = SCHEMA_FIELDS.flatMap((field) => {
        const text = sent[field];

        return typeof text === 'string' ? [[field, laidOut(text)] as const] : [];
    });

    return { ...sent, ...Object.fromEntries(written) };
}
