import type { RequestExample } from '@mandor/schema';
import { schemaOfDraft } from '@mandor/validate';

/**
 * The schema an expected body promises, with every key it has asked for: the keys that came are
 * what the API returned, and whoever reads the result edits it. A body that is not JSON has none.
 */
export function generatedSchema(body: string): string | null {
    return schemaOfDraft(body, { required: true });
}

/**
 * The example with the text of its schema set, or without one when the text says nothing: empty
 * is not a schema, and the key goes from the file.
 */
export function withSchemaText(example: RequestExample, text: string): RequestExample {
    if (text.trim() !== '') {
        return { ...example, schema: text };
    }

    const next = { ...example };

    delete next.schema;

    return next;
}
