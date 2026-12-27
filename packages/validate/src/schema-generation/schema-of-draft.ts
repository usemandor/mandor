import { draftValue } from '../draft-value/draft-value.js';
import { nestsTooDeep } from '../json-nesting/json-nesting.js';
import { schemaFromValue, type SchemaOptions } from '../schema-from-value/schema-from-value.js';

/**
 * The schema a body generates as it is written, or nothing while the body does not read or nests
 * past what a document is read at.
 */
export function schemaOfDraft(payload: string, options?: SchemaOptions): string | null {
    if (nestsTooDeep(payload)) {
        return null;
    }

    const draft = draftValue(payload);

    return draft === null ? null : schemaFromValue(draft.value, options);
}
